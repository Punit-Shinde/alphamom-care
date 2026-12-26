import { RequestState } from '../RequestState';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { t, translateAppointmentType } from '../../i18n/translations';
import { COLORS, FONT_FAMILY, PALETTE, RADII } from '../../theme';
import { Card, EmptyState, ILLUSTRATIONS, PillBadge, SubPageHeader, FadeInView } from '../CommonUI';
import { upcomingAppointmentsFirst } from '../../utils/listOrder';
import type { AppointmentsController } from './hooks/useAppointmentsManager';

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
            <EmptyState imageSource={ILLUSTRATIONS.doctorAvatar} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          upcomingAppointmentsFirst(appointments).map((a) => (
            <View key={a.id} style={styles.apptCard}>
              <View style={styles.rowBetween}>
                <PillBadge label={translateAppointmentType(lang, a.appointmentType)} tone="pink" />
                <Text style={styles.dateText}>
                  {formatDate(a.appointmentDate)} • {formatTime(a.appointmentTime)}
                </Text>
              </View>
              <Text style={styles.docText}>Dr. {a.doctorName}</Text>
              {a.childName ? (
                <Text style={styles.childText}>{t(lang, 'apptForChild').replace('{name}', a.childName)}</Text>
              ) : null}
              {a.clinicOrHospital ? <Text style={styles.metaText}>{a.clinicOrHospital}</Text> : null}
              {a.purpose ? <Text style={styles.metaText}>{t(lang, 'purposeLabel')}: {a.purpose}</Text> : null}
              <Text style={styles.remText}>
                {t(lang, 'reminderTiming')}:{' '}
                {a.reminderOffsets.length === 0
                  ? t(lang, 'apptNoReminder')
                  : a.reminderOffsets.map((o) => (o === 0 ? t(lang, 'rem_0') : t(lang, (`rem_${o}`) as any))).join(', ')}
              </Text>
              <View style={styles.actionRow}>
                <TouchableOpacity onPress={() => openEdit(a)} style={[styles.smallBtn, styles.editOutlineBtn]}>
                  <Text style={styles.smallBtnText}>{t(lang, 'edit')}</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => deleteAppointment(a.id)} style={[styles.smallBtn, styles.delBtn]}>
                  <Text style={[styles.smallBtnText, { color: PALETTE.error.darker }]}>{t(lang, 'delete')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </ScrollView></FadeInView>}
    </View>
  );
}

const styles = StyleSheet.create({
  subPageShell: { flex: 1, backgroundColor: COLORS.appBg },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 28 },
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
  remText: { fontFamily: FONT_FAMILY.semiBold, fontSize: 12, color: COLORS.deepTeal, marginTop: 6 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 10 },
  smallBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editOutlineBtn: { backgroundColor: COLORS.softAqua },
  delBtn: { backgroundColor: PALETTE.error.lighter },
  smallBtnText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
});
