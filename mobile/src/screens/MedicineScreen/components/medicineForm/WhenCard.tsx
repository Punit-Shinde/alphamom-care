import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import { AppIcon, LabeledInput, PrimaryButton } from '../../../../components/CommonUI';
import { t, type Language } from '../../../../i18n/translations';
import { timeOfDayIcon, type AppIconName } from '../../../../utils/appIcons';
import { DAILY_COUNTS, SCHEDULE_TABS, TAB_FREQUENCIES, dailyCountOf, tabOfFrequency, type ScheduleTab } from '../../formPresets';
import type { MedicineFormController } from '../../hooks/useMedicineForm';
import { WEEKDAYS } from '../../utils';
import { FieldError, FormCard, IconChip, formStyles as fs } from '../../../../components/FormKit';

const TAB_ICON: Record<ScheduleTab, AppIconName> = {
  daily: 'sched_daily',
  week: 'sched_week',
  every: 'sched_every',
  dates: 'sched_dates',
};
const TAB_LABEL: Record<ScheduleTab, string> = { daily: 'tabDaily', week: 'tabWeek', every: 'tabEvery', dates: 'tabDates' };
const FIXED_DAILY: Record<string, number> = { once_daily: 1, twice_daily: 2, three_times_daily: 3 };

/** Card 2: how often (four tabs that cover every schedule) and the reminder times. */
export function WhenCard({
  lang,
  f,
  formatDate,
  formatTimeWithTag,
}: {
  lang: Language;
  f: MedicineFormController;
  formatDate: (iso: string) => string;
  formatTimeWithTag: (hhmm: string) => string;
}) {
  const tab = tabOfFrequency(f.frequencyType);
  const freq = f.frequencyType;
  const dailyCount = dailyCountOf(freq, f.reminderTimes);
  // Twice Daily needs exactly its 2 times; other schedules may drop a time while one is left
  const minTimes = FIXED_DAILY[freq] ?? 1;
  const customDates = f.customDatesText
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const freqChips = (list: string[]) => (
    <View style={fs.wrap}>
      {list.map((x) => (
        <IconChip key={x} testID={`med-freq-${x}`} label={t(lang, `freq_${x}` as any)} on={freq === x} onPress={() => f.onSelectFrequency(x)} />
      ))}
    </View>
  );

  return (
    <FormCard step={2} title={t(lang, 'medCardWhen')} subtitle={t(lang, 'medCardWhenHintLine')}>
      <View style={fs.tabs} accessibilityRole="tablist">
        {SCHEDULE_TABS.map((x) => {
          const on = tab === x;
          return (
            <TouchableOpacity
              key={x}
              testID={`med-tab-${x}`}
              onPress={() => f.onSelectScheduleTab(x)}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              style={[fs.tab, on && fs.tabOn]}
            >
              <AppIcon name={TAB_ICON[x]} size={17} />
              <Text style={[fs.tabText, on && fs.tabTextOn]} numberOfLines={1}>
                {t(lang, TAB_LABEL[x] as any)}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {tab === 'daily' ? (
        <View style={fs.wrap}>
          {DAILY_COUNTS.map((n) => (
            <IconChip
              key={n}
              testID={`med-daily-${n}`}
              label={t(lang, 'timesPerDayChip' as any).replace('{n}', String(n))}
              on={dailyCount === n}
              onPress={() => f.setTimesPerDay(n)}
            />
          ))}
        </View>
      ) : null}

      {tab === 'week' ? (
        <>
          {freqChips(TAB_FREQUENCIES.week)}
          {['once_a_week', 'two_times_a_week', 'custom_times_per_week'].includes(freq) ? (
            <>
              <Text style={fs.label}>{t(lang, 'selectDaysOfWeek')}</Text>
              <View style={fs.wrap}>
                {WEEKDAYS.map((_, idx) => {
                  const on = f.selectedWeekdays.includes(idx);
                  return (
                    <IconChip
                      key={idx}
                      label={t(lang, `wd_${idx}` as any)}
                      on={on}
                      onPress={() =>
                        f.setSelectedWeekdays(
                          (on ? f.selectedWeekdays.filter((d) => d !== idx) : [...f.selectedWeekdays, idx]).sort((a, b) => a - b)
                        )
                      }
                    />
                  );
                })}
              </View>
              <FieldError text={f.fieldErrors.weekdays} />
            </>
          ) : null}
        </>
      ) : null}

      {tab === 'every' ? (
        <>
          {freqChips(TAB_FREQUENCIES.every.filter((x) => x !== 'custom_alternate_day_interval' || freq === x))}
          {['custom_alternate_day_interval', 'custom_number_of_days'].includes(freq) ? (
            <LabeledInput
              label={t(lang, 'repeatEveryNDays')}
              value={f.intervalDays}
              onChangeText={(v) => {
                f.setIntervalDays(v);
                f.clearFieldError('interval');
              }}
              error={f.fieldErrors.interval}
              keyboardType="numeric"
            />
          ) : null}
          {freq === 'custom_interval_based' ? (
            <>
              <View style={fs.wrap}>
                {(['days', 'hours', 'cycle'] as const).map((m) => (
                  <IconChip
                    key={m}
                    label={t(lang, m === 'days' ? 'everyNDays' : m === 'hours' ? 'everyNHours' : 'activeRestDays')}
                    on={f.customIntervalMode === m}
                    onPress={() => f.setCustomIntervalMode(m)}
                  />
                ))}
              </View>
              <FieldError text={f.fieldErrors.interval} />
              {f.customIntervalMode === 'days' ? (
                <LabeledInput label={t(lang, 'repeatEveryNDays')} value={f.intervalDays} onChangeText={f.setIntervalDays} keyboardType="numeric" />
              ) : f.customIntervalMode === 'hours' ? (
                <LabeledInput label={t(lang, 'repeatEveryNHours')} value={f.intervalHours} onChangeText={f.setIntervalHours} keyboardType="numeric" />
              ) : (
                <View style={fs.row}>
                  <View style={{ flex: 1 }}>
                    <LabeledInput label={t(lang, 'activeDaysLabel')} value={f.activeDays} onChangeText={f.setActiveDays} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <LabeledInput label={t(lang, 'restDaysLabel')} value={f.restDays} onChangeText={f.setRestDays} keyboardType="numeric" />
                  </View>
                </View>
              )}
            </>
          ) : null}
          {['once_a_month', 'custom_times_per_month'].includes(freq) ? (
            <LabeledInput
              label={t(lang, 'monthDaysLabel')}
              value={f.monthDaysText}
              onChangeText={(v) => {
                f.setMonthDaysText(v);
                f.clearFieldError('monthDays');
              }}
              error={f.fieldErrors.monthDays}
            />
          ) : null}
        </>
      ) : null}

      {tab === 'dates' ? (
        <>
          <View style={fs.wrap}>
            {customDates.map((d) => (
              <IconChip
                key={d}
                icon="sched_dates"
                label={`${formatDate(d)} ✕`}
                on
                onPress={() => f.setCustomDatesText(customDates.filter((x) => x !== d).join(', '))}
              />
            ))}
          </View>
          <FieldError text={f.fieldErrors.customDates} />
          <PrimaryButton
            label={`+ ${t(lang, 'addDateCalendar')}`}
            tone="outline"
            onPress={() => {
              f.clearFieldError('customDates');
              f.setCustomCalOpen(true);
            }}
            style={{ marginBottom: 12, paddingVertical: 10 }}
          />
        </>
      ) : null}

      {/* Reminder times: filled in for the number of doses; tap one to change it */}
      <Text style={fs.label}>{t(lang, 'reminderTimes')} *</Text>
      {f.timesAutoFilled && f.reminderTimes.length > 0 ? <Text style={fs.hint}>{t(lang, 'timesFilledHint' as any)}</Text> : null}
      <View style={fs.wrap}>
        {f.reminderTimes.map((rt, i) => (
          <View key={`${rt}-${i}`} style={[fs.timePill, f.timesAutoFilled && fs.timePillCheck]}>
            <TouchableOpacity
              testID={`med-time-${i}`}
              accessibilityRole="button"
              accessibilityLabel={`${t(lang, 'doseN' as any).replace('{n}', String(i + 1))} ${formatTimeWithTag(rt)}`}
              onPress={() => {
                f.clearFieldError('reminderTimes');
                f.setTimeEditIndex(i);
                f.setClockAddOpen(true);
              }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <AppIcon name={timeOfDayIcon(rt)} size={18} />
              <Text style={fs.timePillDose}>{t(lang, 'doseN' as any).replace('{n}', String(i + 1))}</Text>
              <Text style={fs.timePillTime}>{formatTimeWithTag(rt)}</Text>
            </TouchableOpacity>
            {f.reminderTimes.length > minTimes ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t(lang, 'delete')}
                hitSlop={8}
                onPress={() => f.setReminderTimes(f.reminderTimes.filter((_, idx) => idx !== i))}
              >
                <AppIcon name="delete" size={16} />
              </TouchableOpacity>
            ) : null}
          </View>
        ))}
      </View>
      <FieldError text={f.fieldErrors.reminderTimes} />
      {/* Twice / Three times daily have their set number of times: another time is a custom count */}
      <PrimaryButton
        label={`+ ${t(lang, 'addTime')}`}
        tone="outline"
        onPress={() => {
          f.clearFieldError('reminderTimes');
          f.setTimeEditIndex(null);
          f.setClockAddOpen(true);
        }}
        style={{ paddingVertical: 10 }}
      />
    </FormCard>
  );
}
