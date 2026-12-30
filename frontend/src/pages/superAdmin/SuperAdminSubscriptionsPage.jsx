import { useCallback, useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate } from '../../utils/formatters';

export function SuperAdminSubscriptionsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setData(await superAdminService.getSubscriptions());
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load subscriptions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  if (loading) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  const candidatePlans = data?.candidatePlans || [];
  const orgPlans = data?.organizationPlans || [];
  const subscriptions = data?.subscriptions || [];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Monetization & Plans"
        title="Subscription Management"
        description="Candidate plans, future organization billing tiers (non-blocking foundation), and derived subscription records."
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
            description="Existing recruiters keep full access — enforcement is intentionally disabled."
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

      <Card>
        <CardHeader title="Subscription History" description="Derived directly from verified and pending payment records." />
        <CardBody className="p-0">
          {subscriptions.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No subscriptions yet" description="Verified payments will appear here." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Owner</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Scope</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Env</th>
                    <th className="px-4 py-3">Expires</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {subscriptions.map((s) => (
                    <tr key={s._id}>
                      <td className="px-4 py-3">{s.owner?.email || s.owner?.name || '—'}</td>
                      <td className="px-4 py-3 font-medium">{s.planId}</td>
                      <td className="px-4 py-3 capitalize">{s.billingScope}</td>
                      <td className="px-4 py-3 tabular-nums">₹{s.amountInr.toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={s.status === 'active' ? 'green' : s.status === 'expired' ? 'red' : 'amber'}>
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={s.isTestMode ? 'amber' : 'green'}>{s.isTestMode ? 'TEST' : 'LIVE'}</Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums">{s.expiresAt ? formatDate(s.expiresAt) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
