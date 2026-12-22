import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  BarChart3,
  Briefcase,
  CheckCircle2,
  Columns3,
  Cpu,
  Filter,
  GitCompare,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { recruiterIntelligenceService } from '../../services/recruiterIntelligence.service';
import { applicationsService } from '../../services/applications.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton, StatCard } from '../../components/ui/Feedback';
import { RECRUITER_APPLICATION_TRANSITIONS } from '../../utils/constants';
import { formatDate, getInitials } from '../../utils/formatters';

const LIFECYCLE_LABELS = {
  submitted: 'Applied',
  under_review: 'Under Review',
  shortlisted: 'Shortlisted',
  interview: 'Interview',
  hired: 'Selected',
  rejected: 'Rejected',
  withdrawn: 'Withdrawn',
};

const LIFECYCLE_TONE = {
  submitted: 'slate',
  under_review: 'blue',
  shortlisted: 'indigo',
  interview: 'amber',
  hired: 'green',
  rejected: 'red',
  withdrawn: 'slate',
};

const STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All statuses' },
  { value: 'submitted', label: 'Applied' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'shortlisted', label: 'Shortlisted' },
  { value: 'interview', label: 'Interview' },
  { value: 'hired', label: 'Selected' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'withdrawn', label: 'Withdrawn' },
];

const SORT_OPTIONS = [
  { value: 'skill_coverage', label: 'Skill Coverage (%)' },
  { value: 'lexical_similarity', label: 'Lexical Similarity (0–1)' },
  { value: 'experience', label: 'Experience (years)' },
  { value: 'applied_at', label: 'Applied Date' },
];

const INITIAL_FILTERS = {
  skills: '',
  minExperience: '',
  minCoverage: '',
  minSimilarity: '',
  status: '',
  sortBy: 'skill_coverage',
  sortOrder: 'desc',
};

function labelForStatus(status) {
  return LIFECYCLE_LABELS[status] || status || '—';
}

function validateFilters(filters) {
  if (filters.minExperience !== '') {
    const n = Number(filters.minExperience);
    if (!Number.isFinite(n) || n < 0 || n > 50) {
      return 'Minimum experience must be between 0 and 50 years.';
    }
  }
  if (filters.minCoverage !== '') {
    const n = Number(filters.minCoverage);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return 'Minimum skill coverage must be between 0 and 100%.';
    }
  }
  if (filters.minSimilarity !== '') {
    const n = Number(filters.minSimilarity);
    if (!Number.isFinite(n) || n < 0 || n > 1) {
      return 'Minimum lexical similarity must be between 0 and 1.';
    }
  }
  return '';
}

