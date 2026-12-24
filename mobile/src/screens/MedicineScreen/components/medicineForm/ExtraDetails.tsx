import React from 'react';
import { Text, View } from 'react-native';
import { CollapsibleSection, LabeledInput } from '../../../../components/CommonUI';
import { t, translateRouteOfAdmin, type Language } from '../../../../i18n/translations';
import { ALLOWED_ROUTES_OF_ADMINISTRATION, LEGACY_ROUTES_OF_ADMINISTRATION } from '@shared/medicineSchedule';
import type { MedicineFormController } from '../../hooks/useMedicineForm';
import { IconChip, formStyles as fs } from '../../../../components/FormKit';

const CONTEXTS = [
  { value: 'general', key: 'medCtxGeneral' },
  { value: 'pre_pregnancy', key: 'sub_fertility' },
  { value: 'ivf', key: 'sub_ivf' },
  { value: 'post_transfer', key: 'sub_transfer' },
  { value: 'iui', key: 'sub_iui' },
  { value: 'pregnancy', key: 'sub_pregnancy' },
];

/** The rarely needed details, closed by default: what it is for, how it is taken, brand, doctor, notes. */
export function ExtraDetails({ lang, f }: { lang: Language; f: MedicineFormController }) {
  // A saved route is one of the choices, an old choice, or the text typed for "Other way"
  const isLegacyRoute = (LEGACY_ROUTES_OF_ADMINISTRATION as readonly string[]).includes(f.routeOfAdministration);
  const routeChoice = f.routeOtherMode
    ? 'other'
    : !f.routeOfAdministration || isLegacyRoute || (ALLOWED_ROUTES_OF_ADMINISTRATION as readonly string[]).includes(f.routeOfAdministration)
      ? f.routeOfAdministration
      : 'other';
  const routes = [...ALLOWED_ROUTES_OF_ADMINISTRATION, ...(isLegacyRoute ? [f.routeOfAdministration] : [])];
  const filled = [f.routeOfAdministration, f.brandName, f.category, f.doctorName, f.notes].filter((x) => x.trim()).length;

  return (
    <CollapsibleSection title={t(lang, 'advMedDetails')} subtitle={t(lang, 'advMedDetailsSub')} badgeText={`${filled} ${t(lang, 'filledSuffix')}`}>
      {f.forMemberType === 'self' ? (
        <>
          <Text style={fs.label}>{t(lang, 'journeyContextLabel')}</Text>
          <View style={fs.wrap}>
            {CONTEXTS.map((c) => (
              <IconChip key={c.value} label={t(lang, c.key as any)} on={f.journeyContext === c.value} onPress={() => f.setJourneyContext(c.value)} />
            ))}
          </View>
        </>
      ) : null}
      <Text style={fs.label}>{t(lang, 'routeOfAdminLabel')}</Text>
      <View style={fs.wrap}>
        {routes.map((r) => (
          <IconChip
            key={r}
            label={translateRouteOfAdmin(lang, r)}
            on={routeChoice === r}
            // Tapping the chosen way again clears it (it is optional)
            onPress={() => f.onSelectRoute(routeChoice === r ? '' : r)}
          />
        ))}
      </View>
      {routeChoice === 'other' ? (
        <LabeledInput
          label={t(lang, 'routeOtherLabel')}
          value={f.routeOfAdministration === 'other' ? '' : f.routeOfAdministration}
          onChangeText={f.onRouteOtherText}
          placeholder={t(lang, 'routeOtherPlaceholder')}
        />
      ) : null}
      <LabeledInput label={t(lang, 'brandName')} value={f.brandName} onChangeText={f.setBrandName} placeholder={t(lang, 'optional')} />
      <LabeledInput label={t(lang, 'medicineCategory')} value={f.category} onChangeText={f.setCategory} />
      <LabeledInput label={`${t(lang, 'doctorName')} (${t(lang, 'optional')})`} value={f.doctorName} onChangeText={f.setDoctorName} />
      <LabeledInput label={t(lang, 'notes')} value={f.notes} onChangeText={f.setNotes} multiline />
    </CollapsibleSection>
  );
}
