import { useFields } from '../../../../stores/useFields';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ManageDraftData, PendingDraft } from '../../../../ai/actions/draftTypes';
import { runManage, undoManage } from '../../../../ai/actions/runManage';
import { ai, type AiKey } from '../../../../ai/i18n';
import type { Language } from '../../../../i18n/translations';
import { useDateTimePrefs } from '../../../../preferences/dateTimePrefs';
import { PALETTE } from '../../../../theme';
import { SimpleMarkdown } from './SimpleMarkdown';
import { draftCardStyles as card } from './ActionPreviewCard';

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');

/** "4:59" left on the Undo button. */
function left(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The question on the card, naming the exact record. */
function question(lang: Language, m: ManageDraftData, formatDate: (iso: string) => string): string {
  const what = m.recordLabel || m.query;
  switch (m.action) {
    case 'snooze':
      return fill(ai(lang, 'mg_snooze'), { what, n: m.value || '15' });
    case 'periodEnd':
      return fill(ai(lang, 'mg_periodEnd'), { start: m.recordLabel, date: formatDate(m.value) });
    case 'language':
      return fill(ai(lang, 'mg_language'), { lang: ai(lang, `lang_${m.value}` as AiKey) });
    default:
      return fill(ai(lang, `mg_${m.action}` as AiKey), { what });
  }
}

/**
 * Confirm card for deleting, pausing, cancelling, snoozing, ending a period or switching the
 * language from chat. Nothing changes until she taps; after it, Undo stays for 2 minutes.
 */
export function ManageCard({ draft, lang, onUpdate }: { draft: PendingDraft; lang: Language; onUpdate: (next: PendingDraft) => void }) {
  const m = draft.manage!;
  const { formatDate, formatTime } = useDateTimePrefs();
  const [{ busy, err, now }, { busy: setBusy, err: setErr, now: setNow }] = useFields(() => ({ busy: false, err: '', now: Date.now() }));
  /** Set at once on the first tap: state only changes on the next render, so two quick taps would both run. */
  const ranRef = useRef(false);
  const undoingRef = useRef(false);
  const undoOpen = draft.status === 'added' && !!m.undo && !m.undone && !!m.undoUntil && now < m.undoUntil;

  // The countdown on Undo; stops when the window closes
  useEffect(() => {
    if (!undoOpen) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [undoOpen, setNow]);

  const confirm = async () => {
    if (ranRef.current || draft.status !== 'pending') return;
    ranRef.current = true;
    setBusy(true);
    setErr('');
    try {
      const done = await runManage(m, lang as 'en' | 'hi' | 'mr');
      setNow(Date.now());
      // ranRef stays set: the change is done and must never run a second time
      onUpdate({ ...draft, status: 'added', manage: done });
    } catch {
      ranRef.current = false;
      setErr(ai(lang, 'mg_failed'));
    } finally {
      setBusy(false);
    }
  };

  const undo = async () => {
    if (undoingRef.current || m.undone) return;
    undoingRef.current = true;
    setBusy(true);
    try {
      const ok = await undoManage(m);
      if (ok) onUpdate({ ...draft, manage: { ...m, undone: true } });
      else setErr(ai(lang, 'mg_undoFailed'));
    } finally {
      undoingRef.current = false;
      setBusy(false);
    }
  };

  if (draft.status === 'cancelled') {
    return (
      <View style={card.card} testID="alphi-manage-done">
        <Text style={card.headerTitle}>{m.recordLabel || ai(lang, 'chatTitle')}</Text>
        <Text style={card.meta}>{ai(lang, 'mg_kept')}</Text>
        <View style={card.headerDivider} />
      </View>
    );
  }

  if (draft.status === 'added') {
    // IST clock time the dose rings again
    const snoozeAt =
      m.action === 'snooze' && m.doneAt
        ? formatTime(new Date(m.doneAt + Number(m.value || 15) * 60_000 + 5.5 * 3600_000).toISOString().slice(11, 16))
        : '';
    return (
      <View style={card.card} testID="alphi-manage-done">
        <View style={card.inlineRow}>
          <Ionicons
            name={m.undone ? 'arrow-undo-outline' : 'checkmark-circle'}
            size={16}
            color={m.undone ? PALETTE.grey[700] : PALETTE.success.main}
          />
          <Text style={card.mainVal}>
            {m.undone ? ai(lang, 'mg_undone') : fill(ai(lang, `mg_done_${m.action}` as AiKey), { time: snoozeAt })}
          </Text>
        </View>
        <Text style={card.meta}>{m.recordLabel || ai(lang, 'chatTitle')}</Text>
        <View style={card.headerDivider} />
        {undoOpen ? (
          <TouchableOpacity
            onPress={undo}
            disabled={busy}
            style={[card.btn, card.btnOutline]}
            accessibilityRole="button"
            testID="alphi-manage-undo"
          >
            {busy ? <ActivityIndicator size="small" /> : <Ionicons name="arrow-undo-outline" size={14} color={PALETTE.grey[800]} />}
            <Text style={card.btnOutlineTxt}>{fill(ai(lang, 'mg_undo'), { t: left(m.undoUntil! - now) })}</Text>
          </TouchableOpacity>
        ) : null}
        {err ? <Text style={card.errTxt}>{err}</Text> : null}
      </View>
    );
  }

  const destructive = m.action === 'delete' || m.action === 'cancel';
  return (
    <View style={card.card} testID="alphi-manage-card">
      <Text style={card.headerTitle}>{m.recordLabel || ai(lang, 'chatTitle')}</Text>
      <SimpleMarkdown text={question(lang, m, formatDate)} />
      <View style={card.headerDivider} />
      {destructive ? <Text style={card.warnTxt}>{ai(lang, 'mg_deleteWarn')}</Text> : null}
      {err ? <Text style={card.errTxt}>{err}</Text> : null}
      <View style={card.actions}>
        <TouchableOpacity
          onPress={() => onUpdate({ ...draft, status: 'cancelled' })}
          disabled={busy}
          style={[card.btn, card.btnCancel]}
          accessibilityRole="button"
        >
          <Text style={card.btnCancelTxt}>{ai(lang, 'mg_keep')}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={confirm}
          disabled={busy}
          style={[card.btn, card.btnPrimary, destructive && { backgroundColor: PALETTE.error.main }]}
          accessibilityRole="button"
          testID="alphi-manage-confirm"
        >
          {busy ? <ActivityIndicator size="small" color="#FFFFFF" /> : null}
          <Text style={card.btnPrimaryTxt}>{ai(lang, `mg_btn_${m.action}` as AiKey)}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
