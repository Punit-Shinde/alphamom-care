import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { config } from './config.js';
import { backfillPhaseFields } from '../../shared/src/phaseProfile.js';

export function createDatabase(dbPath = config.dbPath): DatabaseSync {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      mobile_hash TEXT UNIQUE NOT NULL,
      mobile_encrypted TEXT NOT NULL,
      full_name TEXT NOT NULL DEFAULT '',
      email_encrypted TEXT,
      language TEXT NOT NULL DEFAULT 'en',
      active_journey TEXT NOT NULL DEFAULT 'planning',
      dpdp_consent_at TEXT,
      dpdp_consent_version TEXT,
      disclaimer_accepted_at TEXT,
      disclaimer_version TEXT,
      privacy_settings_json TEXT NOT NULL DEFAULT '{}',
      avatar_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_sessions (
      id TEXT PRIMARY KEY,
      mobile_hash TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      purpose TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      expires_at TEXT NOT NULL,
      revoked_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS push_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL,
      platform TEXT NOT NULL DEFAULT 'expo',
      created_at TEXT NOT NULL,
      UNIQUE(user_id, token)
    );

    CREATE TABLE IF NOT EXISTS fertility_profiles (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      lmp_date TEXT,
      avg_cycle_length INTEGER NOT NULL DEFAULT 28,
      avg_period_duration INTEGER NOT NULL DEFAULT 5,
      irregular_cycles INTEGER NOT NULL DEFAULT 0,
      notes_encrypted TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS period_cycles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT,
      cycle_length INTEGER,
      is_irregular INTEGER NOT NULL DEFAULT 0,
      flow_intensity TEXT NOT NULL DEFAULT '',
      symptoms_json TEXT NOT NULL DEFAULT '[]',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS ivf_cycles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      clinic_name TEXT NOT NULL DEFAULT '',
      doctor_name TEXT NOT NULL DEFAULT '',
      stimulation_start_date TEXT,
      stimulation_phase_notes_encrypted TEXT,
      follicle_records_encrypted TEXT,
      ultrasound_blood_records_encrypted TEXT,
      egg_retrieval_date TEXT,
      eggs_retrieved INTEGER,
      fertilization_updates_encrypted TEXT,
      embryo_development_encrypted TEXT,
      embryos_frozen INTEGER,
      freezing_details_encrypted TEXT,
      transfer_type TEXT NOT NULL DEFAULT 'none',
      embryo_age TEXT NOT NULL DEFAULT 'none',
      embryo_transfer_date TEXT,
      embryo_transfer_details_encrypted TEXT,
      beta_hcg_date TEXT,
      beta_hcg_result TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS iui_cycles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      clinic_name TEXT NOT NULL DEFAULT '',
      doctor_name TEXT NOT NULL DEFAULT '',
      follicle_monitoring_encrypted TEXT,
      ovulation_monitoring_encrypted TEXT,
      trigger_injection_date TEXT,
      trigger_injection_time TEXT,
      iui_procedure_date TEXT,
      pregnancy_test_date TEXT,
      pregnancy_test_result TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pregnancies (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      is_active INTEGER NOT NULL DEFAULT 1,
      lmp_date TEXT NOT NULL,
      pregnancy_start_date TEXT NOT NULL,
      edd_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      mother_health_records_encrypted TEXT,
      ultrasound_records_encrypted TEXT,
      milestones_encrypted TEXT,
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      medicine_name TEXT NOT NULL,
      brand_name TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      strength TEXT NOT NULL,
      form TEXT NOT NULL,
      custom_form TEXT NOT NULL DEFAULT '',
      route_of_administration TEXT NOT NULL DEFAULT '',
      quantity_value TEXT NOT NULL,
      quantity_unit TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      food_instruction TEXT NOT NULL,
      frequency_type TEXT NOT NULL,
      frequency_config_json TEXT NOT NULL DEFAULT '{}',
      reminder_times_json TEXT NOT NULL DEFAULT '[]',
      doctor_name TEXT NOT NULL DEFAULT '',
      notes_encrypted TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      status_reason TEXT NOT NULL DEFAULT '',
      journey_context TEXT NOT NULL DEFAULT 'general',
      for_member_type TEXT NOT NULL DEFAULT 'self',
      for_member_id TEXT NOT NULL DEFAULT '',
      for_member_name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS medicine_doses (
      id TEXT PRIMARY KEY,
      medicine_id TEXT NOT NULL REFERENCES medicines(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      scheduled_date TEXT NOT NULL,
      scheduled_time TEXT NOT NULL,
      scheduled_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      action_at TEXT,
      snooze_until TEXT,
      follow_up_sent INTEGER NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(medicine_id, scheduled_date, scheduled_time)
    );

    CREATE TABLE IF NOT EXISTS family_links (
      id TEXT PRIMARY KEY,
      patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      family_mobile_hash TEXT NOT NULL,
      family_mobile_encrypted TEXT NOT NULL,
      family_name TEXT NOT NULL,
      relationship TEXT NOT NULL,
      invite_code_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      permissions_json TEXT NOT NULL,
      patient_permission_granted INTEGER NOT NULL DEFAULT 0,
      accepted_by_user_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS family_alerts (
      id TEXT PRIMARY KEY,
      family_link_id TEXT NOT NULL REFERENCES family_links(id) ON DELETE CASCADE,
      patient_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      medicine_id TEXT,
      dose_id TEXT,
      alert_type TEXT NOT NULL,
      message TEXT NOT NULL,
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS children (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      dob TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT '',
      birth_weight_kg REAL,
      birth_height_cm REAL,
      blood_group TEXT NOT NULL DEFAULT '',
      pediatrician_name TEXT NOT NULL DEFAULT '',
      hospital_name TEXT NOT NULL DEFAULT '',
      medical_history_encrypted TEXT,
      is_je_endemic_district INTEGER NOT NULL DEFAULT 0,
      avatar_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS vaccine_records (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL,
      gov_vaccine_id TEXT,
      vaccine_name TEXT NOT NULL,
      brand_name TEXT NOT NULL DEFAULT '',
      dose_number TEXT NOT NULL DEFAULT '1',
      recommended_age_label TEXT NOT NULL DEFAULT '',
      recommended_date TEXT NOT NULL,
      reminder_date TEXT,
      actual_date TEXT,
      status TEXT NOT NULL DEFAULT 'upcoming',
      hospital_or_clinic TEXT NOT NULL DEFAULT '',
      doctor_name TEXT NOT NULL DEFAULT '',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS growth_records (
      id TEXT PRIMARY KEY,
      child_id TEXT NOT NULL REFERENCES children(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      recorded_date TEXT NOT NULL,
      weight_kg REAL,
      height_cm REAL,
      head_circumference_cm REAL,
      milestones_json TEXT NOT NULL DEFAULT '[]',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS appointments (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      child_id TEXT REFERENCES children(id) ON DELETE SET NULL,
      appointment_type TEXT NOT NULL,
      doctor_name TEXT NOT NULL,
      clinic_or_hospital TEXT NOT NULL DEFAULT '',
      appointment_date TEXT NOT NULL,
      appointment_time TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      notes_encrypted TEXT,
      reminder_offsets_json TEXT NOT NULL DEFAULT '[5,4,3,0]',
      status TEXT NOT NULL DEFAULT 'scheduled',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      dedupe_key TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      payload_json TEXT NOT NULL DEFAULT '{}',
      scheduled_for TEXT NOT NULL,
      delivered_at TEXT,
      status TEXT NOT NULL DEFAULT 'queued',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mother_health_records (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      pregnancy_id TEXT,
      record_date TEXT NOT NULL,
      weight_kg TEXT NOT NULL DEFAULT '',
      blood_pressure TEXT NOT NULL DEFAULT '',
      blood_sugar TEXT NOT NULL DEFAULT '',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS care_notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'general',
      note_date TEXT NOT NULL,
      mood_tag TEXT NOT NULL DEFAULT '',
      appointment_id TEXT,
      title TEXT NOT NULL DEFAULT '',
      content_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS doctor_contacts (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      doctor_name TEXT NOT NULL,
      specialty TEXT NOT NULL DEFAULT '',
      clinic_or_hospital TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      whatsapp TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      notes_encrypted TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS family_care_profiles (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      relationship TEXT NOT NULL DEFAULT '',
      mobile_masked TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    -- Daily log: sleep, water, baby kicks and a home pregnancy test, one row per date
    CREATE TABLE IF NOT EXISTS daily_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      log_date TEXT NOT NULL,
      sleep_hours REAL,
      water_glasses REAL,
      kick_count REAL,
      pregnancy_test TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(user_id, log_date)
    );

    -- Copies of rows taken before a delete from Alphi chat, so its Undo can put them back.
    -- Kept on the server: restore uses these, never rows sent by the app.
    CREATE TABLE IF NOT EXISTS alphi_snapshots (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      ref_id TEXT NOT NULL,
      rows_encrypted TEXT NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_alphi_snapshots_user ON alphi_snapshots(user_id, expires_at);
    CREATE INDEX IF NOT EXISTS idx_medicine_doses_user_date ON medicine_doses(user_id, scheduled_date, status);
    CREATE INDEX IF NOT EXISTS idx_appointments_user_date ON appointments(user_id, appointment_date);
    CREATE INDEX IF NOT EXISTS idx_vaccine_records_child ON vaccine_records(child_id, source_type, recommended_date);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notification_logs(user_id, status, scheduled_for);
    CREATE INDEX IF NOT EXISTS idx_care_notes_user_date ON care_notes(user_id, note_date);
    CREATE INDEX IF NOT EXISTS idx_mother_health_user_date ON mother_health_records(user_id, record_date);
  `);

  try { db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE users ADD COLUMN date_of_birth TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE children ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE medicines ADD COLUMN status_reason TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE medicines ADD COLUMN route_of_administration TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE medicines ADD COLUMN for_member_type TEXT NOT NULL DEFAULT 'self'"); } catch {}
  try { db.exec("ALTER TABLE medicines ADD COLUMN for_member_id TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE medicines ADD COLUMN for_member_name TEXT NOT NULL DEFAULT ''"); } catch {}
  // "Skip until date": doses generated later inside the window are created as skipped
  try { db.exec("ALTER TABLE medicines ADD COLUMN skip_until_date TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE period_cycles ADD COLUMN flow_intensity TEXT NOT NULL DEFAULT ''"); } catch {}
  try { db.exec("ALTER TABLE period_cycles ADD COLUMN symptoms_json TEXT NOT NULL DEFAULT '[]'"); } catch {}
  // 0 when only the transfer was logged: start_date then holds a stand-in date for sorting only
  try { db.exec("ALTER TABLE ivf_cycles ADD COLUMN start_date_known INTEGER NOT NULL DEFAULT 1"); } catch {}
  try { db.exec("ALTER TABLE iui_cycles ADD COLUMN start_date_known INTEGER NOT NULL DEFAULT 1"); } catch {}
  try { db.exec("ALTER TABLE pregnancies ADD COLUMN ended_at TEXT"); } catch {}
  // Older versions switched a pregnancy off without ending it, so history showed two "Active"
  db.exec("UPDATE pregnancies SET status = 'ended' WHERE is_active = 0 AND status = 'active'");
  // Phase profile (mobile/e2e/PHASES-BRIEF.md). onboarding_completed NULL = an account from before
  // onboarding existed; new accounts are inserted with 0.
  try { db.exec('ALTER TABLE users ADD COLUMN onboarding_completed INTEGER'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN has_children INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN trying_to_conceive INTEGER NOT NULL DEFAULT 0'); } catch {}
  try { db.exec('ALTER TABLE users ADD COLUMN conception_method TEXT'); } catch {}
  // How a pregnancy was conceived (natural / ivf / iui), and the IVF / IUI cycle it came from
  try { db.exec('ALTER TABLE pregnancies ADD COLUMN conception_method TEXT'); } catch {}
  try { db.exec('ALTER TABLE pregnancies ADD COLUMN source_cycle_id TEXT'); } catch {}
  backfillPhaseProfiles(db);

  return db;
}

/** Accounts from before onboarding skip it, with a profile taken from their data. */
export function backfillPhaseProfiles(db: DatabaseSync) {
  const users = db.prepare('SELECT id, active_journey FROM users WHERE onboarding_completed IS NULL').all() as Array<Record<string, unknown>>;
  const update = db.prepare(
    'UPDATE users SET onboarding_completed = 1, has_children = ?, trying_to_conceive = ?, conception_method = ? WHERE id = ?'
  );
  for (const u of users) {
    const uid = String(u.id);
    const records = {
      pregnancies: (db.prepare('SELECT conception_method FROM pregnancies WHERE user_id = ? AND is_active = 1').all(uid) as Array<Record<string, unknown>>).map(
        (r) => ({ isActive: true, conceptionMethod: r.conception_method })
      ),
      ivfCycles: (db.prepare(`SELECT embryo_transfer_date FROM ivf_cycles WHERE user_id = ? AND status = 'active'`).all(uid) as Array<Record<string, unknown>>).map(
        (r) => ({ status: 'active', embryoTransferDate: r.embryo_transfer_date })
      ),
      iuiCycles: (db.prepare(`SELECT id FROM iui_cycles WHERE user_id = ? AND status = 'active'`).all(uid) as unknown[]).map(() => ({ status: 'active' })),
      children: db.prepare('SELECT id FROM children WHERE user_id = ?').all(uid) as unknown[],
    };
    const f = backfillPhaseFields({ activeJourney: String(u.active_journey || 'planning') }, records);
    update.run(f.hasChildren ? 1 : 0, f.tryingToConceive ? 1 : 0, f.conceptionMethod, uid);
  }
}
