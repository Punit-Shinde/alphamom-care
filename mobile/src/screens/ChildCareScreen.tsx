import React, { useCallback, useEffect, useState } from 'react';
import {
  Keyboard,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { apiRequest } from '../api/client';
import { AppointmentsManager } from '../components/AppointmentsModal';
import {
  Card,
  ConfirmDialog,
  FormModal,
  InfoNotice,
  KeyboardAwareScrollView,
  LabeledInput,
  PillBadge,
  PrimaryButton,
  SectionTitle,
} from '../components/CommonUI';
import { DatePickerField } from '../components/DateTimePickers';
import { t, type Language } from '../i18n/translations';
import { useDateTimePrefs } from '../preferences/dateTimePrefs';
import { COLORS, RADII } from '../theme';

export function ChildCareScreen({ lang }: { lang: Language }) {
  const { formatDate } = useDateTimePrefs();
  const [children, setChildren] = useState<any[]>([]);
  const [selectedChildId, setSelectedChildId] = useState<string | null>(null);
  const [vaxData, setVaxData] = useState<any>(null);
  const [growthData, setGrowthData] = useState<any>(null);
  const [subTab, setSubTab] = useState<'vaccines' | 'growth' | 'appointments'>('vaccines');
  const [statusFilter, setStatusFilter] = useState<'all' | 'upcoming' | 'due' | 'completed' | 'missed' | 'catchup'>('all');
  const [vaxViewMode, setVaxViewMode] = useState<'list' | 'calendar'>('list');
  const [growthChartMode, setGrowthChartMode] = useState<'weight' | 'height'>('weight');

  // Child Profile Modal
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [editingChildId, setEditingChildId] = useState<string | null>(null);
  const [cName, setCName] = useState('');
  const [cDob, setCDob] = useState(new Date().toISOString().slice(0, 10));
  const [cGender, setCGender] = useState<'female' | 'male' | 'other' | ''>('');
  const [cWeight, setCWeight] = useState('');
  const [cHeight, setCHeight] = useState('');
  const [cBlood, setCBlood] = useState('');
  const [cPed, setCPed] = useState('');
  const [cHosp, setCHosp] = useState('');
  const [cHist, setCHist] = useState('');
  const [cJeEndemic, setCJeEndemic] = useState(false);

  // Custom Vaccine Modal
  const [customVaxOpen, setCustomVaxOpen] = useState(false);
  const [editingVaxId, setEditingVaxId] = useState<string | null>(null);
  const [vName, setVName] = useState('');
  const [vBrand, setVBrand] = useState('');
  const [vDose, setVDose] = useState('Dose 1');
  const [vDate, setVDate] = useState(new Date().toISOString().slice(0, 10));
  const [vAge, setVAge] = useState('');
  const [vRemDate, setVRemDate] = useState(new Date().toISOString().slice(0, 10));
  const [vClinic, setVClinic] = useState('');
  const [vDoc, setVDoc] = useState('');
  const [vNotes, setVNotes] = useState('');

  // Complete Vaccine Modal
  const [completeModalVax, setCompleteModalVax] = useState<any>(null);
  const [actualDate, setActualDate] = useState(new Date().toISOString().slice(0, 10));
  const [compClinic, setCompClinic] = useState('');
  const [compDoc, setCompDoc] = useState('');

  // Growth Measurement Modal
  const [growthOpen, setGrowthOpen] = useState(false);
  const [gDate, setGDate] = useState(new Date().toISOString().slice(0, 10));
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

  const loadChildren = useCallback(async () => {
    try {
      const res = await apiRequest<{ children: any[] }>('/children');
      setChildren(res.children || []);
      if (res.children?.length && !selectedChildId) {
        setSelectedChildId(res.children[0].id);
      }
    } catch {
      // ignore
    }
  }, [selectedChildId]);

  const loadChildDetails = useCallback(async (cid: string) => {
    try {
      const [vRes, gRes] = await Promise.all([
        apiRequest(`/children/${cid}/vaccines`),
        apiRequest(`/children/${cid}/growth`),
      ]);
      setVaxData(vRes);
      setGrowthData(gRes);
    } catch {
      // ignore
    }
  }, []);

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
    setCDob(new Date().toISOString().slice(0, 10));
    setCGender('');
    setCWeight('');
    setCHeight('');
    setCBlood('');
    setCPed('');
    setCHosp('');
    setCHist('');
    setCJeEndemic(false);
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

  const renderChronologicalCalendarView = () => {
    const gov = filterList(vaxData?.governmentSchedule || []).map((v: any) => ({ ...v, groupLabel: 'Gov NIS' }));
    const custom = filterList(vaxData?.customVaccines || []).map((v: any) => ({ ...v, groupLabel: 'Custom' }));
    const combined = [...gov, ...custom].sort((a, b) => a.recommendedDate.localeCompare(b.recommendedDate));

    const byMonth = new Map<string, any[]>();
    for (const item of combined) {
      const ym = item.recommendedDate.slice(0, 7);
      if (!byMonth.has(ym)) byMonth.set(ym, []);
      byMonth.get(ym)!.push(item);
    }

    return (
      <Card>
        <SectionTitle
          title={t(lang, 'chronologicalCalendarTitle')}
          subtitle="Government Schedule and Parent Custom Vaccines clearly separated by badge"
        />
        {combined.length === 0 ? (
          <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
        ) : (
          Array.from(byMonth.entries()).map(([ym, items]) => (
            <View key={ym} style={{ marginBottom: 12 }}>
              <Text style={[styles.bold, { color: COLORS.deepTeal, marginBottom: 6 }]}>{ym}</Text>
              {items.map((v: any) => (
                <View key={v.id} style={styles.vaxCard}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.bold, { flexShrink: 1, flexGrow: 1 }]}>{v.vaccineName}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                      <PillBadge label={v.groupLabel} tone={v.sourceType === 'government' ? 'teal' : 'peach'} />
                      {v.isCatchUp ? <PillBadge label="CATCH-UP" tone="warning" /> : null}
                      <PillBadge
                        label={v.status.toUpperCase()}
                        tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'teal'}
                      />
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    Due: {formatDate(v.recommendedDate)} ({v.recommendedAgeLabel})
                    {v.actualDate ? ` • Given: ${formatDate(v.actualDate)}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          ))
        )}
      </Card>
    );
  };

  const renderWhoChart = (mode: 'weight' | 'height') => {
    const ref: any[] = growthData?.whoReference || [];
    const recs: any[] = growthData?.records || [];
    if (!ref.length || !selectedChild) return null;

    const W = 310;
    const H = 175;
    const padL = 38;
    const padB = 24;
    const padT = 14;
    const padR = 12;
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
      <View style={{ alignItems: 'center', marginVertical: 10 }}>
        <Svg width={W} height={H}>
          <Line x1={padL} y1={padT} x2={padL} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
          <Line x1={padL} y1={H - padB} x2={W - padR} y2={H - padB} stroke={COLORS.aquaBorder} strokeWidth="1.2" />
          <Polyline points={plus2Pts} fill="none" stroke={COLORS.peach} strokeWidth="1.8" strokeDasharray="4 3" />
          <Polyline points={medianPts} fill="none" stroke={COLORS.pastelTeal} strokeWidth="2.2" />
          <Polyline points={min2Pts} fill="none" stroke={COLORS.lightPink} strokeWidth="1.8" strokeDasharray="4 3" />
          {childPoints.map((pt, idx) => (
            <Circle key={idx} cx={pt.x} cy={pt.y} r="4.5" fill={COLORS.deepTeal} />
          ))}
          <SvgText x={padL} y={H - 6} fontSize="9" fill={COLORS.inkMuted}>0m</SvgText>
          <SvgText x={toX(24) - 8} y={H - 6} fontSize="9" fill={COLORS.inkMuted}>24m</SvgText>
          <SvgText x={W - 28} y={H - 6} fontSize="9" fill={COLORS.inkMuted}>60m</SvgText>
          <SvgText x={2} y={padT + 6} fontSize="9" fill={COLORS.inkMuted}>{mode === 'weight' ? '26kg' : '125cm'}</SvgText>
          <SvgText x={2} y={H - padB} fontSize="9" fill={COLORS.inkMuted}>{mode === 'weight' ? '0kg' : '40cm'}</SvgText>
        </Svg>
        <Text style={styles.meta}>Teal line: WHO Median • Dashed: ±2SD • Dots: {selectedChild.name}</Text>
      </View>
    );
  };

  return (
    <KeyboardAwareScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Multiple Child Profile Switcher */}
      <Card>
        <View style={styles.rowBetween}>
          <SectionTitle title="Child Profiles" />
          <PrimaryButton label={`+ ${t(lang, 'add')}`} onPress={openNewChild} style={{ paddingVertical: 8, paddingHorizontal: 14 }} />
        </View>
        {children.length === 0 ? (
          <Text style={styles.muted}>Add a child profile to unlock MoHFW/Maharashtra vaccination & WHO growth tracking.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {children.map((ch) => (
                <TouchableOpacity
                  key={ch.id}
                  onPress={() => setSelectedChildId(ch.id)}
                  style={[styles.childChip, selectedChildId === ch.id && styles.childChipActive]}
                >
                  <Text style={[styles.childChipText, selectedChildId === ch.id && styles.childChipTextActive]}>
                    {ch.name} ({formatDate(ch.dob)})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </ScrollView>
        )}

        {selectedChild ? (
          <View style={styles.profileSummary}>
            <View style={{ flex: 1 }}>
              <Text style={styles.bold}>{selectedChild.name}</Text>
              <Text style={styles.meta}>
                DOB: {formatDate(selectedChild.dob)} {selectedChild.gender ? `• ${selectedChild.gender}` : ''} {selectedChild.bloodGroup ? `• ${selectedChild.bloodGroup}` : ''}
              </Text>
              {selectedChild.pediatricianName ? (
                <Text style={styles.meta}>Pediatrician: {selectedChild.pediatricianName}</Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={() => openEditChild(selectedChild)} style={styles.editBtn}>
              <Text style={styles.editBtnText}>{t(lang, 'edit')}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </Card>

      {selectedChild ? (
        <>
          {/* Module Sub-Tabs */}
          <View style={styles.tabRow}>
            {(
              [
                { k: 'vaccines', l: 'Vaccinations' },
                { k: 'growth', l: 'Growth & Milestones' },
                { k: 'appointments', l: 'Pediatric Visits' },
              ] as const
            ).map((tb) => (
              <TouchableOpacity
                key={tb.k}
                onPress={() => setSubTab(tb.k)}
                style={[styles.tabPill, subTab === tb.k && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, subTab === tb.k && styles.tabTextActive]}>{tb.l}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* VACCINATIONS TAB */}
          {subTab === 'vaccines' ? (
            <>
              <View style={styles.tabRow}>
                {(['list', 'calendar'] as const).map((vm) => (
                  <TouchableOpacity
                    key={vm}
                    onPress={() => setVaxViewMode(vm)}
                    style={[styles.tabPill, vaxViewMode === vm && styles.tabPillActive]}
                  >
                    <Text style={[styles.tabText, vaxViewMode === vm && styles.tabTextActive]}>
                      {vm === 'list' ? t(lang, 'separatedListView') : t(lang, 'calendarTimelineView')}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.filterRow}>
                {(['all', 'upcoming', 'due', 'completed', 'missed', 'catchup'] as const).map((st) => (
                  <TouchableOpacity
                    key={st}
                    onPress={() => setStatusFilter(st)}
                    style={[styles.filterChip, statusFilter === st && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, statusFilter === st && styles.filterTextActive]}>
                      {st.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {vaxViewMode === 'calendar' ? renderChronologicalCalendarView() : null}

              {/* SECTION 1: GOVERNMENT NATIONAL IMMUNIZATION SCHEDULE */}
              {vaxViewMode === 'list' ? (
                <>
              <Card>
                <SectionTitle title={t(lang, 'govScheduleHeading')} />
                {vaxData?.governmentMetadata ? (
                  <InfoNotice
                    text={`Source: ${vaxData.governmentMetadata.sourceName}\nLast Updated: ${vaxData.governmentMetadata.lastUpdated}\n${vaxData.governmentMetadata.nonEndorsementNotice}`}
                    tone="aqua"
                  />
                ) : null}

                {filterList(vaxData?.governmentSchedule || []).map((v: any) => (
                  <View key={v.id} style={styles.vaxCard}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.bold}>{v.vaccineName}</Text>
                      <PillBadge
                        label={v.status.toUpperCase()}
                        tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : v.status === 'due' ? 'warning' : 'teal'}
                      />
                    </View>
                    <Text style={styles.meta}>
                      Age: {v.recommendedAgeLabel} • Due: {formatDate(v.recommendedDate)}
                      {v.actualDate ? ` • Given: ${formatDate(v.actualDate)}` : ''}
                    </Text>
                    {v.status !== 'completed' ? (
                      <TouchableOpacity
                        onPress={() => {
                          setCompleteModalVax(v);
                          setActualDate(new Date().toISOString().slice(0, 10));
                          setCompClinic(selectedChild.hospitalName || '');
                          setCompDoc(selectedChild.pediatricianName || '');
                        }}
                        style={styles.completeBtn}
                      >
                        <Text style={styles.completeBtnText}>✓ {t(lang, 'markCompleted')}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                ))}
              </Card>

              {/* SECTION 2: ADDITIONAL VACCINES MANUALLY ADDED BY PARENTS */}
              <Card>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <SectionTitle
                      title={t(lang, 'customScheduleHeading')}
                      subtitle="Entered manually per your pediatrician / RMP. Separate from Government schedule."
                    />
                  </View>
                </View>
                <PrimaryButton
                  label={`+ ${t(lang, 'addCustomVaccine')}`}
                  tone="peach"
                  onPress={() => {
                    setEditingVaxId(null);
                    setVName('');
                    setVBrand('');
                    setVDose('Dose 1');
                    setVDate(new Date().toISOString().slice(0, 10));
                    setVAge('');
                    setVRemDate(new Date().toISOString().slice(0, 10));
                    setVClinic(selectedChild.hospitalName || '');
                    setVDoc(selectedChild.pediatricianName || '');
                    setVNotes('');
                    setVaxErrors({});
                    setVaxSaveError('');
                    setCustomVaxOpen(true);
                  }}
                  style={{ marginBottom: 12 }}
                />

                {filterList(vaxData?.customVaccines || []).length === 0 ? (
                  <Text style={styles.muted}>{t(lang, 'noItemsYet')}</Text>
                ) : (
                  filterList(vaxData?.customVaccines || []).map((v: any) => (
                    <View key={v.id} style={[styles.vaxCard, { borderColor: COLORS.peach }]}>
                      <View style={styles.rowBetween}>
                        <Text style={styles.bold}>{v.vaccineName} ({v.doseNumber})</Text>
                        <PillBadge
                          label={v.status.toUpperCase()}
                          tone={v.status === 'completed' ? 'success' : v.status === 'missed' ? 'danger' : 'peach'}
                        />
                      </View>
                      <Text style={styles.meta}>
                        {v.brandName ? `Brand: ${v.brandName} • ` : ''}Age: {v.recommendedAgeLabel} • Date: {formatDate(v.recommendedDate)}
                      </Text>
                      {v.actualDate ? <Text style={styles.meta}>Actual Date: {formatDate(v.actualDate)}</Text> : null}
                      <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                        {v.status !== 'completed' ? (
                          <TouchableOpacity
                            onPress={() => {
                              setCompleteModalVax(v);
                              setActualDate(new Date().toISOString().slice(0, 10));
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
              </Card>
                </>
              ) : null}
            </>
          ) : null}

          {/* GROWTH TRACKING TAB */}
          {subTab === 'growth' ? (
            <>
              <InfoNotice text={t(lang, 'growthDisclaimer')} tone="peach" />
              <Card>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <SectionTitle title={t(lang, 'growthTracking')} />
                  </View>
                  <PrimaryButton
                    label={`+ ${t(lang, 'addMeasurement')}`}
                    onPress={() => setGrowthOpen(true)}
                    style={{ paddingVertical: 8, paddingHorizontal: 12 }}
                  />
                </View>
                <View style={styles.tabRow}>
                  {(['weight', 'height'] as const).map((gm) => (
                    <TouchableOpacity
                      key={gm}
                      onPress={() => setGrowthChartMode(gm)}
                      style={[styles.tabPill, growthChartMode === gm && styles.tabPillActive]}
                    >
                      <Text style={[styles.tabText, growthChartMode === gm && styles.tabTextActive]}>
                        {gm === 'weight' ? t(lang, 'weightChartTab') : t(lang, 'heightChartTab')}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {renderWhoChart(growthChartMode)}
                {(growthData?.records || []).map((r: any) => (
                  <View key={r.id} style={styles.vaxCard}>
                    <Text style={styles.bold}>{formatDate(r.recordedDate)}</Text>
                    <Text style={styles.meta}>
                      Weight: {r.weightKg ?? '—'} kg • Height: {r.heightCm ?? '—'} cm
                    </Text>
                  </View>
                ))}
              </Card>

              <Card>
                <SectionTitle title="Developmental Milestones (Informational)" />
                {(growthData?.developmentalMilestonesInfo || []).map((m: any) => (
                  <View key={m.ageRange} style={styles.vaxCard}>
                    <Text style={styles.bold}>{m.ageRange}</Text>
                    <Text style={styles.meta}>{m.items.join(' • ')}</Text>
                  </View>
                ))}
              </Card>
            </>
          ) : null}

          {subTab === 'appointments' ? (
            <AppointmentsManager lang={lang} defaultType="Pediatrician" childId={selectedChildId} />
          ) : null}
        </>
      ) : null}

      {/* CHILD PROFILE MODAL */}
      <FormModal visible={childModalOpen} onRequestClose={() => setChildModalOpen(false)}>
        <Text style={styles.modalTitle}>{editingChildId ? 'Edit Child Profile' : t(lang, 'addChildProfile')}</Text>
        {childSaveError ? <InfoNotice text={childSaveError} tone="pink" /> : null}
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
        <Text style={styles.fieldLabel}>{t(lang, 'gender')}</Text>
        <View style={styles.chipRow}>
          {(['female', 'male', 'other'] as const).map((g) => (
            <TouchableOpacity key={g} onPress={() => setCGender(g)} style={[styles.chip, cGender === g && styles.chipActive]}>
              <Text style={[styles.chipText, cGender === g && styles.chipTextActive]}>{g}</Text>
            </TouchableOpacity>
          ))}
        </View>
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
        <LabeledInput label="Hospital Details" value={cHosp} onChangeText={setCHosp} />
        <LabeledInput label="Medical History (Optional)" value={cHist} onChangeText={setCHist} multiline />
        <TouchableOpacity onPress={() => setCJeEndemic(!cJeEndemic)} style={styles.checkRow}>
          <View style={[styles.checkbox, cJeEndemic && styles.checkboxChecked]}>
            {cJeEndemic ? <Text style={{ color: '#FFF', fontWeight: '800' }}>✓</Text> : null}
          </View>
          <Text style={{ flex: 1, fontSize: 12.5, color: COLORS.ink }}>{t(lang, 'jeEndemicDistrict')} (includes JE-1 & JE-2)</Text>
        </TouchableOpacity>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setChildModalOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={savingChild ? t(lang, 'loading') : t(lang, 'save')}
            onPress={saveChild}
            disabled={savingChild}
            style={{ flex: 1 }}
          />
        </View>
      </FormModal>

      {/* CUSTOM VACCINE MODAL */}
      <FormModal visible={customVaxOpen} onRequestClose={() => setCustomVaxOpen(false)}>
        <Text style={styles.modalTitle}>{editingVaxId ? 'Edit Custom Vaccine' : t(lang, 'addCustomVaccine')}</Text>
        {vaxSaveError ? <InfoNotice text={vaxSaveError} tone="pink" /> : null}
        <LabeledInput
          label="Vaccine Name *"
          value={vName}
          error={vaxErrors.vName}
          onChangeText={(val) => {
            setVName(val);
            if (val.trim()) setVaxErrors((p) => ({ ...p, vName: '' }));
          }}
          placeholder="e.g., Influenza / Typhoid / Chickenpox"
        />
        <LabeledInput label="Brand Name (Optional)" value={vBrand} onChangeText={setVBrand} />
        <LabeledInput label="Recommended Dose Number *" value={vDose} onChangeText={setVDose} />
        <DatePickerField
          label="Recommended Vaccination Date *"
          value={vDate}
          error={vaxErrors.vDate}
          onChange={(val) => {
            setVDate(val);
            if (val) setVaxErrors((p) => ({ ...p, vDate: '' }));
          }}
        />
        <LabeledInput label="Child's Age at Vaccination *" value={vAge} onChangeText={setVAge} placeholder="e.g., 6 Months / 15 Months" />
        <DatePickerField label="Reminder Date" value={vRemDate} initialFocusDate={vDate} onChange={setVRemDate} optional />
        <LabeledInput label="Hospital or Clinic (Optional)" value={vClinic} onChangeText={setVClinic} />
        <LabeledInput label="Doctor Name (Optional)" value={vDoc} onChangeText={setVDoc} />
        <LabeledInput label={t(lang, 'notes')} value={vNotes} onChangeText={setVNotes} multiline />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setCustomVaxOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton
            label={savingVax ? t(lang, 'loading') : t(lang, 'save')}
            onPress={saveCustomVaccine}
            disabled={savingVax}
            style={{ flex: 1 }}
          />
        </View>
      </FormModal>

      {/* MARK COMPLETED MODAL */}
      <FormModal visible={Boolean(completeModalVax)} animationType="fade" onRequestClose={() => setCompleteModalVax(null)}>
        <Text style={styles.modalTitle}>{t(lang, 'markCompleted')}: {completeModalVax?.vaccineName}</Text>
        <DatePickerField label={t(lang, 'actualDate')} value={actualDate} onChange={setActualDate} />
        <LabeledInput label="Vaccination Centre / Hospital" value={compClinic} onChangeText={setCompClinic} />
        <LabeledInput label={t(lang, 'doctorName')} value={compDoc} onChangeText={setCompDoc} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setCompleteModalVax(null)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={submitCompleteVaccine} style={{ flex: 1 }} />
        </View>
      </FormModal>

      {/* ADD GROWTH MEASUREMENT MODAL */}
      <FormModal visible={growthOpen} animationType="fade" onRequestClose={() => setGrowthOpen(false)}>
        <Text style={styles.modalTitle}>{t(lang, 'addMeasurement')}</Text>
        <DatePickerField label={t(lang, 'date')} value={gDate} onChange={setGDate} />
        <LabeledInput label="Weight (kg)" value={gWeight} onChangeText={setGWeight} keyboardType="numeric" />
        <LabeledInput label="Height (cm)" value={gHeight} onChangeText={setGHeight} keyboardType="numeric" />
        <LabeledInput label={t(lang, 'notes')} value={gNotes} onChangeText={setGNotes} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="outline" onPress={() => setGrowthOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={saveGrowth} style={{ flex: 1 }} />
        </View>
      </FormModal>

      <ConfirmDialog
        visible={Boolean(deleteVaxTargetId)}
        title={t(lang, 'confirmDelete')}
        message="Delete this custom vaccine?"
        confirmLabel={t(lang, 'delete')}
        cancelLabel={t(lang, 'cancel')}
        onCancel={() => setDeleteVaxTargetId(null)}
        onConfirm={confirmDeleteCustomVaccine}
      />
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.cream },
  content: { padding: 16, paddingBottom: 32 },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  muted: { fontSize: 13, color: COLORS.inkMuted },
  bold: { fontSize: 14.5, fontWeight: '700', color: COLORS.ink, flexShrink: 1 },
  meta: { fontSize: 12.5, color: COLORS.inkMuted, marginTop: 3 },
  childChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.cream,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  childChipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  childChipText: { fontSize: 12.5, fontWeight: '600', color: COLORS.inkMuted },
  childChipTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  profileSummary: { flexDirection: 'row', alignItems: 'center', marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  editBtn: { backgroundColor: COLORS.softAqua, paddingHorizontal: 12, paddingVertical: 6, borderRadius: RADII.sm },
  editBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.deepTeal },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 14 },
  tabPill: {
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    backgroundColor: '#FFF',
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
  tabText: { fontSize: 12.5, fontWeight: '700', color: COLORS.inkMuted, textAlign: 'center' },
  tabTextActive: { color: '#FFF' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  filterChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: RADII.pill, backgroundColor: '#FFF', borderWidth: 1, borderColor: COLORS.border },
  filterChipActive: { backgroundColor: COLORS.peach, borderColor: COLORS.peachDeep },
  filterText: { fontSize: 11, fontWeight: '700', color: COLORS.inkMuted },
  filterTextActive: { color: COLORS.peachDeep },
  vaxCard: { backgroundColor: COLORS.cream, borderRadius: RADII.md, padding: 11, marginBottom: 9, borderWidth: 1, borderColor: COLORS.border },
  completeBtn: { backgroundColor: COLORS.successBg, paddingHorizontal: 11, paddingVertical: 6, borderRadius: RADII.sm, alignSelf: 'flex-start', marginTop: 7 },
  completeBtnText: { color: COLORS.success, fontWeight: '700', fontSize: 12 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(30,52,59,0.5)', justifyContent: 'center', padding: 14 },
  modalCard: { backgroundColor: '#FFF', borderRadius: RADII.lg, padding: 16, maxHeight: '90%' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.ink, marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '700', color: COLORS.ink, marginBottom: 6 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADII.pill, backgroundColor: COLORS.cream, borderWidth: 1, borderColor: COLORS.border },
  chipActive: { backgroundColor: COLORS.softAqua, borderColor: COLORS.pastelTeal },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.inkMuted },
  chipTextActive: { color: COLORS.deepTeal, fontWeight: '800' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 8 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: COLORS.pastelTeal, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: COLORS.deepTeal, borderColor: COLORS.deepTeal },
});
