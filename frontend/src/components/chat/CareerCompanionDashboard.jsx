import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Cloud,
  Cpu,
  FileSearch,
  MessageSquarePlus,
  RefreshCw,
  Route,
  Sparkles,
  Target,
  Upload,
} from 'lucide-react';
import { intelligenceService } from '../../services/intelligence.service';
import { extractErrorMessage } from '../../services/api';
import { AnimatedProgressRing } from '../ui/MotionPrimitives';
import { CAREER_SHORTCUTS, CHAT_MODES } from './chatPrompts';

const CLOUD_DEVOPS_KEYWORDS = [
  'aws',
  'cloud',
  'devops',
  'docker',
  'kubernetes',
  'k8s',
  'terraform',
  'ansible',
  'jenkins',
  'ci/cd',
  'linux',
  'prometheus',
  'grafana',
  'azure',
  'gcp',
];

function statusLabel(status) {
  if (status === 'completed') return 'Completed';
  if (status === 'learning') return 'In Progress';
  return 'Not Started';
}

function statusPillClass(status) {
  if (status === 'completed') return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
  if (status === 'learning') return 'bg-blue-50 text-blue-700 ring-blue-200';
  return 'bg-slate-100 text-slate-600 ring-slate-200';
}

export function CareerCompanionDashboard({ user, onSendPrompt, disabled = false }) {
  const [analysis, setAnalysis] = useState(null);
  const [roadmaps, setRoadmaps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const fetchCareerContext = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [latestAnalysis, roadmapList] = await Promise.all([
        intelligenceService.getLatestAnalysis().catch((err) => {
          if (err?.response?.status === 404) return null;
          throw err;
        }),
        intelligenceService.listRoadmaps().catch((err) => {
          if (err?.response?.status === 404) return [];
          throw err;
        }),
      ]);
      setAnalysis(latestAnalysis || null);
      setRoadmaps(Array.isArray(roadmapList) ? roadmapList : []);
    } catch (err) {
      setLoadError(extractErrorMessage(err, 'Unable to load your Resume Intelligence snapshot.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) fetchCareerContext();
    });
    return () => {
      active = false;
    };
  }, [fetchCareerContext]);

  const firstName = useMemo(() => {
    const raw = String(user?.fullName || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'Candidate';
  }, [user?.fullName]);

  const extractedSkills = useMemo(
    () => (Array.isArray(analysis?.extractedData?.skills) ? analysis.extractedData.skills : []),
    [analysis]
  );

  const gap = analysis?.skillGapAnalysis || null;
  const lexical = analysis?.lexicalAnalysis || null;
  const hasRoleComparison = Boolean(
    analysis &&
      analysis.processingStatus === 'completed' &&
      analysis.analysisMode === 'role_comparison' &&
      gap
  );

  const missingRequired = useMemo(
    () => (Array.isArray(gap?.missingRequiredSkills) ? gap.missingRequiredSkills : []),
    [gap]
  );
  const missingPreferred = useMemo(
    () => (Array.isArray(gap?.missingPreferredSkills) ? gap.missingPreferredSkills : []),
    [gap]
  );

  const activeRoadmap = useMemo(() => {
    if (!roadmaps.length) return null;
    if (analysis?._id) {
      const exact = roadmaps.find((r) => String(r.analysisId) === String(analysis._id));
      if (exact) return exact;
    }
    return roadmaps[0];
  }, [roadmaps, analysis]);

  const roadmapStats = useMemo(() => {
    const items = Array.isArray(activeRoadmap?.items) ? activeRoadmap.items : [];
    const completed = items.filter((i) => i.status === 'completed').length;
    const learning = items.filter((i) => i.status === 'learning').length;
    const notStarted = items.filter((i) => i.status !== 'completed' && i.status !== 'learning').length;
    return { items, completed, learning, notStarted, total: items.length };
  }, [activeRoadmap]);

  const showCloudDevopsCard = useMemo(() => {
    const haystack = [
      analysis?.targetRole?.title || '',
      ...extractedSkills,
      ...missingRequired.map((m) => m?.skill || m),
      ...missingPreferred.map((m) => m?.skill || m),
    ]
      .join(' ')
      .toLowerCase();
    return !analysis || CLOUD_DEVOPS_KEYWORDS.some((kw) => haystack.includes(kw));
  }, [analysis, extractedSkills, missingRequired, missingPreferred]);

  const isMlMatcher = lexical?.matcherSource === 'ml_service_tfidf';
  const hasLexical =
    typeof lexical?.lexicalSimilarity === 'number' && Number.isFinite(lexical.lexicalSimilarity);
  const parserLabel =
    analysis?.parserSource === 'ml_service'
      ? 'FastAPI ML Parser'
      : analysis?.parserSource === 'ocr_parser'
        ? 'OCR Parser'
        : 'Node.js Fallback';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      {/* Career Overview Hero */}
      <section className="surface-midnight relative overflow-hidden rounded-2xl p-6 text-white shadow-[0_20px_50px_-24px_rgba(11,16,32,0.5)] sm:p-7">
        <div
          aria-hidden="true"
          className="hero-grid pointer-events-none absolute inset-0 opacity-40"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#DDEAFF]">
              <Briefcase className="h-3.5 w-3.5 text-[#7CA0FF]" />
              Career Strategy Workspace
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-[26px]">
              Welcome back, {firstName}
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-slate-300">
              {CHAT_MODES.career.tagline} Guidance in this workspace draws exclusively from your own
              authorized TalentIQ resume analysis and roadmap.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/candidate/intelligence"
              className="inline-flex items-center gap-2 rounded-xl bg-[#3563F6] px-4 py-2.5 text-xs font-semibold text-white shadow-[0_10px_24px_-10px_rgba(53,99,246,0.9)] transition hover:bg-[#2952DC]"
            >
              <FileSearch className="h-4 w-4" />
              Open Resume Intelligence
            </Link>
            <button
              type="button"
              onClick={fetchCareerContext}
              disabled={loading}
              title="Refresh resume intelligence summary"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {/* Error State */}
      {loadError && (
        <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
          <div className="flex-1">
            <p className="font-semibold">Could not load your career snapshot</p>
            <p className="mt-0.5">{loadError}</p>
          </div>
          <button
            type="button"
            onClick={fetchCareerContext}
            className="font-semibold text-rose-700 underline-offset-2 hover:underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* Resume Intelligence Summary */}
      {loading ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white lg:col-span-2" />
          <div className="h-48 animate-pulse rounded-2xl border border-slate-200 bg-white" />
        </div>
      ) : !analysis ? (
        <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-dashed border-[#3563F6]/35 bg-white p-6 shadow-2xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
              <Upload className="h-6 w-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0B1020]">
                No resume analysis on file yet
              </h3>
              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-600">
                Upload a PDF or DOCX resume in Resume Intelligence to unlock personalized skill-gap
                insights, target-role coverage indicators, and tailored career roadmaps here. You can
                still ask general career questions below.
              </p>
            </div>
          </div>
          <Link
            to="/candidate/intelligence"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0B1020] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#14234A]"
          >
            Upload &amp; Analyze Resume
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      ) : (
        <div className="grid gap-5 lg:grid-cols-3">
          {/* Left 2/3: Readiness + Skills */}
          <section className="space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs lg:col-span-2 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#EEF3FF] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#2952DC]">
                    <Target className="h-3 w-3" />
                    Resume Intelligence Snapshot
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                      isMlMatcher
                        ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                        : 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'
                    }`}
                  >
                    <Cpu className="h-3 w-3" />
                    {isMlMatcher ? 'FastAPI ML Service' : parserLabel}
                  </span>
                </div>
                <h3 className="mt-2 text-lg font-bold text-[#0B1020]">
                  {analysis.targetRole?.title || 'Extracted Resume Summary'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                  {analysis.extractedData?.wordCount ?? 0} words parsed · {extractedSkills.length}{' '}
                  canonical skills found
                </p>
              </div>
              <button
                type="button"
                disabled={disabled}
                onClick={() =>
                  onSendPrompt(
                    `Review my latest resume snapshot for ${
                      analysis.targetRole?.title || 'my target role'
                    } and recommend my top 3 highest-impact improvements.`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#3563F6]/30 bg-[#EEF3FF] px-3 py-1.5 text-xs font-semibold text-[#1E3FB8] transition hover:bg-[#DDEAFF] disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask Coach to Review
              </button>
            </div>

            {analysis.processingStatus !== 'completed' ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                Latest resume processing status is <strong>{analysis.processingStatus}</strong>. Open{' '}
                <Link to="/candidate/intelligence" className="font-semibold underline">
                  Resume Intelligence
                </Link>{' '}
                to upload a text-based PDF/DOCX or retry extraction before relying on readiness
                indicators.
              </div>
            ) : hasRoleComparison ? (
              <>
                {/* Readiness Indicators (clearly separated rule-based vs uncalibrated lexical) */}
                <div className="grid gap-4 rounded-xl border border-slate-200/80 bg-[#F5F7FC] p-4 sm:grid-cols-[auto_1fr]">
                  <div className="flex flex-col items-center justify-center sm:pr-2">
                    <AnimatedProgressRing
                      value={gap.matchScore ?? 0}
                      size={92}
                      strokeWidth={8}
                      label="Coverage"
                    />
                    <span className="mt-1.5 text-center text-[10px] font-medium text-slate-500">
                      Rule-based score
                    </span>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                        <span>Required Coverage</span>
                        <span className="font-bold text-[#0B1020] tabular-nums">
                          {gap.requiredCoverage?.matched ?? 0}/{gap.requiredCoverage?.total ?? 0} (
                          {gap.requiredCoverage?.percentage ?? 0}%)
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-[#3563F6]"
                          style={{ width: `${gap.requiredCoverage?.percentage ?? 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                        <span>Preferred Coverage</span>
                        <span className="font-bold text-[#0B1020] tabular-nums">
                          {gap.preferredCoverage?.matched ?? 0}/{gap.preferredCoverage?.total ?? 0}{' '}
                          ({gap.preferredCoverage?.percentage ?? 0}%)
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-emerald-500"
                          style={{ width: `${gap.preferredCoverage?.percentage ?? 0}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-white p-3 sm:col-span-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span className="font-medium text-slate-600">
                          TF-IDF Lexical Similarity{' '}
                          <span className="text-slate-400">(uncalibrated 0–1 score)</span>
                        </span>
                        <span className="font-bold text-[#0B1020] tabular-nums">
                          {hasLexical ? lexical.lexicalSimilarity.toFixed(4) : 'Not available'}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-4 text-slate-500">
                        Neither rule-based skill coverage nor lexical similarity is a calibrated
                        hiring probability. Missing skills simply lacked evidence in the uploaded
                        resume.
                      </p>
                    </div>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4 text-xs text-slate-600">
                Your resume is parsed, but no target role comparison is saved yet. Select a target
                role in{' '}
                <Link
                  to="/candidate/intelligence"
                  className="font-semibold text-[#2952DC] hover:underline"
                >
                  Resume Intelligence
                </Link>{' '}
                to compute rule-based skill coverage and gap analysis.
              </div>
            )}

            {/* Extracted & Missing Skills */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0B1020]">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  Skills Found in Resume ({extractedSkills.length})
                </p>
                {extractedSkills.length === 0 ? (
                  <p className="text-xs text-slate-400">No canonical skills extracted yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {extractedSkills.slice(0, 14).map((skill) => (
                      <span
                        key={skill}
                        className="rounded-full bg-[#EEF3FF] px-2.5 py-0.5 text-[11px] font-medium text-[#1E3FB8] ring-1 ring-[#BDD4FF]"
                      >
                        {skill}
                      </span>
                    ))}
                    {extractedSkills.length > 14 && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-500">
                        +{extractedSkills.length - 14} more
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0B1020]">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                  Not Found in Resume ({missingRequired.length + missingPreferred.length})
                </p>
                {missingRequired.length === 0 && missingPreferred.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {hasRoleComparison
                      ? 'All role skills have supporting evidence in your resume.'
                      : 'Run a target role comparison to see potential gaps.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {missingRequired.slice(0, 6).map((item) => {
                      const label = item?.skill || String(item);
                      return (
                        <button
                          key={`req-${label}`}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            onSendPrompt(
                              `"${label}" was not found in my resume for ${
                                analysis.targetRole?.title || 'my target role'
                              }. How can I build practical project evidence for it?`
                            )
                          }
                          title="Click to ask how to address this required skill gap"
                          className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100 disabled:opacity-50"
                        >
                          {label} · Req
                        </button>
                      );
                    })}
                    {missingPreferred.slice(0, 6).map((item) => {
                      const label = item?.skill || String(item);
                      return (
                        <button
                          key={`pref-${label}`}
                          type="button"
                          disabled={disabled}
                          onClick={() =>
                            onSendPrompt(
                              `Explain how "${label}" fits into ${
                                analysis.targetRole?.title || 'my target role'
                              } and suggest a beginner hands-on exercise.`
                            )
                          }
                          title="Click to ask about this preferred skill"
                          className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          {label} · Pref
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Right 1/3: Active Career Roadmap */}
          <section className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0B1020] text-[#DDEAFF]">
                  <Route className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0B1020]">Career Roadmap</h3>
                  <p className="text-[11px] text-slate-500">
                    {activeRoadmap?.targetRoleTitle || 'Saved learning milestones'}
                  </p>
                </div>
              </div>
            </div>

            {!activeRoadmap || roadmapStats.total === 0 ? (
              <div className="mt-5 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-[#F5F7FC] px-4 py-6 text-center">
                <p className="text-xs font-semibold text-slate-700">No saved roadmap yet</p>
                <p className="mt-1 text-[11px] leading-4 text-slate-500">
                  Generate a personalized learning roadmap inside Resume Intelligence to track your
                  skill progress here.
                </p>
                <Link
                  to="/candidate/intelligence"
                  className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#2952DC] hover:underline"
                >
                  Go to Resume Intelligence
                  <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-emerald-50 p-2">
                    <p className="text-base font-bold text-emerald-700 tabular-nums">
                      {roadmapStats.completed}
                    </p>
                    <p className="text-[10px] font-medium text-emerald-700/80">Completed</p>
                  </div>
                  <div className="rounded-lg bg-blue-50 p-2">
                    <p className="text-base font-bold text-blue-700 tabular-nums">
                      {roadmapStats.learning}
                    </p>
                    <p className="text-[10px] font-medium text-blue-700/80">In Progress</p>
                  </div>
                  <div className="rounded-lg bg-slate-100 p-2">
                    <p className="text-base font-bold text-slate-700 tabular-nums">
                      {roadmapStats.notStarted}
                    </p>
                    <p className="text-[10px] font-medium text-slate-600">Queued</p>
                  </div>
                </div>

                <ul className="mt-4 flex-1 space-y-2">
                  {roadmapStats.items.slice(0, 5).map((item, idx) => (
                    <li
                      key={item._id || `${item.skill}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-[#F5F7FC] px-3 py-2"
                    >
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() =>
                          onSendPrompt(
                            `Help me make progress on "${item.skill}" from my ${
                              activeRoadmap.targetRoleTitle || 'career'
                            } roadmap with concrete next steps and a mini-project idea.`
                          )
                        }
                        className="truncate text-left text-xs font-semibold text-[#0B1020] hover:text-[#2952DC] disabled:opacity-50"
                      >
                        {item.skill}
                      </button>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ${statusPillClass(
                          item.status
                        )}`}
                      >
                        {statusLabel(item.status)}
                      </span>
                    </li>
                  ))}
                </ul>

                <button
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onSendPrompt(
                      `Review my ${activeRoadmap.targetRoleTitle || 'current'} roadmap (${
                        roadmapStats.completed
                      } completed, ${roadmapStats.learning} in progress, ${
                        roadmapStats.notStarted
                      } not started) and give me a prioritized action sequence.`
                    )
                  }
                  className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1020] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#14234A] disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#7CA0FF]" />
                  Prioritize Roadmap with AI
                </button>
              </>
            )}
          </section>
        </div>
      )}

      {/* Focused Preparation Shortcuts */}
      <section className={`grid gap-4 ${showCloudDevopsCard ? 'md:grid-cols-3' : 'md:grid-cols-2'}`}>
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#2952DC]">
              <MessageSquarePlus className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0B1020]">Interview Preparation</h3>
              <p className="text-[11px] text-slate-500">Mock rounds, projects &amp; STAR stories</p>
            </div>
          </div>
          <div className="mt-3.5 space-y-2">
            {CAREER_SHORTCUTS.interview.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={disabled}
                onClick={() => onSendPrompt(item.prompt)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-[#F5F7FC] px-3 py-2 text-left text-xs font-medium text-[#0B1020] transition hover:border-[#3563F6]/45 hover:bg-[#EEF3FF] hover:text-[#1E3FB8] disabled:opacity-50"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0B1020] text-[#DDEAFF]">
              <Briefcase className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0B1020]">Job &amp; Internship Prep</h3>
              <p className="text-[11px] text-slate-500">Resumes, checklists &amp; role decoding</p>
            </div>
          </div>
          <div className="mt-3.5 space-y-2">
            {CAREER_SHORTCUTS.jobs.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={disabled}
                onClick={() => onSendPrompt(item.prompt)}
                className="flex w-full items-center justify-between rounded-xl border border-slate-200/80 bg-[#F5F7FC] px-3 py-2 text-left text-xs font-medium text-[#0B1020] transition hover:border-[#3563F6]/45 hover:bg-[#EEF3FF] hover:text-[#1E3FB8] disabled:opacity-50"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              </button>
            ))}
          </div>
        </div>

        {showCloudDevopsCard && (
          <div className="rounded-2xl border border-[#BDD4FF] bg-gradient-to-br from-[#EEF3FF] via-white to-[#F5F7FC] p-5 shadow-2xs">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3563F6] text-white">
                <Cloud className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#0B1020]">Cloud &amp; DevOps Path</h3>
                <p className="text-[11px] text-[#2952DC]">AWS, containers, CI/CD &amp; Linux</p>
              </div>
            </div>
            <div className="mt-3.5 space-y-2">
              {CAREER_SHORTCUTS.cloudDevops.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  disabled={disabled}
                  onClick={() => onSendPrompt(item.prompt)}
                  className="flex w-full items-center justify-between rounded-xl border border-[#BDD4FF]/80 bg-white px-3 py-2 text-left text-xs font-medium text-[#0B1020] transition hover:border-[#3563F6] hover:text-[#1E3FB8] disabled:opacity-50"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#3563F6]/70" />
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Career Suggested Prompts */}
      <section>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">
          Career Conversation Starters
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {CHAT_MODES.career.prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={disabled}
              onClick={() => onSendPrompt(prompt)}
              className="group rounded-xl border border-slate-200/90 bg-white px-4 py-3 text-left text-xs font-medium text-[#0B1020] shadow-2xs transition hover:-translate-y-0.5 hover:border-[#3563F6]/50 hover:bg-[#EEF3FF]/60 hover:shadow-sm disabled:opacity-50"
            >
              <span className="flex items-start justify-between gap-2">
                <span>{prompt}</span>
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-[#3563F6]" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
