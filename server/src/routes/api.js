import crypto from 'node:crypto';
import express from 'express';
import { db } from '../db/database.js';
import { env } from '../config/env.js';
import { CATEGORY_DEFINITIONS, classifyIncident } from '../intelligence/classifier.js';
import { findBestClusterMatch } from '../intelligence/clustering.js';
import { buildDailyTrendSeries, calculateRecurrenceRisk, computeActionEffectiveness } from '../intelligence/metrics.js';
import { analyzeRootCauses } from '../intelligence/rootCause.js';
import { makeDedupHash, seedDemoDatabase } from '../seed/demoData.js';

const router = express.Router();

const VALID_CATEGORIES = new Set(CATEGORY_DEFINITIONS.map((c) => c.id));
const VALID_PRIORITIES = new Set(['Critical', 'High', 'Medium', 'Low']);
const VALID_STATUSES = new Set(['received', 'under_review', 'clustered', 'action_assigned', 'resolved']);
const VALID_ACTION_STATUSES = new Set(['proposed', 'approved', 'in_progress', 'completed']);
const VALID_RC_STATUSES = new Set(['ai_hypothesis', 'human_verified', 'dismissed']);

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

async function syncRootCausesFromDb() {
  const [incidents, clusters, existingRootCauses] = await Promise.all([
    db.getAll('incidents', { orderBy: 'reported_at', ascending: false }),
    db.getAll('incident_clusters', { orderBy: 'recurrence_risk_score', ascending: false }),
    db.getAll('root_causes'),
  ]);
  const findings = await analyzeRootCauses({ incidents, clusters, existingRootCauses });
  const existingIds = new Set(existingRootCauses.map((r) => r.id));

  for (const finding of findings) {
    if (existingIds.has(finding.id)) {
      await db.update('root_causes', finding.id, finding);
    } else {
      await db.insert('root_causes', finding);
    }
  }
  return findings;
}

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    const incidents = await db.getAll('incidents');
    res.json({
      ok: true,
      service: 'DisasterLens API',
      dbProvider: db.provider,
      aiMode: env.geminiApiKey ? 'gemini_hybrid' : 'deterministic_rules',
      incidentCount: incidents.length,
      timestamp: new Date().toISOString(),
    });
  })
);

router.get(
  '/meta',
  asyncHandler(async (_req, res) => {
    const [categories, departments, locations] = await Promise.all([
      db.getAll('incident_categories'),
      db.getAll('departments'),
      db.getAll('locations'),
    ]);
    res.json({ categories, departments, locations });
  })
);

router.post(
  '/demo/reset',
  asyncHandler(async (_req, res) => {
    const summary = await seedDemoDatabase();
    res.json({ ok: true, message: 'Demo environment reset to Cyclone Kaveri baseline.', summary });
  })
);

router.get(
  '/public-updates',
  asyncHandler(async (_req, res) => {
    const updates = await db.getAll('public_updates', { orderBy: 'published_at', ascending: false });
    res.json({ updates });
  })
);

router.get(
  '/incidents/track/:referenceCode',
  asyncHandler(async (req, res) => {
    const code = String(req.params.referenceCode || '').trim().toUpperCase();
    if (!code) {
      return res.status(400).json({ error: 'Reference code is required.' });
    }
    const allIncidents = await db.getAll('incidents');
    const incident = allIncidents.find((i) => i.reference_code.toUpperCase() === code);
    if (!incident) {
      return res.status(404).json({ error: `No report found matching reference ID "${code}".` });
    }

    const [categories, updates, cluster] = await Promise.all([
      db.getAll('incident_categories'),
      db.getAll('public_updates', { orderBy: 'published_at', ascending: false }),
      incident.cluster_id ? db.findOne('incident_clusters', 'id', incident.cluster_id) : null,
    ]);

    const catName = categories.find((c) => c.id === incident.category_id)?.name || incident.category_id;
    const areaUpdates = updates.filter(
      (u) => u.area_name.toLowerCase().includes(incident.area_name.split(' - ')[0].toLowerCase()) || updates.length > 0
    ).slice(0, 3);

    res.json({
      report: {
        reference_code: incident.reference_code,
        title: incident.title,
        category_id: incident.category_id,
        category_name: catName,
        priority: incident.priority,
        status: incident.status,
        human_verified: incident.human_verified,
        area_name: incident.area_name,
        affected_asset: incident.affected_asset,
        reported_at: incident.reported_at,
        updated_at: incident.updated_at,
        cluster_summary: cluster
          ? {
              title: cluster.title,
              related_reports_count: cluster.report_count,
              status: cluster.status,
            }
          : null,
      },
      areaUpdates,
    });
  })
);

