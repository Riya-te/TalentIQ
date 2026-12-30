import { useCallback, useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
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
  { value: 'storage', label: 'Storage (Blob)' },
  { value: 'payment_fees', label: 'Payment Gateway Fees' },
  { value: 'domain', label: 'Domain' },
  { value: 'other', label: 'Other' },
];

function currentMonthStr() {
  const now = new Date();
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
}

export function SuperAdminCostsPage() {
  const toast = useToast();
  const [expenses, setExpenses] = useState([]);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    category: 'hosting',
    amountInr: '',
    periodMonth: currentMonthStr(),
    isEstimated: true,
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [expRes, usageRes] = await Promise.all([
        superAdminService.listExpenses({ limit: 100 }),
        superAdminService.getUsage(),
      ]);
      setExpenses(expRes.items);
      setUsage(usageRes);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load cost & usage data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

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
        notes: form.notes.trim(),
      });
      toast.success('Expense recorded.');
      setForm({ title: '', category: 'hosting', amountInr: '', periodMonth: currentMonthStr(), isEstimated: true, notes: '' });
      loadAll();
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
      loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to delete expense.'));
    }
  };

  if (loading) return <ListSkeleton rows={5} />;
  if (error) return <ErrorState message={error} onRetry={loadAll} />;

  const totalPaise = expenses.reduce((sum, e) => sum + (Number(e.amountPaise) || 0), 0);

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Unit Economics"
        title="AI & Infrastructure Costs"
        description="Track logged API usage and manually recorded hosting, database, storage, and payment-fee expenses."
      />

      {/* Usage summary */}
      <Card>
        <CardHeader title="Service Usage Counters" description={usage?.note || 'No provider billing data is fabricated.'} />
        <CardBody>
          {(usage?.services || []).length === 0 ? (
            <EmptyState
              title="No usage events logged yet"
              description="Usage counters populate automatically as services emit UsageEvent records."
            />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {usage.services.map((s) => (
                <div key={s.service} className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{s.service}</p>
                  <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">{s.requests}</p>
                  <p className="text-[11px] text-slate-500">
                    {s.errors} errors · {s.fallbacks} fallbacks · Est. ₹{s.estimatedCostInr.toFixed(2)}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Add expense form */}
      <Card>
        <CardHeader
          title="Record Infrastructure Expense"
          description={`Total recorded expenses: ₹${(totalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`}
        />
        <CardBody>
          <form onSubmit={handleCreateExpense} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
            <div className="flex items-end">
              <Button type="submit" isLoading={saving} className="w-full">
                Add Expense
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {/* Expenses table */}
      <Card>
        <CardBody className="p-0">
          {expenses.length === 0 ? (
            <div className="p-8">
              <EmptyState title="No expenses recorded" description="Use the form above to record hosting, DB, AI, or storage expenses." />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Month</th>
                    <th className="px-4 py-3">Title</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
                    <tr key={exp._id}>
                      <td className="px-4 py-3 font-mono">{exp.periodMonth}</td>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{exp.title}</td>
                      <td className="px-4 py-3 capitalize">{exp.category.replace('_', ' ')}</td>
                      <td className="px-4 py-3 font-semibold tabular-nums">₹{(exp.amountPaise / 100).toFixed(2)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={exp.isEstimated ? 'amber' : 'green'}>
                          {exp.isEstimated ? 'Estimated' : 'Actual'}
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
    </div>
  );
}
