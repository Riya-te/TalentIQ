import { useCallback, useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

const EXPENSE_CATEGORIES = [
  { value: 'hosting', label: 'Hosting (Vercel)' },
  { value: 'database', label: 'Database (MongoDB Atlas)' },
  { value: 'ai_api', label: 'AI API (Gemini)' },
  { value: 'ml_service', label: 'ML Service' },
  { value: 'storage', label: 'Storage (Vercel Blob)' },
  { value: 'payment_fees', label: 'Payment Gateway Fees' },
  { value: 'domain', label: 'Domain' },
  { value: 'other', label: 'Other Operating Expense' },
];

const SERVICE_OPTIONS = [
  { value: '', label: 'All services' },
  { value: 'gemini_api', label: 'Gemini API' },
  { value: 'ml_service', label: 'ML Service' },
  { value: 'storage', label: 'Storage' },
  { value: 'database', label: 'Database (App-level)' },
  { value: 'youtube_api', label: 'YouTube API' },
];

const SERVICE_LABELS = {
  gemini_api: 'Gemini API',
  ml_service: 'ML Service',
  storage: 'Storage',
  database: 'Database',
  youtube_api: 'YouTube API',
};

const SERVICE_COLORS = {
  gemini_api: '#3563F6',
  ml_service: '#7C3AED',
  storage: '#10B981',
  database: '#F59E0B',
  youtube_api: '#EF4444',
};

const DEFAULT_FILTERS = {
  startDate: '',
  endDate: '',
  service: '',
  feature: '',
  status: '',
  granularity: 'day',
};

function currentMonthStr() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatInr(val) {
  return `₹${Number(val || 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatBytes(bytes) {
  const n = Number(bytes || 0);
  if (n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function statusBadgeTone(status) {
  if (status === 'error') return 'red';
  if (status === 'fallback') return 'amber';
  return 'green';
}

function integrationTone(status) {
  if (status === 'test_mode') return 'amber';
  if (status === 'usage_only') return 'blue';
  return 'neutral';
}

function integrationLabel(status) {
  if (status === 'test_mode') return 'TEST MODE';
  if (status === 'usage_only') return 'Usage Tracked Only';
  return 'Not Connected';
}

export function SuperAdminCostsPage() {
  const toast = useToast();
  const [expenses, setExpenses] = useState([]);
  const [overview, setOverview] = useState(null);
  const [usage, setUsage] = useState(null);
  const [eventsData, setEventsData] = useState({ items: [], meta: { page: 1, total: 0, totalPages: 1 } });
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [eventsPage, setEventsPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    category: 'hosting',
    amountInr: '',
    periodMonth: currentMonthStr(),
    isEstimated: true,
    pricingSource: '',
    pricingEffectiveDate: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const buildFilterParams = useCallback(() => {
    const params = { granularity: filters.granularity };
    if (filters.startDate) params.startDate = filters.startDate;
    if (filters.endDate) params.endDate = filters.endDate;
    if (filters.service) params.service = filters.service;
    if (filters.feature) params.feature = filters.feature;
    if (filters.status) params.status = filters.status;
    return params;
  }, [filters]);

  const loadAll = useCallback(
    async ({ silent = false } = {}) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setError('');

      try {
        const filterParams = buildFilterParams();
        const eventParams = { ...filterParams, page: eventsPage, limit: 15 };
        delete eventParams.granularity;

        const [expRes, usageRes, evRes, overviewRes] = await Promise.all([
          superAdminService.listExpenses({ limit: 100 }),
          superAdminService.getUsage(filterParams),
          superAdminService.listUsageEvents(eventParams),
          superAdminService.getOverview(),
        ]);

        setExpenses(expRes.items);
        setUsage(usageRes);
        setEventsData(evRes);
        setOverview(overviewRes);
      } catch (err) {
        setError(extractErrorMessage(err, 'Unable to load cost & usage data.'));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [buildFilterParams, eventsPage]
  );

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const handleFilterChange = (field, value) => {
    setEventsPage(1);
    setFilters((prev) => ({ ...prev, [field]: value }));
  };

  const handleResetFilters = () => {
    setEventsPage(1);
    setFilters(DEFAULT_FILTERS);
  };

  const handleCreateExpense = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await superAdminService.createExpense({
        title: form.title.trim(),
        category: form.category,
        amountInr: Number(form.amountInr),
        periodMonth: form.periodMonth,
        isEstimated: form.isEstimated,
        entrySource: 'manual',
        ...(form.pricingSource.trim() ? { pricingSource: form.pricingSource.trim() } : {}),
        ...(form.pricingEffectiveDate ? { pricingEffectiveDate: form.pricingEffectiveDate } : {}),
        notes: form.notes.trim(),
      });
      toast.success('Expense recorded.');
      setForm({
        title: '',
        category: 'hosting',
        amountInr: '',
        periodMonth: currentMonthStr(),
        isEstimated: true,
        pricingSource: '',
        pricingEffectiveDate: '',
        notes: '',
      });
      loadAll({ silent: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save expense.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await superAdminService.deleteExpense(id);
      toast.success('Expense removed.');
      loadAll({ silent: true });
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete expense.'));
    }
  };

  if (loading) return <ListSkeleton rows={6} />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  const summary = usage?.summary || {};
  const trends = usage?.trends || [];
  const serviceRows = usage?.services || [];
  const financial = overview?.financial || {};
  const storageSnapshot = usage?.storageSnapshot || { activeFiles: 0, totalBytes: 0, byProvider: [] };
  const dbSnapshot = usage?.databaseSnapshot || { trackedCollections: {} };

  const mlServiceRow = serviceRows.find((s) => s.service === 'ml_service');
  const mlChartData =
    (summary.mlRequests || 0) > 0
      ? [
          { name: 'Resume Parsing', count: summary.resumeParseRequests || 0 },
          { name: 'Job Matching', count: summary.mlMatchRequests || 0 },
          { name: 'Errors', count: mlServiceRow?.errors || 0 },
          { name: 'Fallbacks', count: mlServiceRow?.fallbacks || 0 },
        ]
      : [];

  const pieData = serviceRows
    .filter((s) => s.requests > 0)
    .map((s) => ({
      name: SERVICE_LABELS[s.service] || s.service,
      value: s.requests,
      color: SERVICE_COLORS[s.service] || '#64748B',
    }));

  const hasTokenTrend = trends.some((t) => (t.geminiTokens || 0) > 0);
  const actualExpensePaise = expenses
    .filter((e) => e.entrySource !== 'imported' && e.isEstimated === false)
    .reduce((sum, e) => sum + (Number(e.amountPaise) || 0), 0);
  const estimatedExpensePaise = expenses
    .filter((e) => e.entrySource !== 'imported' && e.isEstimated !== false)
    .reduce((sum, e) => sum + (Number(e.amountPaise) || 0), 0);
  const importedExpensePaise = expenses
    .filter((e) => e.entrySource === 'imported')
    .reduce((sum, e) => sum + (Number(e.amountPaise) || 0), 0);
  const totalPages = Math.max(1, Number(eventsData?.meta?.totalPages || Math.ceil((eventsData?.meta?.total || 0) / 15) || 1));

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Unit Economics & Telemetry"
        title="AI & Infrastructure Costs"
        description="Automatic non-blocking usage tracking for Gemini API, FastAPI ML, storage, and selected database queries—paired with honest expense and TEST MODE financial separation."
        actions={
          <Button variant="secondary" size="sm" onClick={() => loadAll({ silent: true })} isLoading={refreshing}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      />

      {/* Financial overview */}
      <Card>
        <CardHeader
          title="Financial Overview (Verified Live vs. TEST MODE)"
          description="Razorpay TEST MODE transactions are strictly excluded from verified live revenue and operating result."
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Verified Live Revenue</p>
              <p className="mt-1 text-lg font-bold text-emerald-950 tabular-nums">{formatInr(financial.verifiedLiveRevenueInr)}</p>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">TEST / SIMULATED</p>
              <p className="mt-1 text-lg font-bold text-amber-950 tabular-nums">{formatInr(financial.testModeTransactionValueInr)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Actual Expenses</p>
              <p className="mt-1 text-lg font-bold text-[#0B1020] tabular-nums">{formatInr(actualExpensePaise / 100)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Estimated Expenses</p>
              <p className="mt-1 text-lg font-bold text-[#0B1020] tabular-nums">{formatInr(estimatedExpensePaise / 100)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Gateway Fees</p>
              <p className="mt-1 text-lg font-bold text-[#0B1020] tabular-nums">
                {financial.gatewayFeesInr == null ? 'Not available' : formatInr(financial.gatewayFeesInr)}
              </p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">Est. Operating Result</p>
              <p className="mt-1 text-lg font-bold text-indigo-950 tabular-nums">{formatInr(financial.estimatedOperatingResultInr)}</p>
            </div>
          </div>
          {importedExpensePaise > 0 && (
            <p className="mt-3 text-xs text-slate-500">
              Imported billing amounts included in operating result: {formatInr(importedExpensePaise / 100)}
            </p>
          )}
        </CardBody>
      </Card>

      {/* Filters */}
      <Card>
        <CardHeader
          title="Usage Filters"
          description={usage?.note || 'Metrics reflect actual logged UsageEvent records only.'}
          actions={
            <Button variant="ghost" size="sm" onClick={handleResetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          }
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              label="From Date"
              type="date"
              value={filters.startDate}
              onChange={(e) => handleFilterChange('startDate', e.target.value)}
            />
            <Input
              label="To Date"
              type="date"
              value={filters.endDate}
              onChange={(e) => handleFilterChange('endDate', e.target.value)}
            />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Service</label>
              <select
                value={filters.service}
                onChange={(e) => handleFilterChange('service', e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                {SERVICE_OPTIONS.map((opt) => (
                  <option key={opt.value || 'all'} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Feature</label>
              <select
                value={filters.feature}
                onChange={(e) => handleFilterChange('feature', e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">All features</option>
                {(usage?.availableFeatures || []).map((feat) => (
                  <option key={feat} value={feat}>{feat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Status</label>
              <select
                value={filters.status}
                onChange={(e) => handleFilterChange('status', e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="">All statuses</option>
                <option value="success">Success</option>
                <option value="error">Error</option>
                <option value="fallback">Fallback</option>
              </select>
            </div>
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">Granularity</label>
              <select
                value={filters.granularity}
                onChange={(e) => handleFilterChange('granularity', e.target.value)}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="day">By Day</option>
                <option value="month">By Month</option>
              </select>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Usage KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Gemini Requests</span>
              <Sparkles className="h-4 w-4 text-[#3563F6]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{summary.geminiRequests || 0}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">Automatic API tracking</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Tokens Consumed</span>
              <Activity className="h-4 w-4 text-indigo-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">
              {summary.hasTokenMetadata ? (summary.geminiTotalTokens || 0).toLocaleString('en-IN') : '0'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {summary.hasTokenMetadata
                ? `${(summary.geminiInputTokens || 0).toLocaleString('en-IN')} in · ${(summary.geminiOutputTokens || 0).toLocaleString('en-IN')} out`
                : 'No token metadata yet'}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">ML Requests</span>
              <Cpu className="h-4 w-4 text-violet-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{summary.mlRequests || 0}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{summary.mlMatchRequests || 0} matches</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Resume Parsing</span>
              <FileText className="h-4 w-4 text-sky-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{summary.resumeParseRequests || 0}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">ML parse operations</p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Storage Activity</span>
              <HardDrive className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{summary.storageOperations || 0}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {storageSnapshot.activeFiles} files · {formatBytes(storageSnapshot.totalBytes)}
            </p>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="p-4">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-[11px] font-semibold uppercase tracking-wider">Failed Requests</span>
              <AlertTriangle className="h-4 w-4 text-rose-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{summary.failedRequests || 0}</p>
            <p className="mt-0.5 text-[11px] text-slate-500">{summary.fallbackRequests || 0} fallbacks</p>
          </CardBody>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Gemini Token Consumption Over Time"
            description={`Grouped by ${filters.granularity}. Displays actual usageMetadata tokens only.`}
          />
          <CardBody>
            {!hasTokenTrend ? (
              <EmptyState
                title="No Gemini token metadata recorded"
                description="Token counts populate automatically when Gemini returns usageMetadata."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="geminiTokens"
                      name="Total Tokens"
                      stroke="#3563F6"
                      fill="#3563F6"
                      fillOpacity={0.18}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="API Request Trends"
            description={`Logged requests per ${filters.granularity} across integrated services.`}
          />
          <CardBody>
            {trends.length === 0 ? (
              <EmptyState
                title="No request trends yet"
                description="Requests appear here automatically as candidates, recruiters, and admins use TalentIQ."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="period" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="geminiRequests" name="Gemini" stroke="#3563F6" strokeWidth={2} />
                    <Line type="monotone" dataKey="mlRequests" name="ML Service" stroke="#7C3AED" strokeWidth={2} />
                    <Line type="monotone" dataKey="storageOps" name="Storage" stroke="#10B981" strokeWidth={2} />
                    <Line type="monotone" dataKey="databaseOps" name="Database" stroke="#F59E0B" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="ML Service Usage"
            description="FastAPI resume parsing, candidate-job matching, errors, and fallback events."
          />
          <CardBody>
            {mlChartData.length === 0 ? (
              <EmptyState
                title="No ML service events recorded"
                description="Resume parsing and candidate-job matching calls populate this chart automatically."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={mlChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" name="Events" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Service Usage Distribution"
            description="Share of logged UsageEvent units by service."
          />
          <CardBody>
            {pieData.length === 0 ? (
              <EmptyState
                title="No service distribution data"
                description="Distribution renders once UsageEvent records are available for the selected filters."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={pieData} dataKey="value" nameKey="name" innerRadius={52} outerRadius={86} paddingAngle={2}>
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Per-service breakdown + App-level Storage/DB snapshots */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="Service Usage Breakdown"
            description="Aggregated counts, average duration, tokens, and bytes (no assumed pricing applied)."
          />
          <CardBody className="p-0">
            {serviceRows.length === 0 ? (
              <div className="p-6">
                <EmptyState title="No usage events match current filters" description="Try clearing filters or wait for service activity." />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Requests</th>
                      <th className="px-4 py-3">Errors</th>
                      <th className="px-4 py-3">Fallbacks</th>
                      <th className="px-4 py-3">Tokens</th>
                      <th className="px-4 py-3">Avg ms</th>
                      <th className="px-4 py-3">Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {serviceRows.map((s) => (
                      <tr key={s.service}>
                        <td className="px-4 py-3 font-semibold text-[#0B1020]">{SERVICE_LABELS[s.service] || s.service}</td>
                        <td className="px-4 py-3 tabular-nums">{s.requests}</td>
                        <td className="px-4 py-3 tabular-nums text-rose-600">{s.errors}</td>
                        <td className="px-4 py-3 tabular-nums text-amber-600">{s.fallbacks}</td>
                        <td className="px-4 py-3 tabular-nums">{s.totalTokens > 0 ? s.totalTokens.toLocaleString('en-IN') : '—'}</td>
                        <td className="px-4 py-3 tabular-nums">{s.avgDurationMs != null ? `${s.avgDurationMs} ms` : '—'}</td>
                        <td className="px-4 py-3 tabular-nums">{s.estimatedCostInr != null ? formatInr(s.estimatedCostInr) : 'Not priced'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Storage Snapshot (Non-Billing)"
              description="Live Resume metadata—not Vercel Blob billing."
            />
            <CardBody className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Active files</span>
                <span className="font-semibold text-[#0B1020] tabular-nums">{storageSnapshot.activeFiles}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Total stored size</span>
                <span className="font-semibold text-[#0B1020] tabular-nums">{formatBytes(storageSnapshot.totalBytes)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Uploads / Downloads / Deletes</span>
                <span className="font-semibold text-[#0B1020] tabular-nums">
                  {summary.storageUploads || 0} / {summary.storageDownloads || 0} / {summary.storageDeletes || 0}
                </span>
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Database Snapshot (App-Level)"
              description="Collection counts only—not MongoDB Atlas billing."
            />
            <CardBody className="grid grid-cols-2 gap-2 text-xs">
              {Object.entries(dbSnapshot.trackedCollections || {}).map(([key, count]) => (
                <div key={key} className="rounded-lg border border-slate-100 bg-slate-50 p-2">
                  <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500">
                    <Database className="h-3 w-3" />
                    {key}
                  </div>
                  <p className="mt-0.5 text-sm font-bold text-[#0B1020] tabular-nums">{count}</p>
                </div>
              ))}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Billing API status */}
      <Card>
        <CardHeader
          title="Provider Billing API Integration Status"
          description="Automatic billing import requires authorized provider credentials. Manual expense entry remains active below."
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(usage?.billingIntegrationStatus || []).map((item) => (
              <div key={item.provider} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#0B1020]">{item.provider}</span>
                  <Badge tone={integrationTone(item.status)}>{integrationLabel(item.status)}</Badge>
                </div>
                <p className="mt-1.5 text-[11px] leading-relaxed text-slate-600">{item.detail}</p>
              </div>
            ))}
          </div>
        </CardBody>
      </Card>

      {/* Manual expense entry */}
      <Card>
        <CardHeader
          title="Record Infrastructure Expense"
          description={`Total recorded: ${formatInr((actualExpensePaise + estimatedExpensePaise + importedExpensePaise) / 100)} (${formatInr(actualExpensePaise / 100)} actual · ${formatInr(estimatedExpensePaise / 100)} estimated)`}
        />
        <CardBody>
          <form onSubmit={handleCreateExpense} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Input
                label="Title"
                required
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="Vercel / Atlas / Gemini"
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </div>
              <Input
                label="Amount (INR)"
                type="number"
                step="0.01"
                min="0"
                required
                value={form.amountInr}
                onChange={(e) => setForm((p) => ({ ...p, amountInr: e.target.value }))}
                placeholder="0.00"
              />
              <Input
                label="Month (YYYY-MM)"
                required
                value={form.periodMonth}
                onChange={(e) => setForm((p) => ({ ...p, periodMonth: e.target.value }))}
                placeholder="2026-12"
              />
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">Expense Type</label>
                <select
                  value={form.isEstimated ? 'estimated' : 'actual'}
                  onChange={(e) => setForm((p) => ({ ...p, isEstimated: e.target.value === 'estimated' }))}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="estimated">Estimated</option>
                  <option value="actual">Actual (Invoice / Paid)</option>
                </select>
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input
                label="Pricing Source (optional)"
                value={form.pricingSource}
                onChange={(e) => setForm((p) => ({ ...p, pricingSource: e.target.value }))}
                placeholder="Invoice # or pricing page"
              />
              <Input
                label="Effective Date (optional)"
                type="date"
                value={form.pricingEffectiveDate}
                onChange={(e) => setForm((p) => ({ ...p, pricingEffectiveDate: e.target.value }))}
              />
              <Input
                label="Notes (optional)"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Additional context"
              />
              <div className="flex items-end">
                <Button type="submit" isLoading={saving} className="w-full">
                  Add Expense
                </Button>
              </div>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Expenses table */}
      <Card>
        <CardHeader title="Recorded Expenses" description="Distinguishes manual actual, manual estimated, and imported billing records." />
        <CardBody className="p-0">
          {expenses.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No expenses recorded" description="Use the form above to record Vercel, MongoDB Atlas, AI, domain, or storage expenses." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Source</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
                    <tr key={exp._id}>
                      <td className="px-4 py-3 font-mono">{exp.periodMonth}</td>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">
                        {exp.title}
                        {exp.pricingSource && (
                          <p className="text-[11px] font-normal text-slate-500">
                            {exp.pricingSource}{exp.pricingEffectiveDate ? ` (${exp.pricingEffectiveDate})` : ''}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 capitalize">{exp.category.replace('_', ' ')}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">{formatInr(exp.amountPaise / 100)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={exp.isEstimated ? 'amber' : 'green'}>
                          {exp.isEstimated ? 'Estimated' : 'Actual'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={exp.entrySource === 'imported' ? 'blue' : 'neutral'}>
                          {exp.entrySource === 'imported' ? 'Imported' : 'Manual'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Button size="sm" variant="dangerOutline" onClick={() => handleDelete(exp._id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Paginated raw usage events */}
      <Card>
        <CardHeader
          title="Recent Usage Events"
          description={`Sanitized operational telemetry (no secrets, prompts, resume contents, or PII). Showing ${eventsData.items.length} of ${eventsData.meta?.total || 0} events.`}
        />
        <CardBody className="p-0">
          {eventsData.items.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No usage events logged yet" description="Gemini, ML, storage, and selected database operations populate this log automatically." />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Time</th>
                      <th className="px-4 py-3">Service</th>
                      <th className="px-4 py-3">Model / Provider</th>
                      <th className="px-4 py-3">Feature</th>
                      <th className="px-4 py-3">Operation</th>
                      <th className="px-4 py-3">Tokens</th>
                      <th className="px-4 py-3">Duration</th>
                      <th className="px-4 py-3">Bytes</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {eventsData.items.map((ev) => (
                      <tr key={ev._id}>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                          {ev.createdAt ? new Date(ev.createdAt).toLocaleString('en-IN') : ev.eventDate}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#0B1020]">{SERVICE_LABELS[ev.service] || ev.service}</td>
                        <td className="px-4 py-2.5 text-slate-600">{ev.model || ev.provider || '—'}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{ev.feature || 'general'}</td>
                        <td className="px-4 py-2.5">{ev.operation}</td>
                        <td className="px-4 py-2.5 tabular-nums">
                          {ev.totalTokens != null ? `${ev.totalTokens.toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="px-4 py-2.5 tabular-nums">{ev.durationMs != null ? `${ev.durationMs} ms` : '—'}</td>
                        <td className="px-4 py-2.5 tabular-nums">{ev.bytes != null ? formatBytes(ev.bytes) : '—'}</td>
                        <td className="px-4 py-2.5">
                          <Badge tone={statusBadgeTone(ev.status)}>{ev.status}</Badge>
                          {ev.errorCode && <span className="ml-1.5 font-mono text-[10px] text-slate-500">{ev.errorCode}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                  <span>Page {eventsPage} of {totalPages}</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={eventsPage <= 1} onClick={() => setEventsPage((p) => Math.max(1, p - 1))}>
                      Previous
                    </Button>
                    <Button size="sm" variant="secondary" disabled={eventsPage >= totalPages} onClick={() => setEventsPage((p) => Math.min(totalPages, p + 1))}>
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
