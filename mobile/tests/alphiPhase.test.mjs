import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseTextToDrafts } from '../src/ai/actions/draftParser.ts';
import { hiddenModuleFor, hiddenModuleForIntent, hiddenTools, isPageVisible, moduleOffReply, phasePromptLine, quickPromptKeys } from '../src/ai/chat/phaseGate.ts';
import { pregnancyTestPlacement } from '../src/components/DailyLog/placement.ts';
import { getPhaseProfile } from '../../shared/src/phaseProfile.ts';

const TODAY = '2026-12-17';
const period = getPhaseProfile({ activeJourney: 'planning', hasChildren: false });
const tryingNatural = getPhaseProfile({ activeJourney: 'planning', tryingToConceive: true, hasChildren: false });
const ivf = getPhaseProfile({ activeJourney: 'ivf', tryingToConceive: true, conceptionMethod: 'ivf', hasChildren: false });
const pregnant = getPhaseProfile(
  { activeJourney: 'pregnancy', conceptionMethod: 'natural', hasChildren: false },
  { pregnancies: [{ id: 'p1', isActive: true, conceptionMethod: 'natural' }] }
);
const childOnly = getPhaseProfile({ activeJourney: 'child_care' });

const gate = (q, profile) => hiddenModuleFor(parseTextToDrafts(q, 'chat', TODAY), profile, q);

test('Alphi refuses to save into a hidden module and names it', () => {
  assert.equal(gate('log my period started today', pregnant), 'fertility');
  assert.equal(gate('log my period started today', ivf), 'fertility');
  assert.equal(gate('Aarav got BCG today', period), 'children');
  assert.equal(gate('add my baby growth height 60 cm', period), 'children');
  assert.equal(gate('add ivf cycle', period), 'ivf');
  assert.equal(gate('add iui cycle', pregnant), 'iui');
  assert.equal(gate('add a pregnancy milestone first kick', ivf), 'pregnancy');
  assert.equal(gate('log 10 kicks', period), 'pregnancy');
});

test('Alphi still saves where the module is on, and for modules every stage has', () => {
  assert.equal(gate('log my period started today', period), null);
  assert.equal(gate('log my period started today', tryingNatural), null);
  assert.equal(gate('add ivf cycle', ivf), null);
  assert.equal(gate('add a pregnancy milestone first kick', pregnant), null);
  assert.equal(gate('Aarav got BCG today', childOnly), null);
  assert.equal(gate('add folic acid 5 mg at 9 am', childOnly), null);
  assert.equal(gate('log 8 glasses of water', childOnly), null);
});

test('the refusal says how to turn the module on, in every language', () => {
  assert.match(moduleOffReply('en', 'fertility'), /Period tracking is turned off.*Account > My Phase & Modules/);
  assert.match(moduleOffReply('hi', 'children'), /अकाउंट/);
  assert.match(moduleOffReply('mr', 'ivf'), /IVF.*अकाउंट/);
});

test('pages, chips and the prompt never point at hidden modules', () => {
  assert.equal(isPageVisible(period, 'children'), false);
  assert.equal(isPageVisible(period, 'pregnancy'), false);
  assert.equal(isPageVisible(ivf, 'pregnancy'), true);
  assert.equal(isPageVisible(pregnant, 'fertility'), false);
  assert.equal(isPageVisible(pregnant, 'medList'), true);
  assert.deepEqual(quickPromptKeys(period), ['qpi_nextDose', 'qpi_nextPeriod', 'qpi_nextAppt', 'qp_cycles', 'qp_visit']);
  assert.deepEqual(quickPromptKeys(pregnant), ['qpi_nextDose', 'qpi_pregWeek', 'qpi_nextAppt', 'tr_qpPregnancy', 'qp_visit']);
  assert.deepEqual(quickPromptKeys(ivf), ['qpi_nextDose', 'qpi_nextAppt', 'tr_qpTreatment', 'qp_visit']);
  assert.deepEqual(quickPromptKeys(childOnly), ['qpi_nextDose', 'qpi_vaccine', 'qpi_nextAppt', 'qp_visit']);
  // Morning shows the day's list; without the AI model only the instant chips show
  assert.deepEqual(quickPromptKeys(pregnant, { hour: 8, modelUsable: false }), ['qpi_today', 'qpi_pregWeek', 'qpi_nextAppt']);
  const prompt = phasePromptLine(ivf);
  assert.match(prompt, /trying to conceive with IVF/);
  assert.match(prompt, /turned off for her: Period, Pregnancy, Children/);
  // Quick answers and record lookups of hidden modules: off
  assert.equal(hiddenModuleForIntent('vaccineDue', period), 'children');
  assert.equal(hiddenModuleForIntent('vaccineDue', childOnly), null);
  assert.equal(hiddenModuleForIntent('nextPeriod', childOnly), 'fertility');
  assert.equal(hiddenModuleForIntent('nextPeriod', pregnant), null);
  assert.deepEqual(hiddenTools(period), ['getChildSummary']);
  assert.deepEqual(hiddenTools(childOnly), ['getCycleSummary']);
  // Deleting or changing a period log is the Periods module's too
  const delPeriod = { id: 'm1', kind: 'manage', status: 'pending', source: 'chat', manage: { action: 'delete', target: 'period', query: '', recordId: '', recordLabel: '', value: '' } };
  assert.equal(hiddenModuleFor([delPeriod], pregnant), 'fertility');
  assert.equal(hiddenModuleFor([delPeriod], period), null);
});

test('+ Log shows the pregnancy test only where it belongs', () => {
  assert.equal(pregnancyTestPlacement(tryingNatural), 'prominent');
  assert.equal(pregnancyTestPlacement(period), 'more');
  assert.equal(pregnancyTestPlacement(ivf), 'hidden');
  assert.equal(pregnancyTestPlacement(pregnant), 'hidden');
  assert.equal(pregnancyTestPlacement(childOnly), 'hidden');
});

test('Alphi poses follow her stage: milestone only in pregnancy', async () => {
  const { deriveBotMood, getAiState } = await import('../src/ai/store.ts');
  const base = { ...getAiState(), greetUntil: 0, nowMinutes: 12 * 60, unreadAlerts: 0, flags: { milestoneToday: true, pendingDoseMinutes: [] } };
  assert.equal(deriveBotMood({ ...base, phase: { pregnancy: true, hasChildren: false } }), 'milestone');
  assert.equal(deriveBotMood({ ...base, phase: { pregnancy: false, hasChildren: false } }), 'idle');
});
