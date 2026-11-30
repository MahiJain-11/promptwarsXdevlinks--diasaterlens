import { GoogleGenerativeAI } from '@google/generative-ai';
import { env } from '../config/env.js';
import { haversineKm } from './clustering.js';

const INFRASTRUCTURE_PROFILES = [
  {
    key: 'north_river_bridge',
    matchTerms: ['north river bridge', 'north bridge', 'river bridge', 'north corridor', 'approach road'],
    title: 'Transportation Infrastructure Bottleneck: North River Bridge',
    bottleneckType: 'Transportation & Supply Corridor Bottleneck',
    affectedInfrastructure: 'North River Bridge & Northern Relief Corridor',
    investigation: 'Dispatch structural engineering inspection to North River Bridge and verify viability of South Bypass route for relief trucks.',
    preventiveAction: 'Activate South Bypass relief convoy routing and deploy temporary modular bridge reinforcement.',
    hypothesisTemplate: (stats) =>
      `AI Hypothesis (requires field verification): Multiple reports of ${stats.catSummary} appear geographically tied to disruption along the North River Bridge corridor rather than isolated supply failures.`,
  },
  {
    key: 'substation_b',
    matchTerms: ['substation b', 'substation', 'feeder', 'transformer', 'power outage', 'blackout', 'generator'],
    title: 'Cascading Utility Bottleneck: Substation B Feeder Failure',
    bottleneckType: 'Power-to-Essential-Services Cascade',
    affectedInfrastructure: 'East Sector Substation B & Clinic Backup Feeders',
    investigation: 'Inspect Substation B floodwater intrusion and verify backup generator fuel levels at downstream clinics and water pumps.',
    preventiveAction: 'Install elevated flood barriers around Substation B and pre-position mobile generator units for critical clinics.',
    hypothesisTemplate: (stats) =>
      `AI Hypothesis (requires field verification): Concurrent ${stats.catSummary} reports suggest an upstream electrical distribution failure at Substation B affecting clinic refrigeration and water pumping.`,
  },
  {
    key: 'water_main_ward3',
    matchTerms: ['water main', 'pipeline', 'contamination', 'filtration', 'tanker', 'drinking water', 'potable'],
    title: 'Recurring Potable Water Bottleneck: Ward 3 Distribution Main',
    bottleneckType: 'Chronic Resource & Pipeline Disruption',
    affectedInfrastructure: 'Ward 3 Pressurized Water Main & Filtration Point',
    investigation: 'Conduct water quality and pressure testing along Ward 3 Water Main to locate breakages before scheduling further ad-hoc tankers.',
    preventiveAction: 'Deploy mobile RO water purification unit at Ward 3 hub and isolate damaged distribution valve.',
    hypothesisTemplate: (stats) =>
      `AI Hypothesis (requires field verification): Repeated ${stats.catSummary} reports indicate a persistent supply-chain/pipeline failure rather than a one-time tanker delay.`,
  },
  {
    key: 'harbor_culvert_shelter',
    matchTerms: ['shelter', 'camp', 'culvert', 'drainage', 'harbor access', 'evacuation', 'hilltop'],
    title: 'Shelter Access & Drainage Chokepoint: South Canal & Harbor Zone',
    bottleneckType: 'Shelter Accessibility & Drainage Bottleneck',
    affectedInfrastructure: 'South Canal Culvert & Harbor Shelter Access Road',
    investigation: 'Verify floodwater depth at South Canal Culvert and assess safe pedestrian/ambulance access to designated emergency shelters.',
    preventiveAction: 'Clear South Canal Culvert debris blockage, install high-visibility detour markers, and open secondary elevated shelter annex.',
    hypothesisTemplate: (stats) =>
      `AI Hypothesis (requires field verification): Overlapping ${stats.catSummary} complaints indicate blocked shelter approach roads caused by localized culvert overflow.`,
  },
];

