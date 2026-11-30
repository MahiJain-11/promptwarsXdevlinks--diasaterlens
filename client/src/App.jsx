import React, { useState, useEffect, useCallback } from 'react';
import {
  Shield,
  LayoutDashboard,
  Map as MapIcon,
  Sparkles,
  FileStack,
  CheckSquare,
  Package,
  RotateCcw,
  Menu,
  X,
  CheckCircle2,
  AlertTriangle,
  Radio,
} from 'lucide-react';
import { api } from './services/api.js';
import PublicPortal from './pages/public/PublicPortal.jsx';
import OverviewPage from './pages/admin/OverviewPage.jsx';
import GeoIntelligencePage from './pages/admin/GeoIntelligencePage.jsx';
import RootCausePage from './pages/admin/RootCausePage.jsx';
import ReportsClustersPage from './pages/admin/ReportsClustersPage.jsx';
import ActionsBottlenecksPage from './pages/admin/ActionsBottlenecksPage.jsx';
import ResourcesPage from './pages/admin/ResourcesPage.jsx';
import { ErrorBanner } from './components/common/Badges.jsx';

const NAV_ITEMS = [
  { id: 'overview', label: 'Command Overview', icon: LayoutDashboard },
  { id: 'map', label: 'Geographic Map', icon: MapIcon },
  { id: 'root-causes', label: 'Root-Cause Engine', icon: Sparkles },
  { id: 'reports', label: 'Reports & Clusters', icon: FileStack },
  { id: 'actions', label: 'Actions & Bottlenecks', icon: CheckSquare },
  { id: 'resources', label: 'Resource Intelligence', icon: Package },
];

