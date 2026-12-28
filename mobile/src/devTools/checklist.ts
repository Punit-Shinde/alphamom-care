import { create } from 'zustand';
import { getStoredValue, setStoredValue } from '../api/client';

/** One phone-test step. Ids are stable so saved results survive edits to the wording. */
export type CheckItem = { id: string; area: string; text: string };
export type CheckResult = 'pass' | 'fail' | 'skip';
export type CheckEntry = { result: CheckResult; note?: string; at: string };

/**
 * The phone test steps for this build. Add a step when a change can only be proven on a phone;
 * drop it once it has passed on a release build.
 */
export const CHECKLIST: CheckItem[] = [
  { id: 'chat-keyboard', area: 'Alphi', text: 'Close the chat, wait 2 minutes, reopen and type fast: no stuck keyboard or late letters' },
  { id: 'chat-emergency', area: 'Alphi', text: '"I am bleeding heavily" gets the call-your-doctor / hospital reply' },
  { id: 'chat-stop', area: 'Alphi', text: 'Stop mid-answer, then send again quickly: no crash, new answer comes' },
  { id: 'chat-model-switch', area: 'Alphi', text: 'Switch Full to Lite and ask a question: answers, no error' },
  { id: 'chat-mic', area: 'Alphi', text: 'Mic in the chat writes only into the chat box, not another field' },
  { id: 'chat-attach', area: 'Alphi', text: '"+" opens camera, gallery and PDF; a scanned prescription gives save cards' },
  { id: 'chat-clarify', area: 'Alphi', text: 'Tap a clarify-card choice while Alphi answers: it is asked after the answer' },
  { id: 'chat-header', area: 'Alphi', text: 'Header bot size looks right; header height matches Notifications and Account' },
  { id: 'notif-off', area: 'Reminders', text: 'Turn every notification switch off, close the app, wait past a dose time: nothing rings' },
  { id: 'notif-dose', area: 'Reminders', text: 'A dose alarm rings on time; Taken / Snooze / Skip from the notification work' },
  { id: 'notif-snooze', area: 'Reminders', text: 'Snooze rings again after the snooze time' },
  { id: 'dose-spinner', area: 'Medicines', text: 'Marking a dose shows a spinner on Home carousel, Needs attention and calendar' },
  { id: 'skeletons', area: 'Loading', text: 'With Network faults at 3000 ms: pages show skeletons, then fade in' },
  { id: 'retry', area: 'Loading', text: 'With 100% network failure: pages show the error with Retry, no endless loader' },
  { id: 'account-open', area: 'Account', text: 'Account button opens the drawer on the first tap' },
  { id: 'settings-cards', area: 'Account', text: 'Settings cards open in place, one at a time; changed phase asks "Discard changes?"' },
  { id: 'phase-ivf-close', area: 'Modules', text: 'Close an IVF cycle from the Pregnancy page: stays on IVF, tab stays' },
  { id: 'phase-preg-dates', area: 'Modules', text: 'Pick "I\'m pregnant" with no pregnancy: asked for dates, Add now opens the form' },
  { id: 'phase-cycle-positive', area: 'Modules', text: 'Open IVF cycle to "I\'m pregnant · IVF", answer Yes: pregnancy starts from the cycle' },
  { id: 'phase-home-live', area: 'Modules', text: 'After a phase change, Home greeting and calendar update without a restart' },
  { id: 'photo-adjust', area: 'Profile', text: 'Pick a profile photo: Adjust Photo opens straight away; only one crop step' },
  { id: 'insights-tabs', area: 'Insights', text: 'Weight / BP / Sugar tabs wrap on two lines on a small phone' },
  { id: 'fonts', area: 'General', text: 'Public Sans everywhere, including drawer titles' },
  { id: 'small-phone', area: 'General', text: 'On a 360 dp phone: bottom bar labels and header title are not cut off' },
];

const KEY = 'alphamom_dev_checklist';
type Results = Record<string, CheckEntry>;

export const useChecklist = create<Results>(() => ({}));
let loaded = false;

export async function loadChecklist(): Promise<void> {
  if (loaded) return;
  loaded = true;
  try {
    const raw = await getStoredValue(KEY);
    if (raw) useChecklist.setState(JSON.parse(raw) as Results, true);
  } catch {
    // A broken saved value just starts the list fresh
  }
}

async function persist() {
  await setStoredValue(KEY, JSON.stringify(useChecklist.getState()));
}

/** Tapping the same result again clears it. */
export async function markCheck(id: string, result: CheckResult): Promise<void> {
  const cur = useChecklist.getState()[id];
  const next = { ...useChecklist.getState() };
  if (cur?.result === result) delete next[id];
  else next[id] = { result, note: cur?.note, at: new Date().toISOString() };
  useChecklist.setState(next, true);
  await persist();
}

export async function noteCheck(id: string, note: string): Promise<void> {
  const cur = useChecklist.getState()[id];
  useChecklist.setState({ ...useChecklist.getState(), [id]: { result: cur?.result ?? 'fail', note, at: new Date().toISOString() } }, true);
  await persist();
}

export async function resetChecklist(): Promise<void> {
  useChecklist.setState({}, true);
  await persist();
}

/** Plain text for sharing: one line per step, failures with their note. */
export function checklistReport(results: Results, buildInfo: string): string {
  const counts = { pass: 0, fail: 0, skip: 0, open: 0 };
  const lines = CHECKLIST.map((c) => {
    const r = results[c.id];
    if (!r) counts.open++;
    else counts[r.result]++;
    const mark = !r ? '[ ]' : r.result === 'pass' ? '[PASS]' : r.result === 'fail' ? '[FAIL]' : '[SKIP]';
    return `${mark} ${c.area}: ${c.text}${r?.note ? `\n      note: ${r.note}` : ''}`;
  });
  return [
    `AlphaMom phone test (${buildInfo})`,
    `Pass ${counts.pass} · Fail ${counts.fail} · Skip ${counts.skip} · Not done ${counts.open}`,
    '',
    ...lines,
  ].join('\n');
}
