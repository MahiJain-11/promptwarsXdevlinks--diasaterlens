import crypto from 'node:crypto';
import { db } from '../db/database.js';
import { CATEGORY_DEFINITIONS, extractKeywordsAndAsset } from '../intelligence/classifier.js';
import { findBestClusterMatch } from '../intelligence/clustering.js';
import { calculateRecurrenceRisk } from '../intelligence/metrics.js';
import { analyzeRootCauses } from '../intelligence/rootCause.js';

function daysAgoIso(daysAgo, hourOffset = 0) {
  const date = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000 - hourOffset * 60 * 60 * 1000);
  return date.toISOString();
}

export function makeDedupHash(title, areaName, categoryId) {
  return crypto
    .createHash('sha256')
    .update(`${title.trim().toLowerCase()}|${areaName.trim().toLowerCase()}|${categoryId}`)
    .digest('hex')
    .slice(0, 24);
}

const DEPARTMENTS = [
  { id: 'public_works', name: 'Public Works & Bridges', lead_role: 'Chief Structural Engineer', avg_sla_hours: 14 },
  { id: 'transport_logistics', name: 'Transport & Route Logistics', lead_role: 'Corridor Operations Lead', avg_sla_hours: 10 },
  { id: 'power_grid', name: 'Power Grid & Substations', lead_role: 'Electrical Grid Director', avg_sla_hours: 8 },
  { id: 'water_sanitation', name: 'Water & Sanitation Services', lead_role: 'Municipal Water Officer', avg_sla_hours: 12 },
  { id: 'health_medical', name: 'Health & Medical Supplies', lead_role: 'District Medical Coordinator', avg_sla_hours: 6 },
  { id: 'relief_operations', name: 'Emergency Relief Distribution', lead_role: 'Relief Logistics Officer', avg_sla_hours: 9 },
  { id: 'shelter_management', name: 'Shelter & Camp Management', lead_role: 'Camp Operations Lead', avg_sla_hours: 8 },
];

const LOCATIONS = [
  { id: 'ward_1', name: 'Ward 1 - North Riverbank', zone_code: 'Zone A', latitude: 13.112, longitude: 80.248, population_estimate: 18400, vulnerability_level: 'Critical' },
  { id: 'ward_2', name: 'Ward 2 - East Timber Market', zone_code: 'Zone A', latitude: 13.106, longitude: 80.264, population_estimate: 14200, vulnerability_level: 'High' },
  { id: 'ward_3', name: 'Ward 3 - Old Mill Colony', zone_code: 'Zone B', latitude: 13.089, longitude: 80.236, population_estimate: 21500, vulnerability_level: 'High' },
  { id: 'ward_4', name: 'Ward 4 - South Canal Basin', zone_code: 'Zone C', latitude: 13.068, longitude: 80.254, population_estimate: 16900, vulnerability_level: 'Critical' },
  { id: 'ward_5', name: 'Ward 5 - Harbor Shelter Zone', zone_code: 'Zone C', latitude: 13.074, longitude: 80.278, population_estimate: 11800, vulnerability_level: 'Moderate' },
  { id: 'ward_6', name: 'Ward 6 - Hilltop Medical Sector', zone_code: 'Zone B', latitude: 13.099, longitude: 80.281, population_estimate: 12600, vulnerability_level: 'High' },
];

