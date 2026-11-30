import React, { useState } from 'react';
import { Package, AlertTriangle, ShieldAlert, Check } from 'lucide-react';

export default function ResourcesPage({ resources, onUpdateResource }) {
  const [editingId, setEditingId] = useState(null);
  const [availInput, setAvailInput] = useState(0);
  const [reqInput, setReqInput] = useState(0);

  const startEdit = (res) => {
    setEditingId(res.id);
    setAvailInput(res.available_quantity);
    setReqInput(res.requested_quantity);
  };

  const saveEdit = async (id) => {
    await onUpdateResource(id, {
      available_quantity: Number(availInput),
      requested_quantity: Number(reqInput),
    });
    setEditingId(null);
  };

  const criticalCount = resources.filter((r) => r.shortage_status === 'Critical Shortage').length;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Resource Intelligence & Supply Mismatches</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Compare reported emergency demand against available zone inventory to highlight critical shortages
          </p>
        </div>
        {criticalCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            {criticalCount} Critical Shortage Zone(s)
          </div>
        )}
      </div>

      <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
        <span>
          <strong>Decision-Support Advisory Only:</strong> DisasterLens highlights supply-demand deficits to guide human logistics teams. It does not automatically dispatch or reallocate emergency supplies.
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {resources.map((res) => {
          const isCritical = res.shortage_status === 'Critical Shortage';
          const isModerate = res.shortage_status === 'Moderate Gap';
          const barColor = isCritical ? 'bg-red-600' : isModerate ? 'bg-amber-500' : 'bg-emerald-600';
          const badgeStyle = isCritical
            ? 'bg-red-50 text-red-700 border-red-200'
            : isModerate
            ? 'bg-amber-50 text-amber-700 border-amber-200'
            : 'bg-emerald-50 text-emerald-700 border-emerald-200';

          return (
            <div key={res.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                    <Package className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">{res.resource_name}</h3>
                    <p className="text-xs text-slate-500">{res.category} • {res.zone_name}</p>
                  </div>
                </div>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeStyle}`}>
                  {res.shortage_status}
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs tabular-nums">
                  <span className="text-slate-600">
                    Available: <strong className="text-slate-900">{res.available_quantity}</strong> {res.unit}
                  </span>
                  <span className="text-slate-600">
                    Requested: <strong className="text-slate-900">{res.requested_quantity}</strong> {res.unit}
                  </span>
                </div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${res.coverage_pct}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-slate-500 tabular-nums">
                  <span>Coverage: {res.coverage_pct}%</span>
                  {res.deficit > 0 && (
                    <span className="text-red-600 font-semibold">Deficit: {res.deficit} {res.unit}</span>
                  )}
                </div>
              </div>

              {editingId === res.id ? (
                <div className="pt-2 border-t border-slate-200 flex items-end gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Available</label>
                    <input
                      type="number"
                      min={0}
                      value={availInput}
                      onChange={(e) => setAvailInput(e.target.value)}
                      className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-[10px] font-semibold text-slate-500 mb-0.5">Requested</label>
                    <input
                      type="number"
                      min={0}
                      value={reqInput}
                      onChange={(e) => setReqInput(e.target.value)}
                      className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => saveEdit(res.id)}
                    className="px-2.5 py-1.5 rounded bg-blue-600 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3 h-3" /> Save
                  </button>
                </div>
              ) : (
                <div className="pt-2 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => startEdit(res)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Update Inventory
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