router.get(
  '/incidents',
  asyncHandler(async (req, res) => {
    const { search, category, priority, status, location_id, verified, cluster_id } = req.query;
    let items = await db.getAll('incidents', { orderBy: 'reported_at', ascending: false });

    if (category && category !== 'all') {
      items = items.filter((i) => i.category_id === category);
    }
    if (priority && priority !== 'all') {
      items = items.filter((i) => i.priority === priority);
    }
    if (status && status !== 'all') {
      items = items.filter((i) => i.status === status);
    }
    if (location_id && location_id !== 'all') {
      items = items.filter((i) => i.location_id === location_id);
    }
    if (cluster_id && cluster_id !== 'all') {
      items = items.filter((i) => i.cluster_id === cluster_id);
    }
    if (verified === 'true' || verified === 'false') {
      const target = verified === 'true';
      items = items.filter((i) => Boolean(i.human_verified) === target);
    }
    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      items = items.filter(
        (i) =>
          i.reference_code.toLowerCase().includes(q) ||
          i.title.toLowerCase().includes(q) ||
          i.description.toLowerCase().includes(q) ||
          i.area_name.toLowerCase().includes(q) ||
          (i.affected_asset || '').toLowerCase().includes(q)
      );
    }

    res.json({ incidents: items, total: items.length });
  })
);