const RAW_INCIDENTS = [
  // --- Pattern 1: North River Bridge Chokepoint (Ward 1 & Ward 2) ---
  {
    ref: 'DL-2026-0101', title: 'Severe cracks & washed-out approach at North River Bridge',
    description: 'Floodwater eroded the western approach slab of North River Bridge. Heavy relief trucks cannot cross safely.',
    cat: 'infrastructure_damage', prio: 'Critical', sev: 5, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1135, lng: 80.2495, status: 'clustered', verified: true, daysAgo: 2, hrs: 4,
  },
  {
    ref: 'DL-2026-0102', title: 'Food parcel trucks delayed over 18 hours in North Riverbank',
    description: 'Community kitchens in Ward 1 have received zero dry ration trucks since yesterday morning. Drivers report North River Bridge route is impassable.',
    cat: 'relief_distribution_delays', prio: 'Critical', sev: 5, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1112, lng: 80.2468, status: 'clustered', verified: true, daysAgo: 2, hrs: 1,
  },
  {
    ref: 'DL-2026-0103', title: 'Relief convoy stranded near North Bridge checkpoint',
    description: 'Three food and blanket distribution vans are stuck waiting for route clearance near North River Bridge.',
    cat: 'relief_distribution_delays', prio: 'High', sev: 4, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1142, lng: 80.2512, status: 'clustered', verified: false, daysAgo: 1, hrs: 18,
  },
  {
    ref: 'DL-2026-0104', title: 'East Timber Market cut off from central supply depot',
    description: 'Transport vans carrying essential rations to Ward 2 turned back because North corridor bridge access is blocked.',
    cat: 'transportation_disruption', prio: 'High', sev: 4, asset: 'North River Bridge', loc: 'ward_2',
    lat: 13.1085, lng: 80.2595, status: 'clustered', verified: false, daysAgo: 1, hrs: 14,
  },
  {
    ref: 'DL-2026-0105', title: 'Delayed infant formula and ration delivery in Ward 2',
    description: 'Families at East Timber Market distribution point still waiting for scheduled relief parcels due to blocked northern highway bridge.',
    cat: 'relief_distribution_delays', prio: 'Critical', sev: 5, asset: 'North River Bridge', loc: 'ward_2',
    lat: 13.1062, lng: 80.2638, status: 'clustered', verified: false, daysAgo: 1, hrs: 10,
  },
  {
    ref: 'DL-2026-0106', title: 'Medical supply van unable to reach Ward 1 outpost',
    description: 'Emergency trauma kit delivery delayed by 12 hours because North River Bridge approach road has collapsed.',
    cat: 'transportation_disruption', prio: 'Critical', sev: 5, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1105, lng: 80.2525, status: 'clustered', verified: true, daysAgo: 1, hrs: 6,
  },
  {
    ref: 'DL-2026-0107', title: 'Repeated delay in dry food kits at Riverbank Sector 4',
    description: 'Second consecutive day without relief food distribution. Volunteers report delivery trucks cannot cross North River Bridge.',
    cat: 'relief_distribution_delays', prio: 'High', sev: 4, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1128, lng: 80.2455, status: 'clustered', verified: false, daysAgo: 0, hrs: 9,
  },
  {
    ref: 'DL-2026-0108', title: 'Bridge guardrail collapse and mudslide on North Corridor',
    description: 'Additional mudslide debris accumulated beside North River Bridge pier, blocking even light utility vehicles.',
    cat: 'infrastructure_damage', prio: 'High', sev: 4, asset: 'North River Bridge', loc: 'ward_1',
    lat: 13.1139, lng: 80.2504, status: 'clustered', verified: false, daysAgo: 0, hrs: 5,
  },
  {
    ref: 'DL-2026-0109', title: 'Bus and supply route cutoff along Northern Highway',
    description: 'Public transit and NGO relief vehicles completely halted east of North River Bridge.',
    cat: 'transportation_disruption', prio: 'High', sev: 4, asset: 'North River Bridge', loc: 'ward_2',
    lat: 13.1091, lng: 80.2572, status: 'under_review', verified: false, daysAgo: 0, hrs: 3,
  },

  // --- Pattern 2: Substation B Cascading Power Failure (Ward 6 & Ward 2) ---
  {
    ref: 'DL-2026-0110', title: 'Substation B flooded — total feeder blackout in Hilltop Sector',
    description: 'Stormwater entered Substation B transformer bay causing complete electricity disruption across Ward 6.',
    cat: 'electricity_disruption', prio: 'Critical', sev: 5, asset: 'Substation B', loc: 'ward_6',
    lat: 13.0998, lng: 80.2804, status: 'clustered', verified: true, daysAgo: 2, hrs: 5,
  },
  {
    ref: 'DL-2026-0111', title: 'District Clinic North cold-chain power warning',
    description: 'Clinic vaccine refrigeration running on low backup generator fuel due to Substation B power outage.',
    cat: 'medical_supply_shortage', prio: 'Critical', sev: 5, asset: 'Substation B', loc: 'ward_6',
    lat: 13.0984, lng: 80.2821, status: 'clustered', verified: true, daysAgo: 1, hrs: 20,
  },
  {
    ref: 'DL-2026-0112', title: 'Insulin and oxygen concentrator disruption at Ward 6 clinic',
    description: 'Electricity outage from Substation B disabled oxygen concentrators and threatens insulin storage.',
    cat: 'medical_supply_shortage', prio: 'Critical', sev: 5, asset: 'Substation B', loc: 'ward_6',
    lat: 13.1005, lng: 80.2791, status: 'clustered', verified: false, daysAgo: 1, hrs: 11,
  },
  {
    ref: 'DL-2026-0113', title: 'Overhead booster pump offline after power outage',
    description: 'No municipal water pressure in Hilltop blocks because electric booster pumps lost Substation B feeder power.',
    cat: 'electricity_disruption', prio: 'High', sev: 4, asset: 'Substation B', loc: 'ward_6',
    lat: 13.0972, lng: 80.2775, status: 'clustered', verified: false, daysAgo: 1, hrs: 7,
  },
  {
    ref: 'DL-2026-0114', title: 'Extended electricity blackout in East Timber Market blocks',
    description: 'Power lines off Substation B remain dead for 30+ hours affecting street lighting and cold storage.',
    cat: 'electricity_disruption', prio: 'High', sev: 4, asset: 'Substation B', loc: 'ward_2',
    lat: 13.1041, lng: 80.2682, status: 'clustered', verified: false, daysAgo: 0, hrs: 12,
  },
  {
    ref: 'DL-2026-0115', title: 'Urgent medical kit & backup battery request at Ward 6',
    description: 'Field nurses need portable medical kits and battery packs while Substation B remains offline.',
    cat: 'medical_supply_shortage', prio: 'High', sev: 4, asset: 'Substation B', loc: 'ward_6',
    lat: 13.0991, lng: 80.2812, status: 'under_review', verified: false, daysAgo: 0, hrs: 4,
  },

  // --- Pattern 3: Ward 3 Water Main & Repeat-Complaint Prevention (Before/After Intervention!) ---
  {
    ref: 'DL-2026-0116', title: 'Potable water taps dry in Old Mill Colony Block A',
    description: 'No drinking water pressure since cyclone surge; residents requesting emergency water tankers.',
    cat: 'water_shortage', prio: 'High', sev: 4, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0895, lng: 80.2364, status: 'resolved', verified: true, daysAgo: 6, hrs: 3, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0117', title: 'Murky water contamination near Old Mill Ward 3 pipeline',
    description: 'Drinking water from Ward 3 Water Main smells muddy after pipeline fracture.',
    cat: 'water_shortage', prio: 'Critical', sev: 5, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0882, lng: 80.2379, status: 'resolved', verified: true, daysAgo: 5, hrs: 8, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0118', title: 'Water tanker ran dry in Old Mill Colony',
    description: 'Temporary tanker ran out after 2 hours; repeat water shortage reported across 400 households.',
    cat: 'water_shortage', prio: 'High', sev: 4, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0908, lng: 80.2351, status: 'resolved', verified: true, daysAgo: 5, hrs: 1, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0119', title: 'Repeat drinking water shortage in Ward 3 schools',
    description: 'Families sheltering at Old Mill school again lack clean drinking water.',
    cat: 'water_shortage', prio: 'High', sev: 4, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0879, lng: 80.2345, status: 'resolved', verified: true, daysAgo: 4, hrs: 6, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0120', title: 'Pipeline pressure drop and dry standpipes in Ward 3',
    description: 'Ward 3 Water Main pressure dropped again overnight; urgent need for permanent purification.',
    cat: 'water_shortage', prio: 'High', sev: 4, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0901, lng: 80.2385, status: 'resolved', verified: true, daysAgo: 4, hrs: 2, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0121', title: 'Emergency potable water needed for elderly block in Ward 3',
    description: 'Repeat complaint from Old Mill Colony — ad-hoc bottle deliveries are not keeping up with demand.',
    cat: 'water_shortage', prio: 'Critical', sev: 5, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0889, lng: 80.2368, status: 'resolved', verified: true, daysAgo: 3, hrs: 7, resolvedDaysAgo: 2,
  },
  {
    ref: 'DL-2026-0122', title: 'Minor pressure check needed at Ward 3 RO distribution tap',
    description: 'After the mobile RO unit started, pressure is stable on main street; one side lane still checking.',
    cat: 'water_shortage', prio: 'Low', sev: 2, asset: 'Ward 3 Water Main', loc: 'ward_3',
    lat: 13.0894, lng: 80.2359, status: 'action_assigned', verified: true, daysAgo: 1, hrs: 4,
  },

  // --- Pattern 4: South Canal Culvert & Harbor Shelter Accessibility (Ward 4 & Ward 5) ---
  {
    ref: 'DL-2026-0123', title: 'Waist-deep flooding blocking South Canal Culvert road',
    description: 'Debris clogged South Canal Culvert causing severe waterlogging across the main shelter approach road.',
    cat: 'flooding', prio: 'Critical', sev: 5, asset: 'South Canal Culvert', loc: 'ward_4',
    lat: 13.0685, lng: 80.2552, status: 'clustered', verified: true, daysAgo: 3, hrs: 5,
  },
  {
    ref: 'DL-2026-0124', title: 'Elderly residents unable to access Harbor Shelter Camp',
    description: 'Flooded entrance road near South Canal Culvert prevents wheelchairs and ambulances from reaching Harbor Shelter.',
    cat: 'shelter_accessibility', prio: 'Critical', sev: 5, asset: 'Hilltop Shelter Camp', loc: 'ward_5',
    lat: 13.0731, lng: 80.2752, status: 'clustered', verified: true, daysAgo: 2, hrs: 12,
  },
  {
    ref: 'DL-2026-0125', title: 'Harbor Shelter Camp overcrowded and entrance submerged',
    description: 'Over 300 evacuees inside Harbor Shelter Camp while front drainage culvert overflows onto access path.',
    cat: 'shelter_accessibility', prio: 'High', sev: 4, asset: 'South Canal Culvert', loc: 'ward_5',
    lat: 13.0744, lng: 80.2782, status: 'clustered', verified: false, daysAgo: 1, hrs: 15,
  },
  {
    ref: 'DL-2026-0126', title: 'Standing stormwater rising near South Canal homes',
    description: 'Drainage from South Canal Culvert backing up into low-lying lanes in Ward 4.',
    cat: 'flooding', prio: 'High', sev: 4, asset: 'South Canal Culvert', loc: 'ward_4',
    lat: 13.0672, lng: 80.2535, status: 'clustered', verified: false, daysAgo: 1, hrs: 6,
  },
  {
    ref: 'DL-2026-0127', title: 'Ambulance detour required around Harbor Shelter approach',
    description: 'Emergency van could not enter shelter gate due to knee-deep water from clogged canal culvert.',
    cat: 'shelter_accessibility', prio: 'High', sev: 4, asset: 'South Canal Culvert', loc: 'ward_5',
    lat: 13.0738, lng: 80.2768, status: 'action_assigned', verified: true, daysAgo: 0, hrs: 11,
  },

  // --- Standalone & Anti-False-Merge Test Cases (Nearby but DIFFERENT causes!) ---
  {
    ref: 'DL-2026-0128', title: 'Sparking utility pole near South Market corner',
    description: 'Single fallen cable near South Market pole creating local electrical hazard.',
    cat: 'electricity_disruption', prio: 'High', sev: 4, asset: 'South Market Pole 14', loc: 'ward_4',
    lat: 13.0694, lng: 80.2561, status: 'under_review', verified: false, daysAgo: 0, hrs: 8,
  },
  {
    ref: 'DL-2026-0129', title: 'Request for pediatric ORS & basic first-aid bandages',
    description: 'Volunteer kiosk 150m from South Market requests extra ORS packets and wound dressings.',
    cat: 'medical_supply_shortage', prio: 'Medium', sev: 3, asset: 'South Kiosk Medical Box', loc: 'ward_4',
    lat: 13.0696, lng: 80.2564, status: 'received', verified: false, daysAgo: 0, hrs: 7,
  },
  {
    ref: 'DL-2026-0130', title: 'Fallen tree debris on Harbor side lane',
    description: 'Wind-felled banyan branches blocking a single residential side lane; main road clear.',
    cat: 'other_incidents', prio: 'Low', sev: 2, asset: 'Harbor Lane 3', loc: 'ward_5',
    lat: 13.0762, lng: 80.2812, status: 'resolved', verified: true, daysAgo: 3, hrs: 2, resolvedDaysAgo: 1,
  },
];

