import { useFields } from '../../../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { LabeledInput } from '../../../../components/CommonUI';
import { FieldError, IconChip, formStyles as fs } from '../../../../components/FormKit';
import { t, type Language } from '../../../../i18n/translations';

/** The usual scans. Saved as these English names (the field is free text, read by Alphi too). */
const SCANS = [
  { id: 'dating', value: 'Dating Scan', key: 'pfScanDating' },
  { id: 'nt', value: 'NT Scan', key: 'pfScanNt' },
  { id: 'anomaly', value: 'Anomaly Scan (TIFFA)', key: 'pfScanAnomaly' },
  { id: 'growth', value: 'Growth Scan', key: 'pfScanGrowth' },
  { id: 'doppler', value: 'Doppler Scan', key: 'pfScanDoppler' },
] as const;

/** Which scan, in one tap; "Other scan" opens a box to type its name. */
export function ScanTypeField({
  lang,
  value,
  onChange,
  error,
}: {
  lang: Language;
  value: string;
  onChange: (v: string) => void;
  error?: string;
}) {
  const [{ otherOpen }, { otherOpen: setOtherOpen }] = useFields(() => ({ otherOpen: false }));
  const preset = SCANS.find((s) => s.value === value.trim());
  // A saved name that is not one of the chips is shown in the box, as typed
  const showOther = !preset && (otherOpen || Boolean(value.trim()));

  return (
    <View>
      <Text style={fs.label}>{t(lang, 'pfScanWhich')} *</Text>
      <View style={fs.wrap}>
        {SCANS.map((s) => (
          <IconChip
            key={s.id}
            testID={`scan-type-${s.id}`}
            icon="scan_report"
            label={t(lang, s.key)}
            on={preset?.id === s.id}
            onPress={() => {
              setOtherOpen(false);
              onChange(s.value);
            }}
          />
        ))}
        <IconChip
          testID="scan-type-other"
          icon="edit"
          label={t(lang, 'pfScanOther')}
          on={showOther}
          onPress={() => {
            setOtherOpen(true);
            if (preset) onChange('');
          }}
        />
      </View>
      {showOther ? (
        <LabeledInput label={t(lang, 'pfScanName')} value={value} onChangeText={onChange} error={error} />
      ) : (
        <FieldError text={error} />
      )}
    </View>
  );
}
