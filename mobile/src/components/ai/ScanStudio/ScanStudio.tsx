import { useFields, field } from '../../../stores/useFields';
import { reportKind } from '../../../ai/actions/reportParser';
import React, { useEffect, useMemo, useRef } from 'react';
import { ActivityIndicator, Modal, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { recognizeImageLayout } from '../../../ai/native/CareAssistNative';
import { ai } from '../../../ai/i18n';
import { t, type Language } from '../../../i18n/translations';
import { keepScanPhoto } from '../../../services/scanPhotos';
import { showAppAlert } from '../../CommonUI';
import { ActionBar } from './ActionBar';
import { CheckPhoto, type Rect } from './CheckPhoto';
import { PhotoText } from './PhotoText';
import { discardPdfPages, pickScanPages } from './pickPages';
import {
  builtMedicineLine,
  findMedicineRows,
  hiddenBoxes,
  pageWords,
  rangeIds,
  readPoorly,
  rowIds,
  selectionText,
  unionBox,
  type Box,
  type BuildField,
  type ScanPage,
  type ScanWord,
} from './textActions';
import { styles } from './styles';

/** What she chose on the photos: medicine lines (with where each was read) and note text. */
export interface ScanResult {
  rows: { text: string; page: number; box: Box }[];
  noteText: string;
  /** The kept photo of each page ("photos/scan-1.jpg"), hidden parts blacked out; '' if not used. */
  photos: string[];
  sizes: { width: number; height: number }[];
}

type Raw = { uri: string; width: number; height: number; crop: Rect };

/** Reads a photo's size; the crop starts as the whole photo. */
async function loadRaw(uri: string): Promise<Raw> {
  const ref = await ImageManipulator.manipulate(uri).renderAsync();
  return { uri, width: ref.width, height: ref.height, crop: { x: 0, y: 0, w: ref.width, h: ref.height } };
}

/**
 * The scan screen. First the photo full screen to crop and turn it (and add pages); then its
 * text, read on the phone, drawn over the photo: she selects words like in a document and says
 * what they are. Nothing is saved here; the chosen lines come back as cards to check.
 */
export function ScanStudio({
  visible,
  lang,
  uris,
  onClose,
  onDone,
}: {
  visible: boolean;
  lang: Language;
  /** The picked photos (PDF pages already turned into images). */
  uris: string[];
  onClose: () => void;
  onDone: (r: ScanResult) => void;
}) {
  const insets = useSafeAreaInsets();
  const [{
    step,
    raws,
    pages,
    cur,
    selected,
    hidden,
    fixes,
    showBoxes,
    finding,
    addedRows,
    noteParts,
    build,
    buildWords,
    fixing,
    busy,
  }, {
    step: setStep,
    raws: setRaws,
    pages: setPages,
    cur: setCur,
    selected: setSelected,
    hidden: setHidden,
    fixes: setFixes,
    showBoxes: setShowBoxes,
    finding: setFinding,
    addedRows: setAddedRows,
    noteParts: setNoteParts,
    build: setBuild,
    buildWords: setBuildWords,
    fixing: setFixing,
    busy: setBusy,
  }] = useFields(() => ({
    step: field<'check' | 'reading' | 'text'>('check'),
    raws: field<Raw[]>([]),
    pages: field<ScanPage[]>([]),
    cur: 0,
    selected: field<Set<string>>(new Set()),
    hidden: field<Set<string>>(new Set()),
    fixes: field<Record<string, string>>({}),
    showBoxes: true,
    finding: false,
    addedRows: field<{ text: string; page: number; box: Box; key: string }[]>([]),
    noteParts: field<string[]>([]),
    build: field<Partial<Record<BuildField, string>>>({}),
    buildWords: field<ScanWord[]>([]),
    fixing: field<{ id: string; text: string } | null>(null),
    busy: false,
  }));

  // PDF pages rendered for this scan are deleted when the screen closes or finishes (unmount)
  const shown = useRef(new Set<string>());
  useEffect(() => {
    uris.forEach((u) => shown.current.add(u));
    raws.forEach((r) => shown.current.add(r.uri));
  }, [uris, raws]);
  useEffect(() => {
    const all = shown.current;
    return () => void discardPdfPages(all);
  }, []);

  // The photos' sizes; a new set of photos mounts a new screen (keyed by the caller)
  useEffect(() => {
    if (!visible || !uris.length) return;
    let alive = true;
    void Promise.all(uris.map(loadRaw)).then((r) => alive && setRaws(r)).catch(() => alive && onClose());
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, uris]);

  const allWords = useMemo(() => pages.flatMap((p, i) => pageWords(p, i)), [pages]);
  const words = useMemo(() => allWords.filter((w) => w.page === cur), [allWords, cur]);
  const medGroups = useMemo(() => (finding ? findMedicineRows(allWords, fixes, hidden) : []), [finding, allWords, fixes, hidden]);
  const marked = useMemo(() => new Set(medGroups.flat().map((w) => w.id)), [medGroups]);
  const selText = selectionText(allWords, selected, fixes, hidden);
  const textOf = (ws: ScanWord[]) => ws.map((w) => fixes[w.id] ?? w.text).join(' ');

  const rotate = async () => {
    const r = raws[cur];
    if (!r || busy) return;
    setBusy(true);
    try {
      const img = await ImageManipulator.manipulate(r.uri).rotate(90).renderAsync();
      const saved = await img.saveAsync({ compress: 0.92, format: SaveFormat.JPEG });
      const next = await loadRaw(saved.uri);
      setRaws((rs) => rs.map((x, i) => (i === cur ? next : x)));
    } finally {
      setBusy(false);
    }
  };

  const addPages = async () => {
    const more = await pickScanPages(lang);
    if (!more.length) return;
    const loaded = await Promise.all(more.map(loadRaw));
    setRaws((rs) => [...rs, ...loaded].slice(0, 10));
    setCur(raws.length);
  };

  /** Crops, shrinks very large photos, then reads each page. */
  const read = async () => {
    setStep('reading');
    try {
      const out: ScanPage[] = [];
      for (const r of raws) {
        const ctx = ImageManipulator.manipulate(r.uri);
        const whole = r.crop.x === 0 && r.crop.y === 0 && r.crop.w === r.width && r.crop.h === r.height;
        if (!whole) ctx.crop({ originX: Math.round(r.crop.x), originY: Math.round(r.crop.y), width: Math.round(r.crop.w), height: Math.round(r.crop.h) });
        const long = Math.max(r.crop.w, r.crop.h);
        if (long > 2400) ctx.resize(r.crop.w >= r.crop.h ? { width: 2400 } : { height: 2400 });
        const img = await ctx.renderAsync();
        const saved = await img.saveAsync({ compress: 0.92, format: SaveFormat.JPEG });
        const layout = await recognizeImageLayout(saved.uri);
        out.push({ uri: saved.uri, width: layout.width || img.width, height: layout.height || img.height, layout });
      }
      setPages(out);
      setCur(0);
      setStep('text');
      // An older app build reads text without word positions: the lines go straight to the cards
      if (out.every((p) => p.layout.rows.every((r) => !r.words.length))) {
        const rows = out.flatMap((p, i) => p.layout.rows.map((r) => ({ text: r.text, page: i, box: r.box as Box })));
        onDone({ rows, noteText: '', photos: await Promise.all(out.map((p) => keepScanPhoto(p.uri).catch(() => ''))), sizes: out });
      }
    } catch (e: any) {
      setStep('check');
      showAppAlert({ title: ai(lang, 'sc_title'), message: e?.message || ai(lang, 'sc_readFailed') });
    }
  };

  const clearSel = () => setSelected(new Set());
  const selWords = () => allWords.filter((w) => selected.has(w.id) && !hidden.has(w.id));
  const pushRow = (ws: ScanWord[], text?: string) => {
    if (!ws.length) return;
    const key = ws.map((w) => w.id).join(',');
    setAddedRows((rs) => (rs.some((r) => r.key === key) ? rs : [...rs, { text: text ?? textOf(ws), page: ws[0].page, box: unionBox(ws), key }]));
  };

  const finish = async () => {
    // Nothing chosen: everything found that looks like a medicine, else the whole text as a note
    let rows = addedRows;
    let note = noteParts.join('\n\n');
    if (!rows.length && !note) {
      const all = selectionText(allWords, new Set(allWords.map((w) => w.id)), fixes, hidden);
      // A lab or ultrasound report ("Serum Iron 60 mcg/dL" is a test, not a medicine) is kept whole
      const groups = reportKind(all) ? [] : findMedicineRows(allWords, fixes, hidden);
      if (groups.length) rows = groups.map((g) => ({ text: textOf(g), page: g[0].page, box: unionBox(g), key: '' }));
      // Little readable (handwriting, blur): the photo is still kept, as a note that says so
      else note = pages.length && readPoorly(pages) ? [ai(lang, 'sc_photoOnly'), all.trim()].filter(Boolean).join('\n') : all;
    }
    if (!rows.length && !note.trim()) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      const used = new Set([...rows.map((r) => r.page), ...(note ? [0] : [])]);
      const photos = await Promise.all(
        pages.map((p, i) => (used.has(i) ? keepScanPhoto(p.uri, hiddenBoxes(allWords, hidden, i)).catch(() => '') : Promise.resolve('')))
      );
      onDone({ rows: rows.map(({ text, page, box }) => ({ text, page, box })), noteText: note, photos, sizes: pages });
    } finally {
      setBusy(false);
    }
  };

  const raw = raws[cur];
  const page = pages[cur];
  const poor = step === 'text' && readPoorly(pages);
  const multi = (step === 'text' ? pages.length : raws.length) > 1;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={[styles.root, { paddingTop: insets.top }]} testID="scan-studio">
        <View style={styles.top}>
          <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel={ai(lang, 'close')} style={styles.topBtn}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.topTitle}>{ai(lang, step === 'text' ? 'sc_titleText' : 'sc_title')}</Text>
            <Text style={styles.topSubtitle}>{t(lang, step === 'text' ? 'scanReviewSub' : 'photoPreviewSub')}</Text>
          </View>
          {step === 'check' ? (
            <>
              <TouchableOpacity onPress={rotate} accessibilityRole="button" accessibilityLabel={ai(lang, 'sc_rotate')} style={styles.topBtn} testID="scan-rotate">
                <Ionicons name="refresh" size={20} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => void addPages()} accessibilityRole="button" accessibilityLabel={ai(lang, 'sc_addPage')} style={styles.topBtn}>
                <Ionicons name="add" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </>
          ) : step === 'text' ? (
            <TouchableOpacity
              onPress={() => setShowBoxes((v) => !v)}
              accessibilityRole="button"
              accessibilityState={{ selected: showBoxes }}
              style={[styles.topBtn, showBoxes && styles.topBtnOn]}
              testID="scan-text-actions"
            >
              <Text style={styles.topBtnTxt}>{ai(lang, 'sc_textActions')}</Text>
            </TouchableOpacity>
          ) : null}
        </View>

        {multi ? (
          <View style={styles.pages}>
            {(step === 'text' ? pages : raws).map((_, i) => (
              <TouchableOpacity key={i} onPress={() => setCur(i)} style={[styles.pageDot, i === cur && styles.pageDotOn]} accessibilityRole="button">
                <Text style={styles.pageDotTxt}>{ai(lang, 'sc_page', { n: i + 1 })}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {step === 'check' && raw ? (
          <>
            <Text style={styles.hint}>{ai(lang, 'sc_cropHint')}</Text>
            <CheckPhoto
              uri={raw.uri}
              width={raw.width}
              height={raw.height}
              crop={raw.crop}
              onCrop={(c) => setRaws((rs) => rs.map((x, i) => (i === cur ? { ...x, crop: c } : x)))}
            />
            <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 10) }]}>
              <View style={styles.barRow}>
                <TouchableOpacity onPress={onClose} style={[styles.action, styles.actionDanger]} accessibilityRole="button">
                  <Ionicons name="camera-reverse-outline" size={16} color={'#000'} />
                  <Text style={styles.actionDangerTxt}>{ai(lang, 'sc_retake')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => void read()} disabled={busy} style={[styles.action, styles.actionPrimary, { flexGrow: 1 }]} accessibilityRole="button" testID="scan-use-photo">
                  <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  <Text style={styles.actionPrimaryTxt}>{ai(lang, raws.length > 1 ? 'sc_usePhotos' : 'sc_usePhoto', { n: raws.length })}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </>
        ) : step === 'reading' || (step === 'check' && !raw) ? (
          <View style={styles.busy}>
            <ActivityIndicator size="large" color="#FFFFFF" />
            <Text style={styles.busyTxt}>{ai(lang, step === 'reading' ? 'sc_reading' : 'sc_loading')}</Text>
          </View>
        ) : page ? (
          <>
            {poor ? (
              <Text style={styles.warn} testID="scan-poor">
                {ai(lang, 'sc_poorRead')}
              </Text>
            ) : null}
            <PhotoText
              uri={page.uri}
              width={page.width}
              height={page.height}
              words={words}
              selected={selected}
              hidden={hidden}
              marked={marked}
              showBoxes={showBoxes}
              onTap={(id) =>
                setSelected((s) => {
                  const n = new Set(s);
                  if (n.has(id)) n.delete(id);
                  else n.add(id);
                  return n;
                })
              }
              onRow={(id) => setSelected((s) => new Set([...s, ...rowIds(allWords, id)]))}
              onRange={(a, b) => setSelected(new Set(rangeIds(allWords, a, b)))}
              onLongPress={(id) => setFixing({ id, text: fixes[id] ?? allWords.find((w) => w.id === id)?.text ?? '' })}
            />
            <ActionBar
              lang={lang}
              selectionText={selText}
              medRows={finding ? medGroups.map((g) => ({ text: textOf(g), added: addedRows.some((r) => r.key === g.map((w) => w.id).join(',')) })) : null}
              build={build}
              added={addedRows.length}
              noteParts={noteParts.length}
              bottomInset={insets.bottom}
              onCopy={() => {
                void Clipboard.setStringAsync(selText);
                showAppAlert({ title: ai(lang, 'sc_copy'), message: ai(lang, 'sc_copied') });
              }}
              onAddMedicine={() => {
                pushRow(selWords());
                clearSel();
              }}
              onSetField={(f) => {
                setBuild((b) => ({ ...b, [f]: selText.replace(/\n/g, ' ') }));
                setBuildWords((ws) => [...ws, ...selWords()]);
                clearSel();
              }}
              onAddNote={() => {
                setNoteParts((n) => [...n, selText]);
                clearSel();
              }}
              onHide={() => {
                setHidden((h) => new Set([...h, ...selected]));
                clearSel();
              }}
              onClear={clearSel}
              onFind={() => setFinding(true)}
              onAddRow={(i) => pushRow(medGroups[i])}
              onAddAllRows={() => medGroups.forEach((g) => pushRow(g))}
              onSelectAll={() => setSelected(new Set(words.filter((w) => !hidden.has(w.id)).map((w) => w.id)))}
              onAddBuilt={() => {
                const line = builtMedicineLine(build);
                if (line) pushRow(buildWords.length ? buildWords : selWords(), line);
                setBuild({});
                setBuildWords([]);
              }}
              onClearBuilt={() => {
                setBuild({});
                setBuildWords([]);
              }}
              onDone={() => void finish()}
            />
          </>
        ) : null}

        {busy && step === 'text' ? (
          <View style={[styles.busy, { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }]}>
            <ActivityIndicator size="large" color="#FFFFFF" />
          </View>
        ) : null}

        {fixing ? (
          // Correct a misread word; the photo stays as taken
          <View style={[styles.busy, { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)' }]}>
            <View style={[styles.fixBox, { alignSelf: 'stretch' }]}>
              <Text style={styles.barTitle}>{ai(lang, 'sc_fixWord')}</Text>
              <TextInput
                value={fixing.text}
                onChangeText={(v) => setFixing({ ...fixing, text: v.slice(0, 80) })}
                style={styles.fixInput}
                autoFocus
                testID="scan-fix-input"
              />
              <View style={styles.barRow}>
                <TouchableOpacity onPress={() => setFixing(null)} style={[styles.action, styles.actionDanger]} accessibilityRole="button">
                  <Text style={styles.actionDangerTxt}>{ai(lang, 'sc_back')}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    const v = fixing.text.trim();
                    setFixes((f) => ({ ...f, [fixing.id]: v || (allWords.find((w) => w.id === fixing.id)?.text ?? '') }));
                    setFixing(null);
                  }}
                  style={[styles.action, styles.actionPrimary]}
                  accessibilityRole="button"
                  testID="scan-fix-save"
                >
                  <Text style={styles.actionPrimaryTxt}>{ai(lang, 'sc_fixSave')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