const RESOURCES = [
  { id: 'res_1', resource_name: 'Emergency Food Parcels', category: 'Food Supplies', location_id: 'ward_1', zone_name: 'Zone A (Wards 1-2)', available_quantity: 420, requested_quantity: 1150, unit: 'parcels' },
  { id: 'res_2', resource_name: 'Potable Drinking Water', category: 'Drinking Water', location_id: 'ward_3', zone_name: 'Zone B (Wards 3 & 6)', available_quantity: 6800, requested_quantity: 8200, unit: 'liters' },
  { id: 'res_3', resource_name: 'Medical First-Aid & Cold-Chain Kits', category: 'Medical Kits', location_id: 'ward_6', zone_name: 'Zone B (Wards 3 & 6)', available_quantity: 65, requested_quantity: 180, unit: 'kits' },
  { id: 'res_4', resource_name: 'Temporary Shelter Cots & Bedding', category: 'Temporary Shelters', location_id: 'ward_5', zone_name: 'Zone C (Wards 4-5)', available_quantity: 310, requested_quantity: 480, unit: 'beds' },
  { id: 'res_5', resource_name: 'High-Clearance Relief Trucks', category: 'Transportation Resources', location_id: 'ward_1', zone_name: 'Zone A (Wards 1-2)', available_quantity: 4, requested_quantity: 11, unit: 'vehicles' },
  { id: 'res_6', resource_name: 'Mobile Solar / Diesel Generators', category: 'Essential Relief Materials', location_id: 'ward_6', zone_name: 'Zone B (Wards 3 & 6)', available_quantity: 3, requested_quantity: 8, unit: 'units' },
];

