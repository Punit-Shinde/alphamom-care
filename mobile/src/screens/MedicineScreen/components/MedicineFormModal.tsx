import React from 'react';
import { View } from 'react-native';
import { DialogHeader, FormModal, InfoNotice, PrimaryButton } from '../../../components/CommonUI';
import { t, type Language } from '../../../i18n/translations';
import { openCareChatScan } from '../../../ai/store';
import type { MedicineFormController } from '../hooks/useMedicineForm';
import { ExtraDetails } from './medicineForm/ExtraDetails';
import { TillWhenCard } from './medicineForm/TillWhenCard';
import { WhatCard } from './medicineForm/WhatCard';
import { WhenCard } from './medicineForm/WhenCard';
import { WhoSwitch } from './medicineForm/WhoSwitch';

/**
 * Add / Edit Medicine: who it is for, then three cards (what, when, till when) with one-tap
 * choices and icons, and the rarely needed details closed at the end. No dropdowns.
 */
export function MedicineFormModal({
  lang,
  medForm,
  medicines = [],
  childrenList = [],
  formatDate,
  formatTimeWithTag,
}: {
  lang: Language;
  medForm: MedicineFormController;
  /** Her medicines, for one-tap name suggestions */
  medicines?: any[];
  childrenList?: { id: string; name: string }[];
  formatDate: (iso: string) => string;
  formatTimeWithTag: (hhmm: string) => string;
}) {
  const f = medForm;
  const hasFieldErrors = Object.keys(f.fieldErrors).length > 0;

  return (
    <FormModal
      visible={f.formOpen}
      onRequestClose={() => f.setFormOpen(false)}
      header={
        <DialogHeader
          title={f.editingId ? t(lang, 'editMedicineTitle') : t(lang, 'addMedicine')}
          subtitle={t(lang, 'fillDetailsSub')}
        />
      }
      footer={
        <View>
          {/* Shown next to Save, so a refused save is never silent while the form is scrolled */}
          {f.formError ? <InfoNotice text={f.formError} tone="error" /> : null}
          {!f.formError && hasFieldErrors ? <InfoNotice text={t(lang, 'medFixMarkedFields' as any)} tone="error" /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <PrimaryButton label={t(lang, 'cancel')} tone="cancel" onPress={() => f.setFormOpen(false)} style={{ flex: 1 }} />
            <PrimaryButton label={t(lang, 'save')} onPress={f.saveMedicine} style={{ flex: 1 }} />
          </View>
        </View>
      }
    >
      {/* Faster way to add: photo of the prescription or bill, read by Alphi */}
      {!f.editingId ? (
        <PrimaryButton
          label={t(lang, 'scanBillBtn')}
          tone="outline"
          onPress={() => {
            f.setFormOpen(false);
            openCareChatScan();
          }}
          style={{ marginBottom: 12 }}
        />
      ) : null}

      <WhoSwitch lang={lang} f={f} childrenList={childrenList} />
      <WhatCard lang={lang} f={f} medicines={medicines} />
      <WhenCard lang={lang} f={f} formatDate={formatDate} formatTimeWithTag={formatTimeWithTag} />
      <TillWhenCard lang={lang} f={f} formatDate={formatDate} />
      <ExtraDetails lang={lang} f={f} />
    </FormModal>
  );
}
