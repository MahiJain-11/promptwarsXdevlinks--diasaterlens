import React, { useState, useEffect } from 'react';
import {
  Send,
  Search,
  MapPin,
  ShieldAlert,
  CheckCircle2,
  Copy,
  Check,
  Clock,
  Sparkles,
  Megaphone,
  Upload,
  ArrowRight,
  Info,
} from 'lucide-react';
import { api } from '../../services/api.js';
import IncidentMap from '../../components/map/IncidentMap.jsx';
import { ErrorBanner, PriorityBadge, StatusBadge, formatCategoryName, formatRelativeDate } from '../../components/common/Badges.jsx';

const TRACK_STEPS = [
  { key: 'received', label: 'Received' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'clustered', label: 'Clustered' },
  { key: 'action_assigned', label: 'Action Assigned' },
  { key: 'resolved', label: 'Resolved' },
];

export default function PublicPortal({ meta, onIncidentSubmitted }) {
  const [activeTab, setActiveTab] = useState('submit');
  const [updates, setUpdates] = useState([]);
  const [error, setError] = useState('');

  // Submit form state
  const defaultLoc = meta.locations?.[0] || { id: 'ward_1', name: 'Ward 1 - North Riverbank', latitude: 13.112, longitude: 80.248 };
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [userCategory, setUserCategory] = useState('relief_distribution_delays');
  const [locationId, setLocationId] = useState(defaultLoc.id);
  const [coords, setCoords] = useState({ lat: defaultLoc.latitude, lng: defaultLoc.longitude });
  const [severity, setSeverity] = useState(4);
  const [affectedAsset, setAffectedAsset] = useState('');
  const [reportedAt, setReportedAt] = useState(() => new Date().toISOString().slice(0, 16));
  const [imageData, setImageData] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [copied, setCopied] = useState(false);

  // Tracker state
  const [trackCode, setTrackCode] = useState('');
  const [trackingLoading, setTrackingLoading] = useState(false);
  const [trackResult, setTrackResult] = useState(null);
  const [trackError, setTrackError] = useState('');

  useEffect(() => {
    api.getPublicUpdates()
      .then((res) => setUpdates(res.updates || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (meta.locations?.length && !locationId) {
      const first = meta.locations[0];
      setLocationId(first.id);
      setCoords({ lat: first.latitude, lng: first.longitude });
    }
  }, [meta.locations, locationId]);

  const handleLocationChange = (newLocId) => {
    setLocationId(newLocId);
    const found = meta.locations?.find((l) => l.id === newLocId);
    if (found) {
      setCoords({ lat: found.latitude, lng: found.longitude });
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 220 * 1024) {
      setError('Please choose an image smaller than 220 KB for the demo preview.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setImageData(String(reader.result));
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (title.trim().length < 4) {
      setError('Please enter a short incident title (at least 4 characters).');
      return;
    }
    if (description.trim().length < 10) {
      setError('Please describe the situation (at least 10 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const locObj = meta.locations?.find((l) => l.id === locationId);
      const res = await api.createIncident({
        title: title.trim(),
        description: description.trim(),
        user_category: userCategory,
        location_id: locationId,
        area_name: locObj?.name || 'Ward 1 - North Riverbank',
        latitude: coords.lat,
        longitude: coords.lng,
        severity,
        affected_asset: affectedAsset.trim(),
        reported_at: new Date(reportedAt).toISOString(),
        image_data: imageData,
      });
      setReceipt(res);
      setTitle('');
      setDescription('');
      setAffectedAsset('');
      setImageData(null);
      onIncidentSubmitted?.();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (codeOverride) => {
    const targetCode = (codeOverride ?? trackCode).trim();
    if (!targetCode) {
      setTrackError('Enter a Reference ID such as DL-2026-0102.');
      return;
    }
    setTrackCode(targetCode);
    setTrackError('');
    setTrackingLoading(true);
    try {
      const res = await api.trackIncident(targetCode);
      setTrackResult(res);
    } catch (err) {
      setTrackResult(null);
      setTrackError(err.message);
    } finally {
      setTrackingLoading(false);
    }
  };

  const copyRef = (code) => {
    navigator.clipboard?.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const activeStepIndex = trackResult
    ? Math.max(0, TRACK_STEPS.findIndex((s) => s.key === trackResult.report.status))
    : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Safety & Decision-Support Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Info className="w-5 h-5 text-blue-700 shrink-0 mt-0.5" />
          <div>
            <h1 className="text-base font-bold text-slate-900">Public Disaster Grievance & Status Portal</h1>
            <p className="text-xs text-slate-600 mt-0.5">
              Report disruptions to help authorities identify systemic bottlenecks. For life-threatening emergencies, always call official emergency services directly.
            </p>
          </div>
        </div>
        <div className="inline-flex bg-white p-1 rounded-lg border border-blue-200 shrink-0 self-start sm:self-center">
          {[
            { id: 'submit', label: 'Report Incident' },
            { id: 'track', label: 'Track Report' },
            { id: 'advisories', label: `Advisories (${updates.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                activeTab === tab.id ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Quick Demo Scenario Fill */}
      {activeTab === 'submit' && !receipt && (
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
              Quick Hackathon Demo Pre-Fill (Optional)
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setTitle('Relief food van delayed near North River Bridge');
                  setDescription('Supply van for 60 families in North Riverbank delayed 10 hours because North River Bridge approach is blocked.');
                  setUserCategory('relief_distribution_delays');
                  handleLocationChange('ward_1');
                  setSeverity(5);
                  setAffectedAsset('North River Bridge');
                }}
                className="px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 text-xs font-medium hover:bg-indigo-100"
              >
                Sample: North Bridge Relief Delay
              </button>
              <button
                type="button"
                onClick={() => {
                  setTitle('Clinic power outage from Substation B');
                  setDescription('Backup power low at community health point after Substation B feeder went offline.');
                  setUserCategory('electricity_disruption');
                  handleLocationChange('ward_6');
                  setSeverity(4);
                  setAffectedAsset('Substation B');
                }}
                className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-xs font-medium hover:bg-slate-200"
              >
                Sample: Substation B Power Alert
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500">
            Submitting a report runs real AI/NLP classification, similarity clustering, and root-cause linkage on the backend.
          </p>
        </div>
      )}

      {activeTab === 'submit' && (
        <>
          {receipt ? (
            <div className="bg-white border border-emerald-200 rounded-2xl p-6 shadow-sm space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="p-2.5 bg-emerald-50 text-emerald-700 rounded-xl">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-emerald-700">Report Logged Successfully</span>
                    <h2 className="text-lg font-bold text-slate-900 mt-0.5">{receipt.incident.title}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Save your Reference ID below to track status updates.
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500 font-medium">Your Tracking Reference ID</p>
                  <p className="text-2xl font-bold font-mono-tech text-blue-700 mt-0.5">{receipt.incident.reference_code}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyRef(receipt.incident.reference_code)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied' : 'Copy ID'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('track');
                      handleTrack(receipt.incident.reference_code);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                  >
                    Track This Report <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="border border-slate-200 rounded-xl p-4 space-y-2">
                  <p className="text-xs font-semibold text-indigo-700 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Automated Triage Summary (Pending Human Verification)
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500">Category:</span>
                    <span className="font-semibold text-slate-900">{formatCategoryName(receipt.incident.category_id)}</span>
                    <PriorityBadge priority={receipt.incident.priority} />
                  </div>
                  {receipt.classification?.extracted_keywords?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {receipt.classification.extracted_keywords.map((kw) => (
                        <span key={kw} className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px] font-mono-tech">
                          {kw}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-slate-700">Similarity & Cluster Check</p>
                  {receipt.clustering?.matched ? (
                    <>
                      <p className="text-xs text-emerald-700 font-semibold">
                        Matched existing cluster ({receipt.clustering.similarity_score}% similarity)
                      </p>
                      <p className="text-xs text-slate-600">{receipt.clustering.cluster_title}</p>
                      <p className="text-[11px] text-slate-500">{receipt.clustering.breakdown?.reasonSummary}</p>
                    </>
                  ) : (
                    <p className="text-xs text-slate-600">{receipt.clustering?.reason}</p>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setReceipt(null)}
                className="text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                + Submit another incident report
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5 shadow-sm">
              <ErrorBanner message={error} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Incident Title *</label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="e.g., Drinking water taps dry in Old Mill Colony"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Category *</label>
                    <select
                      value={userCategory}
                      onChange={(e) => setUserCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {(meta.categories || []).map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Problem Description *</label>
                    <textarea
                      rows={4}
                      required
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Describe what happened, what infrastructure or supplies are affected, and how long it has persisted..."
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Affected Asset / Resource</label>
                      <input
                        type="text"
                        value={affectedAsset}
                        onChange={(e) => setAffectedAsset(e.target.value)}
                        placeholder="e.g., North River Bridge, Water Main"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">Date & Time</label>
                      <input
                        type="datetime-local"
                        value={reportedAt}
                        onChange={(e) => setReportedAt(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Perceived Severity (1 = Minor, 5 = Severe Disruption)
                    </label>
                    <div className="grid grid-cols-5 gap-2">
                      {[1, 2, 3, 4, 5].map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setSeverity(lvl)}
                          className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                            severity === lvl
                              ? lvl >= 4
                                ? 'bg-red-600 text-white border-red-600'
                                : 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          Level {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Optional Photo Attachment</label>
                    <label className="flex items-center gap-2 px-3.5 py-2 rounded-lg border border-dashed border-slate-300 text-xs text-slate-600 hover:bg-slate-50 cursor-pointer">
                      <Upload className="w-4 h-4 text-slate-400" />
                      <span>{imageData ? 'Photo attached (click to replace)' : 'Attach non-sensitive photo (optional, <220 KB)'}</span>
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                {/* Approximate Location Picker */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Approximate Ward / Area *</label>
                    <select
                      value={locationId}
                      onChange={(e) => handleLocationChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      {(meta.locations || []).map((loc) => (
                        <option key={loc.id} value={loc.id}>{loc.name}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-blue-600" />
                      Click map to adjust approximate pin
                    </span>
                    <span className="font-mono-tech">{coords.lat}, {coords.lng}</span>
                  </div>

                  <IncidentMap
                    pickerMode={true}
                    selectedPoint={coords}
                    onSelectPoint={setCoords}
                    heightClass="h-[290px]"
                  />

                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-600 flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <span>
                      <strong>Privacy Notice:</strong> Only approximate ward/landmark locations are collected. Please do not include personal names, phone numbers, or exact house addresses.
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Analyzing & Submitting...' : 'Submit Incident Report'}
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {activeTab === 'track' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 shadow-sm">
          <div>
            <h2 className="text-base font-bold text-slate-900">Track Your Submitted Report</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Enter your unique Reference ID to check verification status, clustering, and local advisories.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={trackCode}
              onChange={(e) => setTrackCode(e.target.value)}
              placeholder="Enter Reference ID (e.g., DL-2026-0102)"
              className="flex-1 px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm font-mono-tech uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => handleTrack()}
              disabled={trackingLoading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-60"
            >
              <Search className="w-4 h-4" />
              {trackingLoading ? 'Searching...' : 'Check Status'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Try sample IDs:</span>
            {['DL-2026-0102', 'DL-2026-0117', 'DL-2026-0124'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => handleTrack(sample)}
                className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 font-mono-tech text-slate-700"
              >
                {sample}
              </button>
            ))}
          </div>

          <ErrorBanner message={trackError} />

          {trackResult && (
            <div className="border border-slate-200 rounded-xl p-5 space-y-5 bg-slate-50/50">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="font-mono-tech text-xs font-semibold text-blue-700">{trackResult.report.reference_code}</span>
                  <h3 className="text-base font-bold text-slate-900 mt-0.5">{trackResult.report.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {trackResult.report.category_name} • {trackResult.report.area_name} • Reported {formatRelativeDate(trackResult.report.reported_at)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <PriorityBadge priority={trackResult.report.priority} />
                  <StatusBadge status={trackResult.report.status} />
                </div>
              </div>

              {/* 5-step progress bar */}
              <div className="grid grid-cols-5 gap-2">
                {TRACK_STEPS.map((step, idx) => {
                  const reached = idx <= activeStepIndex;
                  return (
                    <div key={step.key} className="space-y-1.5">
                      <div className={`h-2 rounded-full ${reached ? 'bg-blue-600' : 'bg-slate-200'}`} />
                      <p className={`text-[11px] font-medium text-center ${reached ? 'text-slate-900' : 'text-slate-400'}`}>
                        {step.label}
                      </p>
                    </div>
                  );
                })}
              </div>

              {trackResult.report.cluster_summary && (
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-3 text-xs text-indigo-900">
                  <strong>Correlated Incident Cluster:</strong> Your report has been linked with{' '}
                  <strong>{trackResult.report.cluster_summary.related_reports_count}</strong> related reports ({trackResult.report.cluster_summary.title}) so teams can address the underlying cause.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === 'advisories' && (
        <div className="space-y-3">
          {updates.map((upd) => (
            <div key={upd.id} className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3">
              <div className={`p-2 rounded-lg shrink-0 ${
                upd.severity === 'urgent' ? 'bg-red-50 text-red-600' : upd.severity === 'advisory' ? 'bg-amber-50 text-amber-600' : 'bg-blue-50 text-blue-600'
              }`}>
                <Megaphone className="w-4 h-4" />
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">{upd.title}</h3>
                  <span className="text-xs text-slate-500 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {formatRelativeDate(upd.published_at)}
                  </span>
                </div>
                <p className="text-xs font-medium text-slate-500 mt-0.5">{upd.area_name}</p>
                <p className="text-xs text-slate-700 mt-1.5">{upd.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