const PUBLIC_UPDATES = [
  {
    id: 'pub_1',
    area_name: 'Ward 1 & Ward 2 (North Corridor)',
    title: 'North River Bridge Heavy Vehicle Restriction',
    message: 'Engineering teams are inspecting North River Bridge approaches. Relief convoys are being evaluated for South Bypass routing.',
    severity: 'urgent',
    daysAgo: 0,
  },
  {
    id: 'pub_2',
    area_name: 'Ward 3 (Old Mill Colony)',
    title: 'Mobile RO Drinking Water Station Active',
    message: 'Clean drinking water distribution is active at Old Mill Community Hall following pipeline isolation repairs.',
    severity: 'info',
    daysAgo: 1,
  },
  {
    id: 'pub_3',
    area_name: 'Ward 4 & Ward 5 (South Canal & Harbor)',
    title: 'Harbor Shelter Detour Advisory',
    message: 'Avoid South Canal Culvert lane due to deep water. Use East Harbor Elevation Road to reach shelter entrances.',
    severity: 'advisory',
    daysAgo: 0,
  },
];

export async function seedDemoDatabase() {
  await db.clearAllTables();

  await db.insertMany('departments', DEPARTMENTS);
  await db.insertMany(
    'incident_categories',
    CATEGORY_DEFINITIONS.map((c) => ({
      id: c.id,
      name: c.name,
      default_department_id: c.defaultDepartmentId,
      keywords: c.keywords,
    }))
  );
  await db.insertMany('locations', LOCATIONS);

  // Build incidents and run genuine multi-signal clustering
  const insertedIncidents = [];
  const clusters = [];

  for (let idx = 0; idx < RAW_INCIDENTS.length; idx++) {
    const raw = RAW_INCIDENTS[idx];
    const reportedAt = daysAgoIso(raw.daysAgo, raw.hrs);
    const resolvedAt = raw.resolvedDaysAgo !== undefined ? daysAgoIso(raw.resolvedDaysAgo, 0) : null;
    const catMeta = CATEGORY_DEFINITIONS.find((c) => c.id === raw.cat) || CATEGORY_DEFINITIONS[8];
    const { keywords, detectedAsset } = extractKeywordsAndAsset(raw.title, raw.description, raw.asset);
    const locObj = LOCATIONS.find((l) => l.id === raw.loc);

    const incDraft = {
      id: `inc_${idx + 1}`,
      reference_code: raw.ref,
      title: raw.title,
      description: raw.description,
      user_category: raw.cat,
      category_id: raw.cat,
      ai_suggested_category: raw.cat,
      extracted_keywords: keywords,
      priority: raw.prio,
      ai_suggested_priority: raw.prio,
      human_verified: raw.verified,
      severity: raw.sev,
      affected_asset: detectedAsset || raw.asset,
      location_id: raw.loc,
      area_name: locObj ? locObj.name : raw.loc,
      latitude: raw.lat,
      longitude: raw.lng,
      image_data: null,
      status: raw.status,
      cluster_id: null,
      department_id: catMeta.defaultDepartmentId,
      dedup_hash: makeDedupHash(raw.title, locObj ? locObj.name : raw.loc, raw.cat),
      reported_at: reportedAt,
      resolved_at: resolvedAt,
      created_at: reportedAt,
      updated_at: reportedAt,
    };

    const match = findBestClusterMatch(incDraft, clusters, insertedIncidents);
    if (match) {
      incDraft.cluster_id = match.cluster.id;
      const members = [...insertedIncidents.filter((i) => i.cluster_id === match.cluster.id), incDraft];
      const risk = calculateRecurrenceRisk(members);
      match.cluster.report_count = members.length;
      match.cluster.similarity_breakdown = match.breakdown;
      match.cluster.recurrence_risk_score = risk.score;
      match.cluster.is_recurring = risk.isRecurring;
      match.cluster.updated_at = reportedAt;
      if (members.every((m) => m.status === 'resolved')) {
        match.cluster.status = 'resolved';
      } else {
        match.cluster.status = 'active';
      }
    } else if (incDraft.status !== 'resolved' || incDraft.category_id === 'water_shortage') {
      const clusterId = `clu_${clusters.length + 1}`;
      incDraft.cluster_id = clusterId;
      const risk = calculateRecurrenceRisk([incDraft]);
      clusters.push({
        id: clusterId,
        title: `${incDraft.affected_asset || locObj?.name || 'Local'} — ${catMeta.name}`,
        primary_category: incDraft.category_id,
        location_id: incDraft.location_id,
        area_name: incDraft.area_name,
        center_lat: incDraft.latitude,
        center_lng: incDraft.longitude,
        report_count: 1,
        similarity_breakdown: {
          textMatchPct: 100,
          keywordMatchPct: 100,
          categoryMatch: 'Seed Anchor',
          geoRadiusKm: 0,
          timeWindowHrs: 0,
          reasonSummary: 'Initial incident anchor for geographic & text similarity tracking',
        },
        recurrence_risk_score: risk.score,
        is_recurring: false,
        status: incDraft.status === 'resolved' ? 'resolved' : 'active',
        created_at: reportedAt,
        updated_at: reportedAt,
      });
    }

    insertedIncidents.push(incDraft);
  }

  // Keep multi-report clusters cleanly and leave single-report unrelated incidents unclustered
  const multiReportClusterIds = new Set(clusters.filter((c) => c.report_count >= 2).map((c) => c.id));
  const finalClusters = clusters.filter((c) => multiReportClusterIds.has(c.id));
  for (const inc of insertedIncidents) {
    if (inc.cluster_id && !multiReportClusterIds.has(inc.cluster_id)) {
      inc.cluster_id = null;
    }
  }

  await db.insertMany('incident_clusters', finalClusters);
  await db.insertMany('incidents', insertedIncidents);

  // Run Root-Cause Intelligence Engine across seeded data
  const rootCauses = await analyzeRootCauses({
    incidents: insertedIncidents,
    clusters: finalClusters,
    existingRootCauses: [],
  });

  // Mark one root cause as human_verified to demonstrate human-in-the-loop workflow
  for (const rc of rootCauses) {
    if (rc.id === 'rc_water_main_ward3') {
      rc.verification_status = 'human_verified';
    }
  }
  await db.insertMany('root_causes', rootCauses);

  const nowIso = new Date().toISOString();
  const preventiveActions = [
    {
      id: 'act_1',
      root_cause_id: 'rc_water_main_ward3',
      title: 'Deploy Mobile RO Unit & Isolate Damaged Ward 3 Valve',
      description: 'Replaced ad-hoc water tanker drops with a continuous RO purification station and isolated the fractured Ward 3 Water Main segment.',
      department_id: 'water_sanitation',
      location_id: 'ward_3',
      status: 'completed',
      baseline_daily_complaints: 2.0,
      post_action_daily_complaints: 0.5,
      approved_at: daysAgoIso(3, 0),
      completed_at: daysAgoIso(2, 0),
      created_at: daysAgoIso(3, 2),
      updated_at: daysAgoIso(2, 0),
    },
    {
      id: 'act_2',
      root_cause_id: 'rc_harbor_culvert_shelter',
      title: 'Clear South Canal Culvert & Mark Elevated Shelter Detour',
      description: 'Excavator team clearing blocked culvert grating and establishing dry pedestrian/ambulance detour along East Harbor road.',
      department_id: 'public_works',
      location_id: 'ward_4',
      status: 'in_progress',
      baseline_daily_complaints: 1.7,
      post_action_daily_complaints: 1.0,
      approved_at: daysAgoIso(1, 0),
      completed_at: null,
      created_at: daysAgoIso(1, 4),
      updated_at: nowIso,
    },
    {
      id: 'act_3',
      root_cause_id: 'rc_north_river_bridge',
      title: 'Verify North River Bridge & Activate South Bypass Relief Route',
      description: 'Pending structural sign-off on North River Bridge and immediate rerouting of Ward 1 & 2 food/medical convoys via South Bypass.',
      department_id: 'transport_logistics',
      location_id: 'ward_1',
      status: 'proposed',
      baseline_daily_complaints: 3.0,
      post_action_daily_complaints: 3.0,
      approved_at: null,
      completed_at: null,
      created_at: daysAgoIso(0, 6),
      updated_at: nowIso,
    },
  ];
  await db.insertMany('preventive_actions', preventiveActions);

  await db.insertMany(
    'resources',
    RESOURCES.map((r) => ({ ...r, updated_at: nowIso }))
  );

  await db.insertMany(
    'public_updates',
    PUBLIC_UPDATES.map((u) => ({
      id: u.id,
      area_name: u.area_name,
      title: u.title,
      message: u.message,
      severity: u.severity,
      published_at: daysAgoIso(u.daysAgo, 0),
    }))
  );

  return {
    incidents: insertedIncidents.length,
    clusters: finalClusters.length,
    rootCauses: rootCauses.length,
    preventiveActions: preventiveActions.length,
    resources: RESOURCES.length,
  };
}
