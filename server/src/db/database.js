import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { createClient } from '@supabase/supabase-js';
import { env } from '../config/env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const JSON_FIELDS = {
  incident_categories: ['keywords'],
  incident_clusters: ['similarity_breakdown'],
  incidents: ['extracted_keywords'],
  root_causes: ['observed_facts', 'linked_cluster_ids', 'linked_report_ids', 'cross_categories'],
};

const BOOLEAN_FIELDS = {
  incident_clusters: ['is_recurring'],
  incidents: ['human_verified'],
};

const TABLE_COLUMNS = {
  departments: ['id', 'name', 'lead_role', 'avg_sla_hours'],
  incident_categories: ['id', 'name', 'default_department_id', 'keywords'],
  locations: ['id', 'name', 'zone_code', 'latitude', 'longitude', 'population_estimate', 'vulnerability_level'],
  incident_clusters: [
    'id', 'title', 'primary_category', 'location_id', 'area_name',
    'center_lat', 'center_lng', 'report_count', 'similarity_breakdown',
    'recurrence_risk_score', 'is_recurring', 'status', 'created_at', 'updated_at',
  ],
  incidents: [
    'id', 'reference_code', 'title', 'description', 'user_category', 'category_id',
    'ai_suggested_category', 'extracted_keywords', 'priority', 'ai_suggested_priority',
    'human_verified', 'severity', 'affected_asset', 'location_id', 'area_name',
    'latitude', 'longitude', 'image_data', 'status', 'cluster_id', 'department_id',
    'dedup_hash', 'reported_at', 'resolved_at', 'created_at', 'updated_at',
  ],
  root_causes: [
    'id', 'title', 'bottleneck_type', 'affected_infrastructure', 'location_id',
    'observed_facts', 'ai_hypothesis', 'confidence_score', 'confidence_level',
    'recommended_investigation', 'suggested_preventive_action', 'linked_cluster_ids',
    'linked_report_ids', 'cross_categories', 'verification_status', 'created_at', 'updated_at',
  ],
  preventive_actions: [
    'id', 'root_cause_id', 'title', 'description', 'department_id', 'location_id',
    'status', 'baseline_daily_complaints', 'post_action_daily_complaints',
    'approved_at', 'completed_at', 'created_at', 'updated_at',
  ],
  resources: [
    'id', 'resource_name', 'category', 'location_id', 'zone_name',
    'available_quantity', 'requested_quantity', 'unit', 'updated_at',
  ],
  public_updates: ['id', 'area_name', 'title', 'message', 'severity', 'published_at'],
};

const SQLITE_DDL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  lead_role TEXT NOT NULL,
  avg_sla_hours INTEGER NOT NULL DEFAULT 12 CHECK (avg_sla_hours > 0)
);

CREATE TABLE IF NOT EXISTS incident_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  default_department_id TEXT REFERENCES departments(id),
  keywords TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  zone_code TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  population_estimate INTEGER NOT NULL DEFAULT 0 CHECK (population_estimate >= 0),
  vulnerability_level TEXT NOT NULL CHECK (vulnerability_level IN ('Low', 'Moderate', 'High', 'Critical'))
);

