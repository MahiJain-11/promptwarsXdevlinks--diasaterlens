import React from 'react';
import {
  FileText,
  AlertOctagon,
  GitMerge,
  Sparkles,
  Repeat,
  PackageX,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import {
  KpiCard,
  ConfidenceBadge,
  VerificationBadge,
  LoadingState,
  ErrorBanner,
} from '../../components/common/Badges.jsx';
import IncidentMap from '../../components/map/IncidentMap.jsx';
import { DailyTrendChart, CategoryBarChart, DepartmentWorkloadChart } from '../../components/charts/DashboardCharts.jsx';

export default function OverviewPage({
  overview,
  incidents,
  clusters,
  rootCauses,
  resources,
  meta,
  loading,
  error,
  onNavigate,
  onInspectRootCause,
  onRunAnalysis,
  analyzing,
}) {
  if (loading && !overview) return <LoadingState label="Loading Command Overview..." />;
  if (error && !overview) return <ErrorBanner message={error} />;
  if (!overview) return null;

  const { kpis, categoryStats, departmentStats, dailyTrends } = overview;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Command Overview</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Real-time operational intelligence across incoming grievances, clusters, and systemic bottlenecks
          </p>
        </div>
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={analyzing}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-60 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
          {analyzing ? 'Scanning Cross-Report Patterns...' : 'Run Root-Cause Intelligence Scan'}
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3.5">
        <KpiCard
          title="Total Reports"
          value={kpis.totalIncidents}
          subtitle={`${kpis.activeIncidents} active • ${kpis.resolvedIncidents} resolved`}
          icon={FileText}
          tone="blue"
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          title="High / Critical"
          value={kpis.highPriorityCount}
          subtitle="Active urgent queue"
          icon={AlertOctagon}
          tone="red"
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          title="Incident Clusters"
          value={kpis.activeClusters}
          subtitle="Multi-signal grouped"
          icon={GitMerge}
          tone="indigo"
          onClick={() => onNavigate('reports')}
        />
        <KpiCard
          title="Root Causes"
          value={kpis.rootCausesCount}
          subtitle="Cross-report findings"
          icon={Sparkles}
          tone="indigo"
          onClick={() => onNavigate('root-causes')}
        />
        <KpiCard
          title="Recurring Issues"
          value={kpis.recurringIssuesCount}
          subtitle="High repeat-risk zones"
          icon={Repeat}
          tone="amber"
          onClick={() => onNavigate('actions')}
        />
        <KpiCard
          title="Resource Gaps"
          value={kpis.shortageZonesCount}
          subtitle={`${kpis.unverifiedReportsCount} awaiting human check`}
          icon={PackageX}
          tone="amber"
          onClick={() => onNavigate('resources')}
        />
      </div>

      {/* Map Preview + Top Root-Cause Alerts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Live Geographic & Bottleneck Map</h2>
              <p className="text-xs text-slate-500">Incidents, similarity clusters, and suspected infrastructure bottlenecks</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
            >
              Full Map <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <IncidentMap
            incidents={incidents}
            clusters={clusters}
            rootCauses={rootCauses}
            resources={resources}
            locations={meta.locations}
            heightClass="h-[340px]"
            onInspectItem={(item) => {
              if (item.type === 'root_cause') onInspectRootCause(item.data.id);
            }}
          />
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Root-Cause Intelligence Alerts</h2>
              <p className="text-xs text-slate-500">Hypotheses grounded in cross-report evidence</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('root-causes')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Explorer →
            </button>
          </div>

          <div className="space-y-2.5 flex-1">
            {rootCauses.slice(0, 4).map((rc) => (
              <div
                key={rc.id}
                className="border border-slate-200 rounded-lg p-3 hover:border-blue-300 transition-colors bg-slate-50/60"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
                  <ConfidenceBadge level={rc.confidence_level} score={rc.confidence_score} />
                  <VerificationBadge status={rc.verification_status} />
                </div>
                <h3 className="text-xs font-bold text-slate-900">{rc.title}</h3>
                <p className="text-[11px] text-slate-600 mt-1 line-clamp-2">{rc.observed_facts?.[0]}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500 font-mono-tech">
                    {rc.linked_report_ids?.length || 0} reports • {rc.cross_categories?.length || 0} categories
                  </span>
                  <button
                    type="button"
                    onClick={() => onInspectRootCause(rc.id)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700 inline-flex items-center gap-1"
                  >
                    Inspect Evidence <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-bold text-slate-900">Incident Trends Over Time</h2>
          <p className="text-xs text-slate-500 mb-3">Total incoming vs. resolved complaints</p>
          <DailyTrendChart data={dailyTrends} />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-bold text-slate-900">Incidents by Category</h2>
          <p className="text-xs text-slate-500 mb-3">Distribution across emergency types</p>
          <CategoryBarChart data={categoryStats} />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <h2 className="text-sm font-bold text-slate-900">Department Workload</h2>
          <p className="text-xs text-slate-500 mb-3">Active vs. resolved assigned incidents</p>
          <DepartmentWorkloadChart data={departmentStats} />
        </div>
      </div>
    </div>
  );
}
