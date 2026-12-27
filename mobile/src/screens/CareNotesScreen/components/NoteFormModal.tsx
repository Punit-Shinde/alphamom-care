import React from 'react';
import { Text, View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, LabeledInput, PrimaryButton } from '../../../components/CommonUI';
import { FormCard, IconChip, QuickDateField, formStyles as fs } from '../../../components/FormKit';
import { t, type Language } from '../../../i18n/translations';
import type { AppIconName } from '../../../utils/appIcons';

export type NoteCategory = 'period' | 'mood' | 'doctor_visit' | 'general';

export const NOTE_CATEGORIES: { key: NoteCategory; labelKey: 'noteCatPeriod' | 'noteCatMood' | 'noteCatDoctor' | 'noteCatGeneral'; icon: AppIconName }[] = [
  { key: 'period', labelKey: 'noteCatPeriod', icon: 'period' },
  { key: 'mood', labelKey: 'noteCatMood', icon: 'daily_log' },
  { key: 'doctor_visit', labelKey: 'noteCatDoctor', icon: 'doctor' },
  { key: 'general', labelKey: 'noteCatGeneral', icon: 'note' },
];

const MOOD_KEYS = ['calm', 'happy', 'tired', 'anxious', 'irritable', 'emotional'] as const;

/** Common titles for each kind of note, one tap to use (she can still type her own). */
const TITLE_IDEAS: Record<NoteCategory, string[]> = {
  period: ['fmNoteSugPeriodStart', 'fmNoteSugPain'],
  mood: ['fmNoteSugMood', 'fmNoteSugSleep'],
  doctor_visit: ['fmNoteSugAskDoctor', 'fmNoteSugDoctorSaid'],
  general: ['fmNoteSugReminder', 'fmNoteSugFood'],
};

export type NoteForm = {
  category: NoteCategory;
  setCategory: (c: NoteCategory) => void;
  noteDate: string;
  setNoteDate: (d: string) => void;
  moodTag: string;
  setMoodTag: (m: string) => void;
  title: string;
  setTitle: (s: string) => void;
  content: string;
  setContent: (s: string) => void;
};

/**
 * Add / Edit a care note: what it is about, which day (Today / Yesterday / pick), then the note
 * itself with one-tap title ideas. Only the note text is required.
 */
export function NoteFormModal({
  lang,
  visible,
  editing,
  f,
  err,
  contentErr,
  onClose,
  onSave,
}: {
  lang: Language;
  visible: boolean;
  editing: boolean;
  f: NoteForm;
  /** A save that failed on the server */
  err: string;
  /** The note text is missing */
  contentErr: string;
  onClose: () => void;
  onSave: () => void;
}) {
  const ideas = TITLE_IDEAS[f.category].map((k) => t(lang, k as any) as string);
  return (
    <FormModal
      visible={visible}
      onRequestClose={onClose}
      header={<DialogHeader title={editing ? t(lang, 'edit') : t(lang, 'addNoteBtn')} subtitle={t(lang, 'careNotesSub')} />}
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={onClose} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={onSave} style={{ flex: 1 }} />
        </View>
      }
    >
      {err ? <InfoNotice text={err} tone="error" /> : null}

      <FormCard step={1} title={t(lang, 'fmNoteAboutQ')} subtitle={t(lang, 'fmNoteAboutQHintLine')}>
        <View style={fs.wrap}>
          {NOTE_CATEGORIES.map((c) => (
            <IconChip
              key={c.key}
              testID={`note-cat-${c.key}`}
              icon={c.icon}
              label={t(lang, c.labelKey)}
              on={f.category === c.key}
              onPress={() => f.setCategory(c.key)}
            />
          ))}
        </View>
        {f.category === 'mood' || f.category === 'period' ? (
          <>
            <Text style={fs.label}>{t(lang, 'moodTagLabel')}</Text>
            <View style={fs.wrap}>
              {MOOD_KEYS.map((mk) => (
                <IconChip
                  key={mk}
                  testID={`note-mood-${mk}`}
                  icon={`mood_${mk}`}
                  label={t(lang, `mood_${mk}` as any)}
                  on={f.moodTag === mk}
                  // Tapping the chosen mood again clears it (it is optional)
                  onPress={() => f.setMoodTag(f.moodTag === mk ? '' : mk)}
                />
              ))}
            </View>
          </>
        ) : null}
      </FormCard>

      <FormCard step={2} title={t(lang, 'fmNoteWhenQ')} subtitle={t(lang, 'fmNoteWhenQHintLine')}>
        <QuickDateField lang={lang} testID="note-date" label={t(lang, 'date')} value={f.noteDate} onChange={f.setNoteDate} />
      </FormCard>

      <FormCard step={3} title={t(lang, 'fmNoteWriteQ')} subtitle={t(lang, 'fmNoteWriteQHintLine')}>
        <Text style={fs.label}>{t(lang, 'fmNoteTitleIdeas')}</Text>
        <View style={fs.wrap}>
          {ideas.map((idea, i) => (
            <IconChip
              key={idea}
              testID={`note-title-idea-${i}`}
              icon="note"
              label={idea}
              on={f.title === idea}
              onPress={() => f.setTitle(f.title === idea ? '' : idea)}
            />
          ))}
        </View>
        <LabeledInput label={t(lang, 'noteTitleLabel')} value={f.title} onChangeText={f.setTitle} voice />
        <LabeledInput
          label={`${t(lang, 'noteContentLabel')} *`}
          value={f.content}
          onChangeText={f.setContent}
          error={contentErr || undefined}
          multiline
        />
      </FormCard>
    </FormModal>
  );
}
