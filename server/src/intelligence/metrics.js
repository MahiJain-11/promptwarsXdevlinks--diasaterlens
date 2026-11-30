export function calculateRecurrenceRisk(clusterIncidents = []) {
  if (!clusterIncidents.length) {
    return { score: 0, isRecurring: false };
  }

  const count = clusterIncidents.length;
  const unresolvedCount = clusterIncidents.filter((i) => i.status !== 'resolved').length;
  const avgSeverity = clusterIncidents.reduce((sum, i) => sum + (Number(i.severity) || 3), 0) / count;

  // Count distinct days of reports to detect repeat recurrence over time
  const distinctDays = new Set(
    clusterIncidents.map((i) => String(i.reported_at || '').slice(0, 10)).filter(Boolean)
  ).size;

  const volumeScore = Math.min(45, count * 6);
  const unresolvedRatioScore = Math.round((unresolvedCount / count) * 30);
  const severityScore = Math.round((avgSeverity / 5) * 25);

  const score = Math.min(100, Math.max(10, volumeScore + unresolvedRatioScore + severityScore));
  const isRecurring = count >= 3 && (distinctDays >= 2 || unresolvedCount >= 3);

  return { score, isRecurring };
}

export function buildDailyTrendSeries(incidents = [], actions = []) {
  const byDay = new Map();

  for (const inc of incidents) {
    const day = String(inc.reported_at || inc.created_at || '').slice(0, 10);
    if (!day) continue;
    if (!byDay.has(day)) {
      byDay.set(day, { date: day, total: 0, active: 0, resolved: 0, recurring: 0 });
    }
    const entry = byDay.get(day);
    entry.total += 1;
    if (inc.status === 'resolved') entry.resolved += 1;
    else entry.active += 1;
    if (inc.cluster_id) entry.recurring += 1;
  }

  const sortedDays = Array.from(byDay.values()).sort((a, b) => a.date.localeCompare(b.date));

  // Mark days where a preventive action was completed so charts can annotate interventions
  const completedDates = new Set(
    actions
      .filter((a) => a.status === 'completed' && a.completed_at)
      .map((a) => String(a.completed_at).slice(0, 10))
  );

  return sortedDays.map((row) => ({
    ...row,
    label: row.date.slice(5),
    interventionCompleted: completedDates.has(row.date),
  }));
}

export function computeActionEffectiveness(action, incidents = []) {
  if (!action.completed_at) {
    // Active / pending action: measure current daily rate in that location
    const locIncidents = incidents.filter((i) => !action.location_id || i.location_id === action.location_id);
    const days = new Set(locIncidents.map((i) => String(i.reported_at || '').slice(0, 10)).filter(Boolean)).size || 1;
    const currentRate = Number((locIncidents.length / days).toFixed(2));
    return {
      baseline_daily_complaints: action.baseline_daily_complaints || currentRate,
      post_action_daily_complaints: action.post_action_daily_complaints || currentRate,
      reduction_pct: 0,
    };
  }

  const completedTs = new Date(action.completed_at).getTime();
  const locIncidents = incidents.filter((i) => !action.location_id || i.location_id === action.location_id);

  const before = locIncidents.filter((i) => new Date(i.reported_at).getTime() < completedTs);
  const after = locIncidents.filter((i) => new Date(i.reported_at).getTime() >= completedTs);

  const beforeDays = Math.max(1, new Set(before.map((i) => String(i.reported_at).slice(0, 10))).size);
  const afterDays = Math.max(1, new Set(after.map((i) => String(i.reported_at).slice(0, 10))).size);

  const baseline = before.length
    ? Number((before.length / beforeDays).toFixed(2))
    : Number(action.baseline_daily_complaints || 0);
  const postRate = Number((after.length / afterDays).toFixed(2));

  const reductionPct = baseline > 0 ? Math.round(((baseline - postRate) / baseline) * 100) : 0;

  return {
    baseline_daily_complaints: baseline,
    post_action_daily_complaints: postRate,
    reduction_pct: reductionPct,
  };
}