export default function App() {
  const [workspaceMode, setWorkspaceMode] = useState('admin'); // 'admin' | 'public'
  const [activeNav, setActiveNav] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState(null);
  const [meta, setMeta] = useState({ categories: [], departments: [], locations: [] });
  const [overview, setOverview] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [clusters, setClusters] = useState([]);
  const [rootCauses, setRootCauses] = useState([]);
  const [actions, setActions] = useState([]);
  const [resources, setResources] = useState([]);
  const [selectedRootCauseId, setSelectedRootCauseId] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    category: 'all',
    priority: 'all',
    status: 'all',
    verified: 'all',
  });

  const [loading, setLoading] = useState(true);
  const [analyzing, setAnalyzing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);

  const showToast = (message, tone = 'success') => {
    setToast({ message, tone });
    setTimeout(() => setToast(null), 3500);
  };

  const loadAllData = useCallback(async (currentFilters = filters) => {
    setError('');
    try {
      const [healthRes, metaRes, ovRes, incRes, cluRes, rcRes, actRes, resRes] = await Promise.all([
        api.getHealth(),
        api.getMeta(),
        api.getOverview(),
        api.getIncidents(currentFilters),
        api.getClusters(),
        api.getRootCauses(),
        api.getActions(),
        api.getResources(),
      ]);
      setHealth(healthRes);
      setMeta(metaRes);
      setOverview(ovRes);
      setIncidents(incRes.incidents || []);
      setClusters(cluRes.clusters || []);
      setRootCauses(rcRes.rootCauses || []);
      setActions(actRes.actions || []);
      setResources(resRes.resources || []);
    } catch (err) {
      setError(err.message || 'Unable to connect to DisasterLens API.');
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    loadAllData(filters);
  }, [filters, loadAllData]);

  const handleRunAnalysis = async () => {
    setAnalyzing(true);
    try {
      await api.analyzeRootCauses();
      await loadAllData();
      showToast('Cross-report root-cause scan complete.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleVerifyRootCause = async (id, verification_status) => {
    try {
      await api.updateRootCause(id, { verification_status });
      await loadAllData();
      showToast(verification_status === 'human_verified' ? 'Root cause marked Human Verified.' : 'Hypothesis dismissed.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateIncident = async (id, patch) => {
    try {
      await api.updateIncident(id, patch);
      await loadAllData();
      showToast('Incident record updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateAction = async (payload) => {
    try {
      await api.createAction(payload);
      await loadAllData();
      showToast('Preventive action approved and assigned.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateAction = async (id, patch) => {
    try {
      await api.updateAction(id, patch);
      await loadAllData();
      showToast('Preventive action status updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleUpdateResource = async (id, patch) => {
    try {
      await api.updateResource(id, patch);
      await loadAllData();
      showToast('Resource inventory updated.');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    try {
      await api.resetDemo();
      setFilters({ search: '', category: 'all', priority: 'all', status: 'all', verified: 'all' });
      await loadAllData({ search: '', category: 'all', priority: 'all', status: 'all', verified: 'all' });
      setSelectedRootCauseId(null);
      showToast('Demo dataset reset to Cyclone Kaveri baseline.');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setResetting(false);
    }
  };

  const handleInspectRootCause = (id) => {
    setSelectedRootCauseId(id);
    setActiveNav('root-causes');
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Global Top Demo Bar */}
      <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-40">
        <div className="px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {workspaceMode === 'admin' && (
              <button
                type="button"
                onClick={() => setMobileMenuOpen((o) => !o)}
                className="md:hidden p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
                aria-label="Toggle Navigation"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center shrink-0">
                <Shield className="w-4 h-4 text-white" />
              </div>
              <div>
                <span className="font-bold text-sm tracking-tight">DisasterLens</span>
                <span className="hidden md:inline-block ml-2.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/20 text-amber-300 border border-amber-400/30">
                  DEMO ENVIRONMENT • SYNTHETIC DATA
                </span>
              </div>
            </div>
          </div>

          {/* 1-Click Workspace Switcher (No Login Required for Hackathon Demo) */}
          <div className="inline-flex bg-slate-800 p-1 rounded-lg border border-slate-700">
            <button
              type="button"
              onClick={() => setWorkspaceMode('admin')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                workspaceMode === 'admin' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Authority Dashboard
            </button>
            <button
              type="button"
              onClick={() => setWorkspaceMode('public')}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                workspaceMode === 'public' ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Public Portal
            </button>
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50">
          <div
            className={`px-4 py-2.5 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2 ${
              toast.tone === 'error'
                ? 'bg-red-600 text-white border-red-700'
                : 'bg-slate-900 text-white border-slate-800'
            }`}
          >
            {toast.tone === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4 text-emerald-400" />}
            {toast.message}
          </div>
        </div>
      )}

      {workspaceMode === 'public' ? (
        <main className="flex-1">
          <PublicPortal
            meta={meta}
            onIncidentSubmitted={() => {
              loadAllData();
              showToast('New report analyzed & added to live database.');
            }}
          />
        </main>
      ) : (
        <div className="flex-1 flex relative">
          {/* Desktop Sidebar & Mobile Drawer */}
          <aside
            className={`${
              mobileMenuOpen ? 'fixed inset-y-14 left-0 z-30 flex' : 'hidden'
            } md:flex md:static w-64 shrink-0 bg-slate-900 text-slate-300 flex-col justify-between border-r border-slate-800`}
          >
            <div className="p-3 space-y-1">
              <p className="px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                Operations Intelligence
              </p>
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-semibold transition-colors ${
                      active ? 'bg-blue-600 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-3 border-t border-slate-800 space-y-2.5">
              <div className="bg-slate-800/70 rounded-lg p-3 text-[11px] space-y-1">
                <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
                  <Radio className="w-3.5 h-3.5" />
                  <span>Scenario: Cyclone Kaveri</span>
                </div>
                <p className="text-slate-400">
                  DB: <span className="font-mono-tech text-slate-200">{health?.dbProvider || 'connecting'}</span>
                </p>
                <p className="text-slate-400">
                  Engine: <span className="font-mono-tech text-slate-200">{health?.aiMode || 'hybrid'}</span>
                </p>
              </div>

              <button
                type="button"
                onClick={handleResetDemo}
                disabled={resetting}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 disabled:opacity-60"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
                {resetting ? 'Resetting Demo...' : 'Reset Demo Data'}
              </button>
            </div>
          </aside>

          {/* Main Dashboard Workspace */}
          <main className="flex-1 min-w-0 p-4 sm:p-6 space-y-5">
            {error && <ErrorBanner message={error} onRetry={() => loadAllData()} />}

            {activeNav === 'overview' && (
              <OverviewPage
                overview={overview}
                incidents={incidents}
                clusters={clusters}
                rootCauses={rootCauses}
                resources={resources}
                meta={meta}
                loading={loading}
                error={error}
                onNavigate={(nav) => setActiveNav(nav)}
                onInspectRootCause={handleInspectRootCause}
                onRunAnalysis={handleRunAnalysis}
                analyzing={analyzing}
              />
            )}

            {activeNav === 'map' && (
              <GeoIntelligencePage
                incidents={incidents}
                clusters={clusters}
                rootCauses={rootCauses}
                resources={resources}
                meta={meta}
                onInspectRootCause={handleInspectRootCause}
              />
            )}

            {activeNav === 'root-causes' && (
              <RootCausePage
                rootCauses={rootCauses}
                selectedRootCauseId={selectedRootCauseId}
                onSelectRootCause={setSelectedRootCauseId}
                meta={meta}
                onRunAnalysis={handleRunAnalysis}
                analyzing={analyzing}
                onVerifyRootCause={handleVerifyRootCause}
                onActionCreated={() => loadAllData()}
              />
            )}

            {activeNav === 'reports' && (
              <ReportsClustersPage
                incidents={incidents}
                clusters={clusters}
                meta={meta}
                filters={filters}
                onFilterChange={setFilters}
                onUpdateIncident={handleUpdateIncident}
              />
            )}

            {activeNav === 'actions' && (
              <ActionsBottlenecksPage
                actions={actions}
                overview={overview}
                rootCauses={rootCauses}
                meta={meta}
                onCreateAction={handleCreateAction}
                onUpdateAction={handleUpdateAction}
              />
            )}

            {activeNav === 'resources' && (
              <ResourcesPage
                resources={resources}
                onUpdateResource={handleUpdateResource}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
