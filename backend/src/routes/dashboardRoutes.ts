import { Router } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { createRateLimiter } from '../security.js';
import { addDays, getTodayIstDate } from '../../../shared/src/dateUtils.js';
import {
  formatFoodInstructionLabel,
  type FoodInstruction,
} from '../../../shared/src/medicineSchedule.js';
import { runNotificationTick } from '../services/notificationEngine.js';
import { calculateFertilityEstimates, calculatePregnancyProgress } from '../../../shared/src/pregnancyEngine.js';
import { classifyVaccineStatus } from '../../../shared/src/vaccinationData.js';
import { formatAppointmentRow } from './appointmentRoutes.js';
import { activeModeFor, phaseProfileFor } from '../services/activeMode.js';
import { isModuleVisible } from '../../../shared/src/phaseProfile.js';

export function createDashboardRouter(db: DatabaseSync) {
  const router = Router();
  router.use(requireAuth(db));

  // The app-wide active mode (same rule as the phone): pregnancy, transfer, ivf, iui or period
  router.get('/active-mode', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const { mode, journey, stored } = activeModeFor(db, uid);
    const preg = db
      .prepare('SELECT lmp_date, pregnancy_start_date, edd_date FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1')
      .get(uid) as Record<string, unknown> | undefined;
    return res.json({
      activeMode: mode,
      activeJourney: journey,
      storedJourney: stored,
      pregnancyWeek: preg
        ? calculatePregnancyProgress(String(preg.lmp_date), String(preg.pregnancy_start_date), String(preg.edd_date)).gestationalWeek
        : null,
      profile: phaseProfileFor(db, uid),
    });
  });

  router.get('/dashboard', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const today = getTodayIstDate();
    const next14 = addDays(today, 14);

    // Run lightweight notification evaluation for current date/time
    runNotificationTick(db);

    // Records decide the mode first, then the journey she picked (services/activeMode.ts)
    const { mode: activeMode, journey: activeJourney, stored: storedJourneyValue } = activeModeFor(db, uid);

    const todaysDoses = db
      .prepare(
        `SELECT d.*, m.medicine_name, m.strength, m.form, m.custom_form, m.route_of_administration,
                m.quantity_value, m.quantity_unit, m.food_instruction, m.journey_context,
                m.for_member_type, m.for_member_id, m.for_member_name
         FROM medicine_doses d
         JOIN medicines m ON m.id = d.medicine_id
         WHERE d.user_id = ? AND d.scheduled_date = ? AND m.status = 'active'
         ORDER BY d.scheduled_time ASC`
      )
      .all(uid, today) as Array<Record<string, unknown>>;

    const pendingDoses = todaysDoses.filter((d) => d.status === 'pending' || d.status === 'snoozed');
    const missedDoses = db
      .prepare(
        `SELECT d.*, m.medicine_name, m.strength, m.form, m.custom_form, m.route_of_administration,
                m.quantity_value, m.quantity_unit, m.food_instruction, m.journey_context,
                m.for_member_type, m.for_member_id, m.for_member_name
         FROM medicine_doses d
         JOIN medicines m ON m.id = d.medicine_id
         WHERE d.user_id = ? AND d.status = 'missed' AND m.status = 'active'
         ORDER BY d.scheduled_date DESC, d.scheduled_time DESC`
      )
      .all(uid) as Array<Record<string, unknown>>;

    const upcomingAppointments = (
      db
        .prepare(
          `SELECT * FROM appointments
           WHERE user_id = ? AND status = 'scheduled' AND appointment_date >= ?
           ORDER BY appointment_date ASC, appointment_time ASC
           LIMIT 5`
        )
        .all(uid, today) as Array<Record<string, unknown>>
    ).map(formatAppointmentRow);

    const rawVaccines = db
      .prepare(
        `SELECT v.*, c.name AS child_name
         FROM vaccine_records v
         JOIN children c ON c.id = v.child_id
         WHERE v.user_id = ? AND v.actual_date IS NULL
         ORDER BY v.recommended_date ASC`
      )
      .all(uid) as Array<Record<string, unknown>>;

    const upcomingVaccinations = rawVaccines
      .map((v) => ({
        id: String(v.id),
        childId: String(v.child_id),
        childName: String(v.child_name),
        sourceType: String(v.source_type),
        vaccineName: String(v.vaccine_name),
        recommendedAgeLabel: String(v.recommended_age_label),
        recommendedDate: String(v.recommended_date),
        status: classifyVaccineStatus(String(v.recommended_date), null, today),
      }))
      // Every child's, most urgent first (already in date order): no cap, so none is hidden
      .filter((v) => v.recommendedDate <= next14 || v.status === 'missed' || v.status === 'due');
    const vaccinesDueCount = upcomingVaccinations.filter((v) => v.status === 'due' || v.status === 'missed').length;

    // Journey-relevant highlights
    let pregnancySummary = null;
    const activePreg = db.prepare(`SELECT * FROM pregnancies WHERE user_id = ? AND is_active = 1 LIMIT 1`).get(uid) as Record<string, unknown> | undefined;
    if (activePreg) {
      pregnancySummary = calculatePregnancyProgress(
        String(activePreg.lmp_date),
        String(activePreg.pregnancy_start_date),
        String(activePreg.edd_date),
        today
      );
    }

    let ivfSummary = null;
    if (activeJourney === 'ivf' || activeJourney === 'embryo_transfer') {
      const ivf = db
        .prepare(`SELECT id, CASE WHEN start_date_known = 0 THEN NULL ELSE start_date END AS start_date, clinic_name, doctor_name, transfer_type, embryo_age, embryo_transfer_date, beta_hcg_date, status FROM ivf_cycles WHERE user_id = ? AND status = 'active' ORDER BY ivf_cycles.start_date DESC LIMIT 1`)
        .get(uid) as Record<string, unknown> | undefined;
      if (ivf) ivfSummary = ivf;
    }

    let iuiSummary = null;
    if (activeJourney === 'iui') {
      const iui = db
        .prepare(`SELECT id, CASE WHEN start_date_known = 0 THEN NULL ELSE start_date END AS start_date, clinic_name, doctor_name, trigger_injection_date, iui_procedure_date, pregnancy_test_date, status FROM iui_cycles WHERE user_id = ? AND status = 'active' ORDER BY iui_cycles.start_date DESC LIMIT 1`)
        .get(uid) as Record<string, unknown> | undefined;
      if (iui) iuiSummary = iui;
    }

    let fertilitySummary = null;
    if (activeMode === 'period' && activeJourney === 'planning' && !activePreg) {
      const fp = db.prepare('SELECT * FROM fertility_profiles WHERE user_id = ?').get(uid) as Record<string, unknown> | undefined;
      if (fp?.lmp_date) {
        fertilitySummary = calculateFertilityEstimates(
          String(fp.lmp_date),
          Number(fp.avg_cycle_length),
          Boolean(fp.irregular_cycles)
        );
      }
    }

    let childSummary = null;
    if (activeJourney === 'child_care') {
      const childrenRows = db
        .prepare('SELECT id, name, dob FROM children WHERE user_id = ? ORDER BY created_at DESC')
        .all(uid) as Array<Record<string, unknown>>;
      const primaryChild = childrenRows[0];
      const nextVax = upcomingVaccinations[0] || null;
      childSummary = {
        childrenCount: childrenRows.length,
        childName: primaryChild ? String(primaryChild.name) : null,
        childDob: primaryChild ? String(primaryChild.dob) : null,
        dueVaxCount: upcomingVaccinations.length,
        nextVaccineName: nextVax ? nextVax.vaccineName : null,
        nextVaccineDate: nextVax ? nextVax.recommendedDate : null,
      };
    }

    const unreadNotifications = db
      .prepare(`SELECT COUNT(*) AS cnt FROM notification_logs WHERE user_id = ? AND status != 'read'`)
      .get(uid) as { cnt: number };

    const mapDose = (d: Record<string, unknown>) => ({
      id: String(d.id),
      medicineId: String(d.medicine_id),
      medicineName: String(d.medicine_name),
      strength: String(d.strength || ''),
      form: d.form === 'Other' && d.custom_form ? String(d.custom_form) : String(d.form),
      routeOfAdministration: String(d.route_of_administration || ''),
      quantity: `${String(d.quantity_value)} ${String(d.quantity_unit)}`,
      foodInstruction: String(d.food_instruction),
      foodInstructionLabel: formatFoodInstructionLabel(String(d.food_instruction) as FoodInstruction),
      scheduledDate: String(d.scheduled_date),
      scheduledTime: String(d.scheduled_time),
      status: String(d.status),
      notes: String(d.notes || ''),
      journeyContext: String(d.journey_context || 'general'),
      forMemberType: String(d.for_member_type || 'self'),
      forMemberId: String(d.for_member_id || ''),
      forMemberName: String(d.for_member_name || ''),
    });

    return res.json({
      date: today,
      activeMode,
      activeJourney,
      storedJourney: storedJourneyValue,
      todaysMedicines: todaysDoses.map(mapDose),
      pendingMedicineDoses: pendingDoses.map(mapDose),
      missedMedicineDoses: missedDoses.map(mapDose),
      missedDosesCount: missedDoses.length,
      upcomingAppointments,
      upcomingVaccinations,
      vaccinesDueCount,
      pregnancySummary,
      ivfSummary,
      iuiSummary,
      fertilitySummary,
      childSummary,
      unreadNotificationsCount: Number(unreadNotifications.cnt || 0),
    });
  });

  // Phone reminders for appointments, child vaccines and the Beta-hCG / IUI test in the next 60
  // days (mobile/src/services/careReminders.ts). Same rules as the app's offline answer: a hidden
  // module gets no reminders.
  router.get('/reminders/upcoming', (req: AuthenticatedRequest, res) => {
    const uid = req.userId!;
    const today = getTodayIstDate();
    const until = addDays(today, 60);
    const profile = phaseProfileFor(db, uid);
    const childrenOn = isModuleVisible(profile, 'children');
    const ivfOn = isModuleVisible(profile, 'ivf');
    const iuiOn = isModuleVisible(profile, 'iui');
    const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
    const appointments = (
      db
        .prepare(
          `SELECT id, child_id, appointment_date, appointment_time, doctor_name, appointment_type FROM appointments
           WHERE user_id = ? AND status = 'scheduled' AND appointment_date >= ? AND appointment_date <= ?
           ORDER BY appointment_date, appointment_time`
        )
        .all(uid, today, until) as Array<Record<string, unknown>>
    )
      // A child's visit needs the Child module, like its vaccines
      .filter((a) => childrenOn || !a.child_id)
      .map((a) => ({
        id: str(a.id),
        date: str(a.appointment_date),
        time: a.appointment_time ? str(a.appointment_time) : null,
        doctorName: str(a.doctor_name),
        appointmentType: str(a.appointment_type),
      }));
    const vaccines = childrenOn
      ? (
          db
            .prepare(
              `SELECT v.id, v.child_id, v.vaccine_name, COALESCE(v.reminder_date, v.recommended_date) AS d, c.name AS child_name
               FROM vaccine_records v JOIN children c ON c.id = v.child_id
               WHERE c.user_id = ? AND v.actual_date IS NULL AND COALESCE(v.reminder_date, v.recommended_date) BETWEEN ? AND ?
               ORDER BY d`
            )
            .all(uid, today, until) as Array<Record<string, unknown>>
        ).map((v) => ({ id: str(v.id), childId: str(v.child_id), childName: str(v.child_name), vaccineName: str(v.vaccine_name), date: str(v.d) }))
      : [];
    // Only while the cycle is open and no result is entered yet
    const tests = (table: 'ivf_cycles' | 'iui_cycles', dateCol: string, resultCol: string) =>
      (
        db
          .prepare(
            `SELECT id, ${dateCol} AS d FROM ${table}
             WHERE user_id = ? AND status NOT IN ('completed', 'cancelled') AND TRIM(COALESCE(${resultCol}, '')) = ''
               AND ${dateCol} BETWEEN ? AND ?`
          )
          .all(uid, today, until) as Array<Record<string, unknown>>
      ).map((c) => ({ id: str(c.id), date: str(c.d) }));
    const betaHcg = [
      ...(ivfOn ? tests('ivf_cycles', 'beta_hcg_date', 'beta_hcg_result') : []),
      ...(iuiOn ? tests('iui_cycles', 'pregnancy_test_date', 'pregnancy_test_result') : []),
    ];
    return res.json({ appointments, vaccines, betaHcg });
  });

  router.get('/notifications', (req: AuthenticatedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM notification_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 60')
      .all(req.userId!) as Array<Record<string, unknown>>;
    // Cards of a hidden module are left out (nothing is deleted): vaccines need the Child module
    const childrenOn = isModuleVisible(phaseProfileFor(db, req.userId!), 'children');
    // A child's visit is the Child module's too
    const childAppts = childrenOn
      ? new Set<string>()
      : new Set(
          (db.prepare('SELECT id FROM appointments WHERE user_id = ? AND child_id IS NOT NULL').all(req.userId!) as Array<{ id: string }>).map((r) => String(r.id))
        );
    return res.json({
      notifications: rows.filter(
        (n) => childrenOn || (n.category !== 'vaccination' && !(n.category === 'appointment' && childAppts.has(String(n.ref_id))))
      ),
    });
  });

  router.post('/notifications/:id/read', (req: AuthenticatedRequest, res) => {
    db.prepare(`UPDATE notification_logs SET status = 'read' WHERE id = ? AND user_id = ?`).run(String(req.params.id), req.userId!);
    return res.json({ ok: true });
  });

  // Always runs at the real current time: a caller-supplied date would let any user mark every
  // user's future doses as missed.
  // Runs the reminder job for every user, so callers may only nudge it now and then
  router.post('/notifications/tick', createRateLimiter(3, 60_000, 'notifications-tick'), (_req: AuthenticatedRequest, res) => {
    const summary = runNotificationTick(db);
    return res.json({ summary });
  });

  return router;
}