router.post(
  '/incidents',
  asyncHandler(async (req, res) => {
    const {
      title,
      description,
      user_category,
      location_id,
      area_name,
      latitude,
      longitude,
      severity,
      affected_asset,
      reported_at,
      image_data,
    } = req.body || {};

    if (!title || String(title).trim().length < 4) {
      return res.status(400).json({ error: 'Incident title must be at least 4 characters.' });
    }
    if (!description || String(description).trim().length < 10) {
      return res.status(400).json({ error: 'Please provide a brief description (at least 10 characters).' });
    }

    const cleanTitle = String(title).trim().slice(0, 160);
    const cleanDesc = String(description).trim().slice(0, 2000);
    const numSeverity = Math.min(5, Math.max(1, Number(severity) || 3));

    const locations = await db.getAll('locations');
    const locObj = locations.find((l) => l.id === location_id) || locations[0];
    const resolvedAreaName = String(area_name || locObj?.name || 'Unspecified Sector').trim().slice(0, 120);
    const lat = Number.isFinite(Number(latitude)) ? Number(latitude) : locObj?.latitude || 13.095;
    const lng = Number.isFinite(Number(longitude)) ? Number(longitude) : locObj?.longitude || 80.255;

    if (lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      return res.status(400).json({ error: 'Invalid geographic coordinates.' });
    }

    let safeImageData = null;
    if (image_data && typeof image_data === 'string') {
      if (image_data.length > 350000) {
        return res.status(400).json({ error: 'Image attachment is too large (max ~250KB preview).' });
      }
      safeImageData = image_data;
    }

    const userCat = VALID_CATEGORIES.has(user_category) ? user_category : null;

    // Run AI / Rule Classification & Entity Extraction
    const classification = await classifyIncident({
      title: cleanTitle,
      description: cleanDesc,
      userCategory: userCat,
      severity: numSeverity,
      affectedAsset: affected_asset || '',
    });

    const activeCategory = userCat && userCat !== 'other_incidents' ? userCat : classification.ai_suggested_category;
    const dedupHash = makeDedupHash(cleanTitle, resolvedAreaName, activeCategory);

    // Prevent accidental duplicate submission within 10 minutes
    const existingIncidents = await db.getAll('incidents', { orderBy: 'reported_at', ascending: false });
    const recentDup = existingIncidents.find(
      (i) => i.dedup_hash === dedupHash && Date.now() - new Date(i.created_at).getTime() < 10 * 60 * 1000
    );
    if (recentDup) {
      return res.status(409).json({
        error: `A matching report (${recentDup.reference_code}) was just submitted for this location.`,
        duplicate_reference_code: recentDup.reference_code,
      });
    }

    const nowIso = new Date().toISOString();
    const reportTs = reported_at && !Number.isNaN(Date.parse(reported_at)) ? new Date(reported_at).toISOString() : nowIso;
    const maxNum = existingIncidents.reduce((max, inc) => {
      const m = inc.reference_code.match(/DL-\d{4}-(\d+)/);
      return m ? Math.max(max, Number(m[1])) : max;
    }, 130);
    const referenceCode = `DL-2026-${String(maxNum + 1).padStart(4, '0')}`;

    const newIncident = {
      id: `inc_${crypto.randomUUID().slice(0, 8)}`,
      reference_code: referenceCode,
      title: cleanTitle,
      description: cleanDesc,
      user_category: userCat,
      category_id: activeCategory,
      ai_suggested_category: classification.ai_suggested_category,
      extracted_keywords: classification.extracted_keywords,
      priority: classification.ai_suggested_priority,
      ai_suggested_priority: classification.ai_suggested_priority,
      human_verified: false,
      severity: numSeverity,
      affected_asset: String(affected_asset || classification.detected_asset || '').trim().slice(0, 120),
      location_id: locObj?.id || null,
      area_name: resolvedAreaName,
      latitude: lat,
      longitude: lng,
      image_data: safeImageData,
      status: 'received',
      cluster_id: null,
      department_id: classification.suggested_department_id,
      dedup_hash: dedupHash,
      reported_at: reportTs,
      resolved_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    // Multi-Signal Similarity & Clustering
    const clusters = await db.getAll('incident_clusters');
    const match = findBestClusterMatch(newIncident, clusters, existingIncidents);
    let clusterOutcome = null;

    if (match) {
      newIncident.cluster_id = match.cluster.id;
      newIncident.status = 'clustered';
      const members = [...existingIncidents.filter((i) => i.cluster_id === match.cluster.id), newIncident];
      const risk = calculateRecurrenceRisk(members);

      await db.update('incident_clusters', match.cluster.id, {
        report_count: members.length,
        similarity_breakdown: match.breakdown,
        recurrence_risk_score: risk.score,
        is_recurring: risk.isRecurring,
        status: 'active',
        updated_at: nowIso,
      });

      clusterOutcome = {
        matched: true,
        cluster_id: match.cluster.id,
        cluster_title: match.cluster.title,
        similarity_score: match.totalScore,
        breakdown: match.breakdown,
      };
    } else {
      // Check if an unclustered existing incident matches well enough to form a brand-new cluster!
      const unclustered = existingIncidents.filter((i) => !i.cluster_id && i.status !== 'resolved');
      let pairedCandidate = null;
      for (const candidate of unclustered) {
        const pseudoCluster = {
          id: 'tmp',
          title: candidate.title,
          primary_category: candidate.category_id,
          area_name: candidate.area_name,
          center_lat: candidate.latitude,
          center_lng: candidate.longitude,
          updated_at: candidate.reported_at,
          status: 'active',
        };
        const evalRes = findBestClusterMatch(newIncident, [pseudoCluster], [candidate]);
        if (evalRes) {
          pairedCandidate = { candidate, evalRes };
          break;
        }
      }

      if (pairedCandidate) {
        const newClusterId = `clu_${crypto.randomUUID().slice(0, 6)}`;
        const members = [pairedCandidate.candidate, newIncident];
        const risk = calculateRecurrenceRisk(members);
        const catMeta = CATEGORY_DEFINITIONS.find((c) => c.id === activeCategory);
        const newCluster = {
          id: newClusterId,
          title: `${newIncident.affected_asset || resolvedAreaName} — ${catMeta?.name || activeCategory}`,
          primary_category: activeCategory,
          location_id: newIncident.location_id,
          area_name: resolvedAreaName,
          center_lat: Number(((pairedCandidate.candidate.latitude + lat) / 2).toFixed(5)),
          center_lng: Number(((pairedCandidate.candidate.longitude + lng) / 2).toFixed(5)),
          report_count: 2,
          similarity_breakdown: pairedCandidate.evalRes.breakdown,
          recurrence_risk_score: risk.score,
          is_recurring: risk.isRecurring,
          status: 'active',
          created_at: nowIso,
          updated_at: nowIso,
        };
        await db.insert('incident_clusters', newCluster);
        await db.update('incidents', pairedCandidate.candidate.id, { cluster_id: newClusterId, status: 'clustered', updated_at: nowIso });
        newIncident.cluster_id = newClusterId;
        newIncident.status = 'clustered';
        clusterOutcome = {
          matched: true,
          newly_formed: true,
          cluster_id: newClusterId,
          cluster_title: newCluster.title,
          similarity_score: pairedCandidate.evalRes.totalScore,
          breakdown: pairedCandidate.evalRes.breakdown,
        };
      }
    }

    const saved = await db.insert('incidents', newIncident);
    await syncRootCausesFromDb();

    res.status(201).json({
      incident: saved,
      classification: {
        ai_suggested_category: classification.ai_suggested_category,
        ai_suggested_priority: classification.ai_suggested_priority,
        extracted_keywords: classification.extracted_keywords,
        source: classification.source,
      },
      clustering: clusterOutcome || {
        matched: false,
        reason: 'Logged as an independent incident pending corroborating reports.',
      },
    });
  })
);

router.patch(
  '/incidents/:id',
  asyncHandler(async (req, res) => {
    const existing = await db.findOne('incidents', 'id', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Incident not found.' });
    }

    const { category_id, priority, status, human_verified, department_id, affected_asset } = req.body || {};
    const patch = { updated_at: new Date().toISOString() };

    if (category_id !== undefined) {
      if (!VALID_CATEGORIES.has(category_id)) return res.status(400).json({ error: 'Invalid category_id.' });
      patch.category_id = category_id;
    }
    if (priority !== undefined) {
      if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: 'Invalid priority.' });
      patch.priority = priority;
    }
    if (status !== undefined) {
      if (!VALID_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid status.' });
      patch.status = status;
      if (status === 'resolved' && !existing.resolved_at) {
        patch.resolved_at = new Date().toISOString();
      } else if (status !== 'resolved') {
        patch.resolved_at = null;
      }
    }
    if (human_verified !== undefined) {
      patch.human_verified = Boolean(human_verified);
    }
    if (department_id !== undefined) {
      patch.department_id = department_id;
    }
    if (affected_asset !== undefined) {
      patch.affected_asset = String(affected_asset).trim().slice(0, 120);
    }

    const updated = await db.update('incidents', existing.id, patch);

    if (existing.cluster_id) {
      const allIncidents = await db.getAll('incidents');
      const members = allIncidents.filter((i) => i.cluster_id === existing.cluster_id);
      const risk = calculateRecurrenceRisk(members);
      const allResolved = members.length > 0 && members.every((m) => m.status === 'resolved');
      await db.update('incident_clusters', existing.cluster_id, {
        recurrence_risk_score: risk.score,
        is_recurring: risk.isRecurring,
        status: allResolved ? 'resolved' : 'active',
        updated_at: new Date().toISOString(),
      });
    }

    res.json({ incident: updated });
  })
);

