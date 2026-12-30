import { useCallback, useEffect, useState } from 'react';
import { Download, Eye, ShieldAlert, X } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDateTime } from '../../utils/formatters';

export function SuperAdminAuditLogsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [page, setPage] = useState(1);

  const [category, setCategory] = useState('');
  const [severity, setSeverity] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState(null);
  const [exporting, setExporting] = useState(false);

  const buildParams = useCallback(() => {
    const params = { page, limit: 30 };
    if (category) params.category = category;
    if (severity) params.severity = severity;
    if (resultFilter) params.result = resultFilter;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;
    if (search.trim()) params.search = search.trim();
    return params;
  }, [page, category, severity, resultFilter, startDate, endDate, search]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await superAdminService.listAuditLogs(buildParams());
      setLogs(res.items);
      setMeta(res.meta || { page: 1, total: res.items.length, totalPages: 1 });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [buildParams]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) loadLogs();
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [loadLogs]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await superAdminService.exportAuditLogsCsv(buildParams());
      toast.success('Audit logs CSV exported.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to export audit logs.'));
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Number(meta.totalPages || Math.ceil((meta.total || 0) / 30) || 1));

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Security & Compliance"
        title="Security & Audit Logs"
        description="Append-only record of authentication, authorization denials, user/org administration, refunds, receipts, expenses, and settings changes."
        actions={
          <Button variant="secondary" size="sm" onClick={handleExport} isLoading={exporting}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        }
      />

      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <ShieldAlert className="h-4 w-4 shrink-0 text-[#3563F6]" />
        <span>Audit records are append-only through the application. Passwords, JWTs, API keys, and sensitive request bodies are never stored.</span>
      </div>

      <Card>
        <CardBody className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Input placeholder="Search action, summary, reason..." value={search} onChange={(e) => { setPage(1); setSearch(e.target.value); }} />
          <Input type="date" value={startDate} onChange={(e) => { setPage(1); setStartDate(e.target.value); }} />
          <Input type="date" value={endDate} onChange={(e) => { setPage(1); setEndDate(e.target.value); }} />
          <select value={category} onChange={(e) => { setPage(1); setCategory(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
            <option value="">All Categories</option>
            <option value="auth">Authentication</option>
            <option value="user">User</option>
            <option value="organization">Organization</option>
            <option value="payment">Payment / Receipt</option>
            <option value="refund">Refund</option>
            <option value="expense">Expense</option>
            <option value="settings">Settings</option>
            <option value="security">Security</option>
          </select>
          <select value={severity} onChange={(e) => { setPage(1); setSeverity(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
            <option value="">All Severities</option>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
          <select value={resultFilter} onChange={(e) => { setPage(1); setResultFilter(e.target.value); }} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700">
            <option value="">Success & Failure</option>
            <option value="success">Success</option>
            <option value="failure">Failure</option>
          </select>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6"><ListSkeleton rows={5} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={loadLogs} /></div>
          ) : logs.length === 0 ? (
            <div className="p-8"><EmptyState title="No audit events matched" description="Sensitive authentication and administrative actions are logged here automatically." /></div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[840px] text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Severity / Result</th>
                      <th className="px-4 py-3">Summary</th>
                      <th className="px-4 py-3">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {logs.map((log) => (
                      <tr key={log._id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 tabular-nums text-slate-500">{formatDateTime(log.createdAt)}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-[#0B1020]">{log.actorId?.fullName || (log.actorRole === 'anonymous' ? 'Anonymous' : 'User')}</p>
                          <p className="text-[11px] text-slate-500">{log.actorRole}</p>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px]">{log.action}</td>
                        <td className="px-4 py-3">
                          <div className="flex gap-1">
                            <Badge tone={log.severity === 'critical' ? 'red' : log.severity === 'warning' ? 'amber' : 'neutral'}>{log.severity}</Badge>
                            <Badge tone={log.result === 'failure' ? 'red' : 'green'}>{log.result || 'success'}</Badge>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">{log.summary}</td>
                        <td className="px-4 py-3">
                          <Button size="sm" variant="secondary" onClick={() => setSelected(log)}>
                            <Eye className="h-3 w-3" />
                            View
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
                  <span>Page {page} of {totalPages} ({meta.total || 0} events)</span>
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

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-mono text-sm font-bold text-[#0B1020]">{selected.action}</h3>
                <p className="text-xs text-slate-500">{formatDateTime(selected.createdAt)}</p>
              </div>
              <button type="button" onClick={() => setSelected(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              <div className="flex justify-between"><span className="text-slate-500">Actor</span><span>{selected.actorId?.email || selected.actorRole}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Category</span><span className="capitalize">{selected.category}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Target</span><span className="font-mono">{selected.targetType || '—'} {selected.targetId || ''}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Request ID</span><span className="font-mono">{selected.requestId || '—'}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Reason</span><span>{selected.reason || '—'}</span></div>
              <p className="pt-1 text-slate-700">{selected.summary}</p>
              {selected.metadata && Object.keys(selected.metadata).length > 0 && (
                <pre className="mt-2 max-h-40 overflow-auto rounded-lg bg-slate-900 p-3 text-[11px] text-slate-100">
                  {JSON.stringify(selected.metadata, null, 2)}
                </pre>
              )}
            </div>
            <div className="mt-5 flex justify-end">
              <Button size="sm" onClick={() => setSelected(null)}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
