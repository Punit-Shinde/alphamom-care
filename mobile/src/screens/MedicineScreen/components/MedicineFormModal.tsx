import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CollapsibleSection,
  DialogHeader,
  FormModal,
  InfoNotice,
  LabeledInput,
  MultiSelectDropdown,
  PrimaryButton,
  SelectDropdown,
} from '../../../components/CommonUI';
import { DatePickerField } from '../../../components/DateTimePickers';
import { ALLOWED_ROUTES_OF_ADMINISTRATION, LEGACY_ROUTES_OF_ADMINISTRATION } from '@shared/medicineSchedule';
import { t, translateRouteOfAdmin, type Language } from '../../../i18n/translations';
import { COLORS } from '../../../theme';
import { FREQUENCY_OPTIONS, MEDICINE_FORMS, OTHER_UNITS, TABLET_QUANTITIES, WEEKDAYS } from '../utils';
import type { MedicineFormController } from '../hooks/useMedicineForm';
import { styles } from '../styles';
import { openCareChatScan } from '../../../ai/store';

export function MedicineFormModal({
  lang,
  medForm,
  childrenList = [],
  formatDate,
  formatTimeWithTag,
}: {
  lang: Language;
  medForm: MedicineFormController;
  childrenList?: { id: string; name: string }[];
  formatDate: (iso: string) => string;
  formatTimeWithTag: (hhmm: string) => string;
}) {
  const {
    formOpen,
    setFormOpen,
    editingId,
    medicineName,
    setMedicineName,
    brandName,
    setBrandName,
    category,
    setCategory,
    strength,
    setStrength,
    strengthUnknown,
    setStrengthUnknown,
    form,
    setForm,
    customForm,
    setCustomForm,
    routeOfAdministration,
    setRouteOfAdministration,
    tabletChoice,
    setTabletChoice,
    quantityValue,
    setQuantityValue,
    quantityUnit,
    setQuantityUnit,
    startDate,
    setStartDate,
    endDate,
    setEndDate,
    foodInstruction,
    setFoodInstruction,
    frequencyType,
    reminderTimes,
    setReminderTimes,
    setClockAddOpen,
    setCustomCalOpen,
    selectedWeekdays,
    setSelectedWeekdays,
    intervalDays,
    setIntervalDays,
    customIntervalMode,
    setCustomIntervalMode,
    intervalHours,
    setIntervalHours,
    activeDays,
    setActiveDays,
    restDays,
    setRestDays,
    monthDaysText,
    setMonthDaysText,
    customDatesText,
    setCustomDatesText,
    doctorName,
    setDoctorName,
    notes,
    setNotes,
    journeyContext,
    setJourneyContext,
    forMemberType,
    setForMemberType,
    forMemberId,
    setForMemberId,
    forMemberName,
    setForMemberName,
    formError,
    fieldErrors,
    clearFieldError,
    onSelectFrequency,
    saveMedicine,
  } = medForm;
  // A saved route is one of the choices, an old choice, or the text typed for "Other way"
  const isLegacyRoute = (LEGACY_ROUTES_OF_ADMINISTRATION as readonly string[]).includes(routeOfAdministration);
  const routeChoice =
    !routeOfAdministration || isLegacyRoute || (ALLOWED_ROUTES_OF_ADMINISTRATION as readonly string[]).includes(routeOfAdministration)
      ? routeOfAdministration
      : 'other';

  const personOptions =
    forMemberType === 'child'
      ? childrenList.map((c) => ({ value: c.id, label: c.name }))
      : [];

  return (
    <FormModal
      visible={formOpen}
      onRequestClose={() => setFormOpen(false)}
      header={
        <DialogHeader
          title={editingId ? t(lang, 'editMedicineTitle') : t(lang, 'addMedicine')}
          subtitle={t(lang, 'fillDetailsSub')}
        />
      }
      footer={
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => setFormOpen(false)} style={{ flex: 1 }} />
          <PrimaryButton label={t(lang, 'save')} onPress={saveMedicine} style={{ flex: 1 }} />
        </View>
      }
    >
      {formError ? <InfoNotice text={formError} tone="error" /> : null}

      {/* Faster way to add: photo of the prescription or bill, read by Alphi */}
      {!editingId ? (
        <PrimaryButton
          label={t(lang, 'scanBillBtn')}
          tone="outline"
          onPress={() => {
            setFormOpen(false);
            openCareChatScan();
          }}
          style={{ marginBottom: 10 }}
        />
      ) : null}

      {/* WHO IS THIS MEDICINE FOR (Visible outside Advanced Options) */}
      <Text style={styles.fieldLabel}>{t(lang, 'medForWhomLabel')}</Text>
      <View style={styles.chipWrap}>
        {(
          [
            { key: 'self', labelKey: 'medForSelf' },
            { key: 'child', labelKey: 'medForChild' },
          ] as const
        ).map((opt) => {
          const active = forMemberType === opt.key;
          return (
            <TouchableOpacity
              key={opt.key}
              activeOpacity={0.78}
              onPress={() => {
                setForMemberType(opt.key);
                if (opt.key === 'self') {
                  setForMemberId('');
                  setForMemberName('');
                } else if (opt.key === 'child' && childrenList.length > 0) {
                  setForMemberId(childrenList[0].id);
                  setForMemberName(childrenList[0].name);
                } else {
                  setForMemberId('');
                  setForMemberName('');
                }
              }}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{t(lang, opt.labelKey)}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {forMemberType === 'self' ? (
        <SelectDropdown
          label={t(lang, 'journeyContextLabel')}
          value={journeyContext}
          options={[
            { value: 'general', label: t(lang, 'status_all') },
            { value: 'pre_pregnancy', label: t(lang, 'sub_fertility') },
            { value: 'ivf', label: t(lang, 'sub_ivf') },
            { value: 'post_transfer', label: 'Transfer' },
            { value: 'iui', label: t(lang, 'sub_iui') },
            { value: 'pregnancy', label: t(lang, 'sub_pregnancy') },
          ]}
          onChange={setJourneyContext}
        />
      ) : personOptions.length > 0 ? (
        <SelectDropdown
          label={t(lang, 'selectPersonLabel')}
          value={forMemberId}
          options={personOptions}
          onChange={(id) => {
            setForMemberId(id);
            const found = childrenList.find((c) => c.id === id);
            setForMemberName(found?.name || '');
          }}
        />
      ) : (
        <LabeledInput
          label={t(lang, 'selectPersonLabel')}
          value={forMemberName}
          onChangeText={setForMemberName}
          placeholder={t(lang, 'childName')}
        />
      )}

      <LabeledInput
        label={`1. ${t(lang, 'medicineName')} *`}
        value={medicineName}
        onChangeText={(val) => {
          setMedicineName(val);
          if (val.trim()) clearFieldError('medicineName');
        }}
        error={fieldErrors.medicineName}
        placeholder={t(lang, 'phMedicineName')}
      />

      {/* 2. Strength (mg / power) with "Don't know" end icon button */}
      <LabeledInput
        label={`2. ${t(lang, 'medicineStrength')} *`}
        value={strengthUnknown ? t(lang, 'strengthDontKnow') : strength}
        editable={!strengthUnknown}
        onChangeText={(val) => {
          setStrength(val);
          if (val.trim()) clearFieldError('strength');
        }}
        error={fieldErrors.strength}
        placeholder={t(lang, 'phStrength')}
        rightAccessoryPadding={108}
        rightAccessory={
          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => {
              const next = !strengthUnknown;
              setStrengthUnknown(next);
              if (next) clearFieldError('strength');
            }}
            style={[styles.strengthEndBtn, strengthUnknown && styles.strengthEndBtnActive]}
          >
            <Ionicons
              name={strengthUnknown ? 'checkmark-circle' : 'help-circle-outline'}
              size={14}
              color={strengthUnknown ? '#FFFFFF' : COLORS.deepTeal}
            />
            <Text style={[styles.strengthEndBtnText, strengthUnknown && styles.strengthEndBtnTextActive]}>
              {t(lang, 'strengthDontKnow')}
            </Text>
          </TouchableOpacity>
        }
      />

      {/* 3. Medicine Form */}
      <SelectDropdown
        label={`3. ${t(lang, 'medicineForm')} *`}
        value={form}
        options={MEDICINE_FORMS.map((f) => ({ value: f, label: t(lang, `medForm_${f}` as any) }))}
        onChange={(f) => {
          setForm(f);
          if (f === 'Tablet') {
            setTabletChoice('1 Tablet');
            setQuantityValue('1');
            setQuantityUnit('Tablet');
          } else if (f === 'Capsule') {
            setQuantityUnit('Capsules');
          } else if (f === 'Syrup') {
            setQuantityUnit('ml');
          } else if (f === 'Injection') {
            setQuantityUnit('Injections');
          } else if (f === 'Drops') {
            setQuantityUnit('Drops');
          } else if (f === 'Sachet') {
            setQuantityUnit('Sachets');
          }
        }}
      />
      {form === 'Other' ? (
        <LabeledInput
          label={`${t(lang, 'customForm')} *`}
          value={customForm}
          onChangeText={(val) => {
            setCustomForm(val);
            if (val.trim()) clearFieldError('customForm');
          }}
          error={fieldErrors.customForm}
          placeholder={t(lang, 'customForm')}
        />
      ) : null}

      {/* 4. Quantity per Dose */}
      {form === 'Tablet' ? (
        <>
          <SelectDropdown
            label={`4. ${t(lang, 'quantityPerDose')} *`}
            value={tabletChoice}
            options={TABLET_QUANTITIES.map((tq) => ({
              value: tq,
              label: tq === 'Custom Quantity' ? t(lang, 'customQuantity') : `${tq.split(' ')[0]} ${t(lang, 'medForm_Tablet')}`,
            }))}
            onChange={(tq) => {
              setTabletChoice(tq);
              if (tq !== 'Custom Quantity') {
                const num = tq.split(' ')[0];
                setQuantityValue(num);
                setQuantityUnit(num === '1' ? 'Tablet' : 'Tablets');
              }
            }}
          />
          {tabletChoice === 'Custom Quantity' ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <LabeledInput label={t(lang, 'quantityPerDose')} value={quantityValue} onChangeText={setQuantityValue} placeholder="0.5 / 5" />
              </View>
              <View style={{ flex: 1 }}>
                <LabeledInput label={t(lang, 'medicineForm')} value={quantityUnit} onChangeText={setQuantityUnit} placeholder={t(lang, 'medForm_Tablet')} />
              </View>
            </View>
          ) : null}
        </>
      ) : (
        <>
          <SelectDropdown
            label={`4. ${t(lang, 'quantityPerDose')} *`}
            value={(OTHER_UNITS as readonly string[]).includes(quantityUnit) ? quantityUnit : 'Custom Units'}
            options={OTHER_UNITS.map((u) => ({
              value: u,
              label:
                u === 'Custom Units'
                  ? t(lang, 'customQuantity')
                  : u === 'Drops'
                    ? t(lang, 'medForm_Drops')
                    : u === 'Capsules'
                      ? t(lang, 'medForm_Capsule')
                      : u === 'Injections'
                        ? t(lang, 'medForm_Injection')
                        : u === 'Sachets'
                          ? t(lang, 'medForm_Sachet')
                          : u,
            }))}
            onChange={(u) => {
              if (u !== 'Custom Units') setQuantityUnit(u);
              else setQuantityUnit('');
            }}
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <LabeledInput label={t(lang, 'quantityPerDose')} value={quantityValue} onChangeText={setQuantityValue} placeholder="5" />
            </View>
            <View style={{ flex: 1 }}>
              <LabeledInput label={t(lang, 'medicineForm')} value={quantityUnit} onChangeText={setQuantityUnit} placeholder="ml" />
            </View>
          </View>
        </>
      )}

      {/* 5 & 6. Start and End Dates */}
      <DatePickerField
        label={`5. ${t(lang, 'startDate')} *`}
        value={startDate}
        error={fieldErrors.startDate}
        onChange={(val) => {
          setStartDate(val);
          if (val) clearFieldError('startDate');
          if (endDate && val && endDate < val) setEndDate('');
        }}
      />
      <DatePickerField
        label={`6. ${t(lang, 'endDate')} *`}
        value={endDate}
        initialFocusDate={startDate}
        minDate={startDate || undefined}
        error={fieldErrors.endDate}
        onChange={(val) => {
          setEndDate(val);
          if (val) clearFieldError('endDate');
        }}
      />

      {/* 7. FOOD INSTRUCTION DROPDOWN (NO PRE-SELECTION) */}
      <SelectDropdown
        label={`7. ${t(lang, 'foodInstruction')} *`}
        value={foodInstruction || ''}
        options={[
          { value: 'before_food', label: t(lang, 'beforeFood') },
          { value: 'after_food', label: t(lang, 'afterFood') },
          { value: 'no_instruction', label: t(lang, 'noFoodInstruction') },
        ]}
        onChange={(val) => {
          setFoodInstruction(val as 'before_food' | 'after_food' | 'no_instruction');
          clearFieldError('foodInstruction');
        }}
        error={fieldErrors.foodInstruction}
      />

      {/* 8. Reminder Frequency */}
      <SelectDropdown
        label={`8. ${t(lang, 'reminderFrequency')} *`}
        value={frequencyType}
        options={FREQUENCY_OPTIONS.map((fr) => ({ value: fr.key, label: t(lang, `freq_${fr.key}` as any) }))}
        onChange={onSelectFrequency}
      />

      {['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(frequencyType) ? (
        <MultiSelectDropdown
          label={t(lang, 'selectDaysOfWeek')}
          values={selectedWeekdays.map(String)}
          options={WEEKDAYS.map((_, idx) => ({ value: String(idx), label: t(lang, `wd_${idx}` as any) }))}
          onChange={(next) => setSelectedWeekdays(next.map(Number).sort((a, b) => a - b))}
        />
      ) : null}

      {['custom_alternate_day_interval', 'custom_number_of_days'].includes(frequencyType) ? (
        <LabeledInput label={t(lang, 'repeatEveryNDays')} value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
      ) : null}

      {frequencyType === 'custom_interval_based' ? (
        <View style={{ marginBottom: 4 }}>
          <SelectDropdown
            label={t(lang, 'intervalModeLabel')}
            value={customIntervalMode}
            options={[
              { value: 'days', label: t(lang, 'everyNDays') },
              { value: 'hours', label: t(lang, 'everyNHours') },
              { value: 'cycle', label: t(lang, 'activeRestDays') },
            ]}
            onChange={(v) => setCustomIntervalMode(v as 'days' | 'hours' | 'cycle')}
          />
          {customIntervalMode === 'days' ? (
            <LabeledInput label={t(lang, 'repeatEveryNDays')} value={intervalDays} onChangeText={setIntervalDays} keyboardType="numeric" />
          ) : customIntervalMode === 'hours' ? (
            <LabeledInput label={t(lang, 'repeatEveryNHours')} value={intervalHours} onChangeText={setIntervalHours} keyboardType="numeric" />
          ) : (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <LabeledInput label={t(lang, 'activeDaysLabel')} value={activeDays} onChangeText={setActiveDays} keyboardType="numeric" />
              </View>
              <View style={{ flex: 1 }}>
                <LabeledInput label={t(lang, 'restDaysLabel')} value={restDays} onChangeText={setRestDays} keyboardType="numeric" />
              </View>
            </View>
          )}
        </View>
      ) : null}

      {['once_a_month', 'custom_times_per_month'].includes(frequencyType) ? (
        <LabeledInput label={t(lang, 'monthDaysLabel')} value={monthDaysText} onChangeText={setMonthDaysText} />
      ) : null}

      {frequencyType === 'custom_date_based' ? (
        <View style={{ marginBottom: 12 }}>
          <Text style={styles.fieldLabel}>{t(lang, 'customDatesCalendar')}</Text>
          <View style={styles.chipWrap}>
            {customDatesText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .map((d) => (
                <TouchableOpacity
                  key={d}
                  onPress={() => {
                    const next = customDatesText
                      .split(',')
                      .map((s) => s.trim())
                      .filter((item) => item && item !== d);
                    setCustomDatesText(next.join(', '));
                  }}
                  style={[styles.chip, styles.chipActive]}
                >
                  <Text style={styles.chipTextActive}>{formatDate(d)} ✕</Text>
                </TouchableOpacity>
              ))}
          </View>
          <PrimaryButton
            label={t(lang, 'addDateCalendar')}
            tone="outline"
            onPress={() => setCustomCalOpen(true)}
            style={{ paddingVertical: 10 }}
          />
        </View>
      ) : null}

      {/* 9. Reminder Times (Strictly manual — NO default time pre-filled!) */}
      <Text style={styles.fieldLabel}>9. {t(lang, 'reminderTimes')} *</Text>
      {fieldErrors.reminderTimes ? <InfoNotice text={fieldErrors.reminderTimes} tone="error" /> : null}
      <View style={styles.chipWrap}>
        {reminderTimes.map((rt, i) => (
          <TouchableOpacity
            key={`${rt}-${i}`}
            onPress={() => {
              setReminderTimes(reminderTimes.filter((_, idx) => idx !== i));
            }}
            style={[styles.chip, styles.chipActive]}
          >
            <Text style={styles.chipTextActive}>{formatTimeWithTag(rt)} ✕</Text>
          </TouchableOpacity>
        ))}
      </View>
      <PrimaryButton
        label={`+ ${t(lang, 'addTime')}`}
        tone="outline"
        onPress={() => {
          clearFieldError('reminderTimes');
          setClockAddOpen(true);
        }}
        style={{ marginBottom: 12, paddingVertical: 10 }}
      />

      {/* Extra Details (Simple words; auto-scrolls when expanded) */}
      <CollapsibleSection
        title={t(lang, 'advMedDetails')}
        subtitle={t(lang, 'advMedDetailsSub')}
        badgeText={`${[routeOfAdministration, brandName, category, doctorName, notes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
      >
        <SelectDropdown
          label={t(lang, 'routeOfAdminLabel')}
          value={routeChoice}
          options={[
            { value: '', label: t(lang, 'optional') },
            ...ALLOWED_ROUTES_OF_ADMINISTRATION.map((r) => ({
              value: r,
              label: translateRouteOfAdmin(lang, r),
            })),
            // An older record keeps its old choice visible
            ...(isLegacyRoute ? [{ value: routeOfAdministration, label: translateRouteOfAdmin(lang, routeOfAdministration) }] : []),
          ]}
          onChange={setRouteOfAdministration}
        />
        {/* "Other way": the typed text is what gets saved and shown */}
        {routeChoice === 'other' ? (
          <LabeledInput
            label={t(lang, 'routeOtherLabel')}
            value={routeOfAdministration === 'other' ? '' : routeOfAdministration}
            onChangeText={(v) => setRouteOfAdministration(v.trim() ? v.slice(0, 80) : 'other')}
            placeholder={t(lang, 'routeOtherPlaceholder')}
          />
        ) : null}
        <LabeledInput label={`${t(lang, 'brandName')}`} value={brandName} onChangeText={setBrandName} placeholder={t(lang, 'optional')} />
        <LabeledInput label={`${t(lang, 'medicineCategory')}`} value={category} onChangeText={setCategory} />
        <LabeledInput label={`${t(lang, 'doctorName')} (${t(lang, 'optional')})`} value={doctorName} onChangeText={setDoctorName} />
        <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} multiline />
      </CollapsibleSection>
    </FormModal>
  );
}
