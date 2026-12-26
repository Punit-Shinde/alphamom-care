# Pending decisions

Open choices to settle in a later session. Remove an entry once it is decided and built.

## 1. "Clear all" for missed doses from earlier days

**Where:** Home > Needs Attention > Missed Doses, under "Earlier days (n)".
Code: `mobile/src/screens/DashboardScreen/components/missedDoseNodes.tsx`, `attentionHelpers.ts` (`skipDosesInTurn`).

**What it does now:** the app has no "dismiss" action for a missed dose, so "Clear all" runs
the existing Skip action on each one, with the note "Not taken (cleared later)". The confirm
dialog says so.

**Problem:** those doses then count as **skipped**, not missed, in Medicine History and in the
adherence numbers (Insights, doctor summary). For a health record, a missed dose should stay
missed.

**Options:**
- **A. Keep as now:** cleared doses count as skipped. No more work.
- **B. Add a "seen" flag (recommended):** cleared doses stay "missed" but are hidden from
  Needs Attention. Needs:
  - a new field on the dose (for example `acknowledgedAt`) in the offline API
    (`mobile/src/offline/offlineApi.ts`) and on the server (`backend/src`, with a migration)
  - a bulk "acknowledge" route on both, with tests
  - Needs Attention and the bell skip acknowledged doses; History, Insights and the doctor
    summary still count them as missed
  - "Clear all" calls the new route instead of Skip

**Decide:** A or B.
