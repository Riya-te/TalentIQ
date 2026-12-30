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
  Briefcase,
  Building2,
  CreditCard,
  IndianRupee,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  TrendingUp,
  UserPlus,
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

const PIE_COLORS = ['#3563F6', '#7C3AED', '#10B981', '#F59E0B', '#EF4444'];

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
  const conv = data?.conversion || {};
  const roles = plat.roleCounts || {};
  const trend = data?.monthlyTrend || [];
  const growthTrend = data?.growthTrend || [];
  const orgVerificationStats = (data?.orgVerificationStats || []).filter((s) => s.count > 0);

  const subDistribution = [
    { name: 'Active Candidate Subs', value: fin.activeCandidateSubscriptions || 0 },
    { name: 'Active Org Subs', value: fin.activeOrganizationSubscriptions || 0 },
  ].filter((item) => item.value > 0);

  const finCards = [
    {
      label: 'Verified Live Revenue',
      value: formatInr(fin.verifiedLiveRevenueInr),
      sub: 'Excludes TEST MODE transactions',
      icon: IndianRupee,
      tone: 'text-emerald-700 bg-emerald-50 border-emerald-200',
    },
    {
      label: 'TEST / Simulated Value',
      value: formatInr(fin.testModeTransactionValueInr),
      sub: 'Razorpay Test Mode only',
      icon: AlertTriangle,
      tone: 'text-amber-700 bg-amber-50 border-amber-200',
    },
    {
      label: 'Refunds (Live / Test)',
      value: formatInr(fin.verifiedLiveRefundsInr),
      sub: `Test refunds: ${formatInr(fin.testModeRefundsInr)}`,
      icon: RotateCcw,
      tone: 'text-slate-700 bg-slate-100 border-slate-200',
    },
    {
      label: 'Actual Expenses',
      value: formatInr(fin.actualExpensesInr),
      sub: `Estimated: ${formatInr(fin.estimatedOnlyExpensesInr)}`,
      icon: TrendingUp,
      tone: 'text-rose-600 bg-rose-50 border-rose-200',
    },
    {
      label: 'MRR (Live Recurring)',
      value: formatInr(fin.monthlyRecurringRevenueInr),
      sub: 'Live recurring billing disabled',
      icon: Activity,
      tone: 'text-indigo-700 bg-indigo-50 border-indigo-200',
    },
    {
      label: 'Active Subscriptions',
      value: `${(fin.activeCandidateSubscriptions || 0) + (fin.activeOrganizationSubscriptions || 0)}`,
      sub: `${fin.activeCandidateSubscriptions || 0} candidate · ${fin.activeOrganizationSubscriptions || 0} org`,
      icon: CreditCard,
      tone: 'text-[#3563F6] bg-[#EEF3FF] border-[#DDEAFF]',
    },
  ];

  const growthCards = [
    { label: 'Candidates', value: roles.candidate ?? 0, sub: `${plat.activeCandidates ?? 0} active eligible`, icon: Users },
    { label: 'Recruiters', value: roles.recruiter ?? 0, sub: `${roles.admin ?? 0} org admins`, icon: ShieldCheck },
    { label: 'Organizations', value: plat.totalOrganizations ?? 0, sub: `${plat.activeOrganizations ?? 0} active · ${plat.verifiedOrganizations ?? 0} verified`, icon: Building2 },
    { label: 'Jobs Published', value: plat.jobsPublished ?? 0, sub: `${plat.jobsTotal ?? 0} total · ${plat.applicationsTotal ?? 0} apps`, icon: Briefcase },
    { label: 'Monthly Active Users', value: plat.monthlyActiveUsers ?? 0, sub: 'Signed in last 30 days', icon: Activity },
    { label: 'New Registrations', value: plat.newRegistrations30d ?? 0, sub: 'Created in last 30 days', icon: UserPlus },
  ];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Owner Control Center"
        title="TalentIQ Super Admin Overview"
        description="Live MongoDB-backed financial, growth, and conversion analytics with strict separation between verified live revenue and Razorpay Test Mode transactions."
        actions={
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

      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-5 text-amber-900">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          <strong>Test Mode Accounting Notice:</strong> {data?.environmentNotice} Estimated operating
          result (live revenue minus live refunds minus recorded expenses):{' '}
          <strong>{formatInr(fin.estimatedOperatingResultInr)}</strong>.
        </span>
      </div>

      {/* Financial KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {finCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardBody className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{item.label}</p>
                  <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${item.tone}`}>
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                </div>
                <p className="mt-2 truncate text-xl font-bold text-[#0B1020] tabular-nums">{item.value}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{item.sub}</p>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Platform Growth KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {growthCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label}>
              <CardBody className="p-4">
                <div className="flex items-center justify-between text-slate-500">
                  <p className="text-[11px] font-semibold uppercase tracking-wider">{item.label}</p>
                  <Icon className="h-4 w-4 text-[#14234A]" />
                </div>
                <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">{item.value}</p>
                <p className="mt-0.5 text-[11px] text-slate-500">{item.sub}</p>
              </CardBody>
            </Card>
          );
        })}
      </div>

      {/* Accurate Conversion Analytics */}
      <Card>
        <CardHeader
          title="Subscription Conversion Analytics"
          description="Candidate conversion rate = Premium candidates ÷ Eligible (active) registered candidates × 100. Unrelated application counts are excluded."
        />
        <CardBody>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Free Candidates</p>
              <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">{conv.freeCandidates ?? 0}</p>
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-700">Premium Candidates</p>
              <p className="mt-1 text-xl font-bold text-blue-950 tabular-nums">{conv.premiumCandidates ?? 0}</p>
            </div>
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700">Conversion Rate</p>
              <p className="mt-1 text-xl font-bold text-indigo-950 tabular-nums">{conv.candidateConversionRate ?? 0}%</p>
              <p className="text-[11px] text-indigo-700">
                {conv.premiumCandidates ?? 0} / {conv.eligibleCandidates ?? 0} eligible
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700">Renewals</p>
              <p className="mt-1 text-xl font-bold text-emerald-950 tabular-nums">{conv.candidateRenewals ?? 0}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Cancellations / Refunds</p>
              <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">{conv.subscriptionCancellations ?? 0}</p>
              <p className="text-[11px] text-slate-500">Org billing: not enforced</p>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Charts Row 1 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Live Revenue vs. Expenses vs. Test Value"
            description="Monthly trend from recorded MongoDB payments and expenses (INR)."
          />
          <CardBody className="h-72">
            {trend.length === 0 ? (
              <EmptyState title="No monthly financial records yet" description="Charts populate as payments or expenses are recorded." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(v) => formatInr(v)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="liveRevenueInr" name="Verified Live Revenue" stroke="#10B981" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="expensesInr" name="Recorded Expenses" stroke="#EF4444" strokeWidth={2} />
                  <Line type="monotone" dataKey="testValueInr" name="TEST Mode Value" stroke="#F59E0B" strokeWidth={2} strokeDasharray="5 5" />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="User Growth Over Time"
            description="Monthly new registrations across all platform roles."
          />
          <CardBody className="h-72">
            {growthTrend.length === 0 ? (
              <EmptyState title="No registration trend yet" description="New sign-ups populate this chart automatically." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={growthTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="users" name="New Users" stroke="#3563F6" fill="#3563F6" fillOpacity={0.18} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Candidate vs. Recruiter Growth"
            description="Monthly sign-up comparison (recruiters include org admins)."
          />
          <CardBody className="h-64">
            {growthTrend.length === 0 ? (
              <EmptyState title="No role growth records yet" description="Sign-up counts appear by month." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={growthTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="candidates" name="Candidates" fill="#3563F6" radius={[5, 5, 0, 0]} />
                  <Bar dataKey="recruiters" name="Recruiters / Admins" fill="#7C3AED" radius={[5, 5, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Monthly Jobs & Applications"
            description="Published job postings and candidate applications over time."
          />
          <CardBody className="h-64">
            {growthTrend.length === 0 ? (
              <EmptyState title="No job or application trends yet" description="Activity populates automatically." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={growthTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Line type="monotone" dataKey="jobs" name="Jobs Created" stroke="#3563F6" strokeWidth={2} />
                  <Line type="monotone" dataKey="applications" name="Applications" stroke="#10B981" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Charts Row 3 */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Active Subscription Distribution"
            description="Current active candidate vs. organization subscriptions."
          />
          <CardBody className="h-64">
            {subDistribution.length === 0 ? (
              <EmptyState title="No active subscriptions" description="Verified active subscriptions will appear here." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={subDistribution} dataKey="value" nameKey="name" innerRadius={50} outerRadius={84} paddingAngle={3}>
                    {subDistribution.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Organization Verification Status"
            description="Distribution of verified, pending, unverified, and rejected organizations."
          />
          <CardBody className="h-64">
            {orgVerificationStats.length === 0 ? (
              <EmptyState title="No organizations registered" description="Organization verification statistics appear here." />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={orgVerificationStats}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" name="Organizations" fill="#10B981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
