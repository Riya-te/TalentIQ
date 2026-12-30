import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate } from '../../utils/formatters';

export function SuperAdminSubscriptionsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { page, limit: 20 };
      if (statusFilter) params.status = statusFilter;
      if (scopeFilter) params.billingScope = scopeFilter;
      if (search.trim()) params.search = search.trim();
      setData(await superAdminService.getSubscriptions(params));
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load subscriptions.'));
    } finally {
      setLoading(false);
    }
  }, [page, statusFilter, scopeFilter, search]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) load();
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [load]);

  if (loading && !data) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const candidatePlans = data?.candidatePlans || [];
  const orgPlans = data?.organizationPlans || [];
  const subscriptions = data?.subscriptions || [];
  const meta = data?.meta || { page: 1, total: subscriptions.length, totalPages: 1 };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Monetization & Plans"
        title="Subscription Management"
        description="Candidate plans (₹199 / 30 days in TEST MODE), future organization billing foundation (non-blocking), and filterable subscription records."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Candidate Plans" description="Live server pricing (Razorpay Test Mode checkout)." />
          <CardBody className="space-y-3">
            {candidatePlans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#0B1020]">{plan.name}</p>
                  <Badge tone={plan.isPurchasable ? 'blue' : 'neutral'}>
                    ₹{plan.priceInr}{plan.durationDays ? ` / ${plan.durationDays}d` : ''}
                  </Badge>
                </div>
                <ul className="mt-2.5 space-y-1 text-xs text-slate-600">
                  {(plan.features || []).map((f) => (
                    <li key={f} className="flex items-center gap-1.5">
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Organization Plans (Foundation)"
            description="Existing recruiters keep full access — billing enforcement is intentionally disabled."
          />
          <CardBody className="space-y-3">
            {orgPlans.map((plan) => (
              <div key={plan.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#0B1020]">{plan.name}</p>
                  <Badge tone="amber">Not enforced</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Active jobs: {plan.limits?.activeJobs ?? 'Custom'} · Recruiter seats:{' '}
                  {plan.limits?.recruiterSeats ?? 'Custom'} · Price:{' '}
                  {plan.priceInr === null ? 'To be configured' : `₹${plan.priceInr}`}
                </p>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search customer, plan, or payment reference..."
            value={search}
            onChange={(e) => { setPage(1); setSearch(e.target.value); }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="pending">Pending</option>
          <option value="cancelled">Cancelled / Refunded</option>
        </select>
        <select
          value={scopeFilter}
          onChange={(e) => { setPage(1); setScopeFilter(e.target.value); }}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700"
        >
          <option value="">Candidate & Organization</option>
          <option value="candidate">Candidate</option>
          <option value="organization">Organization</option>
        </select>
      </div>

      <Card>
        <CardHeader title="Subscription History" description="Derived from MongoDB payment records — no duplicate subscription documents created." />
        <CardBody className="p-0">
          {subscriptions.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No subscriptions matched" description="Verified and pending payments appear here." />
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Plan / Scope</th>
                      <th className="px-4 py-3">Payment Ref</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Renewals</th>
                      <th className="px-4 py-3">Start / Expiry</th>
                      <th className="px-4 py-3">Env</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {subscriptions.map((s) => (
                      <tr key={s._id}>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1020]">{s.owner?.fullName || s.owner?.name || '—'}</p>
                          <p className="text-[11px] text-slate-500">{s.owner?.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium">{s.planName || s.planId}</p>
                          <p className="text-[11px] capitalize text-slate-500">{s.billingScope}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">{s.paymentReference || '—'}</td>
                        <td className="px-4 py-3 tabular-nums">₹{s.amountInr.toFixed(2)}</td>
                        <td className="px-4 py-3">
                          <Badge tone={s.status === 'active' ? 'green' : s.status === 'expired' ? 'red' : s.status === 'cancelled' ? 'neutral' : 'amber'}>
                            {s.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 tabular-nums">{s.renewalCount ?? 0}</td>
                        <td className="px-4 py-3 tabular-nums text-[11px] text-slate-600">
                          <div>{formatDate(s.startedAt || s.createdAt)}</div>
                          <div>{s.expiresAt ? `→ ${formatDate(s.expiresAt)}` : '—'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={s.isTestMode ? 'amber' : 'green'}>{s.isTestMode ? 'TEST' : 'LIVE'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {meta.totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                  <span>Page {meta.page} of {meta.totalPages} ({meta.total} records)</span>
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                    <Button size="sm" variant="secondary" disabled={page >= meta.totalPages} onClick={() => setPage((p) => Math.min(meta.totalPages, p + 1))}>Next</Button>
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
