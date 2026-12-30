import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDateTime } from '../../utils/formatters';

const formatPaise = (paise) => `₹${(Number(paise || 0) / 100).toFixed(2)}`;

export function SuperAdminPaymentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('payments'); // 'payments' | 'refunds' | 'invoices'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');

  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [savingRefund, setSavingRefund] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'payments') {
        const params = { limit: 50 };
        if (statusFilter) params.status = statusFilter;
        if (envFilter) params.environment = envFilter;
        const { items: rows } = await superAdminService.listPayments(params);
        setItems(rows);
      } else if (tab === 'refunds') {
        const { items: rows } = await superAdminService.listRefunds({ limit: 50 });
        setItems(rows);
      } else {
        const { items: rows } = await superAdminService.listInvoices({ limit: 50 });
        setItems(rows);
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load financial records.'));
    } finally {
      setLoading(false);
    }
  }, [tab, statusFilter, envFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  const handleRecordRefund = async (e) => {
    e.preventDefault();
    if (!refundTarget) return;
    setSavingRefund(true);
    try {
      await superAdminService.recordRefund({
        paymentId: refundTarget._id,
        reason: refundReason.trim(),
        ...(refundAmount ? { amountInr: Number(refundAmount) } : {}),
      });
      toast.success('Refund record saved and logged to audit trail.');
      setRefundTarget(null);
      setRefundReason('');
      setRefundAmount('');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to record refund.'));
    } finally {
      setSavingRefund(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Financial Management"
        title="Payments, Refunds & Invoices"
        description="Complete transaction ledger with clear TEST / SIMULATED tags for Razorpay Test Mode payments."
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Recording a refund here logs an internal test/admin record only — it does not initiate real
          bank transfers. Razorpay stays in <strong>TEST MODE</strong>.
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: 'payments', label: 'Payments' },
            { id: 'refunds', label: 'Refunds' },
            { id: 'invoices', label: 'Invoices' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                tab === t.id ? 'bg-[#0B1020] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'payments' && (
          <div className="flex flex-wrap gap-2">
            <select
              value={envFilter}
              onChange={(e) => setEnvFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">All Environments</option>
              <option value="test">TEST / Simulated</option>
              <option value="live">Verified Live</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="captured">Captured</option>
              <option value="created">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </div>
        )}
      </div>

      {refundTarget && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader
            title={`Record Refund — Order ${refundTarget.razorpayOrderId}`}
            description={`Max refundable: ${formatPaise(refundTarget.amount - (refundTarget.refundedAmount || 0))}`}
          />
          <CardBody>
            <form onSubmit={handleRecordRefund} className="grid gap-3 sm:grid-cols-3">
              <Input
                label="Amount (INR, optional for full)"
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder="Full remaining"
              />
              <Input
                label="Reason"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for refund record"
              />
              <div className="flex items-end gap-2">
                <Button type="submit" isLoading={savingRefund}>
                  Save Refund
                </Button>
                <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6">
              <ListSkeleton rows={4} />
            </div>
          ) : error ? (
            <div className="p-6">
              <ErrorState message={error} onRetry={loadData} />
            </div>
          ) : items.length === 0 ? (
            <div className="p-8">
              <EmptyState
                title={`No ${tab} records found`}
                description="Records appear here directly from MongoDB without any sample data."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              {tab === 'payments' && (
                <table className="w-full min-w-[760px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Payer</th>
                      <th className="px-4 py-3">Plan / Scope</th>
                      <th className="px-4 py-3">Order / Payment ID</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Env</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((p) => (
                      <tr key={p._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateTime(p.createdAt)}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1020]">{p.userId?.fullName || 'User'}</p>
                          <p className="text-[11px] text-slate-500">{p.userId?.email || '—'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-800">{p.planId}</p>
                          <p className="text-[11px] capitalize text-slate-500">{p.billingScope || 'candidate'}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                          <div>{p.razorpayOrderId}</div>
                          {p.razorpayPaymentId && <div className="text-slate-400">{p.razorpayPaymentId}</div>}
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#0B1020] tabular-nums">
                          {formatPaise(p.amount)}
                          {p.discountAmount > 0 && (
                            <div className="text-[10px] font-normal text-emerald-700">
                              Discount: -{formatPaise(p.discountAmount)}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge tone={p.isTestMode ? 'amber' : 'green'}>
                            {p.isTestMode ? 'TEST / SIMULATED' : 'LIVE'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            tone={
                              p.status === 'verified' || p.status === 'captured'
                                ? 'green'
                                : p.status === 'failed'
                                  ? 'red'
                                  : p.status === 'refunded'
                                    ? 'neutral'
                                    : 'blue'
                            }
                          >
                            {p.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          {(p.status === 'verified' || p.status === 'captured') &&
                            (p.refundedAmount || 0) < p.amount && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => setRefundTarget(p)}
                              >
                                <RotateCcw className="h-3 w-3" />
                                Refund
                              </Button>
                            )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'refunds' && (
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Order</th>
                      <th className="px-4 py-3">Amount</th>
                      <th className="px-4 py-3">Reason</th>
                      <th className="px-4 py-3">Env</th>
                      <th className="px-4 py-3">Recorded By</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((r) => (
                      <tr key={r._id}>
                        <td className="px-4 py-3 tabular-nums">{formatDateTime(r.createdAt)}</td>
                        <td className="px-4 py-3 font-mono text-[11px]">{r.paymentId?.razorpayOrderId || '—'}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums">{formatPaise(r.amountPaise)}</td>
                        <td className="px-4 py-3 text-slate-700">{r.reason}</td>
                        <td className="px-4 py-3">
                          <Badge tone={r.isTestMode ? 'amber' : 'green'}>{r.isTestMode ? 'TEST' : 'LIVE'}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-600">{r.initiatedBy?.email || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {tab === 'invoices' && (
                <table className="w-full min-w-[640px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Invoice #</th>
                      <th className="px-4 py-3">Issued</th>
                      <th className="px-4 py-3">Account</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3">Env</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((inv) => (
                      <tr key={inv._id}>
                        <td className="px-4 py-3 font-mono">{inv.invoiceNumber}</td>
                        <td className="px-4 py-3 tabular-nums">{formatDateTime(inv.issuedAt)}</td>
                        <td className="px-4 py-3">{inv.userId?.email || inv.organizationId?.name || '—'}</td>
                        <td className="px-4 py-3">{inv.planId}</td>
                        <td className="px-4 py-3 font-semibold tabular-nums">{formatPaise(inv.totalAmountPaise)}</td>
                        <td className="px-4 py-3">
                          <Badge tone={inv.isTestMode ? 'amber' : 'green'}>{inv.isTestMode ? 'TEST' : 'LIVE'}</Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