export function RecruiterIntelligencePage() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialJobParam = searchParams.get('jobId') || '';

  const [activeTab, setActiveTab] = useState(initialJobParam ? 'ranking' : 'analytics');
  const [analytics, setAnalytics] = useState(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(true);
  const [analyticsError, setAnalyticsError] = useState('');

  const [selectedJobId, setSelectedJobId] = useState(initialJobParam);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [filterError, setFilterError] = useState('');
  const [rankingData, setRankingData] = useState(null);
  const [loadingRankings, setLoadingRankings] = useState(false);
  const [rankingError, setRankingError] = useState('');

  const [compareIds, setCompareIds] = useState([]);
  const [comparisonData, setComparisonData] = useState(null);
  const [loadingCompare, setLoadingCompare] = useState(false);
  const [compareError, setCompareError] = useState('');

  const [updatingStatusId, setUpdatingStatusId] = useState(null);

  const loadAnalytics = useCallback(async () => {
    setLoadingAnalytics(true);
    setAnalyticsError('');
    try {
      const data = await recruiterIntelligenceService.getAnalytics();
      setAnalytics(data);
      setSelectedJobId((prev) => {
        if (prev) return prev;
        const firstWithApplicants = data?.jobBreakdown?.find((j) => j.applicants > 0);
        return firstWithApplicants?.jobId || data?.jobBreakdown?.[0]?.jobId || '';
      });
    } catch (err) {
      setAnalyticsError(extractErrorMessage(err, 'Unable to load recruiter intelligence analytics.'));
    } finally {
      setLoadingAnalytics(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadAnalytics();
    });
    return () => {
      active = false;
    };
  }, [loadAnalytics]);

  const loadRankings = useCallback(async (jobId, activeFilters = filters) => {
    if (!jobId) {
      setRankingData(null);
      return;
    }
    const validationMsg = validateFilters(activeFilters);
    if (validationMsg) {
      setFilterError(validationMsg);
      return;
    }
    setFilterError('');
    setLoadingRankings(true);
    setRankingError('');
    try {
      const data = await recruiterIntelligenceService.rankJobCandidates(jobId, activeFilters);
      setRankingData(data);
    } catch (err) {
      setRankingError(extractErrorMessage(err, 'Unable to evaluate candidates for this job.'));
    } finally {
      setLoadingRankings(false);
    }
  }, [filters]);

  useEffect(() => {
    if (!selectedJobId) return;
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadRankings(selectedJobId, INITIAL_FILTERS);
    });
    return () => {
      active = false;
    };
    // Trigger initial load cleanly when selectedJobId changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedJobId]);

  const handleSelectJob = (jobId, switchToRanking = false) => {
    setSelectedJobId(jobId);
    setCompareIds([]);
    setComparisonData(null);
    setCompareError('');
    setFilters(INITIAL_FILTERS);
    setFilterError('');
    if (jobId) {
      setSearchParams({ jobId });
    } else {
      setSearchParams({});
    }
    if (switchToRanking) setActiveTab('ranking');
  };

  const handleApplyFilters = (e) => {
    e.preventDefault();
    loadRankings(selectedJobId, filters);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setFilterError('');
    loadRankings(selectedJobId, INITIAL_FILTERS);
  };

  const toggleCompare = (applicationId) => {
    setCompareError('');
    setCompareIds((prev) => {
      if (prev.includes(applicationId)) {
        return prev.filter((id) => id !== applicationId);
      }
      if (prev.length >= 3) {
        toast.error('You can compare up to 3 candidates at a time.');
        return prev;
      }
      return [...prev, applicationId];
    });
  };

  const handleRunComparison = async () => {
    if (!selectedJobId || compareIds.length < 2) {
      setCompareError('Select 2 or 3 candidates to compare side by side.');
      return;
    }
    setLoadingCompare(true);
    setCompareError('');
    try {
      const data = await recruiterIntelligenceService.compareCandidates(selectedJobId, compareIds);
      setComparisonData(data);
      setActiveTab('compare');
    } catch (err) {
      setCompareError(extractErrorMessage(err, 'Unable to compare the selected candidates.'));
    } finally {
      setLoadingCompare(false);
    }
  };

  const handleLifecycleChange = async (applicationId, nextStatus) => {
    if (!applicationId || !nextStatus) return;
    setUpdatingStatusId(applicationId);
    try {
      await applicationsService.updateStatus(applicationId, { status: nextStatus });
      toast.success(`Candidate moved to ${labelForStatus(nextStatus)}.`);
      await Promise.all([loadRankings(selectedJobId, filters), loadAnalytics()]);
      if (comparisonData && compareIds.includes(applicationId)) {
        const refreshed = await recruiterIntelligenceService.compareCandidates(
          selectedJobId,
          compareIds
        );
        setComparisonData(refreshed);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update application status.'));
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const funnelStages = useMemo(() => {
    const byStatus = analytics?.applications?.byStatus || {};
    const total = analytics?.applications?.total || 0;
    const rows = [
      { key: 'applied', label: 'Applied', count: byStatus.applied || 0, color: 'bg-slate-400' },
      { key: 'underReview', label: 'Under Review', count: byStatus.underReview || 0, color: 'bg-sky-500' },
      { key: 'shortlisted', label: 'Shortlisted', count: byStatus.shortlisted || 0, color: 'bg-[#3563F6]' },
      { key: 'interview', label: 'Interview', count: byStatus.interview || 0, color: 'bg-amber-500' },
      { key: 'selected', label: 'Selected', count: byStatus.selected || 0, color: 'bg-emerald-500' },
      { key: 'rejected', label: 'Rejected', count: byStatus.rejected || 0, color: 'bg-rose-400' },
    ];
    return rows.map((row) => ({
      ...row,
      pct: total > 0 ? Math.round((row.count / total) * 100) : 0,
    }));
  }, [analytics]);

  const jobOptions = analytics?.jobBreakdown || [];

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Recruiter Intelligence"
        title="Candidate Evaluation & Hiring Analytics"
        description="Rank, explain, filter, compare (up to 3 candidates), and advance applicants using verified database records and FastAPI TF-IDF matching."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                loadAnalytics();
                if (selectedJobId) loadRankings(selectedJobId, filters);
              }}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
        }
      >
        {/* Tab Navigation */}
        <div
          role="tablist"
          aria-label="Recruiter Intelligence sections"
          className="inline-flex flex-wrap gap-1 rounded-xl border border-white/15 bg-white/[0.08] p-1"
        >
          {[
            { id: 'analytics', label: 'Analytics Overview', icon: BarChart3 },
            { id: 'ranking', label: 'Candidate Ranking', icon: Sparkles },
            {
              id: 'compare',
              label: `Compare (${compareIds.length}/3)`,
              icon: GitCompare,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#3563F6] text-white shadow-sm'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </PageBanner>

      {/* TAB 1: ANALYTICS OVERVIEW */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {loadingAnalytics ? (
            <ListSkeleton rows={4} />
          ) : analyticsError ? (
            <ErrorState message={analyticsError} onRetry={loadAnalytics} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <StatCard label="Total Jobs" value={analytics?.jobs?.total ?? 0} icon={Briefcase} tone="slate" />
                <StatCard label="Applicants" value={analytics?.applications?.total ?? 0} icon={Users} tone="blue" />
                <StatCard label="Shortlisted" value={analytics?.applications?.byStatus?.shortlisted ?? 0} icon={CheckCircle2} tone="blue" />
                <StatCard label="Interview" value={analytics?.applications?.byStatus?.interview ?? 0} icon={Columns3} tone="amber" />
                <StatCard label="Selected" value={analytics?.applications?.byStatus?.selected ?? 0} icon={CheckCircle2} tone="green" />
                <StatCard label="Rejected" value={analytics?.applications?.byStatus?.rejected ?? 0} icon={X} tone="slate" />
              </div>

              <div className="grid gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader
                    title="Application Pipeline Funnel"
                    description="Computed directly from your organization’s MongoDB application records."
                  />
                  <CardBody className="space-y-3.5">
                    {funnelStages.map((stage) => (
                      <div key={stage.key}>
                        <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                          <span>{stage.label}</span>
                          <span className="tabular-nums">
                            {stage.count} ({stage.pct}%)
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${stage.color}`}
                            style={{ width: `${stage.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader
                    title="Conversion Rates"
                    description="Share of active (non-withdrawn) applicants reaching each stage."
                  />
                  <CardBody className="grid gap-4 sm:grid-cols-3">
                    {[
                      {
                        label: 'Shortlist Rate',
                        value: `${analytics?.applications?.rates?.shortlistRate ?? 0}%`,
                        helper: 'Shortlisted, Interview or Selected',
                      },
                      {
                        label: 'Interview Rate',
                        value: `${analytics?.applications?.rates?.interviewRate ?? 0}%`,
                        helper: 'Reached Interview or Selected',
                      },
                      {
                        label: 'Selection Rate',
                        value: `${analytics?.applications?.rates?.selectionRate ?? 0}%`,
                        helper: 'Final Selected / Hired',
                      },
                    ].map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded-xl border border-slate-200/90 bg-[#F5F7FC] p-4"
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          {metric.label}
                        </p>
                        <p className="mt-2 text-2xl font-bold text-[#0B1020] tabular-nums">
                          {metric.value}
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">{metric.helper}</p>
                      </div>
                    ))}
                  </CardBody>
                </Card>
              </div>

              <Card>
                <CardHeader
                  title="Per-Job Hiring Breakdown"
                  description="Select a job to run explainable candidate ranking and side-by-side comparison."
                />
                {jobOptions.length === 0 ? (
                  <CardBody>
                    <EmptyState
                      icon={Briefcase}
                      title="No jobs in your organization yet"
                      description="Create and publish a job posting to start evaluating applicants."
                      action={
                        <Link to="/recruiter/jobs/create">
                          <Button size="sm">Create Job</Button>
                        </Link>
                      }
                    />
                  </CardBody>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Job</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Applicants</th>
                          <th className="px-4 py-3 text-right">Shortlisted</th>
                          <th className="px-4 py-3 text-right">Interview</th>
                          <th className="px-4 py-3 text-right">Selected</th>
                          <th className="px-5 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {jobOptions.map((job) => (
                          <tr key={job.jobId} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <p className="font-semibold text-[#0B1020]">{job.title}</p>
                              <p className="text-xs text-slate-500">{job.location}</p>
                            </td>
                            <td className="px-4 py-3 capitalize text-xs text-slate-600">
                              {job.status}
                            </td>
                            <td className="px-4 py-3 text-right font-semibold tabular-nums">
                              {job.applicants}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                              {job.shortlisted}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                              {job.interview}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                              {job.selected}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSelectJob(job.jobId, true)}
                              >
                                Rank Candidates
                              </Button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            </>
          )}
        </div>
      )}

      {/* TAB 2: CANDIDATE RANKING & FILTERING */}
      {activeTab === 'ranking' && (
        <div className="space-y-5">
          <Card>
            <CardBody className="space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex-1 max-w-md">
                  <label
                    htmlFor="intel-job-select"
                    className="mb-1.5 block text-xs font-semibold text-[#0B1020]"
                  >
                    Select Job Description
                  </label>
                  <select
                    id="intel-job-select"
                    value={selectedJobId}
                    onChange={(e) => handleSelectJob(e.target.value, false)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-[#0B1020] focus:border-[#3563F6] focus:outline-none focus:ring-3 focus:ring-[#3563F6]/15"
                  >
                    <option value="">Choose a job...</option>
                    {jobOptions.map((j) => (
                      <option key={j.jobId} value={j.jobId}>
                        {j.title} ({j.applicants} applicant{j.applicants === 1 ? '' : 's'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {rankingData?.summary && (
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold ${
                        rankingData.summary.mlEngineSource === 'ml_service_tfidf'
                          ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                          : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                      }`}
                    >
                      <Cpu className="h-3.5 w-3.5" />
                      {rankingData.summary.mlEngineSource === 'ml_service_tfidf'
                        ? 'FastAPI ML Service'
                        : 'Rule-based Fallback'}
                    </span>
                  )}

                  <Button
                    size="sm"
                    disabled={compareIds.length < 2 || loadingCompare}
                    isLoading={loadingCompare}
                    onClick={handleRunComparison}
                  >
                    <GitCompare className="h-3.5 w-3.5" />
                    Compare Selected ({compareIds.length}/3)
                  </Button>
                </div>
              </div>

              {/* Filter Form */}
              <form
                onSubmit={handleApplyFilters}
                className="grid gap-3 rounded-xl border border-slate-200/80 bg-[#F5F7FC] p-4 sm:grid-cols-2 lg:grid-cols-6"
              >
                <div className="lg:col-span-2">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Skills (matches ALL, comma-separated)
                  </label>
                  <input
                    type="text"
                    value={filters.skills}
                    onChange={(e) => setFilters((p) => ({ ...p, skills: e.target.value }))}
                    placeholder="e.g. Docker, Git (alias-aware)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#3563F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Min Exp (yrs)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.5"
                    value={filters.minExperience}
                    onChange={(e) => setFilters((p) => ({ ...p, minExperience: e.target.value }))}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#3563F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Min Coverage (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={filters.minCoverage}
                    onChange={(e) => setFilters((p) => ({ ...p, minCoverage: e.target.value }))}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#3563F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Min Similarity (0–1)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1"
                    step="0.05"
                    value={filters.minSimilarity}
                    onChange={(e) => setFilters((p) => ({ ...p, minSimilarity: e.target.value }))}
                    placeholder="0.0"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs focus:border-[#3563F6] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    Status
                  </label>
                  <select
                    value={filters.status}
                    onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs focus:border-[#3563F6] focus:outline-none"
                  >
                    {STATUS_FILTER_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2 lg:col-span-6">
                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-semibold text-slate-600">Sort by:</label>
                    <select
                      value={filters.sortBy}
                      onChange={(e) => setFilters((p) => ({ ...p, sortBy: e.target.value }))}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#3563F6] focus:outline-none"
                    >
                      {SORT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={filters.sortOrder}
                      onChange={(e) => setFilters((p) => ({ ...p, sortOrder: e.target.value }))}
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs focus:border-[#3563F6] focus:outline-none"
                    >
                      <option value="desc">High → Low</option>
                      <option value="asc">Low → High</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={handleResetFilters}>
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset
                    </Button>
                    <Button type="submit" size="sm" disabled={!selectedJobId || loadingRankings}>
                      <Filter className="h-3.5 w-3.5" />
                      Apply Filters
                    </Button>
                  </div>
                </div>
              </form>

              {filterError && (
                <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
                  {filterError}
                </div>
              )}

              {compareError && (
                <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-500" />
                  {compareError}
                </div>
              )}

              {/* Honest Methodology Notice */}
              <div className="flex items-start gap-2.5 rounded-xl border border-[#BDD4FF] bg-[#EEF3FF]/70 px-4 py-3 text-xs text-[#1E3FB8]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
                <span>
                  <strong>Transparent scoring:</strong> <em>Skill Coverage (%)</em> measures
                  canonical required (75%) and preferred (25%) skill overlap.{' '}
                  <em>TF-IDF Lexical Similarity (0–1)</em> reflects text overlap from FastAPI and is{' '}
                  <strong>not</strong> a calibrated hiring probability. Missing skills mean no
                  evidence was detected yet.
                </span>
              </div>
            </CardBody>
          </Card>

          {!selectedJobId ? (
            <EmptyState
              icon={Briefcase}
              title="Select a job to rank candidates"
              description="Choose one of your organization’s jobs above to evaluate applicants."
            />
          ) : loadingRankings ? (
            <ListSkeleton rows={4} />
          ) : rankingError ? (
            <ErrorState message={rankingError} onRetry={() => loadRankings(selectedJobId, filters)} />
          ) : !rankingData || rankingData.candidates.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No matching candidates found"
              description="Adjust your filters or wait for candidates to apply to this job."
            />
          ) : (
            <div className="space-y-4">
              {rankingData.candidates.map((entry) => {
                const isSelected = compareIds.includes(entry.applicationId);
                const allowedTransitions =
                  RECRUITER_APPLICATION_TRANSITIONS[entry.application.status] || [];
                const reqCov = entry.matching.requiredCoverage;
                const prefCov = entry.matching.preferredCoverage;
                const hasLexical = typeof entry.lexicalAnalysis.lexicalSimilarity === 'number';
                const hasCoverage = typeof entry.matching.skillCoverageScore === 'number';

                return (
                  <Card
                    key={entry.applicationId}
                    className={`transition ${
                      isSelected ? 'ring-2 ring-[#3563F6] border-[#3563F6]' : ''
                    }`}
                  >
                    <CardBody className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleCompare(entry.applicationId)}
                            aria-label={`Select ${entry.candidate.fullName} for comparison`}
                            className="mt-2.5 h-4 w-4 rounded border-slate-300 text-[#3563F6] focus:ring-[#3563F6]"
                          />
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#3563F6] to-[#121B35] text-xs font-bold text-white">
                            #{entry.rank}
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-base font-bold text-[#0B1020]">
                                {entry.candidate.fullName}
                              </h3>
                              <Badge tone={LIFECYCLE_TONE[entry.application.status] || 'slate'}>
                                {labelForStatus(entry.application.status)}
                              </Badge>
                              {!entry.evidence.hasEvidence && (
                                <Badge tone="amber">No resume/profile evidence</Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {entry.candidate.headline || 'Candidate'} ·{' '}
                              {entry.candidate.location || 'Location not listed'} · Exp:{' '}
                              <span className="font-semibold text-slate-700">
                                {entry.candidate.experienceYears != null
                                  ? `${entry.candidate.experienceYears} yrs`
                                  : 'Not listed'}
                              </span>{' '}
                              · Applied {formatDate(entry.application.appliedAt)}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Update status for ${entry.candidate.fullName}`}
                            disabled={updatingStatusId === entry.applicationId || allowedTransitions.length === 0}
                            value={entry.application.status}
                            onChange={(e) =>
                              handleLifecycleChange(entry.applicationId, e.target.value)
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0B1020] focus:border-[#3563F6] focus:outline-none disabled:opacity-60"
                          >
                            <option value={entry.application.status}>
                              {labelForStatus(entry.application.status)}
                            </option>
                            {allowedTransitions.map((st) => (
                              <option key={st} value={st}>
                                Move → {labelForStatus(st)}
                              </option>
                            ))}
                          </select>

                          <Link to={`/recruiter/candidates/${entry.candidateId}`}>
                            <Button variant="ghost" size="sm">Profile</Button>
                          </Link>
                          <Link to={`/recruiter/applications/${entry.applicationId}`}>
                            <Button variant="secondary" size="sm">Review</Button>
                          </Link>
                        </div>
                      </div>

                      {/* Scores Grid */}
                      <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-[#F5F7FC] p-3.5 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <p className="text-[11px] font-medium text-slate-500">
                            Skill Coverage (rule-based)
                          </p>
                          <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">
                            {hasCoverage ? `${entry.matching.skillCoverageScore}%` : '—'}
                          </p>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>Required</span>
                            <span className="font-semibold tabular-nums">
                              {reqCov.matched}/{reqCov.total} ({reqCov.percentage}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-[#3563F6]"
                              style={{ width: `${reqCov.percentage}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-600">
                            <span>Preferred</span>
                            <span className="font-semibold tabular-nums">
                              {prefCov.matched}/{prefCov.total} ({prefCov.percentage}%)
                            </span>
                          </div>
                          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${prefCov.percentage}%` }}
                            />
                          </div>
                        </div>

                        <div>
                          <p className="text-[11px] font-medium text-slate-500">
                            TF-IDF Similarity (uncalibrated)
                          </p>
                          <p className="mt-1 text-xl font-bold text-[#0B1020] tabular-nums">
                            {hasLexical ? entry.lexicalAnalysis.lexicalSimilarity.toFixed(4) : '—'}
                          </p>
                          {entry.lexicalAnalysis.topOverlappingTerms?.length > 0 && (
                            <p className="mt-0.5 truncate text-[10px] text-slate-500">
                              Terms: {entry.lexicalAnalysis.topOverlappingTerms.slice(0, 4).join(', ')}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Matched & Missing Skills */}
                      <div className="grid gap-3 md:grid-cols-3">
                        <div>
                          <p className="mb-1.5 text-[11px] font-semibold text-emerald-700">
                            Matched Skills ({entry.matching.matchedSkills.length})
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {entry.matching.matchedSkills.length === 0 ? (
                              <span className="text-xs text-slate-400">None detected</span>
                            ) : (
                              entry.matching.matchedSkills.map((m) => (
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
                          <p className="mb-1.5 text-[11px] font-semibold text-rose-700">
                            Missing Required ({entry.matching.missingRequiredSkills.length})
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {entry.matching.missingRequiredSkills.length === 0 ? (
                              <span className="text-xs text-emerald-600">All required matched</span>
                            ) : (
                              entry.matching.missingRequiredSkills.map((s) => (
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

                        <div>
                          <p className="mb-1.5 text-[11px] font-semibold text-amber-800">
                            Missing Preferred ({entry.matching.missingPreferredSkills.length})
                          </p>
                          <div className="flex flex-wrap gap-1">
                            {entry.matching.missingPreferredSkills.length === 0 ? (
                              <span className="text-xs text-slate-400">None missing</span>
                            ) : (
                              entry.matching.missingPreferredSkills.map((s) => (
                                <span
                                  key={s}
                                  className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200"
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
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: SIDE-BY-SIDE CANDIDATE COMPARISON */}
      {activeTab === 'compare' && (
        <div className="space-y-5">
          {!comparisonData ? (
            <EmptyState
              icon={GitCompare}
              title="Select 2 or 3 candidates to compare"
              description="Go to Candidate Ranking, tick up to 3 candidate checkboxes, and click Compare Selected."
              action={
                <Button size="sm" onClick={() => setActiveTab('ranking')}>
                  Go to Candidate Ranking
                </Button>
              }
            />
          ) : (
            <Card>
              <CardHeader
                title={`Comparing ${comparisonData.candidates.length} Candidates — ${comparisonData.job.title}`}
                description="Shared skills appear across all selected candidates; unique skills differentiate each applicant."
                action={
                  <Button variant="secondary" size="sm" onClick={() => setActiveTab('ranking')}>
                    Modify Selection
                  </Button>
                }
              />
              <CardBody className="space-y-5">
                {comparisonData.sharedSkills.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-[#0B1020]">
                      Shared Skills Across All Selected ({comparisonData.sharedSkills.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {comparisonData.sharedSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-[#EEF3FF] px-2.5 py-0.5 text-xs font-medium text-[#1E3FB8] ring-1 ring-[#BDD4FF]"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50">
                        <th className="w-48 px-4 py-3 font-semibold text-slate-600">Metric</th>
                        {comparisonData.candidates.map((c) => (
                          <th key={c.applicationId} className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0B1020] text-[10px] font-bold text-white">
                                {getInitials(c.candidate.fullName)}
                              </span>
                              <div>
                                <p className="font-bold text-[#0B1020]">{c.candidate.fullName}</p>
                                <p className="text-[11px] font-normal text-slate-500">
                                  {c.candidate.headline || 'Candidate'}
                                </p>
                              </div>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Application Status</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3">
                            <Badge tone={LIFECYCLE_TONE[c.application.status] || 'slate'}>
                              {labelForStatus(c.application.status)}
                            </Badge>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Skill Coverage (%)</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3 font-bold text-[#0B1020] tabular-nums">
                            {c.matching.skillCoverageScore != null
                              ? `${c.matching.skillCoverageScore}%`
                              : '—'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Required Coverage</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3 tabular-nums">
                            {c.matching.requiredCoverage.matched}/{c.matching.requiredCoverage.total} (
                            {c.matching.requiredCoverage.percentage}%)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Preferred Coverage</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3 tabular-nums">
                            {c.matching.preferredCoverage.matched}/{c.matching.preferredCoverage.total} (
                            {c.matching.preferredCoverage.percentage}%)
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">
                          TF-IDF Similarity <span className="text-[11px] font-normal text-slate-400">(uncalibrated)</span>
                        </td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3 font-semibold tabular-nums">
                            {c.lexicalAnalysis.lexicalSimilarity != null
                              ? c.lexicalAnalysis.lexicalSimilarity.toFixed(4)
                              : '—'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Experience</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3">
                            {c.candidate.experienceYears != null
                              ? `${c.candidate.experienceYears} years`
                              : 'Not listed'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Education</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3 text-slate-600">
                            {c.candidate.educationSummary || 'Not listed'}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-emerald-700">Unique Skills</td>
                        {comparisonData.candidates.map((c) => {
                          const uniq =
                            comparisonData.uniqueSkillsByApplicationId?.[c.applicationId] || [];
                          return (
                            <td key={c.applicationId} className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {uniq.length === 0 ? (
                                  <span className="text-slate-400">—</span>
                                ) : (
                                  uniq.map((s) => (
                                    <span
                                      key={s}
                                      className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-200"
                                    >
                                      {s}
                                    </span>
                                  ))
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-rose-700">Missing Required</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3">
                            <div className="flex flex-wrap gap-1">
                              {c.matching.missingRequiredSkills.length === 0 ? (
                                <span className="text-emerald-600">None</span>
                              ) : (
                                c.matching.missingRequiredSkills.map((s) => (
                                  <span
                                    key={s}
                                    className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200"
                                  >
                                    {s}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="px-4 py-3 font-semibold text-slate-700">Review</td>
                        {comparisonData.candidates.map((c) => (
                          <td key={c.applicationId} className="px-4 py-3">
                            <Link to={`/recruiter/applications/${c.applicationId}`}>
                              <Button variant="secondary" size="sm">Open Application</Button>
                            </Link>
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
