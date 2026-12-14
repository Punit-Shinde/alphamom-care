import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { apiRequest } from '../api/client';
import {
  AvatarPickerSection,
  BABY_AVATAR_PRESETS,
  ProfileAvatar,
} from '../components/AvatarMedia';
import {
  AppointmentsModals,
  AppointmentsSubPage,
  AppointmentsSummaryCard,
  useAppointmentsManager,
} from '../components/AppointmentsModal';
import {
  AlphaMomLoader,
  Card,
  CollapsibleSection,
  ConfirmDialog,
  DialogHeader,
  EmptyState,
  FormModal,
  HeaderActionButton,
  ILLUSTRATIONS,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
  SegmentedTabs,
  SelectDropdown,
  SubPageHeader,
  SummaryLinkCard,
} from '../components/CommonUI';
import { DatePickerField } from '../components/DateTimePickers';
import { t, translateGenderLabel, translateStatusLabel, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { useSessionState } from '../preferences/tabSessionState';
import { COLORS, FONT_FAMILY, PALETTE, RADII, NAV_CLEARANCE } from '../theme';
import { currentMonthFirst, newestFirst, pendingVaccinesFirst } from '../utils/listOrder';
import { getTodayIstDate } from '../offline/dateUtils';

let sessionChildCache: { children: any[]; vaxByChild: Record<string, any>; growthByChild: Record<string, any> } | null = null;

export function ChildCareScreen({ lang }: { lang: Language }) {
  const { formatDate } = useDateTimePrefs();
  const [selectedChildId, setSelectedChildId] = useSessionState<string | null>('child:selectedId', null);
  const selectedChildIdRef = useRef<string | null>(selectedChildId);
  selectedChildIdRef.current = selectedChildId;
  const cachedInitId = selectedChildId || sessionChildCache?.children?.[0]?.id || null;
  const [loading, setLoading] = useState(!sessionChildCache?.children?.length);
  const [children, setChildren] = useState<any[]>(sessionChildCache?.children ?? []);
  const [vaxData, setVaxData] = useState<any>(cachedInitId ? (sessionChildCache?.vaxByChild?.[cachedInitId] ?? null) : null);
  const [growthData, setGrowthData] = useState<any>(cachedInitId ? (sessionChildCache?.growthByChild?.[cachedInitId] ?? null) : null);
  const [subTab, setSubTab] = useSessionState<'vaccines' | 'growth' | 'appointments'>('child:subTab', 'vaccines');
  const [subPage, setSubPage] = useSessionState<
    'root' | 'govVaccines' | 'customVaccines' | 'vaxTimeline' | 'growthRecords' | 'devMilestones' | 'appointments'
  >('child:subPage', 'root');
  const [statusFilter, setStatusFilter] = useSessionState<'all' | 'upcoming' | 'due' | 'completed' | 'missed' | 'catchup'>('child:statusFilter', 'all');
  const [growthChartMode, setGrowthChartMode] = useSessionState<'weight' | 'height'>('child:growthChartMode', 'weight');
  const apptCtrl = useAppointmentsManager({ lang, defaultType: 'Pediatrician', childId: selectedChildId });

  useEffect(() => {
    if (subPage === 'root') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSubPage('root');
      return true;
    });
    return () => sub.remove();
  }, [subPage]);
  const [chartWidth, setChartWidth] = useState(310);

  // Child Profile Modal
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [cName, setCName] = useState('');
  const [cDob, setCDob] = useState(getTodayIstDate());
  const [cGender, setCGender] = useState<'female' | 'male' | 'other' | ''>('');
  const [cWeight, setCWeight] = useState('');
  const [cHeight, setCHeight] = useState('');
  const [cBlood, setCBlood] = useState('');
  const [cPed, setCPed] = useState('');
  const [cHosp, setCHosp] = useState('');
  const [cHist, setCHist] = useState('');
  const [cJeEndemic, setCJeEndemic] = useState(false);
  const [cAvatarUrl, setCAvatarUrl] = useState('preset:baby_classic');

  // Custom Vaccine Modal
  const [customVaxOpen, setCustomVaxOpen] = useState(false);
  const [editingVaxId, setEditingVaxId] = useState<string | null>(null);
  const [vName, setVName] = useState('');
  const [vBrand, setVBrand] = useState('');
  const [vDose, setVDose] = useState('Dose 1');
  const [vDate, setVDate] = useState(getTodayIstDate());
  const [vAge, setVAge] = useState('');
  const [vRemDate, setVRemDate] = useState(getTodayIstDate());
  const [vClinic, setVClinic] = useState('');
  const [vDoc, setVDoc] = useState('');
  const [vNotes, setVNotes] = useState('');

  // Complete Vaccine Modal
  const [completeModalVax, setCompleteModalVax] = useState<any>(null);
  const [actualDate, setActualDate] = useState(getTodayIstDate());
  const [compClinic, setCompClinic] = useState('');
  const [compDoc, setCompDoc] = useState('');

  // Growth Measurement Modal
  const [growthOpen, setGrowthOpen] = useState(false);
  const [gDate, setGDate] = useState(getTodayIstDate());
  const [gWeight, setGWeight] = useState('');
  const [gHeight, setGHeight] = useState('');
  const [gNotes, setGNotes] = useState('');
  const [deleteVaxTargetId, setDeleteVaxTargetId] = useState<string | null>(null);
  const [childErrors, setChildErrors] = useState<Record<string, string>>({});
  const [childSaveError, setChildSaveError] = useState('');
  const [savingChild, setSavingChild] = useState(false);
  const [vaxErrors, setVaxErrors] = useState<Record<string, string>>({});
  const [vaxSaveError, setVaxSaveError] = useState('');
  const [savingVax, setSavingVax] = useState(false);

  const loadChildDetails = useCallback(async (cid: string) => {
    try {
      const [vRes, gRes] = await Promise.all([
        apiRequest(`/children/${cid}/vaccines`),
        apiRequest(`/children/${cid}/growth`),
      ]);
      setVaxData(vRes);
      setGrowthData(gRes);
      if (sessionChildCache) {
        sessionChildCache.vaxByChild[cid] = vRes;
        sessionChildCache.growthByChild[cid] = gRes;
      }
    } catch {
      // ignore
    }
  }, []);

  const loadChildren = useCallback(async () => {
    try {
      const res = await apiRequest<{ children: any[] }>('/children');
      const list = res.children || [];
      setChildren(list);
      sessionChildCache = {
        children: list,
        vaxByChild: sessionChildCache?.vaxByChild || {},
        growthByChild: sessionChildCache?.growthByChild || {},
      };
      const current = selectedChildIdRef.current;
      const activeId = current && list.some((c) => c.id === current) ? current : list[0]?.id || null;
      if (activeId && activeId !== current) {
        setSelectedChildId(activeId);
      }
      if (activeId) {
        await loadChildDetails(activeId);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [loadChildDetails, setSelectedChildId]);

  useEffect(() => {
    loadChildren();
  }, [loadChildren]);

  useEffect(() => {
    if (selectedChildId) loadChildDetails(selectedChildId);
  }, [selectedChildId, loadChildDetails]);

  const selectedChild = children.find((c) => c.id === selectedChildId) || null;

  const openNewChild = () => {
    setEditingChildId(null);
    setCName('');
    setCDob(getTodayIstDate());
    setCGender('');
    setCWeight('');
    setCHeight('');
    setCBlood('');
    setCPed('');
    setCHosp('');
    setCHist('');
    setCJeEndemic(false);
    setCAvatarUrl('preset:baby_classic');
    setChildErrors({});
    setChildSaveError('');
    setChildModalOpen(true);
  };

  const openEditChild = (ch: any) => {
    setEditingChildId(ch.id);
    setCName(ch.name);
    setCDob(ch.dob);
    setCGender(ch.gender || '');
    setCWeight(ch.birthWeightKg ? String(ch.birthWeightKg) : '');
    setCHeight(ch.birthHeightCm ? String(ch.birthHeightCm) : '');
    setCBlood(ch.bloodGroup || '');
    setCPed(ch.pediatricianName || '');
    setCHosp(ch.hospitalName || '');
    setCHist(ch.medicalHistory || '');
    setCJeEndemic(Boolean(ch.isJeEndemicDistrict));
    setCAvatarUrl(ch.avatarUrl || 'preset:baby_classic');
    setChildErrors({});
    setChildSaveError('');
    setChildModalOpen(true);
  };

  const parseOptionalNumber = (raw: string): number | null | 'invalid' => {
    const cleaned = raw.trim().replace(',', '.');
    if (!cleaned) return null;
    if (!/^\d+(\.\d+)?$/.test(cleaned)) return 'invalid';
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : 'invalid';
  };

  const saveChild = async () => {
    Keyboard.dismiss();
    setChildSaveError('');
    const errs: Record<string, string> = {};
    if (!cName.trim()) errs.cName = 'Child Name is required.';
    if (!cDob.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(cDob.trim())) {
      errs.cDob = 'Please select a valid Date of Birth.';
    }
    const parsedWeight = parseOptionalNumber(cWeight);
    if (parsedWeight === 'invalid' || (typeof parsedWeight === 'number' && (parsedWeight < 0.3 || parsedWeight > 25))) {
      errs.cWeight = 'Enter valid weight in kg (e.g., 3.2).';
    }
    const parsedHeight = parseOptionalNumber(cHeight);
    if (parsedHeight === 'invalid' || (typeof parsedHeight === 'number' && (parsedHeight < 20 || parsedHeight > 150))) {
      errs.cHeight = 'Enter valid height in cm (e.g., 50).';
    }

    if (Object.keys(errs).length > 0) {
      setChildErrors(errs);
      return;
    }
    setChildErrors({});
    setSavingChild(true);
    try {
      const payload = {
        name: cName.trim(),
        dob: cDob.trim(),
        gender: cGender,
        birthWeightKg: parsedWeight === 'invalid' ? null : parsedWeight,
        birthHeightCm: parsedHeight === 'invalid' ? null : parsedHeight,
        bloodGroup: cBlood.trim(),
        pediatricianName: cPed.trim(),
        hospitalName: cHosp.trim(),
        medicalHistory: cHist.trim(),
        isJeEndemicDistrict: cJeEndemic,
        avatarUrl: cAvatarUrl,
      };
      let savedId = editingChildId;
      if (editingChildId) {
        await apiRequest(`/children/${editingChildId}`, { method: 'PUT', body: payload });
      } else {
        const res = await apiRequest<{ child: any }>('/children', { method: 'POST', body: payload });
        savedId = res.child?.id || null;
        if (savedId) setSelectedChildId(savedId);
      }
      setChildModalOpen(false);
      await loadChildren();
      if (savedId) await loadChildDetails(savedId);
    } catch (e) {
      setChildSaveError(e instanceof Error ? e.message : 'Failed to save child profile');
    } finally {
      setSavingChild(false);
    }
  };

  const saveCustomVaccine = async () => {
    Keyboard.dismiss();
    setVaxSaveError('');
    if (!selectedChildId) return;
    const errs: Record<string, string> = {};
    if (!vName.trim()) errs.vName = 'Vaccine Name is required.';
    if (!vDate.trim()) errs.vDate = 'Recommended Vaccination Date is required.';
    if (Object.keys(errs).length > 0) {
      setVaxErrors(errs);
      return;
    }
    setVaxErrors({});
    setSavingVax(true);
    try {
      const payload = {
        vaccineName: vName.trim(),
        brandName: vBrand.trim(),
        doseNumber: vDose.trim() || 'Dose 1',
        recommendedDate: vDate.trim(),
        recommendedAgeLabel: vAge.trim() || 'As advised by pediatrician',
        reminderDate: vRemDate.trim() || vDate.trim(),
        hospitalOrClinic: vClinic.trim(),
        doctorName: vDoc.trim(),
        notes: vNotes.trim(),
      };
      if (editingVaxId) {
        await apiRequest(`/children/${selectedChildId}/vaccines/${editingVaxId}`, { method: 'PUT', body: payload });
      } else {
        await apiRequest(`/children/${selectedChildId}/vaccines/custom`, { method: 'POST', body: payload });
      }
      setCustomVaxOpen(false);
      setEditingVaxId(null);
      await loadChildDetails(selectedChildId);
    } catch (e) {
      setVaxSaveError(e instanceof Error ? e.message : 'Failed to save vaccine');
    } finally {
      setSavingVax(false);
    }
  };

  const deleteCustomVaccine = (vaxId: string) => {
    if (!selectedChildId) return;
    setDeleteVaxTargetId(vaxId);
  };

  const confirmDeleteCustomVaccine = async () => {
    if (!selectedChildId || !deleteVaxTargetId) return;
    await apiRequest(`/children/${selectedChildId}/vaccines/${deleteVaxTargetId}`, { method: 'DELETE' });
    setDeleteVaxTargetId(null);
    await loadChildDetails(selectedChildId);
  };

  const submitCompleteVaccine = async () => {
    if (!selectedChildId || !completeModalVax) return;
    await apiRequest(`/children/${selectedChildId}/vaccines/${completeModalVax.id}/complete`, {
      method: 'POST',
      body: {
        actualDate,
        hospitalOrClinic: compClinic,
        doctorName: compDoc,
      },
    });
    setCompleteModalVax(null);
    await loadChildDetails(selectedChildId);
  };

  const saveGrowth = async () => {
    if (!selectedChildId) return;
    await apiRequest(`/children/${selectedChildId}/growth`, {
      method: 'POST',
      body: {
        recordedDate: gDate,
        weightKg: gWeight ? Number(gWeight) : null,
        heightCm: gHeight ? Number(gHeight) : null,
        notes: gNotes,
      },
    });
    setGrowthOpen(false);
    setGWeight('');
    setGHeight('');
    setGNotes('');
    await loadChildDetails(selectedChildId);
  };

  const filterList = (list: any[]) => {
    if (statusFilter === 'all') return list;
    if (statusFilter === 'catchup') return list.filter((v) => v.isCatchUp);
    return list.filter((v) => v.status === statusFilter);
  };

  const openNewCustomVaccine = () => {
    if (!selectedChild) return;
    setEditingVaxId(null);
    setVName('');
    setVBrand('');
    setVDose('Dose 1');
    setVDate(getTodayIstDate());
    setVAge('');
    setVRemDate(getTodayIstDate());
    setVClinic(selectedChild.hospitalName || '');
    setVDoc(selectedChild.pediatricianName || '');
    setVNotes('');
    setVaxErrors({});
    setVaxSaveError('');
    setCustomVaxOpen(true);
  };

  const renderStatusFilterChips = () => (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipRow}>
      {(
        [
          { value: 'all', label: t(lang, 'status_all') },
          { value: 'due', label: t(lang, 'status_due') },
          { value: 'missed', label: t(lang, 'status_missed') },
          { value: 'upcoming', label: t(lang, 'status_upcoming') },
          { value: 'completed', label: t(lang, 'status_completed') },
          { value: 'catchup', label: t(lang, 'status_catchup') },
        ] as const
      ).map((f) => {
        const active = statusFilter === f.value;
        return (
          <TouchableOpacity
            key={f.value}
            onPress={() => setStatusFilter(f.value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[styles.filterChip, active && styles.filterChipActive]}
          >
            <Text style={[styles.filterChipTxt, active && styles.filterChipTxtActive]}>
              {f.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const renderWhoChart = (mode: 'weight' | 'height') => {
    const ref: any[] = growthData?.whoReference || [];
    const recs: any[] = growthData?.records || [];
    if (!ref.length || !selectedChild) return null;

    const W = Math.min(460, Math.max(260, chartWidth));
    const H = 180;
    const padL = 40;
    const padB = 24;
    const padT = 14;
    const padR = 14;
    const isGirl = selectedChild.gender === 'female';

    const maxMonth = 60;
    const minVal = mode === 'weight' ? 0 : 40;
    const maxVal = mode === 'weight' ? 26 : 125;
    const toX = (m: number) => padL + (Math.min(maxMonth, Math.max(0, m)) / maxMonth) * (W - padL - padR);
    const toY = (v: number) =>
      H - padB - ((Math.min(maxVal, Math.max(minVal, v)) - minVal) / (maxVal - minVal)) * (H - padT - padB);

    const getVal = (p: any, band: 'median' | 'm2' | 'p2') => {
      if (mode === 'weight') {
        if (band === 'median') return isGirl ? p.weightMedianGirls : p.weightMedianBoys;
        if (band === 'm2') return isGirl ? p.weightMinus2Girls : p.weightMinus2Boys;
        return isGirl ? p.weightPlus2Girls : p.weightPlus2Boys;
      }
      if (band === 'median') return isGirl ? p.heightMedianGirls : p.heightMedianBoys;
      if (band === 'm2') return isGirl ? p.heightMinus2Girls : p.heightMinus2Boys;
      return isGirl ? p.heightPlus2Girls : p.heightPlus2Boys;
    };

    const medianPts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'median'))}`).join(' ');
    const min2Pts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'm2'))}`).join(' ');
    const plus2Pts = ref.map((p) => `${toX(p.month)},${toY(getVal(p, 'p2'))}`).join(' ');

    const dobMs = new Date(`${selectedChild.dob}T00:00:00Z`).getTime();
    const childPoints = recs
      .filter((r) => (mode === 'weight' ? r.weightKg : r.heightCm))
      .map((r) => {
        const recMs = new Date(`${r.recordedDate}T00:00:00Z`).getTime();
        const months = Math.max(0, (recMs - dobMs) / (30.4375 * 86_400_000));
        const val = mode === 'weight' ? r.weightKg : r.heightCm;
        return { x: toX(months), y: toY(val) };
      });

    return (
      <View
        onLayout={(e) => {
          const nextW = Math.floor(e.nativeEvent.layout.width);
          if (nextW > 200 && Math.abs(nextW - chartWidth) > 8) setChartWidth(nextW);
        }}
        style={{ alignItems: 'center', marginVertical: 10, width: '100%' }}
      >
        <Svg width={W} height={H}>
          <Line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
          <Line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
          <Polyline points={plus2Pts} fill="none" stroke={COLORS.peachDeep} strokeWidth="1.8" strokeDasharray="4 3" />
          <Polyline points={medianPts} fill="none" stroke={COLORS.deepTeal} strokeWidth="2.2" />
          <Polyline points={min2Pts} fill="none" stroke={COLORS.pinkDeep} strokeWidth="1.8" strokeDasharray="4 3" />
          {childPoints.map((pt, idx) => (
            <Circle key={idx} cx={pt.x} cy={pt.y} r="4.5" fill={COLORS.deepTeal} />
          ))}
          <SvgText x={padL} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>0m</SvgText>
          <SvgText x={toX(24) - 8} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>24m</SvgText>
          <SvgText x={W - 30} y={H - 6} fontSize="10" fill={PALETTE.grey[700]}>60m</SvgText>
          <SvgText x={2} y={padT + 6} fontSize="10" fill={PALETTE.grey[700]}>{mode === 'weight' ? '26kg' : '125cm'}</SvgText>
          <SvgText x={2} y={H - padB} fontSize="10" fill={PALETTE.grey[700]}>{mode === 'weight' ? '0kg' : '40cm'}</SvgText>
        </Svg>
        <Text style={styles.meta}>Teal line: WHO Median • Dashed: ±2SD • Dots: {selectedChild.name}</Text>
      </View>
    );
  };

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
      const govItems = pendingVaccinesFirst(filterList(vaxData?.governmentSchedule || []));
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcGovVaccines') },
            ]}
            subtitle={t(lang, 'govScheduleShortSub')}
            belowHeader={renderStatusFilterChips()}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {vaxData?.governmentMetadata ? (
              <InfoNotice
                text={`${vaxData.governmentMetadata.sourceName} • ${vaxData.governmentMetadata.lastUpdated}`}
                tone="info"
              />
            ) : null}
            {govItems.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              govItems.map((v: any) => (
                <View key={v.id} style={styles.subPageItemCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>{v.vaccineName}</Text>
                    <PillBadge
                      label={translateStatusLabel(lang, v.status)}
                      tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
                    />
                  </View>
                  <Text style={styles.meta}>
                    {v.recommendedAgeLabel} • {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)}
                    {v.actualDate ? ` • ${formatDate(v.actualDate)}` : ''}
                  </Text>
                  {v.status !== 'completed' ? (
                    <TouchableOpacity
                      onPress={() => {
                        setCompleteModalVax(v);
                        setActualDate(getTodayIstDate());
                        setCompClinic(selectedChild.hospitalName || '');
                        setCompDoc(selectedChild.pediatricianName || '');
                      }}
                      style={styles.completeBtn}
                    >
                      <Text style={styles.completeBtnText}>✓ {t(lang, 'markCompleted')}</Text>
                    </TouchableOpacity>
                  ) : null}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (selectedChild && subPage === 'customVaccines') {
      const customItems = pendingVaccinesFirst(filterList(vaxData?.customVaccines || []));
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcCustomVaccines') },
            ]}
            subtitle={t(lang, 'customVaxShortSub')}
            fullWidthAction={{ label: `+ ${t(lang, 'addCustomVaccine')}`, onPress: openNewCustomVaccine }}
            belowHeader={renderStatusFilterChips()}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            <InfoNotice text={t(lang, 'govCustomBadgeSub')} tone="info" />
            {customItems.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              customItems.map((v: any) => (
                <View key={v.id} style={[styles.subPageItemCard, { borderColor: COLORS.peach }]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flex: 1 }]}>{v.vaccineName} ({v.doseNumber})</Text>
                    <PillBadge
                      label={translateStatusLabel(lang, v.status)}
                      tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'peach'}
                    />
                  </View>
                  <Text style={styles.meta}>
                    {v.brandName ? `${v.brandName} • ` : ''}{v.recommendedAgeLabel} • {formatDate(v.recommendedDate)}
                  </Text>
                  {v.actualDate ? <Text style={styles.meta}>{t(lang, 'actualDate')}: {formatDate(v.actualDate)}</Text> : null}
                  <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                    {v.status !== 'completed' ? (
                      <TouchableOpacity
                        onPress={() => {
                          setCompleteModalVax(v);
                          setActualDate(getTodayIstDate());
                          setCompClinic(v.hospitalOrClinic || '');
                          setCompDoc(v.doctorName || '');
                        }}
                        style={styles.completeBtn}
                      >
                        <Text style={styles.completeBtnText}>✓ {t(lang, 'markCompleted')}</Text>
                      </TouchableOpacity>
                    ) : null}
                    <TouchableOpacity
                      onPress={() => {
                        setEditingVaxId(v.id);
                        setVName(v.vaccineName);
                        setVBrand(v.brandName || '');
                        setVDose(v.doseNumber || '');
                        setVDate(v.recommendedDate);
                        setVAge(v.recommendedAgeLabel || '');
                        setVRemDate(v.reminderDate || v.recommendedDate);
                        setVClinic(v.hospitalOrClinic || '');
                        setVDoc(v.doctorName || '');
                        setVNotes(v.notes || '');
                        setVaxErrors({});
                        setVaxSaveError('');
                        setCustomVaxOpen(true);
                      }}
                      style={styles.editBtn}
                    >
                      <Text style={styles.editBtnText}>{t(lang, 'edit')}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => deleteCustomVaccine(v.id)} style={[styles.editBtn, { backgroundColor: COLORS.dangerBg }]}>
                      <Text style={[styles.editBtnText, { color: COLORS.danger }]}>{t(lang, 'delete')}</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (selectedChild && subPage === 'vaxTimeline') {
      const gov = filterList(vaxData?.governmentSchedule || []).map((v: any) => ({ ...v, groupLabel: t(lang, 'badgeGovNis') }));
      const custom = filterList(vaxData?.customVaccines || []).map((v: any) => ({ ...v, groupLabel: t(lang, 'badgeCustom') }));
      const combined = [...gov, ...custom].sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));

      const byMonth = new Map<string, any[]>();
      for (const item of combined) {
        const ym = item.recommendedDate.slice(0, 7);
        if (!byMonth.has(ym)) byMonth.set(ym, []);
        byMonth.get(ym)!.push(item);
      }

      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcVaccineTimeline') },
            ]}
            subtitle={t(lang, 'timelineShortSub')}
            belowHeader={renderStatusFilterChips()}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            <InfoNotice text={t(lang, 'govCustomBadgeSub')} tone="info" />
            {combined.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              currentMonthFirst(Array.from(byMonth.entries())).map(([ym, items]) => (
                <View key={ym} style={[styles.subPageItemCard, { marginBottom: 12 }]}>
                  <Text style={[styles.bold, { color: COLORS.deepTeal, marginBottom: 8 }]}>{ym}</Text>
                  {items.map((v: any) => (
                    <View key={v.id} style={styles.vaxCard}>
                      <View style={styles.rowBetween}>
                        <Text style={[styles.bold, { flexShrink: 1, flexGrow: 1 }]}>{v.vaccineName}</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                          <PillBadge label={v.groupLabel} tone={v.sourceType === 'government' ? 'teal' : 'peach'} />
                          {v.isCatchUp ? <PillBadge label={t(lang, 'badgeCatchUp')} tone="warning" /> : null}
                          <PillBadge
                            label={translateStatusLabel(lang, v.status)}
                            tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'teal'}
                          />
                        </View>
                      </View>
                      <Text style={styles.meta}>
                        {t(lang, 'dueWord')}: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel})
                        {v.actualDate ? ` • ${formatDate(v.actualDate)}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (selectedChild && subPage === 'growthRecords') {
      const records = newestFirst(growthData?.records || []);
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcGrowth') },
            ]}
            subtitle={t(lang, 'growthShortSub')}
            fullWidthAction={{ label: `+ ${t(lang, 'addMeasurement')}`, onPress: () => setGrowthOpen(true) }}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            <InfoNotice text={t(lang, 'growthDisclaimer')} tone="info" />
            {records.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              records.map((r: any) => (
                <View key={r.id ?? r.recordedDate} style={styles.subPageItemCard}>
                  <Text style={styles.bold}>{formatDate(r.recordedDate)}</Text>
                  <Text style={styles.meta}>
                    {t(lang, 'weightKgLabel')}: {r.weightKg ?? '—'} kg • {t(lang, 'heightCmLabel')}: {r.heightCm ?? '—'} cm
                  </Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    if (selectedChild && subPage === 'devMilestones') {
      const milestones = growthData?.developmentalMilestonesInfo || [];
      return (
        <View style={styles.container}>
          <SubPageHeader
            onBack={() => setSubPage('root')}
            breadcrumbs={[
              { label: t(lang, 'nav_children'), onPress: () => setSubPage('root') },
              { label: t(lang, 'bcDevMilestones') },
            ]}
            subtitle={t(lang, 'devMilestonesSub')}
          />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.subPageScrollBody} showsVerticalScrollIndicator={false}>
            {milestones.length === 0 ? (
              <Card style={{ marginBottom: 0 }}>
                <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'noItemsYet')} compact />
              </Card>
            ) : (
              milestones.map((m: any, idx: number) => (
                <View key={m.ageRange ?? idx} style={styles.subPageItemCard}>
                  <Text style={styles.bold}>{m.ageRange}</Text>
                  <Text style={styles.meta}>{m.items.join(' • ')}</Text>
                </View>
              ))
            )}
          </ScrollView>
        </View>
      );
    }

    return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Multiple Child Profile Switcher */}
      <Card style={styles.heroCard}>
        <SectionTitle
          title={t(lang, 'childProfilesTitle')}
          subtitle={t(lang, 'childProfilesSub')}
          left={
            <ProfileAvatar
              value="preset:baby_classic"
              size={52}
              borderRadius={15}
              fallback={ILLUSTRATIONS.childCare}
            />
          }
          right={<HeaderActionButton label={`+ ${t(lang, 'add')}`} onPress={openNewChild} />}
        />
        {children.length === 0 ? (
          <EmptyState imageSource={ILLUSTRATIONS.childCare} title={t(lang, 'addChildHint')} compact />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.childChipRow}>
            {children.map((ch) => {
              const active = ch.id === selectedChildId;
              return (
                <TouchableOpacity
                  key={ch.id}
                  onPress={() => setSelectedChildId(ch.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[styles.childChip, active && styles.childChipActive]}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ProfileAvatar
                      value={ch.avatarUrl}
                      size={22}
                      borderRadius={7}
                      fallback={ILLUSTRATIONS.childCare}
                    />
                    <Text style={[styles.childChipTxt, active && styles.childChipTxtActive]}>
                      {ch.name}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        )}
      </Card>

      {selectedChild ? (
        <Card>
          <View style={styles.profileSummary}>
            <ProfileAvatar
              value={selectedChild.avatarUrl}
              size={48}
              borderRadius={14}
              fallback={ILLUSTRATIONS.childCare}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.bold}>{selectedChild.name}</Text>
              <Text style={styles.meta}>
                {t(lang, 'dob')}: {formatDate(selectedChild.dob)}{selectedChild.gender ? ` • ${translateGenderLabel(lang, selectedChild.gender)}` : ''}{selectedChild.bloodGroup ? ` • ${selectedChild.bloodGroup}` : ''}
              </Text>
              {selectedChild.pediatricianName ? (
                <Text style={styles.meta}>{t(lang, 'pediatrician')}: {selectedChild.pediatricianName}</Text>
              ) : null}
            </View>
            <HeaderActionButton label={t(lang, 'edit')} tone="soft" onPress={() => openEditChild(selectedChild)} />
          </View>
          <View style={styles.selectedChildTabsWrap}>
            <SegmentedTabs
              value={subTab}
              onChange={(v) => setSubTab(v as 'vaccines' | 'growth' | 'appointments')}
              options={[
                { value: 'vaccines', label: t(lang, 'vaccinationsTabLabel') },
                { value: 'growth', label: t(lang, 'growthTabLabel') },
                { value: 'appointments', label: t(lang, 'pediatricVisitsTabLabel') },
              ]}
            />
          </View>
        </Card>
      ) : null}

      {selectedChild ? (
        <>

          {/* VACCINATIONS TAB */}
          {subTab === 'vaccines' ? (
            <>
              <SummaryLinkCard
                title={t(lang, 'govScheduleHeading')}
                subtitle={t(lang, 'govScheduleShortSub')}
                imageSource={ILLUSTRATIONS.govVaccine}
                count={(vaxData?.governmentSchedule || []).length}
                onPress={() => setSubPage('govVaccines')}
              />
              <SummaryLinkCard
                title={t(lang, 'customScheduleHeading')}
                subtitle={t(lang, 'customVaxShortSub')}
                imageSource={ILLUSTRATIONS.customVaccine}
                count={(vaxData?.customVaccines || []).length}
                onPress={() => setSubPage('customVaccines')}
              />
              <SummaryLinkCard
                title={t(lang, 'chronologicalCalendarTitle')}
                subtitle={t(lang, 'timelineShortSub')}
                imageSource={ILLUSTRATIONS.vaccineTimeline}
                count={(vaxData?.governmentSchedule || []).length + (vaxData?.customVaccines || []).length}
                onPress={() => setSubPage('vaxTimeline')}
              />
            </>
          ) : null}

          {/* GROWTH TRACKING TAB */}
          {subTab === 'growth' ? (
            <>
              <InfoNotice text={t(lang, 'growthDisclaimer')} tone="info" />
              <Card>
                <SectionTitle
                  title={t(lang, 'growthTracking')}
                  subtitle={t(lang, 'growthShortSub')}
                  right={
                    <HeaderActionButton
                      label={`+ ${t(lang, 'add')}`}
                      onPress={() => setGrowthOpen(true)}
                    />
                  }
                />
                <SegmentedTabs
                  value={growthChartMode}
                  onChange={(v) => setGrowthChartMode(v as 'weight' | 'height')}
                  style={{ marginBottom: 8 }}
                  options={[
                    { value: 'weight', label: t(lang, 'weightChartTab') },
                    { value: 'height', label: t(lang, 'heightChartTab') },
                  ]}
                />
                {renderWhoChart(growthChartMode)}
              </Card>

              <SummaryLinkCard
                title={t(lang, 'growthRecordsTitle')}
                subtitle={t(lang, 'growthShortSub')}
                imageSource={ILLUSTRATIONS.childGrowth}
                count={(growthData?.records || []).length}
                onPress={() => setSubPage('growthRecords')}
              />
              <SummaryLinkCard
                title={t(lang, 'devMilestonesTitle')}
                subtitle={t(lang, 'devMilestonesSub')}
                imageSource={ILLUSTRATIONS.devMilestones}
                count={(growthData?.developmentalMilestonesInfo || []).length}
                onPress={() => setSubPage('devMilestones')}
              />
            </>
          ) : null}

          {subTab === 'appointments' ? (
            <AppointmentsSummaryCard ctrl={apptCtrl} onPress={() => setSubPage('appointments')} />
          ) : null}
        </>
      ) : null}
    </KeyboardAwareScrollView>
    );
  };

  if (loading) {
    return (
      <View style={styles.loaderCenter}>
        <AlphaMomLoader label={t(lang, 'mod_children')} subtitle={t(lang, 'loading')} />
      </View>
    );
  }

  return (
    <>
      {renderView()}

      {/* CHILD PROFILE MODAL */}
      <FormModal
        visible={childModalOpen}
        onRequestClose={() => setChildModalOpen(false)}
        header={
          <DialogHeader
            title={editingChildId ? t(lang, 'editChildProfile') : t(lang, 'addChildProfile')}
            subtitle={t(lang, 'fillDetailsSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setChildModalOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={savingChild ? t(lang, 'loading') : t(lang, 'save')}
              onPress={saveChild}
              disabled={savingChild}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        {childSaveError ? <InfoNotice text={childSaveError} tone="error" /> : null}
        <AvatarPickerSection
          lang={lang}
          label={t(lang, 'babyPhotoAvatarLabel')}
          value={cAvatarUrl}
          presets={BABY_AVATAR_PRESETS}
          defaultPresetId="preset:baby_classic"
          onChange={setCAvatarUrl}
        />
        <LabeledInput
          label={`${t(lang, 'childName')} *`}
          value={cName}
          error={childErrors.cName}
          onChangeText={(val) => {
            setCName(val);
            if (val.trim()) setChildErrors((p) => ({ ...p, cName: '' }));
          }}
        />
        <DatePickerField
          label={`${t(lang, 'dob')} *`}
          value={cDob}
          error={childErrors.cDob}
          onChange={(val) => {
            setCDob(val);
            if (val) setChildErrors((p) => ({ ...p, cDob: '' }));
          }}
        />
        <SelectDropdown
          label={t(lang, 'gender')}
          value={cGender}
          options={[
            { value: 'female', label: t(lang, 'genderFemale') },
            { value: 'male', label: t(lang, 'genderMale') },
            { value: 'other', label: t(lang, 'genderOther') },
          ]}
          onChange={(v) => setCGender(v as 'female' | 'male' | 'other')}
        />
        <CollapsibleSection
          title={t(lang, 'advBirthDetails')}
          subtitle={t(lang, 'advBirthDetailsSub')}
          badgeText={`${[cWeight, cHeight, cBlood, cPed, cHosp, cHist].filter((x) => x.trim()).length + (cJeEndemic ? 1 : 0)} ${t(lang, 'filledSuffix')}`}
        >
          <LabeledInput
            label={t(lang, 'birthWeight')}
            value={cWeight}
            error={childErrors.cWeight}
            onChangeText={(val) => {
              setCWeight(val);
              setChildErrors((p) => ({ ...p, cWeight: '' }));
            }}
            keyboardType="decimal-pad"
            placeholder="e.g., 3.2"
          />
          <LabeledInput
            label={t(lang, 'birthHeight')}
            value={cHeight}
            error={childErrors.cHeight}
            onChangeText={(val) => {
              setCHeight(val);
              setChildErrors((p) => ({ ...p, cHeight: '' }));
            }}
            keyboardType="decimal-pad"
            placeholder="e.g., 50"
          />
          <LabeledInput label={t(lang, 'bloodGroup')} value={cBlood} onChangeText={setCBlood} />
          <LabeledInput label={t(lang, 'pediatrician')} value={cPed} onChangeText={setCPed} />
          <LabeledInput label={t(lang, 'hospitalDetailsLabel')} value={cHosp} onChangeText={setCHosp} />
          <LabeledInput label={t(lang, 'medicalHistoryOpt')} value={cHist} onChangeText={setCHist} multiline />
          <TouchableOpacity onPress={() => setCJeEndemic(!cJeEndemic)} style={styles.checkRow}>
            <View style={[styles.checkbox, cJeEndemic && styles.checkboxChecked]}>
              {cJeEndemic ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
            </View>
            <Text style={{ flex: 1, fontSize: 12.5, color: COLORS.ink }}>
              {t(lang, 'jeEndemicDistrict')} {t(lang, 'jeEndemicInclude')}
            </Text>
          </TouchableOpacity>
        </CollapsibleSection>
      </FormModal>

      {/* CUSTOM VACCINE MODAL */}
      <FormModal
        visible={customVaxOpen}
        onRequestClose={() => setCustomVaxOpen(false)}
        header={
          <DialogHeader
            title={editingVaxId ? t(lang, 'editCustomVaccine') : t(lang, 'addCustomVaccine')}
            subtitle={t(lang, 'customVaxShortSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCustomVaxOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton
              label={savingVax ? t(lang, 'loading') : t(lang, 'save')}
              onPress={saveCustomVaccine}
              disabled={savingVax}
              style={{ flex: 1 }}
            />
          </View>
        }
      >
        {vaxSaveError ? <InfoNotice text={vaxSaveError} tone="error" /> : null}
        <LabeledInput
          label={t(lang, 'vaccineNameReq')}
          value={vName}
          error={vaxErrors.vName}
          onChangeText={(val) => {
            setVName(val);
            if (val.trim()) setVaxErrors((p) => ({ ...p, vName: '' }));
          }}
          placeholder="e.g., Influenza / Typhoid / Chickenpox"
        />
        <LabeledInput label={t(lang, 'doseNumberReq')} value={vDose} onChangeText={setVDose} />
        <DatePickerField
          label={t(lang, 'recommendedVaxDateReq')}
          value={vDate}
          error={vaxErrors.vDate}
          onChange={(val) => {
            setVDate(val);
            if (val) setVaxErrors((p) => ({ ...p, vDate: '' }));
          }}
        />
        <LabeledInput label={t(lang, 'childAgeAtVaxReq')} value={vAge} onChangeText={setVAge} placeholder="e.g., 6 Months / 15 Months" />
        <CollapsibleSection
          title={t(lang, 'advCustomVaxTitle')}
          subtitle={t(lang, 'advCustomVaxSub')}
          badgeText={`${[vBrand, vClinic, vDoc, vNotes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
        >
          <LabeledInput label={t(lang, 'brandName')} value={vBrand} onChangeText={setVBrand} />
          <DatePickerField label={t(lang, 'reminderDateLabel')} value={vRemDate} initialFocusDate={vDate} onChange={setVRemDate} optional />
          <LabeledInput label={t(lang, 'hospitalClinicOpt')} value={vClinic} onChangeText={setVClinic} />
          <LabeledInput label={t(lang, 'doctorNameOpt')} value={vDoc} onChangeText={setVDoc} />
          <LabeledInput label={t(lang, 'notes')} value={vNotes} onChangeText={setVNotes} multiline />
        </CollapsibleSection>
      </FormModal>

      {/* MARK COMPLETED MODAL */}
      <FormModal
        visible={Boolean(completeModalVax)}
        animationType="none"
        onRequestClose={() => setCompleteModalVax(null)}
        header={
          <DialogHeader
            title={`${t(lang, 'markCompleted')}: ${completeModalVax?.vaccineName || ''}`}
            subtitle={t(lang, 'fillDetailsSub')}
          />
        }
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setCompleteModalVax(null)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={submitCompleteVaccine} style={{ flex: 1 }} />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'actualDate')} value={actualDate} onChange={setActualDate} />
        <CollapsibleSection
          title={t(lang, 'advClinicDetails')}
          subtitle={t(lang, 'advClinicDetailsSub')}
          badgeText={`${[compClinic, compDoc].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
        >
          <LabeledInput label={t(lang, 'vaxCentreHospital')} value={compClinic} onChangeText={setCompClinic} />
          <LabeledInput label={t(lang, 'doctorName')} value={compDoc} onChangeText={setCompDoc} />
        </CollapsibleSection>
      </FormModal>

      {/* ADD GROWTH MEASUREMENT MODAL */}
      <FormModal
        visible={growthOpen}
        animationType="none"
        onRequestClose={() => setGrowthOpen(false)}
        header={<DialogHeader title={t(lang, 'addMeasurement')} subtitle={t(lang, 'growthShortSub')} />}
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setGrowthOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={saveGrowth} style={{ flex: 1 }} />
          </View>
        }
      >
        <DatePickerField label={t(lang, 'date')} value={gDate} onChange={setGDate} />
        <LabeledInput label={t(lang, 'weightKgLabel')} value={gWeight} onChangeText={setGWeight} keyboardType="numeric" />
        <LabeledInput label={t(lang, 'heightCmLabel')} value={gHeight} onChangeText={setGHeight} keyboardType="numeric" />
        <CollapsibleSection
          title={t(lang, 'additionalNotesTitle')}
          badgeText={gNotes.trim() ? `1 ${t(lang, 'filledSuffix')}` : undefined}
        >
          <LabeledInput label={t(lang, 'notes')} value={gNotes} onChangeText={setGNotes} multiline />
        </CollapsibleSection>
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteVaxTargetId)}
        title={t(lang, 'confirmDelete')}
        message={t(lang, 'deleteCustomVaxConfirm')}
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteVaxTargetId(null)}
        onConfirm={confirmDeleteCustomVaccine}
      />
      <AppointmentsModals ctrl={apptCtrl} />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.appBg },
  content: { padding: 16, paddingBottom: NAV_CLEARANCE },
  subPageScrollBody: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: NAV_CLEARANCE },
  subPageItemCard: {
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: RADII.md,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  heroCard: { borderWidth: 1.5, borderColor: COLORS.peach },
  heroIllus: { width: 52, height: 52, borderRadius: 15, backgroundColor: '#FFF3E8' },
  heroTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.ink },
  shellSection: { width: '100%', maxWidth: 520, alignSelf: 'center' },
  childChipRow: { gap: 8, paddingVertical: 2 },
  childChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    borderRadius: RADII.pill,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    justifyContent: 'center',
  },
  childChipActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  childChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12.5, color: COLORS.ink },
  childChipTxtActive: { color: '#FFFFFF' },
  filterChipRow: { gap: 6, paddingVertical: 2 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    minHeight: 36,
    borderRadius: RADII.pill,
    backgroundColor: PALETTE.grey[100],
    borderWidth: 1,
    borderColor: PALETTE.grey[300],
    justifyContent: 'center',
  },
  filterChipActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  filterChipTxt: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: PALETTE.grey[700] },
  filterChipTxtActive: { color: '#FFFFFF' },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  muted: { fontFamily: FONT_FAMILY.regular, fontSize: 13, color: PALETTE.grey[700] },
  bold: { fontFamily: FONT_FAMILY.bold, fontSize: 14.5, color: COLORS.ink, flexShrink: 1 },
  meta: { fontFamily: FONT_FAMILY.regular, fontSize: 12.5, color: PALETTE.grey[700], marginTop: 3 },
  profileSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  selectedChildTabsWrap: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: PALETTE.grey[200],
  },
  childSummaryIllus: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#FFF3E8',
  },
  editBtn: {
    backgroundColor: COLORS.softAqua,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.sm,
  },
  editBtnText: { fontFamily: FONT_FAMILY.bold, fontSize: 12, color: COLORS.deepTeal },
  vaxCard: {
    backgroundColor: PALETTE.grey[50],
    borderRadius: RADII.md,
    padding: 11,
    marginBottom: 9,
    borderWidth: 1,
    borderColor: PALETTE.grey[200],
  },
  completeBtn: {
    backgroundColor: PALETTE.success.lighter,
    paddingHorizontal: 12,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    borderRadius: RADII.sm,
    alignSelf: 'flex-start',
    marginTop: 7,
  },
  completeBtnText: { fontFamily: FONT_FAMILY.bold, color: PALETTE.success.darker, fontSize: 12 },
  modalTitle: { fontFamily: FONT_FAMILY.extraBold, fontSize: 18, color: COLORS.deepTeal, marginBottom: 12 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: COLORS.pastelTeal, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  loaderCenter: {
    flex: 1,
    backgroundColor: COLORS.appBg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
});
