import { useCallback, useEffect, useState } from 'react';
import { Calendar, MessageSquarePlus, Video, X } from 'lucide-react';
import { interviewsService } from '../../services/interviews.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDateTime } from '../../utils/formatters';

const STATUS_TONES = {
  scheduled: 'blue',
  rescheduled: 'amber',
  completed: 'green',
  cancelled: 'red',
};

const RECOMMENDATIONS = [
  { value: 'strong_hire', label: 'Strong Hire' },
  { value: 'hire', label: 'Hire' },
  { value: 'hold', label: 'Hold' },
  { value: 'no_hire', label: 'No Hire' },
];

export function RecruiterInterviewsPage() {
  const toast = useToast();
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [scheduling, setScheduling] = useState(false);

  const [form, setForm] = useState({
    applicationId: '',
    roundName: '',
    scheduledAt: '',
    durationMinutes: 45,
    mode: 'online',
    meetingLinkOrLocation: '',
  });

  const [feedbackTarget, setFeedbackTarget] = useState(null);
  const [feedbackForm, setFeedbackForm] = useState({
    rating: 4,
    recommendation: 'hire',
    strengths: '',
    concerns: '',
    notes: '',
  });
  const [savingFeedback, setSavingFeedback] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (statusFilter) params.status = statusFilter;
      const res = await interviewsService.listOrg(params);
      setInterviews(res.items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load interviews.'));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const handleSchedule = async (e) => {
    e.preventDefault();
    setScheduling(true);
    try {
      await interviewsService.schedule({
        applicationId: form.applicationId.trim(),
        roundName: form.roundName.trim(),
        scheduledAt: new Date(form.scheduledAt).toISOString(),
        durationMinutes: Number(form.durationMinutes) || 45,
        mode: form.mode,
        meetingLinkOrLocation: form.meetingLinkOrLocation.trim(),
      });
      toast.success('Interview scheduled.');
      setForm({ applicationId: '', roundName: '', scheduledAt: '', durationMinutes: 45, mode: 'online', meetingLinkOrLocation: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to schedule interview. Verify the Application ID belongs to your organization.'));
    } finally {
      setScheduling(false);
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await interviewsService.update(id, { status });
      toast.success(`Interview marked ${status}.`);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update interview status.'));
    }
  };

  const openFeedback = (iv) => {
    setFeedbackTarget(iv);
    setFeedbackForm({
      rating: iv.feedback?.rating ?? 4,
      recommendation: iv.feedback?.recommendation || 'hire',
      strengths: iv.feedback?.strengths || '',
      concerns: iv.feedback?.concerns || '',
      notes: iv.feedback?.notes || '',
    });
  };

  const handleSubmitFeedback = async (e) => {
    e.preventDefault();
    if (!feedbackTarget) return;
    setSavingFeedback(true);
    try {
      await interviewsService.submitFeedback(feedbackTarget._id, {
        rating: Number(feedbackForm.rating),
        recommendation: feedbackForm.recommendation,
        strengths: feedbackForm.strengths.trim(),
        concerns: feedbackForm.concerns.trim(),
        notes: feedbackForm.notes.trim(),
      });
      toast.success('Private interview feedback recorded.');
      setFeedbackTarget(null);
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save feedback.'));
    } finally {
      setSavingFeedback(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Hiring Execution"
        title="Interview Scheduling & Feedback"
        description="Schedule candidate rounds and record strictly internal evaluations. Candidates only see schedule details—never private feedback or notes."
      />

      <Card>
        <CardHeader title="Schedule Interview" description="Link to an existing application in your organization." />
        <CardBody>
          <form onSubmit={handleSchedule} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Input
              required
              label="Application ID"
              placeholder="24-char Application ID"
              value={form.applicationId}
              onChange={(e) => setForm((p) => ({ ...p, applicationId: e.target.value }))}
            />
            <Input
              required
              label="Round Name"
              placeholder="e.g. Technical Round 1"
              value={form.roundName}
              onChange={(e) => setForm((p) => ({ ...p, roundName: e.target.value }))}
            />
            <Input
              required
              type="datetime-local"
              label="Date & Time"
              value={form.scheduledAt}
              onChange={(e) => setForm((p) => ({ ...p, scheduledAt: e.target.value }))}
            />
            <Input
              type="number"
              min={15}
              max={240}
              label="Duration (mins)"
              value={form.durationMinutes}
              onChange={(e) => setForm((p) => ({ ...p, durationMinutes: e.target.value }))}
            />
            <label className="block text-sm">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Mode</span>
              <select
                value={form.mode}
                onChange={(e) => setForm((p) => ({ ...p, mode: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="online">Online</option>
                <option value="onsite">Onsite</option>
                <option value="phone">Phone</option>
              </select>
            </label>
            <Input
              label="Meeting Link / Location"
              placeholder="https://meet... or Office Room"
              value={form.meetingLinkOrLocation}
              onChange={(e) => setForm((p) => ({ ...p, meetingLinkOrLocation: e.target.value }))}
            />
            <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
              <Button type="submit" isLoading={scheduling}>
                <Calendar className="h-4 w-4" />
                Schedule Interview
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-bold text-[#0B1020]">Organization Interviews</h2>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-700"
        >
          <option value="">All Statuses</option>
          <option value="scheduled">Scheduled</option>
          <option value="rescheduled">Rescheduled</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6"><ListSkeleton rows={4} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={load} /></div>
          ) : interviews.length === 0 ? (
            <div className="p-8"><EmptyState icon={Video} title="No interviews scheduled yet" description="Use the form above to schedule your first round." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Candidate / Job</th>
                    <th className="px-4 py-3">Round</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Private Feedback</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {interviews.map((iv) => (
                    <tr key={iv._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1020]">{iv.candidateId?.fullName || 'Candidate'}</p>
                        <p className="text-[11px] text-slate-500">{iv.jobId?.title || 'Job'}</p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{iv.roundName}</p>
                        <p className="text-[11px] capitalize text-slate-500">{iv.mode} · {iv.durationMinutes} min</p>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">{formatDateTime(iv.scheduledAt)}</td>
                      <td className="px-4 py-3">
                        <Badge tone={STATUS_TONES[iv.status] || 'neutral'}>{iv.status}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        {iv.feedback?.recommendation ? (
                          <div>
                            <Badge tone={iv.feedback.recommendation === 'strong_hire' || iv.feedback.recommendation === 'hire' ? 'green' : iv.feedback.recommendation === 'hold' ? 'amber' : 'red'}>
                              {iv.feedback.rating}/5 · {iv.feedback.recommendation.replace('_', ' ')}
                            </Badge>
                          </div>
                        ) : (
                          <span className="text-slate-400">Pending</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button size="sm" variant="secondary" onClick={() => openFeedback(iv)}>
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                            Feedback
                          </Button>
                          {iv.status === 'scheduled' && (
                            <Button size="sm" variant="dangerOutline" onClick={() => handleStatusChange(iv._id, 'cancelled')}>
                              Cancel
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {feedbackTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1020]/55 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmitFeedback} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-[#0B1020]">Internal Interview Feedback</h3>
                <p className="text-xs text-slate-500">
                  {feedbackTarget.candidateId?.fullName || 'Candidate'} — {feedbackTarget.roundName} (strictly private to your organization)
                </p>
              </div>
              <button type="button" onClick={() => setFeedbackTarget(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                type="number"
                min={1}
                max={5}
                required
                label="Rating (1–5)"
                value={feedbackForm.rating}
                onChange={(e) => setFeedbackForm((p) => ({ ...p, rating: e.target.value }))}
              />
              <label className="block text-sm">
                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Recommendation</span>
                <select
                  value={feedbackForm.recommendation}
                  onChange={(e) => setFeedbackForm((p) => ({ ...p, recommendation: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm"
                >
                  {RECOMMENDATIONS.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </label>
            </div>
            <Input
              label="Strengths"
              value={feedbackForm.strengths}
              onChange={(e) => setFeedbackForm((p) => ({ ...p, strengths: e.target.value }))}
              placeholder="Key technical & communication strengths"
            />
            <Input
              label="Concerns / Gaps"
              value={feedbackForm.concerns}
              onChange={(e) => setFeedbackForm((p) => ({ ...p, concerns: e.target.value }))}
              placeholder="Areas needing follow-up"
            />
            <label className="block text-sm">
              <span className="mb-1.5 block text-xs font-semibold text-slate-700">Private Reviewer Notes</span>
              <textarea
                rows={3}
                value={feedbackForm.notes}
                onChange={(e) => setFeedbackForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Never visible to candidates"
                className="w-full rounded-xl border border-slate-300 p-3 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
              />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setFeedbackTarget(null)}>Cancel</Button>
              <Button type="submit" isLoading={savingFeedback}>Save Feedback &amp; Complete</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
