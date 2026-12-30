import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Eye, FileText, RotateCcw, X } from 'lucide-react';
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
const formatInr = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function SuperAdminPaymentsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('payments'); // 'payments' | 'refunds' | 'invoices' | 'reports'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [report, setReport] = useState(null);

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [envFilter, setEnvFilter] = useState('');
  const [scopeFilter, setScopeFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  const [refundTarget, setRefundTarget] = useState(null);
  const [refundReason, setRefundReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [savingRefund, setSavingRefund] = useState(false);

  const [detail, setDetail] = useState(null);
  const [busyId, setBusyId] = useState('');
  const [exporting, setExporting] = useState(false);

  const buildPaymentParams = useCallback(() => {
    const params = { page, limit: 20 };
    if (search.trim()) params.search = search.trim();
    if (statusFilter) params.status = statusFilter;
    if (envFilter) params.environment = envFilter;
    if (scopeFilter) params.billingScope = scopeFilter;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    return params;
  }, [page, search, statusFilter, envFilter, scopeFilter, startDate, endDate]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (tab === 'payments') {
        const res = await superAdminService.listPayments(buildPaymentParams());
        setItems(res.items);
        setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
      } else if (tab === 'refunds') {
        const res = await superAdminService.listRefunds({ page, limit: 20 });
        setItems(res.items);
        setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
      } else if (tab === 'invoices') {
        const res = await superAdminService.listInvoices({ page, limit: 20 });
        setItems(res.items);
        setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
      } else {
        setReport(await superAdminService.getFinancialReport());
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load financial records.'));
    } finally {
      setLoading(false);
    }
  }, [tab, page, buildPaymentParams]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) loadData();
    }, 150);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [loadData]);

  const switchTab = (nextTab) => {
    setTab(nextTab);
    setPage(1);
    setItems([]);
  };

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
      toast.success('Simulated refund record saved and audited (no bank transfer executed).');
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

  const handleViewDetail = async (paymentId) => {
    setBusyId(paymentId);
    try {
      setDetail(await superAdminService.getPaymentDetail(paymentId));
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to load payment details.'));
    } finally {
      setBusyId('');
    }
  };

  const handleGenerateReceipt = async (paymentId) => {
    setBusyId(paymentId);
    try {
      const res = await superAdminService.generateInvoice(paymentId);
      toast.success(res.created ? 'Payment receipt generated.' : 'Receipt already exists for this payment.');
      if (detail?.payment?._id === paymentId) {
        setDetail((prev) => ({ ...prev, invoice: res.invoice }));
      }
      if (tab === 'invoices') loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to generate receipt.'));
    } finally {
      setBusyId('');
    }
  };

  const handleDownloadReceipt = async (inv) => {
    try {
      await superAdminService.downloadInvoice(inv._id, `${inv.invoiceNumber || 'receipt'}.html`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to download receipt.'));
    }
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      await superAdminService.exportPaymentsCsv(buildPaymentParams());
      toast.success('Payments CSV exported.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to export CSV.'));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Number(meta.totalPages || Math.ceil((meta.total || 0) / 20) || 1));

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Financials & Billing"
        title="Payments, Refunds, Receipts & Reports"
        description="Complete transaction ledger, simulated test-mode refunds, downloadable payment receipts (not GST tax invoices), and financial reporting."
        actions={
          tab === 'payments' ? (
            <Button variant="secondary" size="sm" onClick={handleExportCsv} isLoading={exporting}>
              <Download className="h-3.5 w-3.5" />
              Export CSV
            </Button>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
        <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          Recording a refund here creates an <strong>internal simulated/admin record only</strong> —
          no bank transfer is initiated. Receipts are labeled as payment receipts, not GST tax invoices.
          Razorpay remains strictly in <strong>TEST MODE</strong>.
        </span>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
          {[
            { id: 'payments', label: 'Payments' },
            { id: 'refunds', label: 'Refunds' },
            { id: 'invoices', label: 'Receipts / Invoices' },
            { id: 'reports', label: 'Financial Reports' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => switchTab(t.id)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                tab === t.id ? 'bg-[#0B1020] text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Payment Filters */}
      {tab === 'payments' && (
        <Card>
          <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <Input
              placeholder="Search payer, email, order ID..."
              value={search}
              onChange={(e) => { setPage(1); setSearch(e.target.value); }}
            />
            <Input type="date" value={startDate} onChange={(e) => { setPage(1); setStartDate(e.target.value); }} />
            <Input type="date" value={endDate} onChange={(e) => { setPage(1); setEndDate(e.target.value); }} />
            <select value={scopeFilter} onChange={(e) => { setPage(1); setScopeFilter(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
              <option value="">Candidate & Org</option>
              <option value="candidate">Candidate</option>
              <option value="organization">Organization</option>
            </select>
            <select value={envFilter} onChange={(e) => { setPage(1); setEnvFilter(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
              <option value="">All Environments</option>
              <option value="test">TEST / Simulated</option>
              <option value="live">Verified Live</option>
            </select>
            <select value={statusFilter} onChange={(e) => { setPage(1); setStatusFilter(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
              <option value="">All Statuses</option>
              <option value="verified">Verified</option>
              <option value="captured">Captured</option>
              <option value="created">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
          </CardBody>
        </Card>
      )}

      {/* Refund Drawer */}
      {refundTarget && (
        <Card className="border-amber-200 bg-amber-50/40">
          <CardHeader
            title={`Record Simulated Refund — Order ${refundTarget.razorpayOrderId}`}
            description={`Max refundable: ${formatPaise(refundTarget.amount - (refundTarget.refundedAmount || 0))}. Does not transfer real money.`}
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
                label="Reason (required)"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="Reason for internal refund record"
              />
              <div className="flex items-end gap-2">
                <Button type="submit" isLoading={savingRefund}>Save Refund Record</Button>
                <Button type="button" variant="secondary" onClick={() => setRefundTarget(null)}>Cancel</Button>
              </div>
            </form>
          </CardBody>
        </Card>
      )}

      {/* Tab Content */}
      {tab === 'reports' ? (
        loading ? (
          <ListSkeleton rows={4} />
        ) : error ? (
          <ErrorState message={error} onRetry={loadData} />
        ) : (
          <div className="space-y-4">
            <Card>
              <CardHeader title="Monthly Financial Summary" description={report?.notice} />
              <CardBody className="p-0">
                {(report?.monthlySummary || []).length === 0 ? (
                  <div className="p-8"><EmptyState title="No financial activity yet" description="Monthly summaries populate from verified payments, refunds, and recorded expenses." /></div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[780px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Month</th>
                          <th className="px-4 py-3">Tx Count</th>
                          <th className="px-4 py-3">Live Revenue</th>
                          <th className="px-4 py-3">TEST Value</th>
                          <th className="px-4 py-3">Live Refunds</th>
                          <th className="px-4 py-3">Actual Exp.</th>
                          <th className="px-4 py-3">Est. Exp.</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.monthlySummary.map((m) => (
                          <tr key={m.month}>
                            <td className="px-4 py-3 font-mono font-semibold">{m.month}</td>
                            <td className="px-4 py-3 tabular-nums">{m.transactionCount}</td>
                            <td className="px-4 py-3 tabular-nums text-emerald-700">{formatInr(m.liveRevenueInr)}</td>
                            <td className="px-4 py-3 tabular-nums text-amber-700">{formatInr(m.testValueInr)}</td>
                            <td className="px-4 py-3 tabular-nums">{formatInr(m.liveRefundsInr)}</td>
                            <td className="px-4 py-3 tabular-nums">{formatInr(m.actualExpensesInr)}</td>
                            <td className="px-4 py-3 tabular-nums">{formatInr(m.estimatedExpensesInr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
            <Card>
              <CardHeader title="Revenue by Subscription Type (Test vs. Live)" />
              <CardBody className="p-0">
                {(report?.bySubscriptionType || []).length === 0 ? (
                  <div className="p-8"><EmptyState title="No subscription revenue data yet" description="Verified payments group here by plan and environment." /></div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[540px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Scope</th>
                          <th className="px-4 py-3">Plan</th>
                          <th className="px-4 py-3">Environment</th>
                          <th className="px-4 py-3">Count</th>
                          <th className="px-4 py-3">Total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.bySubscriptionType.map((row) => (
                          <tr key={`${row.scope}-${row.planId}-${row.environment}`}>
                            <td className="px-4 py-3 capitalize">{row.scope}</td>
                            <td className="px-4 py-3 font-medium">{row.planId}</td>
                            <td className="px-4 py-3">
                              <Badge tone={row.environment === 'test' ? 'amber' : 'green'}>
                                {row.environment === 'test' ? 'TEST / SIMULATED' : 'LIVE'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3 tabular-nums">{row.count}</td>
                            <td className="px-4 py-3 font-semibold tabular-nums">{formatInr(row.totalInr)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardBody>
            </Card>
          </div>
        )
      ) : (
        <Card>
          <CardBody className="p-0">
            {loading ? (
              <div className="p-6"><ListSkeleton rows={4} /></div>
            ) : error ? (
              <div className="p-6"><ErrorState message={error} onRetry={loadData} /></div>
            ) : items.length === 0 ? (
              <div className="p-8">
                <EmptyState
                  title={`No ${tab} records found`}
                  description={
                    tab === 'invoices'
                      ? 'Generate a payment receipt from any verified payment in the Payments tab. No fake GST invoices are created.'
                      : 'Records appear here directly from MongoDB without any sample data.'
                  }
                />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  {tab === 'payments' && (
                    <table className="w-full min-w-[920px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Payer</th>
                          <th className="px-4 py-3">Plan / Scope</th>
                          <th className="px-4 py-3">Order / Payment ID</th>
                          <th className="px-4 py-3">Orig / Disc / Final</th>
                          <th className="px-4 py-3">Env</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((p) => (
                          <tr key={p._id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 text-slate-600 tabular-nums">{formatDateTime(p.createdAt)}</td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#0B1020]">{p.userId?.fullName || p.organizationId?.name || 'User'}</p>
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
                            <td className="px-4 py-3 tabular-nums">
                              <span className="text-slate-400">{formatPaise(p.originalAmount ?? p.amount)}</span>
                              {' / '}
                              <span className="text-emerald-700">-{formatPaise(p.discountAmount || 0)}</span>
                              {' / '}
                              <span className="font-semibold text-[#0B1020]">{formatPaise(p.amount)}</span>
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={p.isTestMode ? 'amber' : 'green'}>
                                {p.isTestMode ? 'TEST / SIMULATED' : 'LIVE'}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <Badge tone={p.status === 'verified' || p.status === 'captured' ? 'green' : p.status === 'failed' ? 'red' : p.status === 'refunded' ? 'neutral' : 'blue'}>
                                {p.status}
                              </Badge>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1.5">
                                <Button size="sm" variant="secondary" disabled={busyId === p._id} onClick={() => handleViewDetail(p._id)}>
                                  <Eye className="h-3 w-3" />
                                  Details
                                </Button>
                                {(p.status === 'verified' || p.status === 'captured') && (
                                  <Button size="sm" variant="secondary" disabled={busyId === p._id} onClick={() => handleGenerateReceipt(p._id)}>
                                    <FileText className="h-3 w-3" />
                                    Receipt
                                  </Button>
                                )}
                                {(p.status === 'verified' || p.status === 'captured') && (p.refundedAmount || 0) < p.amount && (
                                  <Button size="sm" variant="secondary" onClick={() => setRefundTarget(p)}>
                                    <RotateCcw className="h-3 w-3" />
                                    Refund
                                  </Button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {tab === 'refunds' && (
                    <table className="w-full min-w-[700px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Date</th>
                          <th className="px-4 py-3">Order</th>
                          <th className="px-4 py-3">Amount</th>
                          <th className="px-4 py-3">Status</th>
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
                            <td className="px-4 py-3"><Badge tone="neutral">{r.status || 'recorded'}</Badge></td>
                            <td className="px-4 py-3 text-slate-700">{r.reason}</td>
                            <td className="px-4 py-3"><Badge tone={r.isTestMode ? 'amber' : 'green'}>{r.isTestMode ? 'SIMULATED / TEST' : 'LIVE'}</Badge></td>
                            <td className="px-4 py-3 text-slate-600">{r.initiatedBy?.email || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}

                  {tab === 'invoices' && (
                    <table className="w-full min-w-[740px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-4 py-3">Document #</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Issued</th>
                          <th className="px-4 py-3">Customer</th>
                          <th className="px-4 py-3">Plan</th>
                          <th className="px-4 py-3">Final</th>
                          <th className="px-4 py-3">Env</th>
                          <th className="px-4 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((inv) => (
                          <tr key={inv._id}>
                            <td className="px-4 py-3 font-mono">{inv.invoiceNumber}</td>
                            <td className="px-4 py-3">
                              <Badge tone="blue">{inv.documentType === 'tax_invoice' ? 'Tax Invoice' : 'Payment Receipt'}</Badge>
                            </td>
                            <td className="px-4 py-3 tabular-nums">{formatDateTime(inv.issuedAt)}</td>
                            <td className="px-4 py-3">{inv.customerEmail || inv.userId?.email || inv.organizationId?.name || '—'}</td>
                            <td className="px-4 py-3">{inv.planName || inv.planId}</td>
                            <td className="px-4 py-3 font-semibold tabular-nums">{formatPaise(inv.totalAmountPaise)}</td>
                            <td className="px-4 py-3"><Badge tone={inv.isTestMode ? 'amber' : 'green'}>{inv.isTestMode ? 'TEST' : 'LIVE'}</Badge></td>
                            <td className="px-4 py-3">
                              <Button size="sm" variant="secondary" onClick={() => handleDownloadReceipt(inv)}>
                                <Download className="h-3 w-3" />
                                Download
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                    <span>Page {page} of {totalPages} ({meta.total || 0} records)</span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Previous</Button>
                      <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Next</Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      )}

      {/* Payment Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1020]">Payment Details</h3>
                <p className="font-mono text-xs text-slate-500">{detail.payment.razorpayOrderId}</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Customer</span><span className="font-semibold">{detail.payment.userId?.fullName || '—'} ({detail.payment.userId?.email || '—'})</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Environment</span><Badge tone={detail.payment.isTestMode ? 'amber' : 'green'}>{detail.payment.isTestMode ? 'TEST / SIMULATED' : 'LIVE'}</Badge></div>
              <div className="flex justify-between"><span className="text-slate-500">Payment ID</span><span className="font-mono">{detail.payment.razorpayPaymentId || '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Plan / Scope</span><span>{detail.payment.planId} ({detail.payment.billingScope || 'candidate'})</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Original / Discount / Final</span><span className="font-semibold tabular-nums">{formatPaise(detail.payment.originalAmount)} / -{formatPaise(detail.payment.discountAmount)} / {formatPaise(detail.payment.amount)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Subscription Expiry</span><span>{detail.payment.subscriptionExpiresAt ? formatDateTime(detail.payment.subscriptionExpiresAt) : '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Receipt</span><span>{detail.invoice ? detail.invoice.invoiceNumber : 'Not generated yet'}</span></div>
              {detail.refunds?.length > 0 && (
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <p className="font-semibold text-slate-700">Refund Records ({detail.refunds.length})</p>
                  {detail.refunds.map((r) => (
                    <div key={r._id} className="mt-1 flex justify-between text-[11px]">
                      <span>{r.reason}</span>
                      <span className="font-semibold tabular-nums">{formatPaise(r.amountPaise)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="mt-5 flex justify-end gap-2">
              {detail.invoice ? (
                <Button size="sm" variant="secondary" onClick={() => handleDownloadReceipt(detail.invoice)}>
                  <Download className="h-3.5 w-3.5" />
                  Download Receipt
                </Button>
              ) : (detail.payment.status === 'verified' || detail.payment.status === 'captured') ? (
                <Button size="sm" variant="secondary" onClick={() => handleGenerateReceipt(detail.payment._id)}>
                  <FileText className="h-3.5 w-3.5" />
                  Generate Receipt
                </Button>
              ) : null}
              <Button size="sm" onClick={() => setDetail(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
