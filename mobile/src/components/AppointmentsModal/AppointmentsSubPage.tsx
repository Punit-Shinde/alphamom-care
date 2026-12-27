import { RequestState } from '../RequestState';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { getTodayIstDate } from '@shared/dateUtils';
import { useFields } from '../../stores/useFields';
import { t, translateAppointmentType, translateStatusLabel } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, NAV_CLEARANCE, PALETTE, RADII } from '../../theme';
import { Card, EmptyState, ILLUSTRATIONS, PillBadge, SubPageHeader, FadeInView } from '../CommonUI';
import { upcomingAppointmentsFirst } from '../../utils/listOrder';
import type { AppointmentsController } from './hooks/useAppointmentsManager';
import { REMINDER_OPTIONS, type AppointmentItem } from './utils';

const DEFAULT_REMINDERS = REMINDER_OPTIONS.map((o) => o.offset as number);
const reminderKey = (offsets: number[]) => [...offsets].sort((a, b) => b - a).join(',');

/** Her usual reminder set: the one most of the upcoming visits use (two or more), else the form's default. */
function usualReminderKey(items: AppointmentItem[]): string {
  const counts = new Map<string, number>();
  for (const a of items) counts.set(reminderKey(a.reminderOffsets), (counts.get(reminderKey(a.reminderOffsets)) ?? 0) + 1);
  let best = reminderKey(DEFAULT_REMINDERS);
  let bestN = 1;
  for (const [k, n] of counts) {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  }
  return best;
}

