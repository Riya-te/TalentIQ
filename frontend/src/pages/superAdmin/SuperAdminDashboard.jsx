import { useCallback, useEffect, useState } from 'react';
import {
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
  AlertTriangle,
  Briefcase,
  Building2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
} from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

const formatInr = (val) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const PIE_COLORS = ['#3563F6', '#7C3AED', '#10B981', '#F59E0B'];

export function SuperAdminDashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.getOverview();
      setData(res);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load platform overview.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadOverview();
    });
    return () => {
      active = false;
    };
  }, [loadOverview]);

  if (loading) return <ListSkeleton rows={6} />;
  if (error) return <ErrorState message={error} onRetry={loadOverview} />;

  const fin = data?.financial || {};
  const plat = data?.platform || {};
  const trend = data?.monthlyTrend || [];
  const expenseByCategory = data?.expenseByCategory || [];

  const subDistribution = [
    { name: 'Active Candidate Subs', value: fin.activeCandidateSubscriptions || 0 },
    { name: 'Active Org Subs', value: fin.activeOrganizationSubscriptions || 0 },
  ].filter((item) => item.value > 0);

  const revenueComparison = [
    {
      segment: 'Candidate',
      VerifiedLive: fin.revenueSplit?.candidateLiveInr || 0,
      TestSimulated: fin.revenueSplit?.candidateTestInr || 0,
    },
    {
      segment: 'Organization',
      VerifiedLive: fin.revenueSplit?.organizationLiveInr || 0,
      TestSimulated: fin.revenueSplit?.organizationTestInr || 0,
    },
  ];

  const kpiCards = [
    {
      label: 'Verified Live Revenue',
      value: formatInr(fin.verifiedLiveRevenueInr),
      sub: 'Actual settled revenue (excludes test mode)',
      icon: IndianRupee,
      tone: 'text-emerald-600 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'TEST / Simulated Value',
      value: formatInr(fin.testModeTransactionValueInr),
      sub: 'Razorpay Test Mode only — not real income',
      icon: AlertTriangle,
      tone: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Estimated Expenses',
      value: formatInr(fin.estimatedExpensesInr),
      sub: `Est. operating result: ${formatInr(fin.estimatedOperatingResultInr)}`,
      icon: TrendingUp,
      tone: 'text-rose-600 bg-rose-50 border-rose-200',
    },
    {
      label: 'Active Subscriptions',
      value: `${(fin.activeCandidateSubscriptions || 0) + (fin.activeOrganizationSubscriptions || 0)}`,
      sub: `${fin.activeCandidateSubscriptions || 0} candidate · ${fin.activeOrganizationSubscriptions || 0} org`,
      icon: CreditCard,
      tone: 'text-[#3563F6] bg-[#EEF3FF] border-[#DDEAFF]',
    },
  ];

  const platformKpis = [
    { label: 'Total Users', value: plat.totalUsers ?? 0, sub: `${plat.activeCandidates ?? 0} active candidates`, icon: Users },
    { label: 'Organizations', value: plat.totalOrganizations ?? 0, sub: `${plat.verifiedOrganizations ?? 0} verified`, icon: Building2 },
    { label: 'Jobs Published', value: plat.jobsPublished ?? 0, sub: `${plat.jobsTotal ?? 0} total jobs`, icon: Briefcase },
    { label: 'Applications', value: plat.applicationsTotal ?? 0, sub: `${plat.freeToPremiumConversion ?? 0}% free-to-premium`, icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Owner Console"
        title="TalentIQ Super Admin Overview"
        description="Real-time MongoDB-backed platform analytics, financial visibility, and strict separation between verified live revenue and Razorpay Test Mode transactions."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadOverview}
            className="border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <Badge tone="amber">TEST / SIMULATED PAYMENTS ACTIVE</Badge>
          <span className="text-[#DDEAFF]">
            Payment success rate: <strong>{fin.paymentSuccessRate ?? 0}%</strong> ({fin.paymentSuccessCount ?? 0} verified · {fin.paymentFailureCount ?? 0} failed)
          </span>
        </div>
      </PageBanner>

      {/* Honest test-mode separation notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Test Mode Accounting Notice:</strong> {data?.environmentNotice} MRR is currently{' '}
          <strong>{formatInr(fin.monthlyRecurringRevenueInr)}</strong> because live recurring billing
          is not enabled.
        </span>
      </div>

      {/* Financial KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="overflow-hidden">
              <CardBody className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {item.label}
                  </p>
                  <p className="mt-2 truncate text-2xl font-bold tracking-tight text-[#0B1020] tabular-nums">
                    {item.value}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">{item.sub}</p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${item.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Platform KPI Row */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {platformKpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardBody className="flex items-center gap-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-[#14234A]">
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-xs font-medium text-slate-500">{item.label}</p>
                  <p className="text-xl font-bold text-[#0B1020] tabular-nums">{item.value}</p>
                  <p className="text-[11px] text-slate-500">{item.sub}</p>
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Live Revenue vs. Expenses vs. Test Value"
            description="Monthly trend from recorded MongoDB payments and admin-entered expenses (INR)."
          />
          <CardBody className="h-72">
            {trend.length === 0 ? (
              <EmptyState
                title="No monthly financial records yet"
                description="Charts populate automatically as payments or expenses are recorded."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatInr(v)} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Line type="monotone" dataKey="liveRevenueInr" name="Verified Live Revenue" stroke="#10B981" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="expensesInr" name="Recorded Expenses" stroke="#EF4444" strokeWidth={2} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="testValueInr" name="TEST Mode Value" stroke="#F59E0B" strokeWidth={2} strokeDasharray="5 5" dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Candidate vs. Organization Value"
            description="Clearly separates verified live revenue from simulated Test Mode payments."
          />
          <CardBody className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="segment" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(v) => formatInr(v)} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="VerifiedLive" name="Verified Live (INR)" fill="#10B981" radius={[6, 6, 0, 0]} />
                <Bar dataKey="TestSimulated" name="TEST / Simulated (INR)" fill="#F59E0B" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardBody>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Active Subscription Distribution"
            description="Current active candidate vs. organization subscriptions."
          />
          <CardBody className="h-64">
            {subDistribution.length === 0 ? (
              <EmptyState
                title="No active subscriptions"
                description="Verified active subscriptions will appear here."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={subDistribution}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={4}
                  >
                    {subDistribution.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Expense Breakdown by Category"
            description="Admin-recorded hosting, database, AI API, storage, and fee expenses."
          />
          <CardBody className="h-64">
            {expenseByCategory.length === 0 ? (
              <EmptyState
                title="No expenses recorded"
                description="Add infrastructure or API expenses from the AI & Infra Costs page."
              />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={expenseByCategory}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatInr(v)} />
                  <Bar dataKey="amountInr" name="Expense (INR)" fill="#3563F6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
