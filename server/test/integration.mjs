import assert from 'node:assert/strict';

const BASE = 'http://localhost:5000/api';

async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json();
  return { status: res.status, data };
}

async function runTests() {
  console.log('1. Checking /api/health...');
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.ok(health.data.incidentCount >= 30);

  console.log('2. Checking /api/demo/reset...');
  const reset = await api('/demo/reset', { method: 'POST' });
  assert.equal(reset.status, 200);
  assert.equal(reset.data.ok, true);

  console.log('3. Checking /api/dashboard/overview...');
  const ov = await api('/dashboard/overview');
  assert.equal(ov.status, 200);
  assert.ok(ov.data.kpis.totalIncidents === 30);
  assert.ok(ov.data.dailyTrends.length >= 4);
  assert.ok(ov.data.categoryStats.length >= 5);

  console.log('4. Submitting new North Bridge incident (testing AI classification + clustering + root cause sync)...');
  const created = await api('/incidents', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Delayed grain parcels near North River Bridge',
      description: 'Community relief van carrying grain and infant rations stuck 8 hours because North River Bridge is blocked.',
      user_category: 'relief_distribution_delays',
      location_id: 'ward_1',
      area_name: 'Ward 1 - North Riverbank',
      latitude: 13.1125,
      longitude: 80.2489,
      severity: 5,
      affected_asset: 'North River Bridge',
    }),
  });
  assert.equal(created.status, 201);
  assert.ok(created.data.incident.reference_code.startsWith('DL-2026-'));
  assert.equal(created.data.clustering.matched, true, 'Should match the North River Bridge cluster');
  const newRef = created.data.incident.reference_code;
  const newId = created.data.incident.id;
  console.log(`   Created ${newRef} -> matched cluster "${created.data.clustering.cluster_title}" (${created.data.clustering.similarity_score}%)`);

  console.log('5. Testing duplicate submission protection...');
  const dup = await api('/incidents', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Delayed grain parcels near North River Bridge',
      description: 'Community relief van carrying grain and infant rations stuck 8 hours because North River Bridge is blocked.',
      user_category: 'relief_distribution_delays',
      location_id: 'ward_1',
      area_name: 'Ward 1 - North Riverbank',
      latitude: 13.1125,
      longitude: 80.2489,
      severity: 5,
    }),
  });
  assert.equal(dup.status, 409);

  console.log('6. Testing anti-false-merge guardrail (unrelated nearby incident)...');
  const unrelated = await api('/incidents', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Broken glass hazard at Ward 1 bus shelter bench',
      description: 'Minor broken window pane debris near bus bench, no flooding or bridge blockage.',
      user_category: 'other_incidents',
      location_id: 'ward_1',
      area_name: 'Ward 1 - North Riverbank',
      latitude: 13.1126,
      longitude: 80.2490,
      severity: 2,
    }),
  });
  assert.equal(unrelated.status, 201);
  assert.equal(unrelated.data.clustering.matched, false, 'Unrelated nearby report must NOT falsely merge');

  console.log('7. Testing Public Tracking by Reference ID...');
  const tracked = await api(`/incidents/track/${newRef}`);
  assert.equal(tracked.status, 200);
  assert.equal(tracked.data.report.reference_code, newRef);
  assert.ok(tracked.data.report.cluster_summary);

  console.log('8. Testing Human Verification Override on incident...');
  const patched = await api(`/incidents/${newId}`, {
    method: 'PATCH',
    body: JSON.stringify({ priority: 'Critical', human_verified: true, status: 'action_assigned' }),
  });
  assert.equal(patched.status, 200);
  assert.equal(patched.data.incident.human_verified, true);
  assert.equal(patched.data.incident.status, 'action_assigned');

  console.log('9. Testing Root-Cause Evidence Explorer & Verification...');
  const rcs = await api('/root-causes');
  assert.equal(rcs.status, 200);
  assert.ok(rcs.data.rootCauses.length >= 4);
  const bridgeRc = rcs.data.rootCauses.find((r) => r.id === 'rc_north_river_bridge');
  assert.ok(bridgeRc, 'North River Bridge root cause should exist');
  const evidence = await api(`/root-causes/${bridgeRc.id}/evidence`);
  assert.equal(evidence.status, 200);
  assert.ok(evidence.data.linkedIncidents.some((i) => i.id === newId), 'New report should appear in Root-Cause Evidence');

  const verifyRc = await api(`/root-causes/${bridgeRc.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ verification_status: 'human_verified' }),
  });
  assert.equal(verifyRc.status, 200);
  assert.equal(verifyRc.data.rootCause.verification_status, 'human_verified');

  console.log('10. Testing Preventive Action creation & completion...');
  const actCreated = await api('/actions', {
    method: 'POST',
    body: JSON.stringify({
      root_cause_id: bridgeRc.id,
      title: 'Test Bypass Route Activation',
      description: 'Reroute relief convoys via South Bypass.',
      department_id: 'transport_logistics',
      location_id: 'ward_1',
      status: 'approved',
    }),
  });
  assert.equal(actCreated.status, 201);
  const actDone = await api(`/actions/${actCreated.data.action.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ status: 'completed' }),
  });
  assert.equal(actDone.status, 200);
  assert.equal(actDone.data.action.status, 'completed');

  console.log('11. Testing Resource Inventory update...');
  const resList = await api('/resources');
  assert.equal(resList.status, 200);
  const firstRes = resList.data.resources[0];
  const resPatched = await api(`/resources/${firstRes.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ available_quantity: firstRes.available_quantity + 50 }),
  });
  assert.equal(resPatched.status, 200);
  assert.equal(resPatched.data.resource.available_quantity, firstRes.available_quantity + 50);

  console.log('12. Restoring clean demo baseline...');
  const resetEnd = await api('/demo/reset', { method: 'POST' });
  assert.equal(resetEnd.status, 200);

  console.log('\nALL 12 END-TO-END INTEGRATION CHECKS PASSED!');
}

runTests().catch((err) => {
  console.error('Integration test failed:', err);
  process.exit(1);
});