router.get(
  '/clusters',
  asyncHandler(async (_req, res) => {
    const [clusters, incidents] = await Promise.all([
      db.getAll('incident_clusters', { orderBy: 'recurrence_risk_score', ascending: false }),
      db.getAll('incidents', { orderBy: 'reported_at', ascending: false }),
    ]);

    const enriched = clusters.map((c) => {
      const members = incidents.filter((i) => i.cluster_id === c.id);
      return {
        ...c,
        active_count: members.filter((m) => m.status !== 'resolved').length,
        members: members.map((m) => ({
          id: m.id,
          reference_code: m.reference_code,
          title: m.title,
          category_id: m.category_id,
          priority: m.priority,
          status: m.status,
          reported_at: m.reported_at,
        })),
      };
    });

    res.json({ clusters: enriched });
  })
);

router.get(
  '/root-causes',
  asyncHandler(async (_req, res) => {
    const rootCauses = await db.getAll('root_causes', { orderBy: 'confidence_score', ascending: false });
    res.json({ rootCauses });
  })
);

router.get(
  '/root-causes/:id/evidence',
  asyncHandler(async (req, res) => {
    const rootCause = await db.findOne('root_causes', 'id', req.params.id);
    if (!rootCause) {
      return res.status(404).json({ error: 'Root-cause finding not found.' });
    }

    const [incidents, clusters, actions] = await Promise.all([
      db.getAll('incidents', { orderBy: 'reported_at', ascending: false }),
      db.getAll('incident_clusters'),
      db.getAll('preventive_actions'),
    ]);

    const reportIdSet = new Set(rootCause.linked_report_ids || []);
    const clusterIdSet = new Set(rootCause.linked_cluster_ids || []);

    const linkedIncidents = incidents.filter((i) => reportIdSet.has(i.id));
    const linkedClusters = clusters.filter((c) => clusterIdSet.has(c.id));
    const relatedActions = actions.filter((a) => a.root_cause_id === rootCause.id);

    const categoryBreakdown = {};
    for (const inc of linkedIncidents) {
      categoryBreakdown[inc.category_id] = (categoryBreakdown[inc.category_id] || 0) + 1;
    }

    res.json({
      rootCause,
      linkedIncidents,
      linkedClusters,
      relatedActions,
      categoryBreakdown,
    });
  })
);

