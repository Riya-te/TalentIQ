import { useCallback, useEffect, useState } from 'react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDateTime } from '../../utils/formatters';

export function SuperAdminAuditLogsPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (category) params.category = category;
      if (search.trim()) params.search = search.trim();
      const { items } = await superAdminService.listAuditLogs(params);
      setLogs(items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load audit logs.'));
    } finally {
      setLoading(false);
    }
  }, [category, search]);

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

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Security & Compliance"
        title="Security & Audit Logs"
        description="Immutable record of sensitive administrative, user, organization, refund, and expense actions."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search action or summary..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Categories</option>
          <option value="user">User</option>
          <option value="organization">Organization</option>
          <option value="payment">Payment</option>
          <option value="refund">Refund</option>
          <option value="expense">Expense</option>
          <option value="security">Security</option>
        </select>
      </div>

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6"><ListSkeleton rows={5} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={loadLogs} /></div>
          ) : logs.length === 0 ? (
            <div className="p-8"><EmptyState title="No audit events yet" description="Sensitive administrative actions are logged here automatically." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Actor</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Severity</th>
                    <th className="px-4 py-3">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {logs.map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{formatDateTime(log.createdAt)}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1020]">{log.actorId?.fullName || 'Admin'}</p>
                        <p className="text-[11px] text-slate-500">{log.actorRole}</p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">{log.action}</td>
                      <td className="px-4 py-3">
                        <Badge tone={log.severity === 'critical' ? 'red' : log.severity === 'warning' ? 'amber' : 'neutral'}>
                          {log.severity}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{log.summary}</td>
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
