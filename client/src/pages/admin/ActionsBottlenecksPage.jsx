import React, { useState } from 'react';
import { Plus, Repeat, CheckCircle2, TrendingDown } from 'lucide-react';
import { StatusBadge } from '../../components/common/Badges.jsx';
import { BeforeAfterEffectivenessChart } from '../../components/charts/DashboardCharts.jsx';

export default function ActionsBottlenecksPage({
  actions,
  overview,
  rootCauses,
  meta,
  onCreateAction,
  onUpdateAction,
}) {
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('public_works');
  const [locationId, setLocationId] = useState('ward_1');
  const [rootCauseId, setRootCauseId] = useState('');
  const [saving, setSaving] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onCreateAction({
        title: title.trim(),
        description: description.trim(),
        department_id: departmentId,
        location_id: locationId,
        root_cause_id: rootCauseId || null,
        status: 'approved',
      });
      setTitle('');
      setDescription('');
      setShowNew(false);
    } finally {
      setSaving(false);
    }
  };

  const bottlenecks = overview?.bottlenecks || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Response Bottlenecks & Preventive Actions</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track high-recurrence regions, approve departmental interventions, and measure before-vs-after complaint reductions
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNew((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 self-start"
        >
          <Plus className="w-3.5 h-3.5" /> New Preventive Action
        </button>
      </div>

      {showNew && (
        <form onSubmit={handleCreate} className="bg-white border border-blue-200 rounded-xl p-4 space-y-3 shadow-sm">
          <h2 className="text-xs font-bold uppercase tracking-wide text-blue-900">Approve New Preventive Action</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Action title..."
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              {(meta.departments || []).map((d) => (
                <option key={d.id} value={d.id}>{d.name}</option>
              ))}
            </select>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              {(meta.locations || []).map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Operational corrective & preventive steps..."
              className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 text-xs"
            />
            <select
              value={rootCauseId}
              onChange={(e) => setRootCauseId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white h-fit"
            >
              <option value="">Link to Root Cause (optional)</option>
              {rootCauses.map((rc) => (
                <option key={rc.id} value={rc.id}>{rc.title}</option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowNew(false)} className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold">
              {saving ? 'Saving...' : 'Create & Approve'}
            </button>
          </div>
        </form>
      )}

      {/* Before vs After Chart + Recurrence Risk Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                <TrendingDown className="w-4 h-4 text-emerald-600" />
                Response Effectiveness: Before vs. After Intervention
              </h2>
              <p className="text-xs text-slate-500">Measures daily repeat complaints before and after corrective actions</p>
            </div>
          </div>
          <BeforeAfterEffectivenessChart actions={actions} />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Repeat className="w-4 h-4 text-amber-600" />
              Area Recurrence Risk & Bottlenecks
            </h2>
            <p className="text-xs text-slate-500">Scores based on repeat volume, unresolved backlog, and severity</p>
          </div>
          <div className="space-y-2.5">
            {bottlenecks.map((b) => (
              <div key={b.location_id} className="border border-slate-200 rounded-lg p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900">{b.area_name}</span>
                  <span className={`font-bold tabular-nums ${
                    b.recurrence_risk_score >= 70 ? 'text-red-600' : b.recurrence_risk_score >= 50 ? 'text-amber-600' : 'text-emerald-600'
                  }`}>
                    Risk {b.recurrence_risk_score}/100
                  </span>
                </div>
                <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      b.recurrence_risk_score >= 70 ? 'bg-red-600' : b.recurrence_risk_score >= 50 ? 'bg-amber-500' : 'bg-emerald-600'
                    }`}
                    style={{ width: `${b.recurrence_risk_score}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  {b.open_reports} open of {b.total_reports} total reports • {b.zone_code}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Preventive Actions List */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <h2 className="text-sm font-bold text-slate-900">Departmental Preventive Action Tracker</h2>
        <div className="space-y-3">
          {actions.map((act) => (
            <div key={act.id} className="border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={act.status} />
                  <span className="text-xs font-semibold text-slate-700">{act.department_name}</span>
                  <span className="text-xs text-slate-400">• {act.location_name}</span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{act.title}</h3>
                <p className="text-xs text-slate-600">{act.description}</p>
                {act.root_cause_title && (
                  <p className="text-[11px] text-indigo-700 font-medium">Linked Root Cause: {act.root_cause_title}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-xs tabular-nums">
                  <span className="text-slate-500">Before:</span>{' '}
                  <strong>{act.baseline_daily_complaints}/day</strong> →{' '}
                  <span className="text-slate-500">Current:</span>{' '}
                  <strong className={act.reduction_pct > 0 ? 'text-emerald-700' : 'text-slate-900'}>
                    {act.post_action_daily_complaints}/day
                  </strong>
                  {act.reduction_pct > 0 && (
                    <span className="ml-1.5 text-emerald-700 font-bold">(-{act.reduction_pct}%)</span>
                  )}
                </div>

                <select
                  value={act.status}
                  onChange={(e) => onUpdateAction(act.id, { status: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold bg-white"
                >
                  <option value="proposed">Proposed</option>
                  <option value="approved">Approved</option>
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
