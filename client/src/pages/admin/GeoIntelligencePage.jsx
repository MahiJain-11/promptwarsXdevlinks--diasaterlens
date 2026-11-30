import React, { useState } from 'react';
import { Layers, MapPin, ArrowRight } from 'lucide-react';
import IncidentMap from '../../components/map/IncidentMap.jsx';
import {
  PriorityBadge,
  StatusBadge,
  ConfidenceBadge,
  VerificationBadge,
  formatCategoryName,
  formatRelativeDate,
} from '../../components/common/Badges.jsx';

export default function GeoIntelligencePage({
  incidents,
  clusters,
  rootCauses,
  resources,
  meta,
  onInspectRootCause,
}) {
  const [layers, setLayers] = useState({
    incidents: true,
    clusters: true,
    density: true,
    bottlenecks: true,
    shortages: false,
  });
  const [inspected, setInspected] = useState(null);

  const toggleLayer = (key) => setLayers((prev) => ({ ...prev, [key]: !prev[key] }));

  return (
    <div className="space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Geographic Intelligence Explorer</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Explore spatial incident density, multi-signal clusters, infrastructure bottlenecks, and resource shortages
          </p>
        </div>

        {/* Layer Controls */}
        <div className="flex flex-wrap items-center gap-2 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <span className="text-xs font-semibold text-slate-600 flex items-center gap-1 mr-1">
            <Layers className="w-3.5 h-3.5" /> Layers:
          </span>
          {[
            { key: 'incidents', label: 'Incidents' },
            { key: 'clusters', label: 'Clusters' },
            { key: 'density', label: 'Density Hotspots' },
            { key: 'bottlenecks', label: 'Bottlenecks' },
            { key: 'shortages', label: 'Resource Shortages' },
          ].map((l) => (
            <button
              key={l.key}
              type="button"
              onClick={() => toggleLayer(l.key)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors ${
                layers[l.key]
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>
      </div>

      {/* Map + Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 space-y-2">
          <IncidentMap
            incidents={incidents}
            clusters={clusters}
            rootCauses={rootCauses}
            resources={resources}
            locations={meta.locations}
            layers={layers}
            heightClass="h-[540px]"
            onInspectItem={setInspected}
          />
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600 px-1">
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-red-600" /> Critical</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> High</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-blue-600" /> Medium</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-emerald-600" /> Resolved / Verified</span>
            <span className="flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-full bg-violet-600" /> Suspected Bottleneck</span>
          </div>
        </div>

        {/* Right Side Inspector */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 h-fit space-y-4">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-blue-600" />
            Map Feature Inspector
          </h2>

          {!inspected ? (
            <div className="text-xs text-slate-500 py-8 text-center border border-dashed border-slate-200 rounded-lg px-4">
              Click any incident marker, dashed cluster ring, or bottleneck node on the map to inspect its details and evidence.
            </div>
          ) : inspected.type === 'incident' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono-tech text-xs font-semibold text-blue-700">{inspected.data.reference_code}</span>
                <PriorityBadge priority={inspected.data.priority} />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{inspected.data.title}</h3>
              <p className="text-xs text-slate-600">{inspected.data.description}</p>
              <div className="flex flex-wrap gap-2">
                <StatusBadge status={inspected.data.status} />
                <VerificationBadge verified={inspected.data.human_verified} />
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <p><span className="text-slate-500">Category:</span> {formatCategoryName(inspected.data.category_id)}</p>
                <p><span className="text-slate-500">Area:</span> {inspected.data.area_name}</p>
                <p><span className="text-slate-500">Asset:</span> {inspected.data.affected_asset || 'Not specified'}</p>
                <p><span className="text-slate-500">Reported:</span> {formatRelativeDate(inspected.data.reported_at)}</p>
              </div>
            </div>
          ) : inspected.type === 'cluster' ? (
            <div className="space-y-3">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-indigo-700">Incident Cluster</span>
              <h3 className="text-sm font-bold text-slate-900">{inspected.data.title}</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <p className="text-slate-500">Grouped Reports</p>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{inspected.data.report_count}</p>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <p className="text-slate-500">Recurrence Risk</p>
                  <p className="text-lg font-bold text-amber-700 tabular-nums">{inspected.data.recurrence_risk_score}/100</p>
                </div>
              </div>
              {inspected.data.similarity_breakdown?.reasonSummary && (
                <p className="text-xs text-slate-600 bg-indigo-50 border border-indigo-200 rounded-lg p-2.5">
                  {inspected.data.similarity_breakdown.reasonSummary}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <ConfidenceBadge level={inspected.data.confidence_level} score={inspected.data.confidence_score} />
                <VerificationBadge status={inspected.data.verification_status} />
              </div>
              <h3 className="text-sm font-bold text-slate-900">{inspected.data.title}</h3>
              <p className="text-xs text-slate-600">{inspected.data.ai_hypothesis}</p>
              <button
                type="button"
                onClick={() => onInspectRootCause(inspected.data.id)}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
              >
                Open in Evidence Explorer <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