export function AppointmentsSubPage({
  ctrl,
  parentBreadcrumb,
  onBack,
}: {
  ctrl: AppointmentsController;
  parentBreadcrumb: string;
  onBack: () => void;
}) {
  const { lang, appointments, formatDate, formatTime, openNew, openEdit, deleteAppointment } = ctrl;
  // Upcoming soonest first, then past (and cancelled) newest first, folded away unless asked for
  const today = getTodayIstDate();
  const isUpcoming = (a: AppointmentItem) => a.appointmentDate >= today && (a.status ?? 'scheduled') === 'scheduled';
  const ordered = upcomingAppointmentsFirst(appointments);
  const upcoming = ordered.filter(isUpcoming);
  const past = ordered.filter((a) => !isUpcoming(a));
  const [{ showPast }, { showPast: setShowPast }] = useFields(() => ({ showPast: false }));
  // With nothing upcoming, the past visits are the list: show them open
  const pastOpen = showPast || upcoming.length === 0;
  // The reminder line is said once above the list; a card repeats it only when its set differs
  const usualKey = usualReminderKey(upcoming);
  const remindersText = (offsets: number[]) =>
    `${t(lang, 'reminderTiming')}: ${
      offsets.length === 0 ? t(lang, 'apptNoReminder') : [...offsets].sort((a, b) => b - a).map((o) => t(lang, `rem_${o}` as any)).join(', ')
    }`;
  const usualShown = upcoming.some((a) => reminderKey(a.reminderOffsets) === usualKey);

  const card = (a: AppointmentItem, isPast: boolean) => (
    <View key={a.id} style={[styles.apptCard, isPast && styles.apptCardPast]}>
      <View style={styles.rowBetween}>
        <PillBadge label={translateAppointmentType(lang, a.appointmentType)} tone={isPast ? 'muted' : 'pink'} />
        <Text style={[styles.dateText, isPast && { color: PALETTE.grey[700] }]}>
          {formatDate(a.appointmentDate)} • {formatTime(a.appointmentTime)}
        </Text>
      </View>
      <Text style={styles.docText}>Dr. {a.doctorName}</Text>
      {a.childName ? <Text style={styles.childText}>{t(lang, 'apptForChild').replace('{name}', a.childName)}</Text> : null}
      {a.clinicOrHospital ? <Text style={styles.metaText}>{a.clinicOrHospital}</Text> : null}
      {a.purpose ? (
        <Text style={styles.metaText}>
          {t(lang, 'purposeLabel')}: {a.purpose}
        </Text>
      ) : null}
      {a.status === 'cancelled' ? <Text style={styles.metaText}>{translateStatusLabel(lang, a.status)}</Text> : null}
      {/* Reminders only matter before the visit, and only when this one differs from her usual set */}
      {!isPast && reminderKey(a.reminderOffsets) !== usualKey ? <Text style={styles.remText}>{remindersText(a.reminderOffsets)}</Text> : null}
      <View style={styles.actionRow}>
        {/* A past or cancelled visit is a record: it can be deleted, not rescheduled */}
        {!isPast ? (
          <TouchableOpacity onPress={() => openEdit(a)} accessibilityRole="button" style={[styles.smallBtn, styles.editOutlineBtn]}>
            <Text style={styles.smallBtnText}>{t(lang, 'edit')}</Text>
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity onPress={() => deleteAppointment(a.id)} accessibilityRole="button" style={[styles.smallBtn, styles.delBtn]}>
          <Text style={[styles.smallBtnText, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
  return (
    <View style={styles.subPageShell}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: parentBreadcrumb, onPress: onBack },
          { label: t(lang, 'appointmentsTitle') },
        ]}
        subtitle={t(lang, 'appointmentsSub')}
        fullWidthAction={{ label: `+ ${t(lang, 'addAppointment')}`, onPress: openNew }}
      />
      <RequestState status={ctrl.status} retry={ctrl.load} />
      {ctrl.ready && <FadeInView style={{ flex: 1 }}><ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.subPageScrollBody}
        showsVerticalScrollIndicator={false}
      >
        {appointments.length === 0 ? (
          <Card style={{ marginBottom: 0 }}>
            <EmptyState imageSource={ILLUSTRATIONS.doctorAvatar} title={t(lang, 'appointmentsTitle')} description={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          <>
            {upcoming.length > 0 ? (
              <View style={styles.sectionHdrBlock}>
                <Text style={styles.sectionHdr}>
                  {t(lang, 'apptUpcomingHdr')} ({upcoming.length})
                </Text>
                {usualShown ? (
                  <Text style={styles.usualRemText}>
                    {remindersText(usualKey ? usualKey.split(',').map(Number) : [])}
                  </Text>
                ) : null}
              </View>
            ) : null}
            {upcoming.map((a) => card(a, false))}
            {past.length > 0 ? (
              <TouchableOpacity
                onPress={() => setShowPast(!pastOpen)}
                accessibilityRole="button"
                accessibilityState={{ expanded: pastOpen }}
                style={styles.pastToggle}
                testID="appointments-past-toggle"
              >
                <Text style={styles.sectionHdr}>{t(lang, 'apptPastHdr')} ({past.length})</Text>
                <Text style={styles.pastToggleTxt}>
                  {pastOpen ? t(lang, 'apptHidePast') : t(lang, 'apptShowPast').replace('{n}', String(past.length))}
                </Text>
              </TouchableOpacity>
            ) : null}
            {pastOpen ? past.map((a) => card(a, true)) : null}
          </>
        )}
      </ScrollView></FadeInView>}
    </View>
  );
}

const styles = StyleSheet.create({
  subPageShell: { flex: 1, backgroundColor: COLORS.appBg },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  sectionHdr: { fontFamily: FONT_FAMILY.extraBold, fontSize: 13, color: COLORS.ink, marginTop: 4, marginBottom: 8 },
  sectionHdrBlock: { width: '100%', maxWidth: 520, alignSelf: 'center', marginBottom: 8 },
  usualRemText: { fontFamily: FONT_FAMILY.regular, fontSize: 12, color: COLORS.inkMuted, marginTop: -4 },
  pastToggle: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    minHeight: 44,
    marginTop: 8,
  },
  pastToggleTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.deepTeal, marginBottom: 8 },
  apptCardPast: { backgroundColor: PALETTE.grey[100] },
  apptCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 },
  dateText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  docText: { fontFamily: FONT_FAMILY.bold, fontSize: 15, color: COLORS.ink },
  childText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 13, color: COLORS.pinkDeep, marginTop: 2 },
  metaText: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: COLORS.inkMuted, marginTop: 2 },
  remText: { fontFamily: FONT_FAMILY.regular, fontSize: 11.5, color: COLORS.inkMuted, marginTop: 6 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 44,
    minWidth: 72,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editOutlineBtn: { backgroundColor: COLORS.softAqua },
  delBtn: { backgroundColor: PALETTE.error.lighter },
  smallBtnText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
});
