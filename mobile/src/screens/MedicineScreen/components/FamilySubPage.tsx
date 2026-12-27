import { useFields } from '../../../stores/useFields';
import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { apiRequest } from '../../../api/client';
import {
  Card,
  DialogHeader,
  EmptyState,
  FormModal,
  ILLUSTRATIONS,
  InfoNotice,
  LabeledInput,
  PrimaryButton,
  SectionTitle,
  SubPageHeader,
} from '../../../components/CommonUI';
import { t, translateStatusLabel, type Language } from '../../../i18n/translations';
import { HEADER_DIVIDER, PALETTE, RECORD_DIVIDER } from '../../../theme';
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
  const [{ profileModalOpen, profName, profRel, profMobile, profErr }, {
    profileModalOpen: setProfileModalOpen,
    profName: setProfName,
    profRel: setProfRel,
    profMobile: setProfMobile,
    profErr: setProfErr,
  }] = useFields(() => ({ profileModalOpen: false, profName: '', profRel: '', profMobile: '', profErr: '' }));

  const careProfiles: any[] = familyData?.careProfiles || [];

  const saveCareProfile = async () => {
    if (!profName.trim()) {
      setProfErr(t(lang, 'errNameRequired'));
      return;
    }
    setProfErr('');
    try {
      await apiRequest('/family/profiles', {
        method: 'POST',
        body: { name: profName.trim(), relationship: profRel.trim(), mobile: profMobile.trim() },
      });
      setProfName('');
      setProfRel('');
      setProfMobile('');
      setProfileModalOpen(false);
      await loadAll();
    } catch (e: any) {
      setProfErr(e?.message || t(lang, 'errAddFamily'));
    }
  };

  return (
    <View style={styles.container}>
      <SubPageHeader
        onBack={onBack}
        breadcrumbs={[
          { label: t(lang, 'tab_medicines'), onPress: onBack },
          { label: t(lang, 'authorizedFamilyTitle') },
        ]}
        fullWidthAction={{
          label: `+ ${t(lang, 'addCareProfileBtn')}`,
          onPress: () => setProfileModalOpen(true),
        }}
      />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
        <InfoNotice text={`${t(lang, 'familyShortSub')}. ${t(lang, 'familyInviteSub')}`} tone="info" />
        {inviteResult ? <InfoNotice text={inviteResult} tone="success" /> : null}

        {/* Local Family Care Profiles (used for "Who is this medicine for?") */}
        <Card style={{ marginBottom: 12 }}>
          <SectionTitle title={t(lang, 'familyCareProfilesTitle')} subtitle={t(lang, 'familyProfilesSub')} />
          {careProfiles.length === 0 ? (
            <EmptyState imageSource={ILLUSTRATIONS.familyCare} title={t(lang, 'noItemsYet')} compact />
          ) : (
            careProfiles.map((cp: any) => (
              <View key={cp.id} style={[styles.subPageItemCard, styles.familyMemberCard, { marginBottom: 8 }]}>
                <View style={[HEADER_DIVIDER, { flex: 1 }]}>
                  <Text style={styles.bold}>
                    {cp.name}{cp.relationship ? ` (${cp.relationship})` : ''}
                  </Text>
                  {cp.mobileMasked ? <Text style={styles.meta}>{cp.mobileMasked}</Text> : null}
                </View>
                <TouchableOpacity
                  activeOpacity={0.78}
                  onPress={async () => {
                    await apiRequest(`/family/profiles/${cp.id}`, { method: 'DELETE' });
                    await loadAll();
                  }}
                  accessibilityRole="button"
                  style={[styles.actBtn, { backgroundColor: PALETTE.error.lighter }]}
                >
                  <Text style={[styles.actTxt, { color: PALETTE.error.darker }]}>{t(lang, 'removeLabel')}</Text>
                </TouchableOpacity>
              </View>
            ))
          )}
        </Card>

        {/* Authorized Caregivers (Alert Sharing) */}
        <Card style={{ marginBottom: 12 }}>
          <SectionTitle
            title={t(lang, 'authorizedFamilyTitle')} subtitle={t(lang, 'familyShortSub')}
            right={
              <PrimaryButton
                label={`+ ${t(lang, 'inviteBtn')}`}
                tone="outline"
                onPress={onInvite}
                style={{ paddingHorizontal: 12, paddingVertical: 6 }}
              />
            }
          />
          {(familyData.caregivers || []).length === 0 ? (
            <EmptyState imageSource={ILLUSTRATIONS.familyCare} title={t(lang, 'noItemsYet')} compact />
          ) : (
            familyData.caregivers.map((cg: any) => (
              <View key={cg.id} style={[styles.subPageItemCard, styles.familyMemberCard]}>
                <View style={[HEADER_DIVIDER, { flex: 1 }]}>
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
        </Card>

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
                <View style={RECORD_DIVIDER} />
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

      <FormModal
        visible={profileModalOpen}
        onRequestClose={() => setProfileModalOpen(false)}
        header={<DialogHeader title={t(lang, 'addCareProfileBtn')} subtitle={t(lang, 'familyCareProfilesTitle')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setProfileModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveCareProfile} style={{ flex: 1 }} />
          </View>
        }
      >
        {profErr ? <InfoNotice text={profErr} tone="error" /> : null}
        <LabeledInput label={`${t(lang, 'careProfileNameLabel')} *`} value={profName} onChangeText={setProfName} />
        <LabeledInput label={t(lang, 'careProfileRelLabel')} value={profRel} onChangeText={setProfRel} />
        <LabeledInput
          label={`${t(lang, 'familyMobile')} (${t(lang, 'optional')})`}
          value={profMobile}
          onChangeText={setProfMobile}
          keyboardType="phone-pad"
          placeholder="9876543210"
        />
      </FormModal>
    </View>
  );
}
