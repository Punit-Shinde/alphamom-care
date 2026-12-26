import { useFields } from '../../stores/useFields';
import { RequestState } from '../../components/RequestState';
import React, { useEffect } from 'react';
import { BackHandler } from 'react-native';
import {
  AppointmentsModals,
  AppointmentsSubPage,
  AppointmentsSummaryCard,
  useAppointmentsManager,
} from '../../components/AppointmentsModal';
import {
  ConfirmDialog,
  KeyboardAwareScrollView,
  PrimaryButton,
  FadeInView,
  SkeletonPage,
} from '../../components/CommonUI';
import { t, type Language } from '../../i18n/translations';
import { useSessionState } from '../../preferences/tabSessionState';
import { ChildProfileModal } from './components/ChildProfileModal';
import { ChildProfilesCard } from './components/ChildProfilesCard';
import { CompleteVaccineModal } from './components/CompleteVaccineModal';
import { CustomVaccineModal } from './components/CustomVaccineModal';
import { CustomVaccinesPage } from './components/CustomVaccinesPage';
import { DevMilestonesPage } from './components/DevMilestonesPage';
import { GovVaccinesPage } from './components/GovVaccinesPage';
import { GrowthMeasurementModal } from './components/GrowthMeasurementModal';
import { GrowthRecordsPage } from './components/GrowthRecordsPage';
import { GrowthTabSection } from './components/GrowthTabSection';
import { SelectedChildCard } from './components/SelectedChildCard';
import { VaccineTimelinePage } from './components/VaccineTimelinePage';
import { VaccinesTabSection } from './components/VaccinesTabSection';
import { useChildData } from './hooks/useChildData';
import { useChildProfileForm } from './hooks/useChildProfileForm';
import { useCompleteVaccineForm } from './hooks/useCompleteVaccineForm';
import { useCustomVaccineForm } from './hooks/useCustomVaccineForm';
import { useGrowthForm } from './hooks/useGrowthForm';
import { styles } from './styles';
import type { ChildSubPage, ChildSubTab, VaccineStatusFilter } from './utils';

