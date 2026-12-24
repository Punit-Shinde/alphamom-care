import type { DraftKind, ManageAction } from './draftTypes';

/**
 * Every action Alphi can take from chat, in one list: what card it makes, whether it can be
 * undone, and the plain command shape. The model's rewrite prompt is built from it, and a test
 * checks that each example still makes its card, so a new action is added here first.
 */
export interface AlphiAction {
  id: string;
  /** The card it makes (manage cards also name the action). */
  kind: DraftKind | 'open' | 'undo';
  manage?: ManageAction;
  /** The command shape the model is taught to write. */
  command: string;
  /** Real phrasings that must make this card. */
  examples: string[];
  /** Undo after it is done (2 minutes). */
  undo: boolean;
}

export const ALPHI_ACTIONS: AlphiAction[] = [
  { id: 'addMedicine', kind: 'medicine', command: 'add <medicine> <strength> <times or once/twice/thrice daily> <before/after food> for <N> days from <date>', examples: ['add iron 100 mg twice daily after food for 30 days', 'add folic acid at 9 am'], undo: false },
  { id: 'doseTaken', kind: 'dose', command: 'I took my <medicine> [at <time>]', examples: ['I took my iron', 'took my calcium late at 11'], undo: false },
  { id: 'doseSkipped', kind: 'dose', command: 'I skipped my <medicine>', examples: ['I skipped my iron'], undo: false },
  { id: 'editMedicine', kind: 'edit', command: 'change <medicine> time to <time> | make <medicine> end on <date>', examples: ['change iron time to 8 pm', 'make iron course end on 31 Jan'], undo: false },
  { id: 'deleteMedicine', kind: 'manage', manage: 'delete', command: 'delete <medicine>', examples: ['delete iron tablet'], undo: true },
  { id: 'pauseMedicine', kind: 'manage', manage: 'pause', command: 'pause <medicine>', examples: ['pause folic acid', 'stop iron'], undo: true },
  { id: 'resumeMedicine', kind: 'manage', manage: 'resume', command: 'resume <medicine>', examples: ['resume folic acid'], undo: true },
  { id: 'snoozeDose', kind: 'manage', manage: 'snooze', command: 'snooze <medicine> for <N> minutes', examples: ['snooze iron for 30 minutes'], undo: false },
  { id: 'addAppointment', kind: 'appointment', command: 'add appointment with dr <name> on <date> at <time>', examples: ['add appointment with dr shah on 30 december at 11 am'], undo: false },
  { id: 'editAppointment', kind: 'edit', command: 'move appointment with dr <name> to <date> <time>', examples: ['change appointment with dr shah to 2 january'], undo: false },
  { id: 'cancelAppointment', kind: 'manage', manage: 'cancel', command: 'cancel appointment with dr <name>', examples: ['cancel my appointment with Dr Shah'], undo: true },
  { id: 'addNote', kind: 'note', command: 'note <text>', examples: ['note that I felt dizzy after lunch'], undo: false },
  { id: 'deleteNote', kind: 'manage', manage: 'delete', command: 'delete note about <words>', examples: ['remove the note about back pain'], undo: true },
  { id: 'addPeriod', kind: 'period', command: 'my period started <date>', examples: ['my period started today'], undo: false },
  { id: 'periodEnded', kind: 'manage', manage: 'periodEnd', command: 'my period ended <date>', examples: ['my period ended today'], undo: true },
  { id: 'addVitals', kind: 'health', command: 'log bp <sys>/<dia> | weight <N> kg | sugar <N>', examples: ['log bp 120/80', 'my weight is 62 kg'], undo: false },
  { id: 'dailyLog', kind: 'dailyLog', command: 'log <N> glasses water | <N> hours sleep | <N> kicks', examples: ['drank 8 glasses of water', 'baby kicked 12 times, log it'], undo: false },
  { id: 'vaccineGiven', kind: 'vaccine', command: '<child> got <vaccine> today', examples: ['Aarav got his BCG today'], undo: false },
  { id: 'addDoctor', kind: 'doctor', command: 'add doctor dr <name> <specialty> <phone>', examples: ['add doctor Dr Mehta gynecologist 9876543210'], undo: false },
  { id: 'language', kind: 'manage', manage: 'language', command: 'change language to <english/hindi/marathi>', examples: ['change language to hindi'], undo: true },
  { id: 'openPage', kind: 'open', command: 'open <page>', examples: ['open my medicines', 'go to settings'], undo: false },
  { id: 'undo', kind: 'undo', command: 'undo', examples: ['undo'], undo: false },
];

/** The command list taught to the model for rewriting a message it alone understood. */
export function commandShapes(): string {
  return [...new Set(ALPHI_ACTIONS.filter((a) => a.kind !== 'undo' && a.kind !== 'open').map((a) => a.command))].join('\n');
}
