import { useFields } from '../../../../stores/useFields';
import React, { useRef } from 'react';
import { ActivityIndicator, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PendingDraft } from '../../../../ai/actions/draftTypes';
import { ai } from '../../../../ai/i18n';
import { apiRequest } from '../../../../api/client';
import type { Language } from '../../../../i18n/translations';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import { PALETTE } from '../../../../theme';
import { draftCardStyles as card } from './ActionPreviewCard';

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/**
 * A pregnancy scan record read from an ultrasound report. She checks the scan name and what it
 * found, then it is added to the Pregnancy page's scans. Nothing is saved without her tap.
 */
export function PregScanCard({ draft, lang, onUpdate }: { draft: PendingDraft; lang: Language; onUpdate: (next: PendingDraft) => void }) {
  const s = draft.pregScan!;
  const { formatDate } = useDateTimePrefs();
  const [{ busy, err, eddNote }, { busy: setBusy, err: setErr, eddNote: setEddNote }] = useFields(() => ({ busy: false, err: '', eddNote: '' }));
  /** Set at once on the first tap, so a quick second tap does not add the scan twice. */
  const savingRef = useRef(false);
  const set = (patch: Partial<typeof s>) => onUpdate({ ...draft, pregScan: { ...s, ...patch } });

  const save = async () => {
    if (savingRef.current || draft.status !== 'pending') return;
    savingRef.current = true;
    let saved = false;
    setBusy(true);
    setErr('');
    try {
      const { activePregnancy: p } = await apiRequest<{ activePregnancy: any }>('/pregnancy');
      if (!p) {
        setErr(ai(lang, 'ps_noPreg'));
        return;
      }
      const entry = { date: s.date, scanType: s.scanType.trim() || 'Ultrasound', findings: s.findings.trim() };
      await apiRequest(`/pregnancy/${p.id}`, { method: 'PUT', body: { ultrasoundRecords: [...(p.ultrasoundRecords || []), entry] } });
      // A due date on the report far from hers is pointed out, never changed for her
      if (s.eddDate && p.eddDate && Math.abs(Date.parse(s.eddDate) - Date.parse(p.eddDate)) > 3 * 86_400_000) {
        setEddNote(fill(ai(lang, 'ps_eddDiff'), { edd: formatDate(s.eddDate), mine: formatDate(p.eddDate) }));
      }
      saved = true;
      onUpdate({ ...draft, status: 'added' });
    } catch {
      setErr(ai(lang, 'ps_failed'));
    } finally {
      // Saved stays locked: the scan must never be added twice
      if (!saved) savingRef.current = false;
      setBusy(false);
    }
  };

  if (draft.status !== 'pending') {
    const added = draft.status === 'added';
    return (
      <View style={card.card} testID="alphi-pregscan-done">
        <View style={card.inlineRow}>
          <Ionicons name={added ? 'checkmark-circle' : 'close-circle-outline'} size={16} color={added ? PALETTE.success.main : PALETTE.grey[600]} />
          <Text style={card.mainVal}>{ai(lang, added ? 'ps_saved' : 'ps_skipped')}</Text>
        </View>
        <Text style={card.meta}>{`${s.scanType} • ${formatDate(s.date)}`}</Text>
        <View style={card.headerDivider} />
        {eddNote ? <Text style={card.warnTxt}>{eddNote}</Text> : null}
      </View>
    );
  }

  return (
    <View style={card.card} testID="alphi-pregscan-card">
      <Text style={card.mainVal}>{ai(lang, 'ps_title')}</Text>
      <Text style={card.meta}>{formatDate(s.date)}</Text>
      <View style={card.headerDivider} />
      <Text style={card.detailLabel}>{ai(lang, 'ps_type')}</Text>
      <TextInput value={s.scanType} onChangeText={(v) => set({ scanType: v.slice(0, 60) })} style={card.input} accessibilityLabel={ai(lang, 'ps_type')} />
      <Text style={card.detailLabel}>{ai(lang, 'ps_findings')}</Text>
      <TextInput
        value={s.findings}
        onChangeText={(v) => set({ findings: v.slice(0, 500) })}
        style={[card.input, { minHeight: 60, textAlignVertical: 'top' }]}
        multiline
        accessibilityLabel={ai(lang, 'ps_findings')}
      />
      {err ? <Text style={card.errTxt}>{err}</Text> : null}
      <View style={card.actions}>
        <TouchableOpacity onPress={() => onUpdate({ ...draft, status: 'cancelled' })} disabled={busy} style={[card.btn, card.btnCancel]} accessibilityRole="button">
          <Text style={card.btnCancelTxt}>{ai(lang, 'ps_skip')}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={save} disabled={busy} style={[card.btn, card.btnPrimary]} accessibilityRole="button" testID="alphi-pregscan-save">
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
          <Text style={card.btnPrimaryTxt}>{ai(lang, 'ps_save')}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
