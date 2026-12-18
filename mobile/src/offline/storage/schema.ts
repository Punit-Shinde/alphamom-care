import type { CollectionKey } from './types';

/**
 * Offline-mode SQLite schema.
 *
 * Every record is stored whole as JSON in `data`, which stays the source of truth, so no field the
 * app writes is ever lost. The columns analytics and lookups need are generated from that JSON
 * (snake_case, matching the backend tables) and indexed. `seq` keeps each list's order.
 */
export interface CollectionSpec {
  key: CollectionKey;
  table: string;
  /** Generated column name -> JSON key in the record */
  columns: Record<string, string>;
  indexes: string[][];
}

const BASE_COLLECTIONS: CollectionSpec[] = [
  {
    key: 'periodCycles',
    table: 'period_cycles',
    columns: { start_date: 'startDate', end_date: 'endDate', cycle_length: 'cycleLength', is_irregular: 'isIrregular' },
    indexes: [['user_id', 'start_date']],
  },
  {
    key: 'ivfCycles',
    table: 'ivf_cycles',
    columns: { start_date: 'startDate', status: 'status', embryo_transfer_date: 'embryoTransferDate' },
    indexes: [['user_id', 'start_date']],
  },
  {
    key: 'iuiCycles',
    table: 'iui_cycles',
    columns: { start_date: 'startDate', status: 'status', iui_procedure_date: 'iuiProcedureDate' },
    indexes: [['user_id', 'start_date']],
  },
  {
    key: 'pregnancies',
    table: 'pregnancies',
    columns: { is_active: 'isActive', lmp_date: 'lmpDate', edd_date: 'eddDate', status: 'status' },
    indexes: [['user_id', 'is_active']],
  },
  {
    key: 'medicines',
    table: 'medicines',
    columns: {
      medicine_name: 'medicineName',
      status: 'status',
      start_date: 'startDate',
      end_date: 'endDate',
      frequency_type: 'frequencyType',
      journey_context: 'journeyContext',
    },
    indexes: [['user_id', 'status']],
  },
  {
    key: 'medicineDoses',
    table: 'medicine_doses',
    columns: {
      medicine_id: 'medicineId',
      scheduled_date: 'scheduledDate',
      scheduled_time: 'scheduledTime',
      status: 'status',
    },
    indexes: [
      ['user_id', 'scheduled_date'],
      ['medicine_id', 'scheduled_date'],
      ['user_id', 'status'],
    ],
  },
  {
    key: 'familyLinks',
    table: 'family_links',
    columns: { status: 'status' },
    indexes: [],
  },
  {
    key: 'familyAlerts',
    table: 'family_alerts',
    columns: {},
    indexes: [],
  },
  {
    key: 'children',
    table: 'children',
    columns: { name: 'name', dob: 'dob' },
    indexes: [],
  },
  {
    key: 'vaccineRecords',
    table: 'vaccine_records',
    columns: {
      child_id: 'childId',
      source_type: 'sourceType',
      recommended_date: 'recommendedDate',
      actual_date: 'actualDate',
    },
    indexes: [['child_id', 'recommended_date']],
  },
  {
    key: 'growthRecords',
    table: 'growth_records',
    columns: { child_id: 'childId', recorded_date: 'recordedDate' },
    indexes: [['child_id', 'recorded_date']],
  },
  {
    key: 'appointments',
    table: 'appointments',
    columns: {
      appointment_type: 'appointmentType',
      appointment_date: 'appointmentDate',
      appointment_time: 'appointmentTime',
      status: 'status',
      child_id: 'childId',
    },
    indexes: [['user_id', 'appointment_date']],
  },
  {
    key: 'notifications',
    table: 'notifications',
    columns: { category: 'category', dedupe_key: 'dedupeKey', created_at: 'created_at' },
    indexes: [['user_id', 'created_at']],
  },
];

const V2_COLLECTIONS: CollectionSpec[] = [
  {
    key: 'motherHealthRecords',
    table: 'mother_health_records',
    columns: { record_date: 'date' },
    indexes: [['user_id', 'record_date']],
  },
  {
    key: 'careNotes',
    table: 'care_notes',
    columns: { category: 'category', note_date: 'date' },
    indexes: [['user_id', 'note_date']],
  },
  {
    key: 'doctorContacts',
    table: 'doctor_contacts',
    columns: { doctor_name: 'doctorName' },
    indexes: [],
  },
  {
    key: 'familyCareProfiles',
    table: 'family_care_profiles',
    columns: { name: 'name' },
    indexes: [],
  },
];

const V3_COLLECTIONS: CollectionSpec[] = [
  {
    key: 'dailyLogs',
    table: 'daily_logs',
    columns: { log_date: 'date' },
    indexes: [['user_id', 'log_date']],
  },
];

export const COLLECTIONS: CollectionSpec[] = [...BASE_COLLECTIONS, ...V2_COLLECTIONS, ...V3_COLLECTIONS];

function collectionTableSql(spec: CollectionSpec): string {
  const generated = Object.entries(spec.columns).map(
    ([col, key]) => `  ${col} GENERATED ALWAYS AS (json_extract(data, '$.${key}')) VIRTUAL`
  );
  const lines = [
    '  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE',
    '  id TEXT NOT NULL',
    '  seq REAL NOT NULL',
    '  data TEXT NOT NULL',
    ...generated,
    '  PRIMARY KEY (user_id, id)',
  ];
  const indexSql = spec.indexes.map(
    (cols) => `CREATE INDEX IF NOT EXISTS idx_${spec.table}_${cols.join('_')} ON ${spec.table} (${cols.join(', ')});`
  );
  return [`CREATE TABLE IF NOT EXISTS ${spec.table} (\n${lines.join(',\n')}\n);`, ...indexSql].join('\n');
}

/** Ordered schema migrations; index + 1 is the `PRAGMA user_version` each one brings the file to. */
export const MIGRATIONS: string[] = [
  [
    `CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
    `CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  mobile TEXT NOT NULL UNIQUE,
  data TEXT NOT NULL,
  fertility_profile TEXT
);`,
    `CREATE TABLE IF NOT EXISTS auth_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE
);`,
    `CREATE TABLE IF NOT EXISTS otp_sessions (id TEXT PRIMARY KEY, data TEXT NOT NULL);`,
    ...BASE_COLLECTIONS.map(collectionTableSql),
  ].join('\n'),
  V2_COLLECTIONS.map(collectionTableSql).join('\n'),
  V3_COLLECTIONS.map(collectionTableSql).join('\n'),
  // v4: small private values (Alphi chat history) kept in the encrypted file, not AsyncStorage
  `CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);`,
];
