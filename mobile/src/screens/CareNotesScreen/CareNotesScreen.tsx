import { useFields, field } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import { useList, notesList } from '../../stores/lists';
import React, { useEffect } from 'react';
import { ViewPhotoLink } from '../../components/ai/ScanStudio/ViewPhotoLink';
import { BackHandler, Image, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../../api/client';
import {
  Card,
  ConfirmDialog,
  EmptyState,
  ILLUSTRATIONS,
  PillBadge,
  SubPageHeader,
  FadeInView,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { useDateTimePrefs } from '../../preferences/dateTimePrefs';
import { getTodayIstDate } from '@shared/dateUtils';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';
import { NoteFormModal, type NoteCategory as FormCategory } from './components/NoteFormModal';

type NoteCategory = 'all' | FormCategory;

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
  const { rows: notes, ready, status, reload: loadNotes } = useList(notesList);
  const [{
    filterCat,
    modalOpen,
    editingNote,
    category,
    noteDate,
    moodTag,
    title,
    content,
    err,
    contentErr,
    deleteId,
  }, {
    filterCat: setFilterCat,
    modalOpen: setModalOpen,
    editingNote: setEditingNote,
    category: setCategory,
    noteDate: setNoteDate,
    moodTag: setMoodTag,
    title: setTitle,
    content: setContent,
    err: setErr,
    contentErr: setContentErr,
    deleteId: setDeleteId,
  }] = useFields(() => ({
    filterCat: field<NoteCategory>('all'),
    modalOpen: false,
    editingNote: field<any | null>(null),
    category: field<Exclude<NoteCategory, 'all'>>('period'),
    noteDate: getTodayIstDate(),
    moodTag: '',
    title: '',
    content: '',
    err: '',
    contentErr: '',
    deleteId: field<string | null>(null),
  }));
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      return true;
    });
    return () => sub.remove();
  }, [onBack]);


  const openAdd = (defaultCat: Exclude<NoteCategory, 'all'> = filterCat === 'all' ? 'period' : filterCat) => {
    setEditingNote(null);
    setCategory(defaultCat);
    setNoteDate(getTodayIstDate());
    setMoodTag('');
    setTitle('');
    setContent('');
    setErr('');
    setContentErr('');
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
    setContentErr('');
    setModalOpen(true);
  };

  const saveNote = async () => {
    // Shown under the note box, next to what needs fixing
    if (!content.trim()) {
      setContentErr(t(lang, 'errNoteDetails'));
      return;
    }
    setContentErr('');
    setErr('');
    try {
      const body = {
        category,
        date: noteDate || getTodayIstDate(),
        // Only mood and period notes carry a mood (the chips are hidden for the others)
        moodTag: category === 'mood' || category === 'period' ? moodTag : '',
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
      setErr(e?.message || t(lang, 'errSaveNote'));
    }
  };

  const noteForm = {
    category,
    setCategory,
    noteDate,
    setNoteDate,
    moodTag,
    setMoodTag,
    title,
    setTitle,
    content,
    setContent: (v: string) => {
      setContent(v);
      if (v.trim()) setContentErr('');
    },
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
        left={<Image source={ILLUSTRATIONS.careNotes} style={styles.headerIllus} resizeMode="cover" />}
        title={t(lang, 'careNotesTitle')}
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

      <RequestState status={status} retry={loadNotes} />
      {ready && <FadeInView style={{ flex: 1 }}><ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollBody} showsVerticalScrollIndicator={false}>
        {visibleNotes.length === 0 ? (
          <Card>
            <EmptyState imageSource={ILLUSTRATIONS.careNotes} title={t(lang, 'noItemsYet')} compact />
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
              <ViewPhotoLink photo={n.photoUri} lang={lang} />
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
      </ScrollView></FadeInView>}

      <NoteFormModal
        lang={lang}
        visible={modalOpen}
        editing={Boolean(editingNote)}
        f={noteForm}
        err={err}
        contentErr={contentErr}
        onClose={() => setModalOpen(false)}
        onSave={saveNote}
      />

      <ConfirmDialog
        visible={Boolean(deleteId)}
        title={t(lang, 'confirmDelete')}
        message={(() => {
          // Name the note: its title, else the start of its text
          const n = notes.find((x) => x.id === deleteId);
          const label = String(n?.title || n?.content || '').trim();
          const short = label.length > 60 ? `${label.slice(0, 60)}…` : label;
          return short ? `${t(lang, 'confirmDeleteNote')}\n"${short}"` : t(lang, 'confirmDeleteNote');
        })()}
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
  headerIllus: { width: 44, height: 44, borderRadius: 13 },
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
});