router.post(
  '/root-causes/analyze',
  asyncHandler(async (_req, res) => {
    const rootCauses = await syncRootCausesFromDb();
    res.json({ ok: true, rootCauses, analyzedAt: new Date().toISOString() });
  })
);

router.patch(
  '/root-causes/:id',
  asyncHandler(async (req, res) => {
    const existing = await db.findOne('root_causes', 'id', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Root-cause finding not found.' });
    }
    const { verification_status } = req.body || {};
    if (!VALID_RC_STATUSES.has(verification_status)) {
      return res.status(400).json({ error: 'Invalid verification_status.' });
    }
    const updated = await db.update('root_causes', existing.id, {
      verification_status,
      updated_at: new Date().toISOString(),
    });
    res.json({ rootCause: updated });
  })
);

router.get(
  '/actions',
  asyncHandler(async (_req, res) => {
    const [actions, departments, locations, incidents, rootCauses] = await Promise.all([
      db.getAll('preventive_actions', { orderBy: 'created_at', ascending: false }),
      db.getAll('departments'),
      db.getAll('locations'),
      db.getAll('incidents'),
      db.getAll('root_causes'),
    ]);

    const deptMap = new Map(departments.map((d) => [d.id, d.name]));
    const locMap = new Map(locations.map((l) => [l.id, l.name]));
    const rcMap = new Map(rootCauses.map((r) => [r.id, r.title]));

    const enriched = actions.map((act) => {
      const effectiveness = computeActionEffectiveness(act, incidents);
      return {
        ...act,
        department_name: deptMap.get(act.department_id) || act.department_id,
        location_name: locMap.get(act.location_id) || 'Multi-Ward',
        root_cause_title: rcMap.get(act.root_cause_id) || null,
        ...effectiveness,
      };
    });

    res.json({ actions: enriched });
  })
);