export function ChildCareScreen({ lang }: { lang: Language }) {
  const {
    selectedChildId,
    setSelectedChildId,
    loading, failed, status, detailStatus, detailsReady,
    children,
    vaxData,
    growthData,
    loadChildDetails,
    loadChildren,
  } = useChildData();
  const [subTab, setSubTab] = useSessionState<ChildSubTab>('child:subTab', 'vaccines');
  const [subPage, setSubPage] = useSessionState<ChildSubPage>('child:subPage', 'root');
  const [statusFilter, setStatusFilter] = useSessionState<VaccineStatusFilter>('child:statusFilter', 'all');
  const [growthChartMode, setGrowthChartMode] = useSessionState<'weight' | 'height'>('child:growthChartMode', 'weight');
  const apptCtrl = useAppointmentsManager({ lang, defaultType: 'Pediatrician', childId: selectedChildId });

  useEffect(() => {
    if (subPage === 'root') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => sub.remove();
  }, [subPage, setSubPage]);
  const [{ chartWidth }, { chartWidth: setChartWidth }] = useFields(() => ({ chartWidth: 310 }));

  useEffect(() => {
    loadChildren();
  }, [loadChildren]);

  useEffect(() => {
    if (selectedChildId) loadChildDetails(selectedChildId);
  }, [selectedChildId, loadChildDetails]);

  const selectedChild = children.find((c) => c.id === selectedChildId) || null;

  const childForm = useChildProfileForm({ setSelectedChildId, loadChildren, loadChildDetails });
  // "Add baby" after a live birth (PregnancyIvfScreen/closeRecords.ts) opens the Add Child form
  const [openNewChild, setOpenNewChild] = useSessionState<boolean>('child:openNew', false);
  useEffect(() => {
    if (!openNewChild) return;
    setOpenNewChild(false);
    setSubPage('root');
    childForm.openNewChild();
  }, [openNewChild, childForm, setOpenNewChild, setSubPage]);
  const vaxForm = useCustomVaccineForm({ selectedChildId, selectedChild, loadChildDetails });
  const childDob: string | null = selectedChild?.dob || null;
  const completeForm = useCompleteVaccineForm({ lang, selectedChildId, childDob, loadChildDetails });
  const growthForm = useGrowthForm({ lang, selectedChildId, childDob, loadChildDetails });

  const renderView = () => {
    if (selectedChild && subPage === 'appointments') {
      return (
        <AppointmentsSubPage
          ctrl={apptCtrl}
          parentBreadcrumb={t(lang, 'nav_children')}
          onBack={() => setSubPage('root')}
        />
      );
    }

    if (selectedChild && subPage === 'govVaccines') {
      return (
        <GovVaccinesPage
          lang={lang}
          selectedChild={selectedChild}
          vaxData={vaxData}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          setSubPage={setSubPage}
          completeForm={completeForm}
        />
      );
    }

    if (selectedChild && subPage === 'customVaccines') {
      return (
        <CustomVaccinesPage
          lang={lang}
          childName={selectedChild.name}
          vaxData={vaxData}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          setSubPage={setSubPage}
          completeForm={completeForm}
          vaxForm={vaxForm}
        />
      );
    }

    if (selectedChild && subPage === 'vaxTimeline') {
      return (
        <VaccineTimelinePage
          lang={lang}
          childName={selectedChild.name}
          vaxData={vaxData}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          setSubPage={setSubPage}
        />
      );
    }

    if (selectedChild && subPage === 'growthRecords') {
      return (
        <GrowthRecordsPage
          lang={lang}
          childName={selectedChild.name}
          growthData={growthData}
          setSubPage={setSubPage}
          growthForm={growthForm}
        />
      );
    }

    if (selectedChild && subPage === 'devMilestones') {
      return (
        <DevMilestonesPage lang={lang} selectedChild={selectedChild} growthData={growthData} setSubPage={setSubPage} />
      );
    }

    return (
    <KeyboardAwareScrollView scrollKey="tab:children" style={styles.container} contentContainerStyle={styles.content}>
      {/* Multiple Child Profile Switcher */}
      <ChildProfilesCard
        lang={lang}
        childList={children}
        selectedChildId={selectedChildId}
        setSelectedChildId={setSelectedChildId}
        openNewChild={childForm.openNewChild}
      />

      {selectedChild ? (
        <SelectedChildCard
          lang={lang}
          selectedChild={selectedChild}
          subTab={subTab}
          setSubTab={setSubTab}
          openEditChild={childForm.openEditChild}
        />
      ) : null}

      {selectedChild ? (
        <>

          {/* VACCINATIONS TAB */}
          {subTab === 'vaccines' ? (
            <VaccinesTabSection lang={lang} vaxData={vaxData} setSubPage={setSubPage} />
          ) : null}

          {/* GROWTH TRACKING TAB */}
          {subTab === 'growth' ? (
            <GrowthTabSection
              lang={lang}
              selectedChild={selectedChild}
              growthData={growthData}
              growthChartMode={growthChartMode}
              setGrowthChartMode={setGrowthChartMode}
              chartWidth={chartWidth}
              setChartWidth={setChartWidth}
              onAddGrowth={growthForm.openNewGrowth}
              setSubPage={setSubPage}
            />
          ) : null}

          {subTab === 'appointments' ? (
            <>
              <AppointmentsSummaryCard ctrl={apptCtrl} onPress={() => setSubPage('appointments')} />
              {/* Opens the visit form with this child already set */}
              <PrimaryButton
                label={`+ ${t(lang, 'scheduleVisit')}`}
                onPress={apptCtrl.openNew}
                style={{ marginTop: 4 }}
              />
            </>
          ) : null}
        </>
      ) : null}
    </KeyboardAwareScrollView>
    );
  };

  if (failed) return <RequestState status={status} retry={loadChildren} />;
  if (loading) {
    return <SkeletonPage hero={120} cards={3} />;
  }

  return (
    <FadeInView style={{ flex: 1 }}>
      <RequestState status={status} retry={loadChildren} />
      {selectedChildId && <RequestState status={detailStatus} retry={() => loadChildDetails(selectedChildId)} />}
      {detailsReady && renderView()}

      {/* CHILD PROFILE MODAL */}
      <ChildProfileModal lang={lang} form={childForm} />

      {/* CUSTOM VACCINE MODAL */}
      <CustomVaccineModal
        lang={lang}
        form={vaxForm}
        vaxData={vaxData}
        childDob={childDob}
        childHospital={selectedChild?.hospitalName}
      />

      {/* MARK COMPLETED MODAL */}
      <CompleteVaccineModal lang={lang} form={completeForm} vaxData={vaxData} childHospital={selectedChild?.hospitalName} />

      {/* ADD GROWTH MEASUREMENT MODAL */}
      <GrowthMeasurementModal lang={lang} form={growthForm} growthData={growthData} />

      <ConfirmDialog
        visible={Boolean(vaxForm.deleteVaxTargetId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deleteCustomVaxConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => vaxForm.setDeleteVaxTargetId(null)}
        onConfirm={vaxForm.confirmDeleteCustomVaccine}
      />
      <AppointmentsModals ctrl={apptCtrl} />
    </FadeInView>
  );
}
