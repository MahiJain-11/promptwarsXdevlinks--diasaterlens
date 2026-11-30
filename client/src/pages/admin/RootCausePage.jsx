import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  PlusCircle,
  RefreshCw,
  FileSearch,
  AlertTriangle,
  GitBranch,
} from 'lucide-react';
import { api } from '../../services/api.js';
import {
  ConfidenceBadge,
  VerificationBadge,
  PriorityBadge,
  StatusBadge,
  LoadingState,
  ErrorBanner,
  formatCategoryName,
  formatRelativeDate,
} from '../../components/common/Badges.jsx';

export default function RootCausePage({
  rootCauses,
  selectedRootCauseId,
  onSelectRootCause,
  meta,
  onRunAnalysis,
  analyzing,
  onVerifyRootCause,
  onActionCreated,
}) {
  const [evidence, setEvidence] = useState(null);
  const [loadingEvidence, setLoadingEvidence] = useState(false);
  const [error, setError] = useState('');

  // Quick Preventive Action creation drawer/panel
  const [showActionForm, setShowActionForm] = useState(false);
  const [actionTitle, setActionTitle] = useState('');
  const [actionDept, setActionDept] = useState('transport_logistics');
  const [actionDesc, setActionDesc] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  const activeId = selectedRootCauseId || rootCauses?.[0]?.id;

  useEffect(() => {
    if (!activeId) {
      setEvidence(null);
      return;
    }
    let cancelled = false;
    setLoadingEvidence(true);
    setError('');
    api.getRootCauseEvidence(activeId)
      .then((res) => {
        if (!cancelled) {
          setEvidence(res);
          setActionTitle(res.rootCause.suggested_preventive_action || '');
          setActionDesc(res.rootCause.recommended_investigation || '');
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingEvidence(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeId, rootCauses]);

  const handleCreateAction = async (e) => {
    e.preventDefault();
    if (!evidence?.rootCause) return;
    setSavingAction(true);
    setError('');
    try {
      await api.createAction({
        root_cause_id: evidence.rootCause.id,
        title: actionTitle.trim(),
        description: actionDesc.trim(),
        department_id: actionDept,
        location_id: evidence.rootCause.location_id,
        status: 'approved',
      });
      setShowActionForm(false);
      onActionCreated?.();
      const refreshed = await api.getRootCauseEvidence(evidence.rootCause.id);
      setEvidence(refreshed);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingAction(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Root-Cause Intelligence & Evidence Explorer</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Inspect cross-report connections, verify AI-generated hypotheses against actual records, and approve corrective actions
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
          {analyzing ? 'Re-Scanning Reports...' : 'Re-Run Root-Cause Scan'}
        </button>
      </div>

      <ErrorBanner message={error} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Master List */}
        <div className="lg:col-span-4 space-y-3">
          {rootCauses.map((rc) => {
            const isSelected = rc.id === activeId;
            return (
              <button
                key={rc.id}
                type="button"
                onClick={() => onSelectRootCause(rc.id)}
                className={`w-full text-left rounded-xl p-4 border transition-all ${
                  isSelected
                    ? 'bg-white border-blue-600 ring-2 ring-blue-100 shadow-sm'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-2">
                  <ConfidenceBadge level={rc.confidence_level} score={rc.confidence_score} />
                  <VerificationBadge status={rc.verification_status} />
                </div>
                <h3 className="text-sm font-bold text-slate-900">{rc.title}</h3>
                <p className="text-xs text-slate-500 mt-1">{rc.bottleneck_type}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(rc.cross_categories || []).map((cat) => (
                    <span key={cat} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-medium">
                      {formatCategoryName(cat)}
                    </span>
                  ))}
                </div>
                <p className="mt-2.5 text-[11px] font-mono-tech text-slate-500">
                  {rc.linked_report_ids?.length || 0} supporting reports • {rc.linked_cluster_ids?.length || 0} cluster(s)
                </p>
              </button>
            );
          })}
        </div>

        {/* Right Detail Evidence Explorer */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          {loadingEvidence ? (
            <LoadingState label="Loading root-cause evidence..." />
          ) : !evidence ? (
            <p className="text-xs text-slate-500 py-10 text-center">Select a finding on the left to inspect its evidence.</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <ConfidenceBadge level={evidence.rootCause.confidence_level} score={evidence.rootCause.confidence_score} />
                    <VerificationBadge status={evidence.rootCause.verification_status} />
                  </div>
                  <h2 className="text-lg font-bold text-slate-900">{evidence.rootCause.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Affected Infrastructure: <strong className="text-slate-700">{evidence.rootCause.affected_infrastructure}</strong>
                  </p>
                </div>

                {/* Human Verification Action Bar */}
                <div className="flex flex-wrap gap-2">
                  {evidence.rootCause.verification_status !== 'human_verified' && (
                    <button
                      type="button"
                      onClick={() => onVerifyRootCause(evidence.rootCause.id, 'human_verified')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" /> Verify Finding
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowActionForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                  >
                    <PlusCircle className="w-3.5 h-3.5" /> Approve Preventive Action
                  </button>
                  {evidence.rootCause.verification_status !== 'dismissed' && (
                    <button
                      type="button"
                      onClick={() => onVerifyRootCause(evidence.rootCause.id, 'dismissed')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Dismiss
                    </button>
                  )}
                </div>
              </div>

              {/* Inline Preventive Action Form */}
              {showActionForm && (
                <form onSubmit={handleCreateAction} className="bg-blue-50/70 border border-blue-200 rounded-xl p-4 space-y-3">
                  <h3 className="text-xs font-bold text-blue-900 uppercase tracking-wide">
                    Create & Approve Preventive Action (Human-Authorized)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Action Title</label>
                      <input
                        type="text"
                        required
                        value={actionTitle}
                        onChange={(e) => setActionTitle(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">Assign Department</label>
                      <select
                        value={actionDept}
                        onChange={(e) => setActionDept(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        {(meta.departments || []).map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">Action Description & Verification Plan</label>
                    <textarea
                      rows={2}
                      value={actionDesc}
                      onChange={(e) => setActionDesc(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setShowActionForm(false)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingAction}
                      className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      {savingAction ? 'Saving...' : 'Approve & Assign Action'}
                    </button>
                  </div>
                </form>
              )}

              {/* Strict Separation: Observed Facts vs AI Hypothesis */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-2">
                  <h3 className="text-xs font-bold text-emerald-900 uppercase tracking-wide flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    Observed Facts (Verified Report Metrics)
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-700 list-disc pl-4">
                    {(evidence.rootCause.observed_facts || []).map((fact, idx) => (
                      <li key={idx}>{fact}</li>
                    ))}
                  </ul>
                </div>

                <div className="bg-indigo-50/70 border border-indigo-200 rounded-xl p-4 space-y-2.5">
                  <h3 className="text-xs font-bold text-indigo-900 uppercase tracking-wide flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-indigo-700" />
                    AI-Generated Hypothesis (Requires Human Check)
                  </h3>
                  <p className="text-xs text-slate-800 leading-relaxed">{evidence.rootCause.ai_hypothesis}</p>
                  <div className="pt-2 border-t border-indigo-200/70 text-[11px] text-indigo-950 space-y-1">
                    <p><strong>Recommended Investigation:</strong> {evidence.rootCause.recommended_investigation}</p>
                    <p><strong>Suggested Prevention:</strong> {evidence.rootCause.suggested_preventive_action}</p>
                  </div>
                </div>
              </div>

              {/* Cross-Report Category Breakdown & Impact Relationship */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                <h3 className="text-xs font-bold text-slate-800 flex items-center gap-1.5 mb-2.5">
                  <GitBranch className="w-3.5 h-3.5 text-blue-600" />
                  Cross-Report Relationship Breakdown
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  {Object.entries(evidence.categoryBreakdown || {}).map(([catId, count]) => (
                    <div key={catId} className="bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs">
                      <span className="font-bold text-slate-900 tabular-nums">{count}</span>{' '}
                      <span className="text-slate-600">{formatCategoryName(catId)}</span>
                    </div>
                  ))}
                  <span className="text-xs text-slate-400">→</span>
                  <div className="bg-indigo-600 text-white rounded-lg px-3 py-2 text-xs font-semibold">
                    Common Driver: {evidence.rootCause.affected_infrastructure}
                  </div>
                </div>
              </div>

              {/* Supporting Incident Reports */}
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide flex items-center gap-1.5">
                  <FileSearch className="w-4 h-4 text-slate-600" />
                  Supporting Evidence Reports ({evidence.linkedIncidents?.length || 0})
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-200">
                    {(evidence.linkedIncidents || []).map((inc) => (
                      <div key={inc.id} className="p-3 hover:bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-mono-tech text-xs font-semibold text-blue-700">{inc.reference_code}</span>
                            <span className="text-[11px] font-medium text-slate-500">{formatCategoryName(inc.category_id)}</span>
                            <span className="text-[11px] text-slate-400">• {inc.area_name}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900">{inc.title}</p>
                          <p className="text-[11px] text-slate-600">{inc.description}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <PriorityBadge priority={inc.priority} />
                          <StatusBadge status={inc.status} />
                          <span className="text-[11px] text-slate-400">{formatRelativeDate(inc.reported_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
