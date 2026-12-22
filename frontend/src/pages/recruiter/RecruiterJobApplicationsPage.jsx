import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Columns3, FileText, List, Sparkles, Users } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Select';
import { StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Pagination } from '../../components/ui/Pagination';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { APPLICATION_STATUS_OPTIONS } from '../../utils/constants';
import { formatApplicationStatus, formatDate, getInitials } from '../../utils/formatters';

const PIPELINE_LANES = ['submitted', 'under_review', 'shortlisted', 'interview', 'hired', 'rejected', 'withdrawn'];

export function RecruiterJobApplicationsPage() {
  const { jobId } = useParams();
  const [job, setJob] = useState(null);
  const [apps, setApps] = useState([]);
  const [meta, setMeta] = useState({});
  const [statusFilter, setStatusFilter] = useState('');
  const [viewMode, setViewMode] = useState('pipeline');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [jobData, appResult] = await Promise.all([
        jobsService.getById(jobId),
        jobsService.listApplications(jobId, {
          page,
          limit: viewMode === 'pipeline' ? 100 : 15,
          status: statusFilter || undefined,
        }),
      ]);
      setJob(jobData);
      setApps(appResult.items);
      setMeta(appResult.meta);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load applications for this job.'));
    } finally {
      setLoading(false);
    }
  }, [jobId, page, statusFilter, viewMode]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadData();
    });
    return () => {
      active = false;
    };
  }, [loadData]);

  return (
    <div className="space-y-6">
      <Link
        to={`/recruiter/jobs/${jobId}`}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-[#0B1020]"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to job
      </Link>

      <PageBanner
        eyebrow="Applicant Pipeline"
        title={job?.title || 'Job Applicants'}
        description="Inspect applicants in Pipeline or List view, access verified resumes, and advance hiring stages."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Link to={`/recruiter/intelligence?jobId=${jobId}`}>
              <Button
                size="sm"
                className="bg-[#3563F6] text-white shadow-[0_8px_20px_-10px_rgba(53,99,246,0.9)] hover:bg-[#2952DC]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Rank &amp; Compare
              </Button>
            </Link>
            <div className="inline-flex rounded-xl border border-white/15 bg-white/10 p-1 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => {
                  setViewMode('pipeline');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  viewMode === 'pipeline' ? 'bg-white text-[#0B1020] shadow-xs' : 'text-slate-200 hover:text-white'
                }`}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Pipeline
              </button>
              <button
                type="button"
                onClick={() => {
                  setViewMode('list');
                  setPage(1);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  viewMode === 'list' ? 'bg-white text-[#0B1020] shadow-xs' : 'text-slate-200 hover:text-white'
                }`}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
            </div>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 tabular-nums">
          <span className="font-semibold text-[#0B1020]">{meta.total ?? apps.length}</span> total application
          {(meta.total ?? apps.length) === 1 ? '' : 's'}
        </p>
        <div className="w-52">
          <Select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            placeholder="All statuses"
            options={APPLICATION_STATUS_OPTIONS}
          />
        </div>
      </div>

      {loading ? (
        <ListSkeleton rows={4} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : apps.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No applicants found"
          description="No candidate applications match your current filter."
        />
      ) : viewMode === 'pipeline' ? (
        <div className="overflow-x-auto pb-2">
          <div className="grid min-w-[920px] grid-cols-4 gap-4 xl:grid-cols-5">
            {PIPELINE_LANES.filter((lane) => {
              if (statusFilter) return lane === statusFilter;
              return apps.some((a) => a.status === lane) || ['submitted', 'under_review', 'shortlisted', 'interview'].includes(lane);
            }).map((lane) => {
              const items = apps.filter((a) => a.status === lane);
              return (
                <div
                  key={lane}
                  className="flex flex-col rounded-2xl border border-slate-200/90 bg-white/75 p-3 shadow-2xs"
                >
                  <div className="mb-3 flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-[#0B1020]">
                      {formatApplicationStatus(lane)}
                    </span>
                    <span className="rounded-full bg-[#EEF3FF] px-2 py-0.5 text-[11px] font-semibold text-[#3563F6] tabular-nums">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 px-3 py-6 text-center text-xs text-slate-400">
                        Empty
                      </div>
                    ) : (
                      items.map((app) => {
                        const cand =
                          app.candidateId && typeof app.candidateId === 'object' ? app.candidateId : null;
                        const resume =
                          app.resumeId && typeof app.resumeId === 'object' ? app.resumeId : null;
                        return (
                          <Link
                            key={app._id}
                            to={`/recruiter/applications/${app._id}`}
                            className="block rounded-xl border border-slate-200 bg-white p-3.5 shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#3563F6]/50 hover:shadow-md"
                          >
                            <div className="flex items-center gap-2.5">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3563F6] to-[#121B35] text-[11px] font-semibold text-white">
                                {getInitials(cand?.fullName)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-[#0B1020]">
                                  {cand?.fullName || 'Candidate'}
                                </p>
                                <p className="truncate text-[11px] text-slate-500">
                                  {formatDate(app.appliedAt)}
                                </p>
                              </div>
                            </div>
                            {resume && (
                              <p className="mt-2.5 inline-flex max-w-full items-center gap-1 rounded-md bg-[#F5F7FC] px-2 py-1 text-[10px] font-medium text-slate-600">
                                <FileText className="h-3 w-3 shrink-0 text-[#3563F6]" />
                                <span className="truncate">{resume.originalFilename}</span>
                              </p>
                            )}
                          </Link>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Candidate</th>
                  <th className="px-5 py-3">Applied</th>
                  <th className="px-5 py-3">Resume</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {apps.map((app) => {
                  const cand =
                    app.candidateId && typeof app.candidateId === 'object' ? app.candidateId : null;
                  const resume =
                    app.resumeId && typeof app.resumeId === 'object' ? app.resumeId : null;
                  return (
                    <tr key={app._id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#0B1020]">
                          {cand?.fullName || 'Candidate'}
                        </p>
                        <p className="text-xs text-slate-500">{cand?.email || ''}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                        {formatDate(app.appliedAt)}
                      </td>
                      <td className="px-5 py-3.5 text-slate-600">
                        {resume ? resume.originalFilename : 'None'}
                      </td>
                      <td className="px-5 py-3.5">
                        <StatusBadge status={app.status} type="application" />
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          {cand?._id && (
                            <Link to={`/recruiter/candidates/${cand._id}`}>
                              <Button variant="ghost" size="sm">Profile</Button>
                            </Link>
                          )}
                          <Link to={`/recruiter/applications/${app._id}`}>
                            <Button variant="secondary" size="sm">Review</Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-5 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}
    </div>
  );
}
