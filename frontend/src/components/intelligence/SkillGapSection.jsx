import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Info,
  PlayCircle,
  Sparkles,
  Tag,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Spinner } from '../ui/Feedback';
import { AnimatedProgressRing } from '../ui/MotionPrimitives';

export function SkillGapSection({
  analysis,
  analyzing = false,
  onFindTutorials,
  onGenerateRoadmap,
  generatingRoadmap,
}) {
  if (analyzing) {
    return (
      <Card>
        <CardBody>
          <Spinner label="Analyzing skill gaps and fetching Python ML lexical similarity..." />
        </CardBody>
      </Card>
    );
  }

  const gap = analysis?.skillGapAnalysis;
  const lexical = analysis?.lexicalAnalysis || null;
  const role = analysis?.targetRole;

  if (!analysis) {
    return null;
  }

  if (analysis.processingStatus === 'ocr_required' || analysis.processingStatus === 'failed') {
    return (
      <Card className="border-amber-200 bg-amber-50/60">
        <CardBody className="flex flex-col items-start gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <h2 className="text-base font-bold text-[#0B1020]">
                {analysis.processingStatus === 'ocr_required'
                  ? 'Resume text could not be extracted automatically'
                  : 'Resume parsing failed'}
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-600">
                No evidence score was calculated because zero readable words were found in this
                file. Upload a text-based PDF/DOCX resume or retry with OCR enabled.
              </p>
            </div>
          </div>
          <Badge tone="amber">Analysis skipped</Badge>
        </CardBody>
      </Card>
    );
  }

  if (!gap || analysis.analysisMode !== 'role_comparison') {
    return null;
  }

  const reqCov = gap.requiredCoverage || { matched: 0, total: 0, percentage: 0 };
  const prefCov = gap.preferredCoverage || { matched: 0, total: 0, percentage: 0 };
  const matched = gap.matchedSkills || [];
  const missingReq = gap.missingRequiredSkills || [];
  const missingPref = gap.missingPreferredSkills || [];

  const isMlMatcher = lexical?.matcherSource === 'ml_service_tfidf';
  const hasLexicalScore =
    typeof lexical?.lexicalSimilarity === 'number' && Number.isFinite(lexical.lexicalSimilarity);
  const topTerms = Array.isArray(lexical?.topOverlappingTerms) ? lexical.topOverlappingTerms : [];
  const parserLabel =
    analysis.parserSource === 'ml_service'
      ? 'FastAPI ML Service'
      : analysis.parserSource === 'ocr_parser'
        ? 'OCR Parser'
        : 'Node.js Fallback';

  return (
    <div className="space-y-6">
      {/* Match Overview Hero Card */}
      <Card className="overflow-hidden border-0 shadow-[0_20px_60px_-24px_rgba(11,16,32,0.3)]">
        <div className="surface-midnight relative p-6 text-white sm:p-8">
          <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-45" />
          <div className="relative grid items-center gap-8 lg:grid-cols-[auto_1fr_auto]">
            <div className="flex justify-center">
              <AnimatedProgressRing
                value={gap.matchScore ?? 0}
                size={122}
                strokeWidth={9}
                dark
                label="Skill Coverage"
              />
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#C7C5FF]">
                    <Sparkles className="h-3 w-3" />
                    {role?.type === 'job_listing'
                      ? 'TalentIQ Job Listing'
                      : role?.type === 'custom'
                        ? 'Custom Target Role'
                        : 'Target Role Benchmark'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                      isMlMatcher
                        ? 'border-emerald-400/35 bg-emerald-500/20 text-emerald-200'
                        : 'border-amber-300/35 bg-amber-500/20 text-amber-200'
                    }`}
                  >
                    <Cpu className="h-3 w-3" />
                    {isMlMatcher ? 'FastAPI ML Service' : 'Node.js Fallback'}
                  </span>
                </div>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-white">
                  {role?.title || 'Target Role'}
                </h2>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-white/12 bg-white/[0.05] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Required Skills Found</span>
                    <span className="font-semibold text-white tabular-nums">
                      {reqCov.matched}/{reqCov.total} ({reqCov.percentage}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF] transition-all duration-500"
                      style={{ width: `${reqCov.percentage}%` }}
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-white/12 bg-white/[0.05] p-3.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Preferred Skills Found</span>
                    <span className="font-semibold text-white tabular-nums">
                      {prefCov.matched}/{prefCov.total} ({prefCov.percentage}%)
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-500"
                      style={{ width: `${prefCov.percentage}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 lg:items-end">
              <Button
                onClick={onGenerateRoadmap}
                isLoading={generatingRoadmap}
                disabled={missingReq.length === 0 && missingPref.length === 0}
                className="bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.9)] hover:bg-[#2952DC]"
              >
                <Sparkles className="h-4 w-4" />
                {missingReq.length === 0 && missingPref.length === 0
                  ? 'All Skills Matched'
                  : 'Generate Learning Roadmap'}
              </Button>
              <span className="text-[11px] text-slate-300/80">
                {missingReq.length + missingPref.length} potential gap
                {missingReq.length + missingPref.length === 1 ? '' : 's'} detected
              </span>
            </div>
          </div>
        </div>

        {/* Transparent Disclaimer */}
        <div className="flex items-start gap-2.5 border-t border-[#DDEAFF] bg-[#EEF3FF] px-6 py-3 text-xs leading-5 text-[#14234A]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#3563F6]" />
          <span>{gap.summaryNote}</span>
        </div>
      </Card>

      {/* Python ML Lexical TF-IDF Analysis Card */}
      <Card className="overflow-hidden border-[#DDEAFF]">
        <CardHeader
          title="TF-IDF Lexical Matching Signal"
          description="Computed separately from skill-coverage weighting using scikit-learn TF-IDF vectorization and cosine similarity."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">Parser: {parserLabel}</Badge>
              <Badge tone={isMlMatcher ? 'green' : 'amber'}>
                Matcher: {isMlMatcher ? 'FastAPI ML Service' : 'Node.js Fallback'}
              </Badge>
            </div>
          }
        />
        <CardBody className="space-y-5">
          <div className="grid gap-5 lg:grid-cols-[0.85fr_1.15fr]">
            {/* Uncalibrated Cosine Similarity Metric */}
            <div className="rounded-2xl border border-slate-200/90 bg-[#F5F7FC] p-5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Lexical Similarity (0–1)
                </span>
                {lexical?.isCalibratedPercentage === false && (
                  <Badge tone="amber">Uncalibrated</Badge>
                )}
              </div>

              <p className="mt-3 text-3xl font-bold tracking-tight text-[#0B1020] tabular-nums">
                {hasLexicalScore ? lexical.lexicalSimilarity.toFixed(4) : 'Unavailable'}
              </p>

              {hasLexicalScore && (
                <div className="mt-3">
                  <div className="h-2 overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF] transition-all duration-500"
                      style={{
                        width: `${Math.max(0, Math.min(100, lexical.lexicalSimilarity * 100))}%`,
                      }}
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400 tabular-nums">
                    <span>0.0 (no term overlap)</span>
                    <span>1.0 (identical terms)</span>
                  </div>
                </div>
              )}

              <p className="mt-3 flex items-start gap-1.5 text-[11px] leading-4 text-slate-600">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3563F6]" />
                <span>
                  This cosine similarity score measures lexical term overlap only. It is{' '}
                  <strong>not a hiring probability</strong> or calibrated match percentage.
                </span>
              </p>
            </div>

            {/* Overlapping Terms & Backend Explanation */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200/90 bg-white p-5">
              <div>
                <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <Tag className="h-3.5 w-3.5 text-[#3563F6]" />
                  Top Overlapping Terms ({topTerms.length})
                </h3>
                {topTerms.length > 0 ? (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {topTerms.map((term) => (
                      <span
                        key={term}
                        className="rounded-lg border border-[#DDEAFF] bg-[#EEF3FF] px-2.5 py-1 text-xs font-medium text-[#14234A]"
                      >
                        {term}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2.5 text-xs text-slate-500">
                    {isMlMatcher
                      ? 'No overlapping TF-IDF terms were returned for this comparison.'
                      : 'Top overlapping terms are unavailable while using the Node.js fallback matcher.'}
                  </p>
                )}
              </div>

              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs leading-5 ${
                  isMlMatcher
                    ? 'border-emerald-200/80 bg-emerald-50/50 text-emerald-900'
                    : 'border-amber-200/80 bg-amber-50/60 text-amber-900'
                }`}
              >
                {lexical?.explanation ||
                  (isMlMatcher
                    ? 'Calculated by the internal FastAPI TF-IDF matcher.'
                    : 'Rule-based Node.js fallback was used because the FastAPI ML service was not configured or unavailable for this analysis.')}
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Missing Required & Preferred Skill Gap Cards */}
      {(missingReq.length > 0 || missingPref.length > 0) && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader
              title={`Required Skills Not Found (${missingReq.length})`}
              description="High-priority skills with no matching evidence detected in your resume or profile."
            />
            <CardBody className="space-y-3">
              {missingReq.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  Every required skill for this role has matching evidence in your resume or profile.
                </div>
              ) : (
                missingReq.map((item) => (
                  <div
                    key={item.skill}
                    className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-4 transition hover:border-rose-300"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-rose-600" />
                        <h3 className="text-sm font-bold text-[#0B1020]">{item.skill}</h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone="red">High Priority</Badge>
                        <Badge tone="amber">Not found in resume</Badge>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-600">{item.explanation}</p>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-[11px] font-medium text-[#14234A]">
                        Goal: {item.learningObjective}
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onFindTutorials(item.skill)}
                        className="shrink-0"
                      >
                        <PlayCircle className="h-3.5 w-3.5 text-[#3563F6]" />
                        Tutorials
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title={`Preferred Skills Not Found (${missingPref.length})`}
              description="Nice-to-have skills that can strengthen your profile for this target role."
            />
            <CardBody className="space-y-3">
              {missingPref.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                  Every preferred skill for this role has matching evidence.
                </div>
              ) : (
                missingPref.map((item) => (
                  <div
                    key={item.skill}
                    className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 transition hover:border-amber-300"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        <h3 className="text-sm font-bold text-[#0B1020]">{item.skill}</h3>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone="blue">Medium Priority</Badge>
                        <Badge tone="amber">Not found in resume</Badge>
                      </div>
                    </div>
                    <p className="mt-2 text-xs leading-5 text-slate-600">{item.explanation}</p>
                    <div className="mt-3 flex justify-end">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => onFindTutorials(item.skill)}
                      >
                        <PlayCircle className="h-3.5 w-3.5 text-[#3563F6]" />
                        Tutorials
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* Matched Skills Evidence */}
      <Card>
        <CardHeader
          title={`Matched Skills & Evidence (${matched.length})`}
          description="Skills verified from your uploaded resume text and/or your saved TalentIQ profile."
        />
        <CardBody>
          {matched.length === 0 ? (
            <p className="text-sm text-slate-500">
              No target role skills were matched yet. Check that your resume uses clear skill names or update your TalentIQ profile.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {matched.map((item) => (
                <div
                  key={`${item.type}-${item.skill}`}
                  className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B1020]">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      {item.skill}
                    </span>
                    <Badge tone={item.type === 'required' ? 'green' : 'blue'}>
                      {item.type}
                    </Badge>
                  </div>
                  <p className="mt-1.5 text-xs leading-5 text-slate-600">{item.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