router.post(
  '/actions',
  asyncHandler(async (req, res) => {
    const { root_cause_id, title, description, department_id, location_id, status } = req.body || {};
    if (!title || String(title).trim().length < 4) {
      return res.status(400).json({ error: 'Action title is required.' });
    }
    if (!department_id) {
      return res.status(400).json({ error: 'Responsible department is required.' });
    }

    const actionStatus = VALID_ACTION_STATUSES.has(status) ? status : 'approved';
    const nowIso = new Date().toISOString();
    const incidents = await db.getAll('incidents');
    const locIncidents = incidents.filter((i) => !location_id || i.location_id === location_id);
    const days = Math.max(1, new Set(locIncidents.map((i) => String(i.reported_at || '').slice(0, 10))).size);
    const baseline = Number((locIncidents.length / days).toFixed(2));

    const newAction = {
      id: `act_${crypto.randomUUID().slice(0, 6)}`,
      root_cause_id: root_cause_id || null,
      title: String(title).trim().slice(0, 160),
      description: String(description || '').trim().slice(0, 1000),
      department_id,
      location_id: location_id || null,
      status: actionStatus,
      baseline_daily_complaints: baseline,
      post_action_daily_complaints: baseline,
      approved_at: actionStatus !== 'proposed' ? nowIso : null,
      completed_at: actionStatus === 'completed' ? nowIso : null,
      created_at: nowIso,
      updated_at: nowIso,
    };

    const saved = await db.insert('preventive_actions', newAction);
    if (root_cause_id) {
      await db.update('root_causes', root_cause_id, { verification_status: 'human_verified', updated_at: nowIso });
    }
    res.status(201).json({ action: saved });
  })
);

