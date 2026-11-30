# DisasterLens — Grievance Root-Cause Intelligence & Repeat-Complaint Prevention

DisasterLens is a full-stack disaster-response grievance and operational intelligence SaaS platform. Rather than treating emergency complaints as isolated tickets, DisasterLens connects scattered citizen and field reports across time, geography, and categories to uncover **common underlying root causes**, highlight **response bottlenecks**, and track whether **preventive actions** actually reduce repeat complaints.

> **Decision-Support Guardrail:** DisasterLens is strictly a human-in-the-loop decision-support system. It clearly separates **Observed Facts** from **AI-Generated Hypotheses**, requires human verification on classifications and root causes, and never performs autonomous emergency dispatch.

---

## Key Features

### Public Reporting Portal
- **Smart Incident Reporting:** Guided intake form with 9 emergency categories, severity scale (1–5), affected infrastructure/resource field, optional non-sensitive photo attachment, and an interactive approximate location picker (privacy-safe: no exact home addresses or victim PII collected).
- **Instant Triage & Reference ID:** Generates a unique tracking ID (e.g., `DL-2026-0131`) and immediately displays automated triage and similarity cluster matches.
- **Live Report Tracker & Public Advisories:** 5-step progress timeline (`Received → Under Review → Clustered → Action Assigned → Resolved`) and safe area advisories.

### Authority Intelligence Dashboard
- **Command Overview:** Executive KPIs, live map preview, top root-cause alerts, daily incident trends, category breakdown, and department workload charts.
- **Geographic Intelligence Explorer:** Interactive Leaflet map with toggleable layers for individual incidents, multi-signal clusters, density hotspots, suspected infrastructure bottlenecks, and resource shortage zones.
- **Root-Cause Intelligence & Evidence Explorer:** Cross-report pattern engine linking disparate symptoms (e.g., delayed relief + stranded vans + road damage → `North River Bridge Chokepoint`) with **Observed Facts vs. AI Hypothesis**, confidence scores, recommended human investigations, and exact linked evidence reports.
- **Incoming Reports & Similarity Clusters:** Searchable/filterable report queue with human override & verification modal, plus cluster cards showing similarity rationale (`textMatchPct`, `geoRadiusKm`, `timeWindowHrs`).
- **Response Bottlenecks & Preventive Actions:** Area Recurrence Risk Scores (0–100), departmental action workflow (`Proposed → Approved → In Progress → Completed`), and a **Before vs. After Response Effectiveness Tracker**.
- **Resource Intelligence:** Supply vs. demand coverage tracking across zones with critical shortage alerts (advisory only).

---

## Technology Stack

- **Frontend:** React 19, Vite, Tailwind CSS v4, Lucide Icons, Recharts, Leaflet (`react-leaflet`) + OpenStreetMap
- **Backend:** Node.js, Express.js, Helmet, CORS
- **Database:** Dual-mode relational SQL layer:
  - **Local / Zero-Config:** Node built-in SQLite (`node:sqlite`) with foreign keys, constraints, and indexes
  - **Cloud Production:** Supabase (PostgreSQL) via `@supabase/supabase-js` and `server/src/db/schema.sql`
- **AI & Intelligence Engine:** Hybrid deterministic + Google Gemini API (`@google/generative-ai`) with automatic rule-based fallback so all triage, clustering, and root-cause workflows remain 100% functional even offline or without an API key

---

## Architecture Overview

```text
React + Vite Frontend (client/)  ──HTTPS REST──▶  Express API + Hybrid AI Engine (server/)
  • Public Reporting Portal                          • Classifier & Keyword Extractor
  • Authority Command Dashboard                      • Multi-Signal Clustering (Anti-False-Merge)
  • Leaflet Map & Recharts                           • Cross-Report Root-Cause Engine
                                                     • Recurrence & Effectiveness Metrics
                                                                │
                                                                ▼
                                                SQLite (Local) / Supabase PostgreSQL
```

---

## Local Setup Instructions

### Prerequisites
- **Node.js v22+** (for built-in `node:sqlite` support locally; tested on Node v26.13.1)
- **npm**

### 1. Clone the Repository
```bash
git clone https://github.com/MahiJain-11/promptwarsXdevlinks--diasaterlens.git
cd promptwarsXdevlinks--diasaterlens
```

### 2. Configure & Start Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env
npm start
```
On first startup, the backend automatically initializes the database and seeds the synthetic **Cyclone Kaveri** demo scenario (`30` reports, `4` multi-signal clusters, `4` root causes, `3` preventive actions, `6` zone resources).

### 3. Configure & Start Frontend (`client/`)
Open a second terminal:
```bash
cd client
npm install
cp .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

### 4. Run Automated Integration Tests
With the backend running on port `5000`:
```bash
cd server
npm test
```

---

## Environment Variables

### `server/.env`
| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Backend server port | `5000` |
| `CORS_ORIGIN` | Allowed frontend origin(s) | `http://localhost:5173` |
| `DB_PROVIDER` | `sqlite` (local) or `supabase` (cloud PostgreSQL) | `sqlite` |
| `SUPABASE_URL` | Your Supabase project URL (when `DB_PROVIDER=supabase`) | *(optional)* |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key (server-only, never expose in frontend) | *(optional)* |
| `GEMINI_API_KEY` | Optional Google Gemini API key for live LLM enrichment | *(optional — fallback included)* |

### `client/.env`
| Variable | Description | Default |
| :--- | :--- | :--- |
| `VITE_API_URL` | Backend REST API URL | `http://localhost:5000/api` |

---

## Cloud Deployment Guide

### 1. Database (Supabase)
1. Create a free Supabase project.
2. Open the Supabase **SQL Editor** and run [`server/src/db/schema.sql`](server/src/db/schema.sql).
3. Copy your `SUPABASE_URL` and `service_role` key into your backend host environment variables with `DB_PROVIDER=supabase`.

### 2. Backend (Render)
1. Connect this GitHub repository in **Render** (uses [`render.yaml`](render.yaml) automatically, or configure Root Directory: `server`, Build: `npm install`, Start: `npm start`).
2. Set `CORS_ORIGIN` to your Vercel frontend URL, and optionally configure `DB_PROVIDER=supabase` + Supabase credentials and `GEMINI_API_KEY`.

### 3. Frontend (Vercel)
1. Import this repository in **Vercel** with Root Directory set to `client`.
2. Framework preset: **Vite** (`npm run build`, output `dist`).
3. Add environment variable `VITE_API_URL=https://<your-render-backend>.onrender.com/api`.
4. Deploy! [`client/vercel.json`](client/vercel.json) is included for clean routing.
