import React, { useState } from 'react';
import {
  Search,
  SlidersHorizontal,
  ShieldCheck,
  GitMerge,
  X,
  Check,
  Sparkles,
} from 'lucide-react';
import {
  PriorityBadge,
  StatusBadge,
  VerificationBadge,
  EmptyState,
  formatCategoryName,
  formatRelativeDate,
} from '../../components/common/Badges.jsx';

export default function ReportsClustersPage({
  incidents,
  clusters,
  meta,
  filters,
  onFilterChange,
  onUpdateIncident,
}) {
  const [viewMode, setViewMode] = useState('reports');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const openEditor = (inc) => {
    setEditing({
      id: inc.id,
      reference_code: inc.reference_code,
      title: inc.title,
      description: inc.description,
      ai_suggested_category: inc.ai_suggested_category,
      ai_suggested_priority: inc.ai_suggested_priority,
      category_id: inc.category_id,
      priority: inc.priority,
      status: inc.status,
      department_id: inc.department_id || 'relief_operations',
      human_verified: Boolean(inc.human_verified),
      extracted_keywords: inc.extracted_keywords || [],
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      await onUpdateIncident(editing.id, {
        category_id: editing.category_id,
        priority: editing.priority,
        status: editing.status,
        department_id: editing.department_id,
        human_verified: editing.human_verified,
      });
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Incoming Reports & Similarity Clusters</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Review AI-triaged reports, override classifications, and inspect multi-signal duplicate/similarity clusters
          </p>
        </div>
        <div className="inline-flex bg-white p-1 rounded-lg border border-slate-200 self-start">
          <button
            type="button"
            onClick={() => setViewMode('reports')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
              viewMode === 'reports' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Reports ({incidents.length})
          </button>
          <button
            type="button"
            onClick={() => setViewMode('clusters')}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold ${
              viewMode === 'clusters' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Similarity Clusters ({clusters.length})
          </button>
        </div>
      </div>

      {viewMode === 'reports' && (
        <>
          {/* Filter Bar */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="lg:col-span-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
                placeholder="Search ID, title, asset, area..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={filters.category}
              onChange={(e) => onFilterChange({ ...filters, category: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Categories</option>
              {(meta.categories || []).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>

            <select
              value={filters.priority}
              onChange={(e) => onFilterChange({ ...filters, priority: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Priorities</option>
              {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={filters.status}
              onChange={(e) => onFilterChange({ ...filters, status: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">All Statuses</option>
              <option value="received">Received</option>
              <option value="under_review">Under Review</option>
              <option value="clustered">Clustered</option>
              <option value="action_assigned">Action Assigned</option>
              <option value="resolved">Resolved</option>
            </select>

            <select
              value={filters.verified}
              onChange={(e) => onFilterChange({ ...filters, verified: e.target.value })}
              className="px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
            >
              <option value="all">Verification: All</option>
              <option value="false">Needs Human Review</option>
              <option value="true">Human Verified</option>
            </select>
          </div>

          {/* Reports Table */}
          {incidents.length === 0 ? (
            <EmptyState
              title="No matching incident reports"
              description="Adjust your search keywords or filter selections to view reports."
              action={
                <button
                  type="button"
                  onClick={() => onFilterChange({ search: '', category: 'all', priority: 'all', status: 'all', verified: 'all' })}
                  className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold"
                >
                  Clear Filters
                </button>
              }
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">Reference</th>
                      <th className="py-3 px-4">Incident & Area</th>
                      <th className="py-3 px-4">Category</th>
                      <th className="py-3 px-4">Priority</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Verification</th>
                      <th className="py-3 px-4 text-right">Review</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs">
                    {incidents.map((inc) => (
                      <tr key={inc.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4 align-top">
                          <span className="font-mono-tech font-semibold text-blue-700">{inc.reference_code}</span>
                          <p className="text-[11px] text-slate-400 mt-0.5">{formatRelativeDate(inc.reported_at)}</p>
                        </td>
                        <td className="py-3 px-4 align-top max-w-xs">
                          <p className="font-semibold text-slate-900">{inc.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {inc.area_name}{inc.affected_asset ? ` • ${inc.affected_asset}` : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span className="font-medium text-slate-800">{formatCategoryName(inc.category_id)}</span>
                          {inc.cluster_id && (
                            <span className="block text-[10px] text-indigo-600 font-medium mt-0.5">Clustered</span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <PriorityBadge priority={inc.priority} />
                        </td>
                        <td className="py-3 px-4 align-top">
                          <StatusBadge status={inc.status} />
                        </td>
                        <td className="py-3 px-4 align-top">
                          {inc.human_verified ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium text-[11px]">
                              <ShieldCheck className="w-3.5 h-3.5" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-medium text-[11px]">
                              <Sparkles className="w-3.5 h-3.5" /> AI Suggested
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top text-right">
                          <button
                            type="button"
                            onClick={() => openEditor(inc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50"
                          >
                            <SlidersHorizontal className="w-3 h-3" /> Review
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {viewMode === 'clusters' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {clusters.map((clu) => (
            <div key={clu.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-indigo-700">
                    <GitMerge className="w-3.5 h-3.5" /> {clu.report_count} Grouped Reports
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5">{clu.title}</h3>
                  <p className="text-xs text-slate-500">{clu.area_name}</p>
                </div>
                <div className="text-right">
                  <StatusBadge status={clu.status} />
                  <p className={`text-xs font-bold mt-1 tabular-nums ${
                    clu.recurrence_risk_score >= 70 ? 'text-red-600' : 'text-amber-600'
                  }`}>
                    Risk: {clu.recurrence_risk_score}/100
                  </p>
                </div>
              </div>

              {clu.similarity_breakdown && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 space-y-1">
                  <p className="font-semibold text-slate-800">Why these reports were grouped:</p>
                  <p>{clu.similarity_breakdown.reasonSummary}</p>
                  <div className="flex flex-wrap gap-3 pt-1 font-mono-tech text-[10px] text-slate-500">
                    <span>Text Match: {clu.similarity_breakdown.textMatchPct ?? 0}%</span>
                    <span>Geo Radius: {clu.similarity_breakdown.geoRadiusKm ?? 0} km</span>
                    <span>Window: {clu.similarity_breakdown.timeWindowHrs ?? 0}h</span>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                {(clu.members || []).map((m) => (
                  <span key={m.id} className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono-tech text-[11px]">
                    {m.reference_code}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Human Review & Override Modal */}
      {editing && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSave} className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="font-mono-tech text-xs font-semibold text-blue-700">{editing.reference_code}</span>
                <h2 className="text-base font-bold text-slate-900 mt-0.5">{editing.title}</h2>
              </div>
              <button type="button" onClick={() => setEditing(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-3">{editing.description}</p>

            <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-xs text-indigo-900">
              <strong>AI Triage Suggestion:</strong> {formatCategoryName(editing.ai_suggested_category)} • {editing.ai_suggested_priority}
              {editing.extracted_keywords?.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {editing.extracted_keywords.map((k) => (
                    <span key={k} className="px-1.5 py-0.5 rounded bg-white text-[10px] font-mono-tech">{k}</span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Category (Override)</label>
                <select
                  value={editing.category_id}
                  onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {(meta.categories || []).map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Priority</label>
                <select
                  value={editing.priority}
                  onChange={(e) => setEditing({ ...editing, priority: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {['Critical', 'High', 'Medium', 'Low'].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="received">Received</option>
                  <option value="under_review">Under Review</option>
                  <option value="clustered">Clustered</option>
                  <option value="action_assigned">Action Assigned</option>
                  <option value="resolved">Resolved</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <select
                  value={editing.department_id}
                  onChange={(e) => setEditing({ ...editing, department_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  {(meta.departments || []).map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={editing.human_verified}
                onChange={(e) => setEditing({ ...editing, human_verified: e.target.checked })}
                className="rounded border-slate-300 text-emerald-600"
              />
              Confirm Human Verification of classification & severity
            </label>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
