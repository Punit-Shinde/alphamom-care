import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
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
import { t, type Language } from '../../../i18n/translations';
import { FREQUENCY_OPTIONS, MEDICINE_FORMS, OTHER_UNITS, TABLET_QUANTITIES, WEEKDAYS } from '../utils';
import type { MedicineFormController } from '../hooks/useMedicineForm';
import { styles } from '../styles';

export function MedicineFormModal({
  lang,
  medForm,
  formatDate,
  formatTimeWithTag,
}: {
  lang: Language;
  medForm: MedicineFormController;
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
    form,
    setForm,
    customForm,
    setCustomForm,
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
    formError,
    fieldErrors,
    clearFieldError,
    onSelectFrequency,
    saveMedicine,
  } = medForm;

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

            <LabeledInput
              label={`1. ${t(lang, 'medicineName')} *`}
              value={medicineName}
              onChangeText={(val) => {
                setMedicineName(val);
                if (val.trim()) clearFieldError('medicineName');
              }}
              error={fieldErrors.medicineName}
              placeholder="e.g., Folic Acid"
            />
            <LabeledInput
              label={`2. ${t(lang, 'medicineStrength')} *`}
              value={strength}
              onChangeText={(val) => {
                setStrength(val);
                if (val.trim()) clearFieldError('strength');
              }}
              error={fieldErrors.strength}
              placeholder="e.g., 5 mg / 200 mg"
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

            {/* 9. Reminder Times */}
            <Text style={styles.fieldLabel}>9. {t(lang, 'reminderTimes')} *</Text>
            <View style={styles.chipWrap}>
              {reminderTimes.map((rt, i) => (
                <TouchableOpacity
                  key={`${rt}-${i}`}
                  onPress={() => {
                    if (reminderTimes.length > 1) {
                      setReminderTimes(reminderTimes.filter((_, idx) => idx !== i));
                    }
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
              onPress={() => setClockAddOpen(true)}
              style={{ marginBottom: 12, paddingVertical: 10 }}
            />

            {/* Advanced Medical & Prescription Details */}
            <CollapsibleSection
              title={t(lang, 'advMedDetails')}
              subtitle={t(lang, 'advMedDetailsSub')}
              badgeText={`${[brandName, category, doctorName, notes].filter((x) => x.trim()).length} ${t(lang, 'filledSuffix')}`}
            >
              <LabeledInput label={`${t(lang, 'brandName')}`} value={brandName} onChangeText={setBrandName} placeholder={t(lang, 'optional')} />
              <LabeledInput label={`${t(lang, 'medicineCategory')}`} value={category} onChangeText={setCategory} />
              <SelectDropdown
                label={t(lang, 'journeyContextLabel')}
                value={journeyContext}
                options={[
                  { value: 'general', label: t(lang, 'status_all') },
                  { value: 'pre_pregnancy', label: t(lang, 'sub_fertility') },
                  { value: 'ivf', label: t(lang, 'sub_ivf') },
                  { value: 'post_transfer', label: t(lang, 'sub_transfer') },
                  { value: 'iui', label: t(lang, 'sub_iui') },
                  { value: 'pregnancy', label: t(lang, 'sub_pregnancy') },
                  { value: 'child_care', label: t(lang, 'mod_children') },
                ]}
                onChange={setJourneyContext}
              />
              <LabeledInput label={`${t(lang, 'doctorName')} (${t(lang, 'optional')})`} value={doctorName} onChangeText={setDoctorName} />
              <LabeledInput label={t(lang, 'notes')} value={notes} onChangeText={setNotes} multiline />
            </CollapsibleSection>
    </FormModal>
  );
}
