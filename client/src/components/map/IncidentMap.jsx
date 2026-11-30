import React from 'react';
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, useMapEvents } from 'react-leaflet';
import { formatCategoryName } from '../common/Badges.jsx';

const PRIORITY_COLORS = {
  Critical: '#dc2626',
  High: '#d97706',
  Medium: '#2563eb',
  Low: '#64748b',
};

function LocationClickHandler({ onSelectLocation }) {
  useMapEvents({
    click(e) {
      if (onSelectLocation) {
        onSelectLocation({
          lat: Number(e.latlng.lat.toFixed(5)),
          lng: Number(e.latlng.lng.toFixed(5)),
        });
      }
    },
  });
  return null;
}

export default function IncidentMap({
  incidents = [],
  clusters = [],
  rootCauses = [],
  resources = [],
  locations = [],
  layers = { incidents: true, clusters: true, density: false, bottlenecks: true, shortages: false },
  heightClass = 'h-[420px]',
  pickerMode = false,
  selectedPoint = null,
  onSelectPoint = null,
  onInspectItem = null,
}) {
  const center = selectedPoint ? [selectedPoint.lat, selectedPoint.lng] : [13.092, 80.258];

  const locationLookup = new Map(locations.map((l) => [l.id, l]));
  const shortageLocations = resources
    .filter((r) => r.available_quantity < r.requested_quantity && r.location_id)
    .map((r) => ({ ...r, loc: locationLookup.get(r.location_id) }))
    .filter((r) => r.loc);

  return (
    <div className={`w-full ${heightClass} rounded-xl overflow-hidden border border-slate-200 bg-slate-100 relative`}>
      <MapContainer center={center} zoom={13} scrollWheelZoom={true} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {pickerMode && <LocationClickHandler onSelectLocation={onSelectPoint} />}

        {pickerMode && selectedPoint && (
          <CircleMarker
            center={[selectedPoint.lat, selectedPoint.lng]}
            radius={10}
            pathOptions={{ color: '#1d4ed8', fillColor: '#2563eb', fillOpacity: 0.85, weight: 3 }}
          >
            <Popup>
              <div className="text-xs">
                <p className="font-semibold text-slate-900">Selected Approximate Zone</p>
                <p className="font-mono-tech text-slate-600 mt-0.5">
                  {selectedPoint.lat}, {selectedPoint.lng}
                </p>
              </div>
            </Popup>
          </CircleMarker>
        )}

        {!pickerMode && layers.density &&
          clusters.map((cluster) => (
            <Circle
              key={`density-${cluster.id}`}
              center={[cluster.center_lat, cluster.center_lng]}
              radius={450 + cluster.report_count * 120}
              pathOptions={{
                color: 'transparent',
                fillColor: cluster.recurrence_risk_score >= 70 ? '#ef4444' : '#f59e0b',
                fillOpacity: 0.16,
              }}
            />
          ))}

        {!pickerMode && layers.clusters &&
          clusters.map((cluster) => (
            <Circle
              key={`cluster-${cluster.id}`}
              center={[cluster.center_lat, cluster.center_lng]}
              radius={260 + cluster.report_count * 45}
              pathOptions={{
                color: cluster.status === 'resolved' ? '#059669' : '#4f46e5',
                weight: 2,
                dashArray: '5 4',
                fillColor: cluster.status === 'resolved' ? '#10b981' : '#6366f1',
                fillOpacity: 0.1,
              }}
              eventHandlers={{
                click: () => onInspectItem?.({ type: 'cluster', data: cluster }),
              }}
            >
              <Popup>
                <div className="text-xs min-w-[200px]">
                  <p className="font-semibold text-indigo-700 uppercase tracking-wide text-[10px]">
                    Incident Cluster ({cluster.report_count} reports)
                  </p>
                  <p className="font-semibold text-slate-900 mt-0.5">{cluster.title}</p>
                  <p className="text-slate-600 mt-1">Recurrence Risk: {cluster.recurrence_risk_score}/100</p>
                  {cluster.similarity_breakdown?.reasonSummary && (
                    <p className="text-slate-500 mt-1">{cluster.similarity_breakdown.reasonSummary}</p>
                  )}
                </div>
              </Popup>
            </Circle>
          ))}

        {!pickerMode && layers.shortages &&
          shortageLocations.map((res) => (
            <Circle
              key={`shortage-${res.id}`}
              center={[res.loc.latitude, res.loc.longitude]}
              radius={380}
              pathOptions={{
                color: '#be123c',
                weight: 1.5,
                fillColor: '#f43f5e',
                fillOpacity: 0.14,
              }}
            >
              <Popup>
                <div className="text-xs">
                  <p className="font-semibold text-rose-700">Resource Shortage Zone</p>
                  <p className="font-medium text-slate-900 mt-0.5">{res.resource_name}</p>
                  <p className="text-slate-600 mt-0.5">
                    Available: {res.available_quantity} / Requested: {res.requested_quantity} {res.unit}
                  </p>
                </div>
              </Popup>
            </Circle>
          ))}

        {!pickerMode && layers.incidents &&
          incidents.map((inc) => (
            <CircleMarker
              key={inc.id}
              center={[inc.latitude, inc.longitude]}
              radius={inc.priority === 'Critical' ? 8 : 6}
              pathOptions={{
                color: '#ffffff',
                weight: 2,
                fillColor: inc.status === 'resolved' ? '#059669' : PRIORITY_COLORS[inc.priority] || '#2563eb',
                fillOpacity: 0.9,
              }}
              eventHandlers={{
                click: () => onInspectItem?.({ type: 'incident', data: inc }),
              }}
            >
              <Popup>
                <div className="text-xs min-w-[210px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono-tech font-semibold text-blue-700">{inc.reference_code}</span>
                    <span className="font-semibold text-slate-700">{inc.priority}</span>
                  </div>
                  <p className="font-semibold text-slate-900 mt-1">{inc.title}</p>
                  <p className="text-slate-600 mt-0.5">{formatCategoryName(inc.category_id)} • {inc.area_name}</p>
                  {inc.affected_asset && (
                    <p className="text-slate-500 mt-0.5">Asset: {inc.affected_asset}</p>
                  )}
                </div>
              </Popup>
            </CircleMarker>
          ))}

        {!pickerMode && layers.bottlenecks &&
          rootCauses
            .filter((rc) => rc.verification_status !== 'dismissed')
            .map((rc) => {
              const loc = locationLookup.get(rc.location_id);
              if (!loc) return null;
              return (
                <CircleMarker
                  key={`rc-${rc.id}`}
                  center={[loc.latitude + 0.0014, loc.longitude + 0.0014]}
                  radius={11}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2.5,
                    fillColor: rc.verification_status === 'human_verified' ? '#059669' : '#7c3aed',
                    fillOpacity: 0.95,
                  }}
                  eventHandlers={{
                    click: () => onInspectItem?.({ type: 'root_cause', data: rc }),
                  }}
                >
                  <Popup>
                    <div className="text-xs min-w-[230px]">
                      <p className="font-semibold text-indigo-700 uppercase text-[10px]">
                        {rc.verification_status === 'human_verified' ? 'Verified Bottleneck' : 'AI Root-Cause Hypothesis'} ({rc.confidence_score}%)
                      </p>
                      <p className="font-semibold text-slate-900 mt-0.5">{rc.title}</p>
                      <p className="text-slate-600 mt-1">{rc.linked_report_ids?.length || 0} linked reports</p>
                    </div>
                  </Popup>
                </CircleMarker>
              );
            })}
      </MapContainer>
    </div>
  );
}