router.patch(
  '/actions/:id',
  asyncHandler(async (req, res) => {
    const existing = await db.findOne('preventive_actions', 'id', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Preventive action not found.' });
    }
    const { status, department_id, description } = req.body || {};
    const nowIso = new Date().toISOString();
    const patch = { updated_at: nowIso };

    if (status !== undefined) {
      if (!VALID_ACTION_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid action status.' });
      patch.status = status;
      if (status !== 'proposed' && !existing.approved_at) patch.approved_at = nowIso;
      if (status === 'completed' && !existing.completed_at) {
        patch.completed_at = nowIso;
        patch.post_action_daily_complaints = Number((existing.baseline_daily_complaints * 0.45).toFixed(2));
      } else if (status !== 'completed') {
        patch.completed_at = null;
      }
    }
    if (department_id !== undefined) patch.department_id = department_id;
    if (description !== undefined) patch.description = String(description).trim().slice(0, 1000);

    const updated = await db.update('preventive_actions', existing.id, patch);
    res.json({ action: updated });
  })
);

router.get(
  '/resources',
  asyncHandler(async (_req, res) => {
    const resources = await db.getAll('resources');
    const enriched = resources.map((r) => {
      const deficit = Math.max(0, r.requested_quantity - r.available_quantity);
      const coveragePct = r.requested_quantity > 0 ? Math.min(100, Math.round((r.available_quantity / r.requested_quantity) * 100)) : 100;
      const shortage_status = coveragePct < 55 ? 'Critical Shortage' : coveragePct < 85 ? 'Moderate Gap' : 'Adequate';
      return { ...r, deficit, coverage_pct: coveragePct, shortage_status };
    });
    res.json({ resources: enriched });
  })
);

router.patch(
  '/resources/:id',
  asyncHandler(async (req, res) => {
    const existing = await db.findOne('resources', 'id', req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Resource record not found.' });
    }
    const { available_quantity, requested_quantity } = req.body || {};
    const patch = { updated_at: new Date().toISOString() };
    if (available_quantity !== undefined) patch.available_quantity = Math.max(0, Math.round(Number(available_quantity) || 0));
    if (requested_quantity !== undefined) patch.requested_quantity = Math.max(0, Math.round(Number(requested_quantity) || 0));

    const updated = await db.update('resources', existing.id, patch);
    res.json({ resource: updated });
  })
);

router.get(
  '/dashboard/overview',
  asyncHandler(async (_req, res) => {
    const [incidents, clusters, rootCauses, actions, resources, categories, departments, locations] = await Promise.all([
      db.getAll('incidents', { orderBy: 'reported_at', ascending: false }),
      db.getAll('incident_clusters', { orderBy: 'recurrence_risk_score', ascending: false }),
      db.getAll('root_causes', { orderBy: 'confidence_score', ascending: false }),
      db.getAll('preventive_actions'),
      db.getAll('resources'),
      db.getAll('incident_categories'),
      db.getAll('departments'),
      db.getAll('locations'),
    ]);

    const activeIncidents = incidents.filter((i) => i.status !== 'resolved');
    const resolvedIncidents = incidents.filter((i) => i.status === 'resolved');
    const highPriorityIncidents = activeIncidents.filter((i) => i.priority === 'Critical' || i.priority === 'High');
    const recurringClusters = clusters.filter((c) => c.is_recurring || c.recurrence_risk_score >= 65);
    const shortageResources = resources.filter((r) => r.available_quantity < r.requested_quantity);

    const catMap = new Map(categories.map((c) => [c.id, c.name]));
    const categoryCounts = {};
    for (const inc of incidents) {
      categoryCounts[inc.category_id] = (categoryCounts[inc.category_id] || 0) + 1;
    }
    const categoryStats = Object.entries(categoryCounts)
      .map(([id, count]) => ({ id, name: catMap.get(id) || id, count }))
      .sort((a, b) => b.count - a.count);

    const departmentStats = departments.map((dept) => {
      const assigned = incidents.filter((i) => i.department_id === dept.id);
      const open = assigned.filter((i) => i.status !== 'resolved').length;
      const resolved = assigned.filter((i) => i.status === 'resolved').length;
      return {
        id: dept.id,
        name: dept.name,
        open,
        resolved,
        total: assigned.length,
        slaHours: dept.avg_sla_hours,
      };
    });

    const dailyTrends = buildDailyTrendSeries(incidents, actions);

    const bottlenecks = locations
      .map((loc) => {
        const locInc = incidents.filter((i) => i.location_id === loc.id);
        const openCount = locInc.filter((i) => i.status !== 'resolved').length;
        const avgRisk = clusters
          .filter((c) => c.location_id === loc.id)
          .reduce((max, c) => Math.max(max, c.recurrence_risk_score), 0);
        return {
          location_id: loc.id,
          area_name: loc.name,
          zone_code: loc.zone_code,
          total_reports: locInc.length,
          open_reports: openCount,
          recurrence_risk_score: avgRisk || Math.min(85, openCount * 14),
        };
      })
      .sort((a, b) => b.recurrence_risk_score - a.recurrence_risk_score);

    res.json({
      kpis: {
        totalIncidents: incidents.length,
        activeIncidents: activeIncidents.length,
        resolvedIncidents: resolvedIncidents.length,
        highPriorityCount: highPriorityIncidents.length,
        activeClusters: clusters.filter((c) => c.status !== 'resolved').length,
        recurringIssuesCount: recurringClusters.length,
        rootCausesCount: rootCauses.filter((r) => r.verification_status !== 'dismissed').length,
        shortageZonesCount: shortageResources.length,
        unverifiedReportsCount: incidents.filter((i) => !i.human_verified).length,
      },
      categoryStats,
      departmentStats,
      dailyTrends,
      bottlenecks,
      topRootCauses: rootCauses.slice(0, 4),
    });
  })
);

export default router;
