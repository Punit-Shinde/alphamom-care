import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../../../api/client';
import {
  Card,
  EmptyState,
  ILLUSTRATIONS,
  InfoNotice,
  PrimaryButton,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { PALETTE } from '../../../theme';
import { styles } from '../styles';

export function FamilySubPage({
  lang,
  familyData,
  inviteResult,
  onBack,
  onInvite,
  onRevoke,
  loadAll,
}: {
  lang: Language;
  familyData: any;
  inviteResult: string | null;
  onBack: () => void;
  onInvite: () => void;
  onRevoke: (caregiver: any) => void;
  loadAll: () => Promise<void>;
}) {
  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'bcMedicines'), onPress: onBack },
          { label: t(lang, 'bcFamily') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'inviteFamilyMember')}`,
          onPress: onInvite,
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        <InfoNotice text={`${t(lang, 'familyShortSub')}. ${t(lang, 'familyInviteSub')}`} tone="info" />
        {inviteResult ? <InfoNotice text={inviteResult} tone="success" /> : null}
        {(familyData.caregivers || []).length === 0 ? (
          <Card style={{ marginBottom: 10 }}>
            <EmptyState imageSource={ILLUSTRATIONS.familyCare} title={t(lang, 'noItemsYet')} compact />
          </Card>
        ) : (
          familyData.caregivers.map((cg: any) => (
            <View key={cg.id} style={[styles.subPageItemCard, styles.familyMemberCard]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.bold}>
                  {cg.familyName} ({cg.relationship})
                </Text>
                <Text style={styles.meta}>
                  {cg.familyMobileMasked} • {t(lang, 'status')}: {translateStatusLabel(lang, cg.status)}
                </Text>
              </View>
              <TouchableOpacity
                activeOpacity={0.78}
                onPress={() => onRevoke(cg)}
                accessibilityRole="button"
                style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
              >
                <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'revokeAccess')}</Text>
              </TouchableOpacity>
            </View>
          ))
        )}

        {(familyData.monitoringPatients || []).length > 0 ? (
          <>
            {familyData.monitoringPatients.map((mp: any) => (
              <View key={mp.id} style={styles.subPageItemCard}>
                <Text style={styles.bold}>
                  {mp.patientName} ({mp.relationship})
                </Text>
                <Text style={styles.meta}>
                  {t(lang, 'status')}: {translateStatusLabel(lang, mp.status)}
                </Text>
                {mp.status === 'pending' ? (
                  <PrimaryButton
                    label={t(lang, 'acceptInvitation')}
                    onPress={async () => {
                      await apiRequest(`/family/${mp.id}/accept`, { method: 'POST', body: {} });
                      loadAll();
                    }}
                    style={{ marginTop: 8, paddingVertical: 8 }}
                  />
                ) : null}
              </View>
            ))}
            {(familyData.alerts || []).map((al: any, idx: number) => (
              <InfoNotice key={al.id || idx} text={al.message} tone="warning" />
            ))}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}
