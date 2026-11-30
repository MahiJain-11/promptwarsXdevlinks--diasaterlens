-- DisasterLens PostgreSQL / Supabase Schema
-- Includes normalized tables, foreign keys, check constraints, and performance indexes.
-- All demo data is strictly synthetic; no personal victim PII is collected or stored.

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
  keywords JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS locations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  zone_code TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  population_estimate INTEGER NOT NULL DEFAULT 0 CHECK (population_estimate >= 0),
  vulnerability_level TEXT NOT NULL CHECK (vulnerability_level IN ('Low', 'Moderate', 'High', 'Critical'))
);

CREATE TABLE IF NOT EXISTS incident_clusters (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  primary_category TEXT NOT NULL REFERENCES incident_categories(id),
  location_id TEXT REFERENCES locations(id),
  area_name TEXT NOT NULL,
  center_lat DOUBLE PRECISION NOT NULL,
  center_lng DOUBLE PRECISION NOT NULL,
  report_count INTEGER NOT NULL DEFAULT 0 CHECK (report_count >= 0),
  similarity_breakdown JSONB NOT NULL DEFAULT '{}'::jsonb,
  recurrence_risk_score INTEGER NOT NULL DEFAULT 0 CHECK (recurrence_risk_score BETWEEN 0 AND 100),
  is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'investigating', 'mitigated', 'resolved')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  reference_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  user_category TEXT REFERENCES incident_categories(id),
  category_id TEXT NOT NULL REFERENCES incident_categories(id),
  ai_suggested_category TEXT NOT NULL REFERENCES incident_categories(id),
  extracted_keywords JSONB NOT NULL DEFAULT '[]'::jsonb,
  priority TEXT NOT NULL CHECK (priority IN ('Critical', 'High', 'Medium', 'Low')),
  ai_suggested_priority TEXT NOT NULL CHECK (ai_suggested_priority IN ('Critical', 'High', 'Medium', 'Low')),
  human_verified BOOLEAN NOT NULL DEFAULT FALSE,
  severity INTEGER NOT NULL CHECK (severity BETWEEN 1 AND 5),
  affected_asset TEXT NOT NULL DEFAULT '',
  location_id TEXT REFERENCES locations(id),
  area_name TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  image_data TEXT,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'under_review', 'clustered', 'action_assigned', 'resolved')),
  cluster_id TEXT REFERENCES incident_clusters(id) ON DELETE SET NULL,
  department_id TEXT REFERENCES departments(id),
  dedup_hash TEXT NOT NULL,
  reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS root_causes (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  bottleneck_type TEXT NOT NULL,
  affected_infrastructure TEXT NOT NULL,
  location_id TEXT REFERENCES locations(id),
  observed_facts JSONB NOT NULL DEFAULT '[]'::jsonb,
  ai_hypothesis TEXT NOT NULL,
  confidence_score INTEGER NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  confidence_level TEXT NOT NULL CHECK (confidence_level IN ('Low', 'Medium', 'High')),
  recommended_investigation TEXT NOT NULL,
  suggested_preventive_action TEXT NOT NULL,
  linked_cluster_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  linked_report_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  cross_categories JSONB NOT NULL DEFAULT '[]'::jsonb,
  verification_status TEXT NOT NULL DEFAULT 'ai_hypothesis' CHECK (verification_status IN ('ai_hypothesis', 'human_verified', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS preventive_actions (
  id TEXT PRIMARY KEY,
  root_cause_id TEXT REFERENCES root_causes(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  department_id TEXT NOT NULL REFERENCES departments(id),
  location_id TEXT REFERENCES locations(id),
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'approved', 'in_progress', 'completed')),
  baseline_daily_complaints DOUBLE PRECISION NOT NULL DEFAULT 0,
  post_action_daily_complaints DOUBLE PRECISION NOT NULL DEFAULT 0,
  approved_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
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
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public_updates (
  id TEXT PRIMARY KEY,
  area_name TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('info', 'advisory', 'urgent')),
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for fast filtering, clustering, and timeline queries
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

-- Row-Level Security (RLS):
-- In production Supabase, enable RLS on all tables and allow backend access only via service_role key
-- (never expose service_role in client code). Public read access may be granted strictly to public_updates if needed.
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE incident_clusters ENABLE ROW LEVEL SECURITY;
ALTER TABLE incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE root_causes ENABLE ROW LEVEL SECURITY;
ALTER TABLE preventive_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public_updates ENABLE ROW LEVEL SECURITY;
