import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Cpu, Download, FileText, Lock, Sparkles, User } from 'lucide-react';
import { applicationsService } from '../../services/applications.service';
import { recruiterIntelligenceService } from '../../services/recruiterIntelligence.service';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';
import { Select } from '../../components/ui/Select';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Button } from '../../components/ui/Button';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { RECRUITER_APPLICATION_TRANSITIONS } from '../../utils/constants';
import { formatApplicationStatus, formatDateTime, formatFileSize } from '../../utils/formatters';

export function RecruiterApplicationDetailPage() {
  const { applicationId } = useParams();
  const toast = useToast();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const [notes, setNotes] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [matchInsight, setMatchInsight] = useState(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await applicationsService.getById(applicationId);
      setApplication(data);
      setNotes(data.recruiterNotes || '');
      const allowed = RECRUITER_APPLICATION_TRANSITIONS[data.status] || [];
      setNextStatus(allowed[0] || '');

      const jobObjId = data?.jobId && typeof data.jobId === 'object' ? data.jobId._id : data?.jobId;
      if (jobObjId) {
        recruiterIntelligenceService
          .rankJobCandidates(jobObjId)
          .then((rankRes) => {
            const match = (rankRes?.candidates || []).find(
              (c) => String(c.applicationId) === String(applicationId)
            );
            setMatchInsight(match || null);
          })
          .catch(() => {
            setMatchInsight(null);
          });
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Application not found.'));
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadDetail();
    });
    return () => {
      active = false;
    };
  }, [loadDetail]);

  const handleStatusUpdate = async (e) => {
    e.preventDefault();
    if (!nextStatus) return;
    setUpdatingStatus(true);
    try {
      const updated = await applicationsService.updateStatus(applicationId, {
        status: nextStatus,
        note: statusNote.trim() || undefined,
      });
      setApplication((prev) => ({
        ...prev,
        ...updated,
        jobId: prev.jobId,
        candidateId: prev.candidateId,
        resumeId: prev.resumeId,
      }));
      setStatusNote('');
      const allowed = RECRUITER_APPLICATION_TRANSITIONS[updated.status] || [];
      setNextStatus(allowed[0] || '');
      toast.success(`Application moved to "${formatApplicationStatus(updated.status)}".`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update status.'));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handleSaveNotes = async (e) => {
    e.preventDefault();
    setSavingNotes(true);
    try {
      const updated = await applicationsService.updateNotes(applicationId, notes);
      setApplication((prev) => ({ ...prev, recruiterNotes: updated.recruiterNotes }));
      toast.success('Private recruiter notes saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save recruiter notes.'));
    } finally {
      setSavingNotes(false);
    }
  };

  const handleDownloadResume = async () => {
    const resume = application?.resumeId;
    if (!resume?._id) return;
    setDownloading(true);
    try {
      await resumesService.download(resume._id, resume.originalFilename);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to download resume.'));
    } finally {
      setDownloading(false);
    }
  };

  if (loading) return <Spinner label="Loading application..." />;
  if (error || !application) return <ErrorState message={error} onRetry={loadDetail} />;

  const job = application.jobId && typeof application.jobId === 'object' ? application.jobId : null;
  const candidate =
    application.candidateId && typeof application.candidateId === 'object'
      ? application.candidateId
      : null;
  const resume =
    application.resumeId && typeof application.resumeId === 'object' ? application.resumeId : null;
  const allowedTransitions = (RECRUITER_APPLICATION_TRANSITIONS[application.status] || []).map(
    (s) => ({ value: s, label: formatApplicationStatus(s) })
  );

  return (
    <div className="space-y-6">
      <Link
        to={job?._id ? `/recruiter/jobs/${job._id}/applications` : '/recruiter/jobs'}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to applicants
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {candidate?.fullName || 'Candidate Application'}
            </h1>
            <StatusBadge status={application.status} type="application" />
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {job?.title ? `${job.title} · ` : ''}
            {candidate?.email ? `${candidate.email} · ` : ''}
            Applied {formatDateTime(application.appliedAt)}
          </p>
        </div>

        {candidate?._id && (
          <Link to={`/recruiter/candidates/${candidate._id}`}>
            <Button variant="secondary" size="sm">
              <User className="h-4 w-4" />
              View Candidate Profile
            </Button>
          </Link>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {matchInsight && (
            <Card>
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-[#3563F6]" />
                    Candidate Matching Summary
                  </span>
                }
                action={
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      matchInsight.lexicalAnalysis?.matcherSource === 'ml_service_tfidf'
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                    }`}
                  >
                    <Cpu className="h-3 w-3" />
                    {matchInsight.lexicalAnalysis?.matcherSource === 'ml_service_tfidf'
                      ? 'FastAPI ML Service'
                      : 'Rule-based Fallback'}
                  </span>
                }
              />
              <CardBody className="space-y-4">
                <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-[#F5F7FC] p-3.5 sm:grid-cols-4">
                  <div>
                    <p className="text-[11px] text-slate-500">Skill Coverage</p>
                    <p className="mt-1 text-lg font-bold text-[#0B1020] tabular-nums">
                      {matchInsight.matching?.skillCoverageScore != null
                        ? `${matchInsight.matching.skillCoverageScore}%`
                        : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Required</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B1020] tabular-nums">
                      {matchInsight.matching?.requiredCoverage?.matched ?? 0}/
                      {matchInsight.matching?.requiredCoverage?.total ?? 0} (
                      {matchInsight.matching?.requiredCoverage?.percentage ?? 0}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">Preferred</p>
                    <p className="mt-1 text-sm font-semibold text-[#0B1020] tabular-nums">
                      {matchInsight.matching?.preferredCoverage?.matched ?? 0}/
                      {matchInsight.matching?.preferredCoverage?.total ?? 0} (
                      {matchInsight.matching?.preferredCoverage?.percentage ?? 0}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500">TF-IDF (uncalibrated)</p>
                    <p className="mt-1 text-lg font-bold text-[#0B1020] tabular-nums">
                      {typeof matchInsight.lexicalAnalysis?.lexicalSimilarity === 'number'
                        ? matchInsight.lexicalAnalysis.lexicalSimilarity.toFixed(4)
                        : '—'}
                    </p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[11px] font-semibold text-emerald-700">
                      Matched Skills ({matchInsight.matching?.matchedSkills?.length ?? 0})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(matchInsight.matching?.matchedSkills || []).length === 0 ? (
                        <span className="text-xs text-slate-400">None detected</span>
                      ) : (
                        matchInsight.matching.matchedSkills.map((m) => (
                          <span
                            key={`${m.type}-${m.skill}`}
                            className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200"
                          >
                            {m.skill}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-semibold text-rose-700">
                      Missing Required ({matchInsight.matching?.missingRequiredSkills?.length ?? 0})
                    </p>
                    <div className="flex flex-wrap gap-1">
                      {(matchInsight.matching?.missingRequiredSkills || []).length === 0 ? (
                        <span className="text-xs text-emerald-600">All required matched</span>
                      ) : (
                        matchInsight.matching.missingRequiredSkills.map((s) => (
                          <span
                            key={s}
                            className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200"
                          >
                            {s}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader title="Cover Letter" />
            <CardBody>
              {application.coverLetter ? (
                <p className="whitespace-pre-line text-sm leading-6 text-slate-700">
                  {application.coverLetter}
                </p>
              ) : (
                <p className="text-sm text-slate-500">No cover letter submitted.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Resume" />
            <CardBody>
              {resume ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{resume.originalFilename}</p>
                      <p className="text-xs text-slate-500">{formatFileSize(resume.fileSize)}</p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleDownloadResume}
                    isLoading={downloading}
                  >
                    <Download className="h-4 w-4" />
                    Download Resume
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No resume attached.</p>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Private Recruiter Notes"
              description={
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" />
                  Visible only to authorized members of your organization.
                </span>
              }
            />
            <CardBody>
              <form onSubmit={handleSaveNotes} className="space-y-3">
                <Textarea
                  rows={5}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Record screening feedback, strengths, or follow-up notes..."
                />
                <div className="flex justify-end">
                  <Button type="submit" size="sm" isLoading={savingNotes}>
                    Save Notes
                  </Button>
                </div>
              </form>
            </CardBody>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Update Status" />
            <CardBody>
              {allowedTransitions.length === 0 ? (
                <p className="text-sm text-slate-500">
                  This application is in a terminal state (
                  <span className="font-medium">{formatApplicationStatus(application.status)}</span>)
                  and cannot transition further.
                </p>
              ) : (
                <form onSubmit={handleStatusUpdate} className="space-y-3">
                  <Select
                    label="Next Status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value)}
                    options={allowedTransitions}
                  />
                  <Input
                    label="History Note (optional)"
                    value={statusNote}
                    onChange={(e) => setStatusNote(e.target.value)}
                    placeholder="Reason for status change"
                  />
                  <Button type="submit" className="w-full" isLoading={updatingStatus}>
                    Update Status
                  </Button>
                </form>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Status History" />
            <CardBody>
              <ol className="space-y-4">
                {(application.statusHistory || []).map((entry, idx) => (
                  <li key={idx} className="relative border-l-2 border-slate-200 pl-4">
                    <span className="absolute -left-[5px] top-1.5 h-2 w-2 rounded-full bg-blue-600" />
                    <p className="text-sm font-medium text-slate-900">
                      {formatApplicationStatus(entry.newStatus)}
                    </p>
                    <p className="text-[11px] uppercase tracking-wide text-slate-400">
                      by {entry.actorRole}
                    </p>
                    {entry.note && <p className="mt-1 text-xs text-slate-600">{entry.note}</p>}
                    <p className="mt-1 text-xs text-slate-400 tabular-nums">
                      {formatDateTime(entry.changedAt)}
                    </p>
                  </li>
                ))}
              </ol>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