function formatCategoryLabel(catId) {
  return String(catId || 'other_incidents').replaceAll('_', ' ');
}

function summarizeCategories(incidents) {
  const counts = {};
  for (const inc of incidents) {
    counts[inc.category_id] = (counts[inc.category_id] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, count]) => `${count} ${formatCategoryLabel(cat)}`)
    .join(', ');
}

async function refineHypothesisWithGemini(facts, draftHypothesis, title) {
  if (!env.geminiApiKey) return draftHypothesis;
  try {
    const genAI = new GoogleGenerativeAI(env.geminiApiKey);
    const model = genAI.getGenerativeModel({ model: env.geminiModel });
    const prompt = `Rewrite this suspected disaster root-cause hypothesis in 2 crisp, objective sentences for emergency coordinators.
STRICT RULES:
1. Only reference numbers/facts explicitly present in Observed Facts.
2. Explicitly frame as a suspected hypothesis requiring human verification. Never claim certainty or invent causes.

Finding Title: ${title}
Observed Facts: ${JSON.stringify(facts)}
Draft Hypothesis: ${draftHypothesis}`;

    const result = await Promise.race([
      model.generateContent(prompt),
      new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout')), 4500)),
    ]);
    const text = result.response.text().trim();
    return text.length > 20 ? text : draftHypothesis;
  } catch {
    return draftHypothesis;
  }
}

