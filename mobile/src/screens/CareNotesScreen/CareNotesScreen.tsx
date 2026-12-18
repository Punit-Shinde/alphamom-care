import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isVoiceInputSupported, startVoiceDictation } from '../../ai/native/CareAssistNative';
import { apiRequest } from '../../api/client';
import {
  Card,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  InfoNotice,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SubPageHeader,
} from '../../components/CommonUI';
import { DatePickerField } from '../../components/DateTimePickers';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { getTodayIstDate } from '@shared/dateUtils';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';

type NoteCategory = 'all' | 'period' | 'mood' | 'doctor_visit' | 'general';

const MOOD_KEYS = ['calm', 'happy', 'tired', 'anxious', 'irritable', 'emotional'] as const;

export function CareNotesScreen({
  lang,
  parentBreadcrumb,
  onBack,
}: {
  lang: Language;
  parentBreadcrumb?: string;
  onBack: () => void;
}) {
  const { formatDate } = useDateTimePrefs();
  const [notes, setNotes] = useState<any[]>([]);
  const [filterCat, setFilterCat] = useState<NoteCategory>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<any | null>(null);
  const [category, setCategory] = useState<Exclude<NoteCategory, 'all'>>('period');
  const [noteDate, setNoteDate] = useState(getTodayIstDate());
  const [moodTag, setMoodTag] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [err, setErr] = useState('');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const stopVoiceRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopVoiceRef.current?.(), []);

  const toggleVoiceNote = () => {
    if (listening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setListening(false);
      return;
    }
    if (!isVoiceInputSupported()) {
      Alert.alert(t(lang, 'voiceInputBtn'), t(lang, 'voiceUnsupported'));
      return;
    }
    setListening(true);
    // Each partial result repeats the whole phrase so far: replace it after the text typed before, never append
    const before = content.trim();
    stopVoiceRef.current = startVoiceDictation(lang, {
      onTranscript: (txt, isFinal) => {
        setContent(before ? `${before} ${txt}` : txt);
        if (isFinal) setListening(false);
      },
      onEnd: () => {
        setListening(false);
        stopVoiceRef.current = null;
      },
      onError: (msg) => {
        setListening(false);
        stopVoiceRef.current = null;
        Alert.alert(t(lang, 'voiceInputBtn'), msg);
      },
    });
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);

  const loadNotes = useCallback(async () => {
    try {
      const res = await apiRequest<{ notes: any[] }>('/notes');
      setNotes(res.notes || []);
    } catch {
      // handled cleanly
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ notes: any[] }>('/notes')
      .then((res) => {
        if (active) setNotes(res.notes || []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const openAdd = (defaultCat: Exclude<NoteCategory, 'all'> = filterCat === 'all' ? 'period' : filterCat) => {
    setEditingNote(null);
    setCategory(defaultCat);
    setNoteDate(getTodayIstDate());
    setMoodTag('');
    setTitle('');
    setContent('');
    setErr('');
    setModalOpen(true);
  };

  const openEdit = (n: any) => {
    setEditingNote(n);
    setCategory((n.category as Exclude<NoteCategory, 'all'>) || 'general');
    setNoteDate(n.date || getTodayIstDate());
    setMoodTag(n.moodTag || '');
    setTitle(n.title || '');
    setContent(n.content || '');
    setErr('');
    setModalOpen(true);
  };

  const saveNote = async () => {
    if (!content.trim()) {
      setErr('Please enter note details.');
      return;
    }
    setErr('');
    try {
      const body = {
        category,
        date: noteDate || getTodayIstDate(),
        moodTag,
        title: title.trim(),
        content: content.trim(),
      };
      if (editingNote?.id) {
        await apiRequest(`/notes/${editingNote.id}`, { method: 'PUT', body });
      } else {
        await apiRequest('/notes', { method: 'POST', body });
      }
      setModalOpen(false);
      await loadNotes();
    } catch (e: any) {
      setErr(e?.message || 'Failed to save note');
    }
  };

  const visibleNotes = filterCat === 'all' ? notes : notes.filter((n) => n.category === filterCat);

  const catLabel = (c: string) => {
    if (c === 'period') return t(lang, 'noteCatPeriod');
    if (c === 'mood') return t(lang, 'noteCatMood');
    if (c === 'doctor_visit') return t(lang, 'noteCatDoctor');
    return t(lang, 'noteCatGeneral');
  };

  const catTone = (c: string) =>
    c === 'period' ? 'pink' : c === 'mood' ? 'warning' : c === 'doctor_visit' ? 'teal' : 'slate';

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb || t(lang, 'tab_home'), onPress: onBack },
          { label: t(lang, 'careNotesTitle') },
        ]}
        subtitle={t(lang, 'careNotesSub')}
        fullWidthAction={{
          label: `+ ${t(lang, 'addNoteBtn')}`,
          onPress: () => openAdd(),
        }}
      />

      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          {(
            [
              { key: 'all', label: t(lang, 'noteCatAll') },
              { key: 'period', label: t(lang, 'noteCatPeriod') },
              { key: 'mood', label: t(lang, 'noteCatMood') },
              { key: 'doctor_visit', label: t(lang, 'noteCatDoctor') },
              { key: 'general', label: t(lang, 'noteCatGeneral') },
            ] as const
          ).map((tab) => {
            const active = filterCat === tab.key;
            return (
              <TouchableOpacity
                key={tab.key}
                activeOpacity={0.78}
                onPress={() => setFilterCat(tab.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{tab.label}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {visibleNotes.length === 0 ? (
          <Card>
            <EmptyState icon="document-text-outline" title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          visibleNotes.map((n) => (
            <View key={n.id} style={styles.noteCard}>
              <View style={styles.rowBetween}>
                <PillBadge label={catLabel(n.category)} tone={catTone(n.category) as any} />
                <Text style={styles.dateTxt}>{formatDate(n.date)}</Text>
              </View>
              {n.title ? <Text style={styles.noteTitle}>{n.title}</Text> : null}
              {n.moodTag ? (
                <Text style={styles.moodTxt}>
                  {t(lang, (`mood_${n.moodTag}`) as any) || n.moodTag}
                </Text>
              ) : null}
              <Text style={styles.noteContent}>{n.content}</Text>
              <View style={styles.actRow}>
                <TouchableOpacity onPress={() => openEdit(n)} style={[styles.actBtn, { backgroundColor: COLORS.softAqua }]}>
                  <Text style={[styles.actTxt, { color: COLORS.deepTeal }]}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setDeleteId(n.id)} style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}>
                  <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView>

      <FormModal
        visible={modalOpen}
        onRequestClose={() => setModalOpen(false)}
        header={
          <DialogHeader
            title={editingNote ? t(lang, 'edit') : t(lang, 'addNoteBtn')}
            subtitle={t(lang, 'careNotesSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveNote} style={{ flex: 1 }} />
          </View>
        }
      >
        {err ? <InfoNotice text={err} tone="error" /> : null}
        <View style={styles.chipRow}>
          {(
            [
              { key: 'period', label: t(lang, 'noteCatPeriod') },
              { key: 'mood', label: t(lang, 'noteCatMood') },
              { key: 'doctor_visit', label: t(lang, 'noteCatDoctor') },
              { key: 'general', label: t(lang, 'noteCatGeneral') },
            ] as const
          ).map((opt) => {
            const active = category === opt.key;
            return (
              <TouchableOpacity
                key={opt.key}
                activeOpacity={0.78}
                onPress={() => setCategory(opt.key)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <DatePickerField label={t(lang, 'date')} value={noteDate} onChange={setNoteDate} />
        {category === 'mood' || category === 'period' ? (
          <>
            <Text style={styles.fieldLabel}>{t(lang, 'moodTagLabel')}</Text>
            <View style={styles.chipRow}>
              {MOOD_KEYS.map((mk) => {
                const active = moodTag === mk;
                return (
                  <TouchableOpacity
                    key={mk}
                    activeOpacity={0.78}
                    onPress={() => setMoodTag(active ? '' : mk)}
                    style={[styles.chip, active && styles.chipActive]}
                  >
                    <Text style={[styles.chipTxt, active && styles.chipTxtActive]}>{t(lang, `mood_${mk}` as any)}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        ) : null}
        <LabeledInput label={t(lang, 'noteTitleLabel')} value={title} onChangeText={setTitle} />
        <LabeledInput label={`${t(lang, 'noteContentLabel')} *`} value={content} onChangeText={setContent} multiline />
        <TouchableOpacity
          onPress={toggleVoiceNote}
          accessibilityRole="button"
          style={[styles.chip, listening && styles.chipActive, { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }]}
        >
          <Ionicons name={listening ? 'mic' : 'mic-outline'} size={15} color={listening ? '#FFFFFF' : COLORS.deepTeal} />
          <Text style={[styles.chipTxt, listening && styles.chipTxtActive]}>
            {listening ? t(lang, 'voiceListening') : t(lang, 'voiceInputBtn')}
          </Text>
        </TouchableOpacity>
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'delete')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteId(null)}
        onConfirm={async () => {
          if (!deleteId) return;
          await apiRequest(`/notes/${deleteId}`, { method: 'DELETE' });
          setDeleteId(null);
          await loadNotes();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  filterBar: { paddingVertical: 8, backgroundColor: COLORS.appBg },
  filterScroll: { paddingHorizontal: 16, gap: 8 },
  scrollBody: { paddingHorizontal: 16, paddingBottom: NAV_CLEARANCE },
  noteCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
    padding: 14,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  dateTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.inkMuted },
  noteTitle: { fontFamily: FONT_FAMILY.bold, fontSize: 14.5, color: COLORS.ink, marginTop: 6 },
  moodTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.deepTeal, marginTop: 4 },
  noteContent: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[800], marginTop: 6, lineHeight: 19 },
  actRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  actBtn: { flex: 1, paddingVertical: 8, borderRadius: RADII.sm, alignItems: 'center' },
  actTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
  },
  chipActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  chipTxt: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12.5, color: PALETTE.grey[700] },
  chipTxtActive: { color: '#FFFFFF', fontFamily: FONT_FAMILY.bold },
  fieldLabel: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.ink, marginBottom: 6 },
});
