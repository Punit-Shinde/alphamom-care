import { useFields } from '../../../../stores/useFields';
import React from 'react';
import { Text, View } from 'react-native';
import { LabeledInput } from '../../../../components/CommonUI';
import { t, type Language } from '../../../../i18n/translations';
import { medicineFormIcon } from '../../../../utils/appIcons';
import { quantityOf } from '@shared/inputRules';
import { translateDoseUnit } from '../../doseUnits';
import { nameSuggestions, quantityStep } from '../../formPresets';
import type { MedicineFormController } from '../../hooks/useMedicineForm';
import { MEDICINE_FORMS, OTHER_UNITS, UNIT_CHOICES_FOR_FORM } from '../../utils';
import { FieldError, FormCard, IconChip, IconTile, QuantityStepper, formStyles as fs } from '../../../../components/FormKit';

const MAIN_FORMS = ['Tablet', 'Syrup', 'Injection', 'Drops'];
const MORE_FORMS = MEDICINE_FORMS.filter((x) => !MAIN_FORMS.includes(x));

/** Card 1: the medicine, its form, how much per dose, and food. */
export function WhatCard({
  lang,
  f,
  medicines,
}: {
  lang: Language;
  f: MedicineFormController;
  medicines: any[];
}) {
  const [{ showMore }, { showMore: setShowMore }] = useFields(() => ({ showMore: MORE_FORMS.includes(f.form as any) }));
  const suggestions = nameSuggestions(medicines, f.forMemberType, f.forMemberId);
  const unitIsTyped = f.customUnit || !(OTHER_UNITS as readonly string[]).includes(f.quantityUnit);
  const isTablet = f.form === 'Tablet';
  const unitShown = isTablet
    ? translateDoseUnit(lang, 'Tablet', f.quantityValue)
    : f.quantityUnit
      ? translateDoseUnit(lang, f.quantityUnit, f.quantityValue)
      : '';

  /** A name from her own list also brings its form and strength, so a repeat medicine is one tap. */
  const applySuggestion = (name: string) => {
    f.setMedicineName(name);
    f.clearFieldError('medicineName');
    const own = medicines.find((m) => String(m.medicineName).trim().toLowerCase() === name.toLowerCase());
    if (own) {
      if (own.strength && String(own.strength).toLowerCase() !== "don't know") f.setStrength(own.strength);
      if (own.form && own.form !== f.form) f.onSelectForm(own.form);
    }
  };

  const setQuantity = (v: string) => {
    f.setQuantityValue(v);
    f.clearFieldError('quantity');
    if (isTablet) f.setQuantityUnit((quantityOf(v) ?? 1) > 1 ? 'Tablets' : 'Tablet');
  };

  return (
    <FormCard step={1} title={t(lang, 'medCardWhat')} subtitle={t(lang, 'medCardWhatHintLine')}>
      <View style={fs.row}>
        <View style={{ flex: 2 }}>
          <LabeledInput
            label={`${t(lang, 'medicineName')} *`}
            value={f.medicineName}
            onChangeText={(val) => {
              f.setMedicineName(val);
              if (val.trim()) f.clearFieldError('medicineName');
            }}
            error={f.fieldErrors.medicineName}
            placeholder={t(lang, 'phMedicineName')}
          />
        </View>
        <View style={{ flex: 1 }}>
          <LabeledInput
            label={t(lang, 'strengthOptional' as any)}
            value={f.strength}
            onChangeText={f.setStrength}
            placeholder="mg"
          />
        </View>
      </View>
      <View style={fs.wrap}>
        {suggestions.map((n) => (
          <IconChip key={n} label={n} on={f.medicineName.trim().toLowerCase() === n.toLowerCase()} onPress={() => applySuggestion(n)} />
        ))}
      </View>

      <Text style={fs.label}>{t(lang, 'medicineForm')} *</Text>
      <View style={fs.wrap}>
        {MAIN_FORMS.map((x) => (
          <IconTile
            key={x}
            testID={`med-form-${x}`}
            icon={medicineFormIcon(x)}
            label={t(lang, `medForm_${x}` as any)}
            on={f.form === x}
            onPress={() => f.onSelectForm(x)}
          />
        ))}
      </View>
      {showMore ? (
        <View style={fs.wrap}>
          {MORE_FORMS.map((x) => (
            <IconTile
              key={x}
              testID={`med-form-${x}`}
              icon={medicineFormIcon(x)}
              label={t(lang, `medForm_${x}` as any)}
              on={f.form === x}
              onPress={() => f.onSelectForm(x)}
            />
          ))}
        </View>
      ) : (
        <View style={[fs.wrap, { marginTop: -4 }]}>
          <IconChip icon="med_Other" label={t(lang, 'moreForms' as any)} on={false} onPress={() => setShowMore(true)} />
        </View>
      )}
      {f.form === 'Other' ? (
        <LabeledInput
          label={`${t(lang, 'customForm')} *`}
          value={f.customForm}
          onChangeText={(val) => {
            f.setCustomForm(val);
            if (val.trim()) f.clearFieldError('customForm');
          }}
          error={f.fieldErrors.customForm}
          placeholder={t(lang, 'customForm')}
        />
      ) : null}

      <QuantityStepper
        title={`${t(lang, 'quantityPerDose')} *`}
        subtitle={`${f.quantityValue || '?'} ${unitShown}`.trim()}
        value={f.quantityValue}
        step={quantityStep(f.form)}
        onChange={setQuantity}
        minusLabel={t(lang, 'qtyLess' as any)}
        plusLabel={t(lang, 'qtyMore' as any)}
      />
      <FieldError text={f.fieldErrors.quantity} />
      {!isTablet && (UNIT_CHOICES_FOR_FORM[f.form]?.length ?? 0) > 1 ? (
        <View style={[fs.wrap, { marginTop: -4 }]}>
          {UNIT_CHOICES_FOR_FORM[f.form].map((u) => (
            <IconChip
              key={u}
              label={u === 'Custom Units' ? t(lang, 'customQuantity') : translateDoseUnit(lang, u, f.quantityValue)}
              on={u === 'Custom Units' ? unitIsTyped : !unitIsTyped && f.quantityUnit === u}
              onPress={() => f.onSelectUnit(u)}
            />
          ))}
        </View>
      ) : null}
      {!isTablet && unitIsTyped ? (
        <LabeledInput label={t(lang, 'medUnitLabel' as any)} value={f.quantityUnit} onChangeText={f.setQuantityUnit} placeholder="ml" />
      ) : null}

      <Text style={fs.label}>{t(lang, 'medFoodLabel' as any)} *</Text>
      <View style={[fs.row, { marginBottom: 4 }]}>
        {(['before_food', 'after_food', 'no_instruction'] as const).map((v) => (
          <IconTile
            key={v}
            testID={`med-food-${v}`}
            icon={`food_${v}`}
            label={t(lang, v === 'before_food' ? 'beforeFood' : v === 'after_food' ? 'afterFood' : 'noFoodInstruction')}
            on={f.foodInstruction === v}
            onPress={() => {
              f.setFoodInstruction(v);
              f.clearFieldError('foodInstruction');
            }}
          />
        ))}
      </View>
      <View style={{ height: 8 }} />
      <FieldError text={f.fieldErrors.foodInstruction} />
    </FormCard>
  );
}
