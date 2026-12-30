import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { paymentsService } from '../../services/payments.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { formatDate, formatDateTime } from '../../utils/formatters';

const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

function loadRazorpayScript() {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = RAZORPAY_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

const PAYMENT_STATUS_TONE = {
  verified: 'green',
  captured: 'green',
  created: 'amber',
  failed: 'red',
};

export function CandidatePremiumPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [paymentState, setPaymentState] = useState({ status: 'idle', message: '' });
  const [processing, setProcessing] = useState(false);
  const [couponCode, setCouponCode] = useState(() => (searchParams.get('coupon') || '').toUpperCase());

  const loadSubscription = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await paymentsService.getPlansAndSubscription();
      setData(result);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load subscription plans right now.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSubscription();
    });
    return () => {
      active = false;
    };
  }, [loadSubscription]);

  const handleUpgrade = async (planId = 'premium_monthly') => {
    if (processing) return;
    setProcessing(true);
    setPaymentState({ status: 'pending', message: 'Initializing secure Razorpay Test Mode checkout...' });

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setPaymentState({
          status: 'error',
          message: 'Unable to load Razorpay Checkout script. Check your internet connection and retry.',
        });
        setProcessing(false);
        return;
      }

      const order = await paymentsService.createOrder(planId, couponCode);

      const options = {
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: 'TalentIQ',
        description: `${order.plan?.name || 'Premium'} Plan — ${order.plan?.durationDays || 30} days (Test Mode)`,
        order_id: order.orderId,
        prefill: {
          name: user?.fullName || '',
          email: user?.email || '',
        },
        theme: {
          color: '#3563F6',
        },
        modal: {
          ondismiss: async () => {
            setProcessing(false);
            setPaymentState({
              status: 'idle',
              message: 'Checkout was closed before payment completed. No charge was activated.',
            });
            try {
              await paymentsService.recordFailure(order.orderId, 'Checkout dismissed by user');
              loadSubscription();
            } catch {
              // Non-blocking cleanup
            }
          },
        },
        handler: async (response) => {
          setPaymentState({
            status: 'pending',
            message: 'Verifying payment signature securely with TalentIQ backend...',
          });
          try {
            await paymentsService.verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            setPaymentState({
              status: 'success',
              message: 'Payment verified! TalentIQ Premium is now active on your account.',
            });
            toast.success('TalentIQ Premium activated.');
            await loadSubscription();
          } catch (verifyErr) {
            const msg = extractErrorMessage(
              verifyErr,
              'Payment signature verification failed. Premium was not activated.'
            );
            setPaymentState({ status: 'error', message: msg });
            toast.error(msg);
          } finally {
            setProcessing(false);
          }
        },
      };

      const razorpayInstance = new window.Razorpay(options);
      razorpayInstance.on('payment.failed', async (failEvt) => {
        const reason =
          failEvt?.error?.description || 'Payment could not be completed in Razorpay Checkout.';
        setPaymentState({ status: 'error', message: reason });
        setProcessing(false);
        try {
          await paymentsService.recordFailure(order.orderId, reason);
          await loadSubscription();
        } catch {
          // Non-blocking cleanup
        }
      });

      razorpayInstance.open();
    } catch (err) {
      const msg = extractErrorMessage(err, 'Unable to start payment checkout.');
      setPaymentState({ status: 'error', message: msg });
      toast.error(msg);
      setProcessing(false);
    }
  };

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={loadSubscription} />;

  const plans = data?.plans || [];
  const freePlan = plans.find((p) => p.id === 'free');
  const premiumPlan = plans.find((p) => p.id === 'premium_monthly');
  const subscription = data?.subscription || { planId: 'free', isPremium: false, status: 'free' };
  const payments = data?.payments || [];
  const razorpayConfigured = Boolean(data?.razorpayConfigured);

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="TalentIQ Subscription"
        title={subscription.isPremium ? 'TalentIQ Premium is Active' : 'Upgrade Your Career Toolkit'}
        description="One-time Razorpay Test Mode checkout for 30 days of Premium career intelligence. Job applications and fair hiring consideration always remain free."
        action={
          <Button
            variant="secondary"
            size="sm"
            onClick={loadSubscription}
            className="border-white/20 bg-white/10 text-white hover:bg-white/20"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh Status
          </Button>
        }
      >
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#DDEAFF]">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-semibold">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            {data?.testMode ? 'Razorpay Test Mode' : 'Razorpay Checkout'}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 font-semibold">
            <Crown className="h-3.5 w-3.5 text-amber-300" />
            Current Plan: {subscription.planName || 'Free'}
            {subscription.isPremium && subscription.expiresAt
              ? ` · Valid until ${formatDate(subscription.expiresAt)}`
              : subscription.status === 'expired'
                ? ' · Previous Premium expired'
                : ''}
          </span>
        </div>
      </PageBanner>

      {/* Fair Hiring Guarantee */}
      <div className="flex items-start gap-2.5 rounded-xl border border-[#BDD4FF] bg-[#EEF3FF]/70 px-4 py-3 text-xs text-[#1E3FB8]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
        <span>
          <strong>Fair Hiring Guarantee:</strong> Applying to jobs, tracking applications, and
          being fairly considered or shortlisted by recruiters are always 100% free. Payment only
          unlocks optional career-prep tools.
        </span>
      </div>

      {/* Live Payment State Banner */}
      {paymentState.status !== 'idle' && paymentState.message && (
        <div
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium ${
            paymentState.status === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : paymentState.status === 'pending'
                ? 'border-blue-200 bg-blue-50 text-blue-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
          }`}
        >
          {paymentState.status === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : paymentState.status === 'pending' ? (
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          )}
          <span>{paymentState.message}</span>
        </div>
      )}

      {!razorpayConfigured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {data?.liveModeBlocked
              ? 'Live Razorpay payments are disabled in this demo. Configure Test Mode keys (rzp_test_) in your server environment to enable checkout.'
              : (
                <>
                  Razorpay Test Mode keys are not configured in the server environment. Add{' '}
                  <code>RAZORPAY_KEY_ID</code> (<code>rzp_test_...</code>) and{' '}
                  <code>RAZORPAY_KEY_SECRET</code> in Vercel Environment Variables (or{' '}
                  <code>backend/.env</code> locally). Existing verified payment history remains intact.
                </>
              )}
          </span>
        </div>
      )}

      {/* Optional Assessment Merit Coupon */}
      <Card className="border-indigo-200 bg-indigo-50/40">
        <CardBody className="flex flex-wrap items-end justify-between gap-3 p-4">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="merit-coupon-input" className="mb-1 block text-xs font-semibold text-indigo-950">
              Merit Discount Coupon (optional)
            </label>
            <input
              id="merit-coupon-input"
              type="text"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
              placeholder="e.g. TIQ-A8F2-K9Q4 (earned from AI Skill Assessments)"
              className="h-9 w-full max-w-sm rounded-xl border border-indigo-200 bg-white px-3 font-mono text-xs uppercase text-[#0B1020] focus:border-[#3563F6] focus:outline-none"
            />
          </div>
          <p className="text-[11px] text-indigo-900/80">
            Discount eligibility and final payable amount are verified exclusively on the server.
          </p>
        </CardBody>
      </Card>

      {/* Plan Comparison */}
      <div className="grid gap-6 md:grid-cols-2">
        {/* Free Plan */}
        <Card className="flex flex-col border-slate-200/90">
          <CardHeader
            title={freePlan?.name || 'Free'}
            description="Everything needed to apply and get hired fairly."
            action={
              !subscription.isPremium ? <Badge tone="blue">Current Plan</Badge> : null
            }
          />
          <CardBody className="flex flex-1 flex-col justify-between space-y-6">
            <div>
              <p className="text-3xl font-extrabold text-[#0B1020]">
                ₹0
                <span className="ml-1.5 text-sm font-medium text-slate-500">/ forever</span>
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                {(freePlan?.features || []).map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>
            <Button variant="secondary" disabled className="w-full">
              {subscription.isPremium ? 'Included in your account' : 'Active Free Plan'}
            </Button>
          </CardBody>
        </Card>

        {/* Premium Plan */}
        <Card className="relative flex flex-col overflow-hidden border-2 border-[#3563F6] shadow-[0_20px_50px_-24px_rgba(53,99,246,0.35)]">
          <CardHeader
            title={
              <span className="inline-flex items-center gap-2">
                <Crown className="h-4.5 w-4.5 text-[#3563F6]" />
                {premiumPlan?.name || 'Premium'}
              </span>
            }
            description="One-time test payment · 30-day validity · No auto-debit."
            action={
              subscription.isPremium ? (
                <Badge tone="green">Active</Badge>
              ) : (
                <Badge tone="indigo">Illustrative Test Plan</Badge>
              )
            }
          />
          <CardBody className="flex flex-1 flex-col justify-between space-y-6">
            <div>
              <p className="text-3xl font-extrabold text-[#0B1020]">
                ₹{premiumPlan?.priceInr ?? 199}
                <span className="ml-1.5 text-sm font-medium text-slate-500">
                  / month (30 days)
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Server-verified HMAC-SHA256 payment · No recurring mandate.
              </p>
              <ul className="mt-5 space-y-2.5 text-sm text-slate-700">
                {(premiumPlan?.features || []).map((feat) => (
                  <li key={feat} className="flex items-start gap-2.5">
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2">
              <Button
                onClick={() => handleUpgrade(premiumPlan?.id || 'premium_monthly')}
                isLoading={processing}
                disabled={processing || !razorpayConfigured}
                className="w-full bg-[#3563F6] text-white shadow-[0_10px_24px_-10px_rgba(53,99,246,0.9)] hover:bg-[#2952DC]"
              >
                <Lock className="h-4 w-4" />
                {subscription.isPremium
                  ? 'Extend Premium (+30 Days)'
                  : `Upgrade to Premium — ₹${premiumPlan?.priceInr ?? 199}`}
              </Button>
              <p className="text-center text-[11px] text-slate-400">
                Razorpay Test Mode only — no real money is charged.
              </p>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Payment History */}
      <Card>
        <CardHeader
          title="Payment History"
          description="Verified and pending transactions recorded for your account."
        />
        {payments.length === 0 ? (
          <CardBody>
            <p className="text-sm text-slate-500">No payment transactions yet.</p>
          </CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Order ID</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Valid Until</th>
                  <th className="px-5 py-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-mono text-xs text-slate-700">
                      {p.razorpayOrderId}
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#0B1020] tabular-nums">
                      ₹{(p.amount / 100).toFixed(0)} {p.currency}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={PAYMENT_STATUS_TONE[p.status] || 'neutral'}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums">
                      {p.subscriptionExpiresAt ? formatDate(p.subscriptionExpiresAt) : '—'}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-slate-500 tabular-nums">
                      {formatDateTime(p.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