export async function analyzeRootCauses({ incidents, clusters, existingRootCauses = [] }) {
  const existingById = new Map(existingRootCauses.map((rc) => [rc.id, rc]));
  const nowIso = new Date().toISOString();
  const findings = [];
  const usedIncidentIds = new Set();

  // 1. Detect known & emerging multi-report infrastructure patterns from actual stored incidents
  for (const profile of INFRASTRUCTURE_PROFILES) {
    const matchedIncidents = incidents.filter((inc) => {
      const haystack = `${inc.title} ${inc.description} ${inc.affected_asset} ${(inc.extracted_keywords || []).join(' ')}`.toLowerCase();
      return profile.matchTerms.some((term) => haystack.includes(term));
    });

    if (matchedIncidents.length < 2) continue;

    // Expand to nearby cross-category incidents within 2.5km of the matched core centroid
    const avgLat = matchedIncidents.reduce((s, i) => s + i.latitude, 0) / matchedIncidents.length;
    const avgLng = matchedIncidents.reduce((s, i) => s + i.longitude, 0) / matchedIncidents.length;

    const corridorIncidents = incidents.filter((inc) => {
      if (matchedIncidents.some((m) => m.id === inc.id)) return true;
      const dist = haversineKm(avgLat, avgLng, inc.latitude, inc.longitude);
      return dist <= 1.8 && inc.status !== 'resolved';
    });

    const uniqueReports = Array.from(new Map(corridorIncidents.map((i) => [i.id, i])).values());
    uniqueReports.forEach((i) => usedIncidentIds.add(i.id));

    const clusterIds = Array.from(new Set(uniqueReports.map((i) => i.cluster_id).filter(Boolean)));
    const crossCategories = Array.from(new Set(uniqueReports.map((i) => i.category_id)));
    const activeCount = uniqueReports.filter((i) => i.status !== 'resolved').length;
    const areaCounts = {};
    for (const i of uniqueReports) {
      areaCounts[i.area_name] = (areaCounts[i.area_name] || 0) + 1;
    }
    const topLocationId = uniqueReports[0]?.location_id || null;
    const areasText = Object.entries(areaCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([a, c]) => `${a} (${c})`)
      .join(', ');

    const catSummary = summarizeCategories(uniqueReports);
    const observedFacts = [
      `${uniqueReports.length} incident reports correlate with ${profile.affectedInfrastructure} (${activeCount} currently active).`,
      `Category breakdown: ${catSummary}.`,
      `Affected locations: ${areasText}.`,
      `Linked clusters: ${clusterIds.length} cluster(s) spanning ${crossCategories.length} distinct emergency categories.`,
    ];

    const rawConfidence = Math.min(
      94,
      Math.round(42 + uniqueReports.length * 2.5 + crossCategories.length * 7 + (matchedIncidents.length >= 4 ? 10 : 0))
    );
    const confidenceLevel = rawConfidence >= 75 ? 'High' : rawConfidence >= 50 ? 'Medium' : 'Low';
    const draftHypothesis = profile.hypothesisTemplate({ catSummary });
    const aiHypothesis = await refineHypothesisWithGemini(observedFacts, draftHypothesis, profile.title);

    const id = `rc_${profile.key}`;
    const prev = existingById.get(id);

    findings.push({
      id,
      title: profile.title,
      bottleneck_type: profile.bottleneckType,
      affected_infrastructure: profile.affectedInfrastructure,
      location_id: topLocationId,
      observed_facts: observedFacts,
      ai_hypothesis: aiHypothesis,
      confidence_score: rawConfidence,
      confidence_level: confidenceLevel,
      recommended_investigation: profile.investigation,
      suggested_preventive_action: profile.preventiveAction,
      linked_cluster_ids: clusterIds,
      linked_report_ids: uniqueReports.map((i) => i.id),
      cross_categories: crossCategories,
      verification_status: prev?.verification_status || 'ai_hypothesis',
      created_at: prev?.created_at || nowIso,
      updated_at: nowIso,
    });
  }

  // 2. Dynamic Emerging Cluster Scan: catch any large cluster (>= 3 reports) not yet covered above
  for (const cluster of clusters) {
    const members = incidents.filter((i) => i.cluster_id === cluster.id);
    if (members.length < 3) continue;
    const uncovered = members.filter((m) => !usedIncidentIds.has(m.id));
    if (uncovered.length < 2) continue;

    const crossCategories = Array.from(new Set(members.map((i) => i.category_id)));
    const catSummary = summarizeCategories(members);
    const activeCount = members.filter((i) => i.status !== 'resolved').length;
    const observedFacts = [
      `${members.length} reports grouped in ${cluster.area_name} (${activeCount} active).`,
      `Category breakdown: ${catSummary}.`,
      `Cluster recurrence risk score: ${cluster.recurrence_risk_score}/100.`,
    ];
    const confidenceScore = Math.min(88, 45 + members.length * 6 + crossCategories.length * 5);
    const confidenceLevel = confidenceScore >= 75 ? 'High' : confidenceScore >= 50 ? 'Medium' : 'Low';
    const id = `rc_cluster_${cluster.id}`;
    const prev = existingById.get(id);

    findings.push({
      id,
      title: `Localized Bottleneck in ${cluster.area_name}: ${cluster.title}`,
      bottleneck_type: 'Emerging Localized Cluster',
      affected_infrastructure: members.find((m) => m.affected_asset)?.affected_asset || cluster.area_name,
      location_id: cluster.location_id || null,
      observed_facts: observedFacts,
      ai_hypothesis: `AI Hypothesis (requires field verification): Concentrated ${catSummary} complaints in ${cluster.area_name} indicate an unresolved local service or access bottleneck.`,
      confidence_score: confidenceScore,
      confidence_level: confidenceLevel,
      recommended_investigation: `Assign field team to inspect ${cluster.area_name} and verify cause of repeated ${formatCategoryLabel(cluster.primary_category)} reports.`,
      suggested_preventive_action: `Establish localized mitigation plan for ${cluster.area_name} and monitor post-action complaint frequency.`,
      linked_cluster_ids: [cluster.id],
      linked_report_ids: members.map((i) => i.id),
      cross_categories: crossCategories,
      verification_status: prev?.verification_status || 'ai_hypothesis',
      created_at: prev?.created_at || nowIso,
      updated_at: nowIso,
    });
  }

  return findings.sort((a, b) => b.confidence_score - a.confidence_score);
}
