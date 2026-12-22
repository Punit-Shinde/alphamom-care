# Phase-based layout: agreed design

The user agreed this design. Build exactly this; where something is unclear, pick the option closest
to it and say so in your reply.

## The model

A user is in one **stage**, with a conception **method** where it applies, and a **has a child** switch:

| Stage | Method | Middle tab | Care Calendar legend (besides the always-on ones) |
|---|---|---|---|
| `period` (tracking periods) | none | Periods (`fertility` tab) | Period / Next Est., Fertile Window, Ovulation |
| `trying` (trying to conceive) | `natural` | Periods (`fertility` tab) | same as above; pregnancy test shown prominently in + Log |
| `trying` | `ivf` or `iui` | IVF/IUI (the Pregnancy screen showing only its IVF and IUI parts) | Period (logged days only; predictions are already paused in treatment) |
| `pregnancy` | `natural`, `ivf` or `iui` (how she conceived) | Pregnancy (only the pregnancy part; past IVF/IUI history still reachable from it) | none of the period ones |
| `child_only` | none | none | none of the period ones |

- Tabs: Home, [middle tab], [Child if hasChildren], Medicines (Meds & Care). `child_only` forces hasChildren = true.
- Always-on legend: Appointment, Milestone, Daily log, Medicine. Vaccination only when hasChildren.
- IVF and IUI are ways to conceive, like natural; pregnancy is after conceiving. The method carries
  into pregnancy (IVF uses the transfer-date way of dating; the pregnancy links to its IVF cycle).

## One source of truth

- The app already derives the current mode from records first (`shared/src/activeMode.ts`:
  active pregnancy > IVF with transfer > IVF > IUI > the journey she picked) and stores her journey
  (`user.activeJourney`: planning / ivf / embryo_transfer / iui / pregnancy / child_care).
  Do NOT add a parallel store. The stage is derived from those plus the new user fields.
- New fields on the user record (JSON `data` in SQLite, so no SQLite migration; backend users table
  gets columns): `onboardingCompleted: boolean`, `hasChildren: boolean`,
  `tryingToConceive: boolean`, `conceptionMethod: 'natural' | 'ivf' | 'iui' | null`.
  Kept in backups and restored.
- Shared selectors in `shared/src/phaseProfile.ts`: `getPhaseProfile(user, records)` →
  `{ stage, method, hasChildren, onboardingCompleted }`, `getVisibleTabs(profile)`,
  `getVisibleCalendarLegend(profile)`, `isModuleVisible(profile, module)` for
  'fertility' | 'ivf' | 'iui' | 'pregnancy' | 'children'. Unit-tested.
- Existing users (an account without `onboardingCompleted`) skip onboarding: they are marked
  completed on first load with a profile taken from their data (hasChildren = has any child;
  stage from the mode). They can change it in Account > My Phase & Modules.
- Adding a child (form, Alphi, live birth) sets hasChildren = true.

## Onboarding (new accounts, right after Accept & Continue on register)

1. Stage: Track my periods / Trying to conceive / I'm pregnant / (smaller) Just my child / family meds.
2. Quick setup: periods → last period start (required to continue, or Skip), optional end, cycle
   length 28 / 32 / custom, saved as a real cycle through the existing period route. Trying →
   Natural / IVF / IUI (Natural also shows the period setup). Pregnant → Natural / IVF / IUI, then the
   existing LMP / Current Week / Due Date / Transfer form (IVF defaults to Transfer). Child only → skip.
3. "Do you already have a child whose records you want to track?" Yes / No → Finish.
Every step can be skipped; the default is `period` with no child. Match the app's look (theme.ts).

## Hidden modules

- No notification links to a hidden module. Reminders for a hidden module (child vaccines when
  hasChildren is off; IVF / IUI reminders outside an ivf/iui method) are not scheduled; turning the
  module on re-arms them. In-app notifications of a hidden module are not listed.
- Alphi: no quick chips, redirect cards or page links to hidden modules. Asking it to save something
  for a hidden module answers that the module is off and how to turn it on (Account > My Phase &
  Modules), and saves nothing.
- Home: Vaccines Due only with hasChildren; Avg cycle only on the Periods tab stages; Care Calendar
  legend and dots from `getVisibleCalendarLegend`; Health Vitals link stays.
- Tours skip steps for hidden tabs. Nothing is ever deleted when a module is hidden.

## Stage changes

- Account > My Phase & Modules: change stage, method and child at any time. Only changes what is shown.
- + Log (daily log) gets "Pregnancy test: Positive / Negative" (prominent when trying naturally,
  tucked away when only tracking). Positive asks "Congratulations! Switch to Pregnancy mode?"; on yes,
  stage pregnancy, method natural, and the pregnancy setup opens.
- IVF / IUI Positive Beta-hCG keeps switching to pregnancy automatically (client's ask); method stays.
- Ending a pregnancy asks neutrally: Live birth → congratulations, add the baby, hasChildren on,
  stage back to period. Ended → quietly back to period, no celebration (no milestone pose, no confetti).
- Alphi poses: milestone only in pregnancy; vaccine alert only with hasChildren.

## Rules for agents

Same as `mobile/e2e/FIX-BRIEF.md` (own files only, never commit / stash / reset, new text in your
`mobile/src/i18n/translations/fixes/<group>.ts` with en / hi / mr, keep backend in step, tsc clean,
tests pass, no new lint errors). The dev server is http://localhost:8091.
