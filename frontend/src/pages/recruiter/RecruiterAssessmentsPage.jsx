import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { assessmentsService } from '../../services/assessments.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { getSubjectLabel } from '../../utils/assessmentCatalog';
import { formatDateTime } from '../../utils/formatters';

export function RecruiterAssessmentsPage() {
  const toast = useToast();
  const [assessments, setAssessments] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [form, setForm] = useState({ assessmentId: '', candidateId: '', deadlineAt: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [aList, asnRes] = await Promise.all([
        assessmentsService.listRecruiterAssessments(),
        assessmentsService.listRecruiterAssignments({ limit: 50 }),
      ]);
      setAssessments(aList);
      setAssignments(asnRes.items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load hiring assessments.'));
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

  const handleAssign = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await assessmentsService.assignRecruiterAssessment(form.assessmentId, {
        candidateId: form.candidateId.trim(),
        deadlineAt: new Date(form.deadlineAt).toISOString(),
      });
      toast.success('Assessment assigned.');
      setForm({ assessmentId: '', candidateId: '', deadlineAt: '' });
      load();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Permission denied or candidate not linked to your organization.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ListSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Hiring Evaluation"
        title="Candidate Assessments"
        description="Assign published organization assessments to your applicants and monitor completion and scores (according to permissions set by your Organization Admin)."
      />

      <Card>
        <CardHeader title="Assign Assessment" description="Requires canAssignAssessments permission." />
        <CardBody>
          <form onSubmit={handleAssign} className="grid gap-3 sm:grid-cols-4">
            <select required value={form.assessmentId} onChange={(e) => setForm((p) => ({ ...p, assessmentId: e.target.value }))} className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm">
              <option value="">Select assessment</option>
              {assessments.map((a) => <option key={a._id} value={a._id}>{a.title} ({getSubjectLabel(a.subject)})</option>)}
            </select>
            <Input required placeholder="Applicant User ID" value={form.candidateId} onChange={(e) => setForm((p) => ({ ...p, candidateId: e.target.value }))} />
            <Input required type="datetime-local" value={form.deadlineAt} onChange={(e) => setForm((p) => ({ ...p, deadlineAt: e.target.value }))} />
            <Button type="submit" isLoading={saving}>Assign</Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Assignment Tracking" />
        <CardBody className="p-0">
          {assignments.length === 0 ? (
            <div className="p-8"><EmptyState icon={ClipboardCheck} title="No candidate assessments assigned" description="Assign a published organization assessment above." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr><th className="px-4 py-3">Candidate</th><th className="px-4 py-3">Assessment</th><th className="px-4 py-3">Deadline</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Score</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {assignments.map((asn) => (
                    <tr key={asn._id}>
                      <td className="px-4 py-3 font-semibold text-[#0B1020]">{asn.candidateId?.fullName || '—'}</td>
                      <td className="px-4 py-3">{asn.assessmentId?.title || '—'}</td>
                      <td className="px-4 py-3 tabular-nums">{formatDateTime(asn.deadlineAt)}</td>
                      <td className="px-4 py-3"><Badge tone={asn.effectiveStatus === 'completed' ? 'green' : asn.effectiveStatus === 'expired' ? 'red' : 'blue'}>{asn.effectiveStatus}</Badge></td>
                      <td className="px-4 py-3 tabular-nums">{asn.attemptId?.percentage != null ? `${asn.attemptId.percentage}% (${asn.attemptId.grade})` : '—'}</td>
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