CREATE TABLE IF NOT EXISTS incident_clusters (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  primary_category TEXT NOT NULL REFERENCES incident_categories(id),
  location_id TEXT REFERENCES locations(id),
  area_name TEXT NOT NULL,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  similarity_breakdown TEXT NOT NULL DEFAULT '{}',
  recurrence_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (recurrence_risk_score >= 0 AND recurrence_risk_score <= 100),
  is_recurring INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'investigating', 'mitigated', 'resolved')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  user_category TEXT REFERENCES incident_categories(id),
  category_id TEXT NOT NULL REFERENCES incident_categories(id),
  ai_suggested_category TEXT NOT NULL REFERENCES incident_categories(id),
  extracted_keywords TEXT NOT NULL DEFAULT '[]',
  priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  ai_suggested_priority TEXT NOT NULL CHECK (ai_suggested_priority IN ('Critical', 'High', 'Medium', 'Low')),
  human_verified INTEGER NOT NULL DEFAULT 0,
  severity INTEGER NOT NULL CHECK (severity >= 1 AND severity <= 5),
  affected_asset TEXT NOT NULL DEFAULT '',
  location_id TEXT REFERENCES locations(id),
  area_name TEXT NOT NULL,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  image_data TEXT,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_review', 'clustered', 'action_assigned', 'resolved')),
  cluster_id TEXT REFERENCES incident_clusters(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id),
  dedup_hash TEXT NOT NULL,
  reported_at TEXT NOT NULL,
  resolved_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS root_causes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  bottleneck_type TEXT NOT NULL,
  affected_infrastructure TEXT NOT NULL,
  location_id TEXT REFERENCES locations(id),
  observed_facts TEXT NOT NULL DEFAULT '[]',
  ai_hypothesis TEXT NOT NULL,
  confidence_score INTEGER NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 100),
  confidence_level TEXT NOT NULL CHECK (confidence_level IN ('Low', 'Medium', 'High')),
  recommended_investigation TEXT NOT NULL,
  suggested_preventive_action TEXT NOT NULL,
  linked_cluster_ids TEXT NOT NULL DEFAULT '[]',
  linked_report_ids TEXT NOT NULL DEFAULT '[]',
  cross_categories TEXT NOT NULL DEFAULT '[]',
  verification_status TEXT NOT NULL DEFAULT 'ai_hypothesis' CHECK (verification_status IN ('ai_hypothesis', 'human_verified', 'dismissed')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS preventive_actions (
  id TEXT PRIMARY KEY,
  root_cause_id TEXT REFERENCES root_causes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id),
  location_id TEXT REFERENCES locations(id),
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'in_progress', 'completed')),
  baseline_daily_complaints REAL NOT NULL DEFAULT 0,
  post_action_daily_complaints REAL NOT NULL DEFAULT 0,
  approved_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS resources (
  id TEXT PRIMARY KEY,
  resource_name TEXT NOT NULL,
  category TEXT NOT NULL,
  location_id TEXT REFERENCES locations(id),
  zone_name TEXT NOT NULL,
  available_quantity INTEGER NOT NULL DEFAULT 0 CHECK (available_quantity >= 0),
  requested_quantity INTEGER NOT NULL DEFAULT 0 CHECK (requested_quantity >= 0),
  unit TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public_updates (
  id TEXT PRIMARY KEY,
  area_name TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'advisory', 'urgent')),
  published_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_incidents_category ON incidents(category_id);
