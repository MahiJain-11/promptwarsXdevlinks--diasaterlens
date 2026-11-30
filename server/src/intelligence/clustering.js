import { tokenizeText } from './classifier.js';

const CROSS_RELATED_CATEGORIES = {
  relief_distribution_delays: ['transportation_disruption', 'infrastructure_damage', 'flooding'],
  transportation_disruption: ['infrastructure_damage', 'flooding', 'relief_distribution_delays'],
  infrastructure_damage: ['transportation_disruption', 'flooding', 'electricity_disruption'],
  flooding: ['infrastructure_damage', 'transportation_disruption', 'shelter_accessibility', 'water_shortage'],
  electricity_disruption: ['water_shortage', 'medical_supply_shortage', 'infrastructure_damage'],
  water_shortage: ['electricity_disruption', 'flooding', 'shelter_accessibility'],
  medical_supply_shortage: ['transportation_disruption', 'relief_distribution_delays', 'electricity_disruption'],
  shelter_accessibility: ['flooding', 'water_shortage', 'relief_distribution_delays'],
};

export function haversineKm(lat1, lng1, lat2, lng2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function jaccardSimilarity(tokensA, tokensB) {
  if (!tokensA.length || !tokensB.length) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

export function computeClusterSimilarity(incident, cluster, clusterIncidents = []) {
  const incTokens = tokenizeText(`${incident.title} ${incident.description} ${incident.affected_asset || ''}`);
  const clusterText = [
    cluster.title,
    ...clusterIncidents.map((i) => `${i.title} ${i.description} ${i.affected_asset || ''}`),
  ].join(' ');
  const clusterTokens = tokenizeText(clusterText);

  const textRatio = jaccardSimilarity(incTokens, clusterTokens);

  const incKeywords = new Set((incident.extracted_keywords || []).map((k) => k.toLowerCase()));
  const clusterKeywords = new Set(
    clusterIncidents.flatMap((i) => (i.extracted_keywords || []).map((k) => k.toLowerCase()))
  );
  let kwMatches = 0;
  for (const kw of incKeywords) {
    if (clusterKeywords.has(kw)) kwMatches += 1;
  }
  const keywordRatio = incKeywords.size ? kwMatches / Math.max(incKeywords.size, 1) : 0;

  let assetBonus = 0;
  if (incident.affected_asset && clusterIncidents.some((i) => i.affected_asset)) {
    const assetA = incident.affected_asset.toLowerCase();
    const assetMatch = clusterIncidents.some(
      (i) => i.affected_asset && (i.affected_asset.toLowerCase().includes(assetA) || assetA.includes(i.affected_asset.toLowerCase()))
    );
    if (assetMatch) assetBonus = 0.35;
  }

  const sameCategory = incident.category_id === cluster.primary_category;
  const relatedCategories = (CROSS_RELATED_CATEGORIES[cluster.primary_category] || []).includes(incident.category_id);
  const categoryRatio = sameCategory ? 1 : relatedCategories ? 0.55 : 0;

  const distanceKm = haversineKm(incident.latitude, incident.longitude, cluster.center_lat, cluster.center_lng);
  let geoRatio = 0;
  if (distanceKm <= 1.5) geoRatio = 1;
  else if (distanceKm <= 3.5) geoRatio = 0.75;
  else if (distanceKm <= 6.5) geoRatio = 0.4;

  const incTime = new Date(incident.reported_at || Date.now()).getTime();
  const clusterTime = new Date(cluster.updated_at || Date.now()).getTime();
  const hoursDiff = Math.abs(incTime - clusterTime) / (1000 * 60 * 60);
  let timeRatio = 0.1;
  if (hoursDiff <= 24) timeRatio = 1;
  else if (hoursDiff <= 48) timeRatio = 0.75;
  else if (hoursDiff <= 96) timeRatio = 0.45;

  // Weighted total score (0 - 100)
  const effectiveKeyword = Math.min(1, keywordRatio + assetBonus);
  const totalScore = Math.round(
    textRatio * 35 +
    effectiveKeyword * 15 +
    categoryRatio * 15 +
    geoRatio * 20 +
    timeRatio * 15
  );

  // Anti-False-Merge Guardrail:
  // Nearby reports with unrelated categories & no text/keyword overlap MUST NOT merge.
  const hasSemanticOverlap = textRatio >= 0.08 || effectiveKeyword >= 0.25;
  const eligible = totalScore >= 48 && categoryRatio > 0 && distanceKm <= 6.5 && hasSemanticOverlap;

  return {
    eligible,
    totalScore,
    breakdown: {
      textMatchPct: Math.round(textRatio * 100),
      keywordMatchPct: Math.round(effectiveKeyword * 100),
      categoryMatch: sameCategory ? 'Exact Match' : relatedCategories ? 'Cross-Related' : 'Unrelated',
      geoRadiusKm: Number(distanceKm.toFixed(2)),
      timeWindowHrs: Math.round(hoursDiff),
      reasonSummary: sameCategory
        ? `Matched ${cluster.primary_category.replaceAll('_', ' ')} cluster within ${distanceKm.toFixed(1)} km`
        : `Cross-linked via shared corridor/keywords within ${distanceKm.toFixed(1)} km`,
    },
  };
}

export function findBestClusterMatch(incident, clusters, allIncidents) {
  let bestMatch = null;
  for (const cluster of clusters) {
    if (cluster.status === 'resolved') continue;
    const members = allIncidents.filter((i) => i.cluster_id === cluster.id);
    const evaluation = computeClusterSimilarity(incident, cluster, members);
    if (evaluation.eligible && (!bestMatch || evaluation.totalScore > bestMatch.totalScore)) {
      bestMatch = { cluster, ...evaluation };
    }
  }
  return bestMatch;
}