CREATE INDEX IF NOT EXISTS idx_incidents_priority ON incidents(priority);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents(status);
CREATE INDEX IF NOT EXISTS idx_incidents_cluster ON incidents(cluster_id);
CREATE INDEX IF NOT EXISTS idx_incidents_location ON incidents(location_id);
CREATE INDEX IF NOT EXISTS idx_incidents_reported_at ON incidents(reported_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_dedup_hash ON incidents(dedup_hash);
CREATE INDEX IF NOT EXISTS idx_clusters_location ON incident_clusters(location_id);
CREATE INDEX IF NOT EXISTS idx_actions_status ON preventive_actions(status);
CREATE INDEX IF NOT EXISTS idx_resources_zone ON resources(zone_name);
`;

const useSupabase = env.dbProvider === 'supabase' && Boolean(env.supabaseUrl && env.supabaseServiceKey);

let sqliteDb = null;
let supabaseClient = null;

if (useSupabase) {
  supabaseClient = createClient(env.supabaseUrl, env.supabaseServiceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
} else {
  const dataDir = path.resolve(__dirname, '../../data');
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, 'disasterlens.db');
  sqliteDb = new DatabaseSync(dbPath);
  sqliteDb.exec(SQLITE_DDL);
}

function deserializeRow(table, row) {
  if (!row) return null;
  const result = { ...row };
  for (const field of JSON_FIELDS[table] || []) {
    if (typeof result[field] === 'string') {
      try {
        result[field] = JSON.parse(result[field]);
      } catch {
        result[field] = field === 'similarity_breakdown' ? {} : [];
      }
    }
  }
  for (const field of BOOLEAN_FIELDS[table] || []) {
    result[field] = Boolean(result[field]);
  }
  return result;
}

function serializeForSqlite(table, data) {
  const allowed = TABLE_COLUMNS[table];
  const clean = {};
  for (const key of allowed) {
    if (data[key] === undefined) continue;
    let val = data[key];
    if ((JSON_FIELDS[table] || []).includes(key) && typeof val !== 'string') {
      val = JSON.stringify(val);
    } else if ((BOOLEAN_FIELDS[table] || []).includes(key)) {
      val = val ? 1 : 0;
    }
    clean[key] = val;
  }
  return clean;
}

function serializeForSupabase(table, data) {
  const allowed = TABLE_COLUMNS[table];
  const clean = {};
  for (const key of allowed) {
    if (data[key] === undefined) continue;
    clean[key] = data[key];
  }
  return clean;
}

export const db = {
  provider: useSupabase ? 'supabase' : 'sqlite',

  async getAll(table, { orderBy, ascending = false } = {}) {
    if (useSupabase) {
      let query = supabaseClient.from(table).select('*');
      if (orderBy) query = query.order(orderBy, { ascending });
      const { data, error } = await query;
      if (error) throw new Error(`Supabase getAll(${table}) failed: ${error.message}`);
      return (data || []).map((row) => deserializeRow(table, row));
    }

    const orderSql = orderBy && (TABLE_COLUMNS[table] || []).includes(orderBy)
      ? ` ORDER BY ${orderBy} ${ascending ? 'ASC' : 'DESC'}`
      : '';
    const rows = sqliteDb.prepare(`SELECT * FROM ${table}${orderSql}`).all();
    return rows.map((row) => deserializeRow(table, row));
  },

  async findOne(table, field, value) {
    if (!(TABLE_COLUMNS[table] || []).includes(field)) {
      throw new Error(`Invalid column ${field} on ${table}`);
    }
    if (useSupabase) {
      const { data, error } = await supabaseClient.from(table).select('*').eq(field, value).maybeSingle();
      if (error) throw new Error(`Supabase findOne(${table}) failed: ${error.message}`);
      return deserializeRow(table, data);
    }
    const row = sqliteDb.prepare(`SELECT * FROM ${table} WHERE ${field} = ? LIMIT 1`).get(value);
    return deserializeRow(table, row);
  },

  async insert(table, record) {
    if (useSupabase) {
      const payload = serializeForSupabase(table, record);
      const { data, error } = await supabaseClient.from(table).insert(payload).select().single();
      if (error) throw new Error(`Supabase insert(${table}) failed: ${error.message}`);
      return deserializeRow(table, data);
    }

    const payload = serializeForSqlite(table, record);
    const keys = Object.keys(payload);
    const placeholders = keys.map(() => '?').join(', ');
    const stmt = sqliteDb.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`);
    stmt.run(...keys.map((k) => payload[k]));
    return this.findOne(table, 'id', payload.id);
  },

  async insertMany(table, records) {
    if (!records.length) return [];
    if (useSupabase) {
      const payload = records.map((r) => serializeForSupabase(table, r));
      const { data, error } = await supabaseClient.from(table).insert(payload).select();
      if (error) throw new Error(`Supabase insertMany(${table}) failed: ${error.message}`);
      return (data || []).map((row) => deserializeRow(table, row));
    }

    sqliteDb.exec('BEGIN');
    try {
      for (const rec of records) {
        const payload = serializeForSqlite(table, rec);
        const keys = Object.keys(payload);
        const placeholders = keys.map(() => '?').join(', ');
        sqliteDb.prepare(`INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`)
          .run(...keys.map((k) => payload[k]));
      }
      sqliteDb.exec('COMMIT');
    } catch (err) {
      sqliteDb.exec('ROLLBACK');
      throw err;
    }
    return this.getAll(table);
  },

  async update(table, id, patch) {
    if (useSupabase) {
      const payload = serializeForSupabase(table, patch);
      const { data, error } = await supabaseClient.from(table).update(payload).eq('id', id).select().single();
      if (error) throw new Error(`Supabase update(${table}) failed: ${error.message}`);
      return deserializeRow(table, data);
    }

    const payload = serializeForSqlite(table, patch);
    const keys = Object.keys(payload);
    if (!keys.length) return this.findOne(table, 'id', id);
    const sets = keys.map((k) => `${k} = ?`).join(', ');
    sqliteDb.prepare(`UPDATE ${table} SET ${sets} WHERE id = ?`).run(...keys.map((k) => payload[k]), id);
    return this.findOne(table, 'id', id);
  },

  async clearAllTables() {
    const deleteOrder = [
      'preventive_actions',
      'incidents',
      'root_causes',
      'incident_clusters',
      'resources',
      'public_updates',
      'incident_categories',
      'locations',
      'departments',
    ];
    if (useSupabase) {
      for (const table of deleteOrder) {
        const { error } = await supabaseClient.from(table).delete().neq('id', '__none__');
        if (error) throw new Error(`Supabase clear(${table}) failed: ${error.message}`);
      }
      return;
    }

    sqliteDb.exec('BEGIN');
    try {
      for (const table of deleteOrder) {
        sqliteDb.exec(`DELETE FROM ${table}`);
      }
      sqliteDb.exec('COMMIT');
    } catch (err) {
      sqliteDb.exec('ROLLBACK');
      throw err;
    }
  },
};
