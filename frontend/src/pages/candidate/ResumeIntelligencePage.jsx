import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Briefcase,
  CheckCircle2,
  FileText,
  FolderGit2,
  GraduationCap,
  Sparkles,
  Target,
  UploadCloud,
} from 'lucide-react';
import { resumesService } from '../../services/resumes.service';
import { intelligenceService } from '../../services/intelligence.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Input } from '../../components/ui/Input';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { SkillGapSection } from '../../components/intelligence/SkillGapSection';
import { YoutubeRecommendationsPanel } from '../../components/intelligence/YoutubeRecommendationsPanel';
import { LearningRoadmapSection } from '../../components/intelligence/LearningRoadmapSection';
import { formatDateTime, formatFileSize } from '../../utils/formatters';

function parseCommaList(value) {
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function ResumeIntelligencePage() {
  const toast = useToast();
  const fileInputRef = useRef(null);
  const youtubeRef = useRef(null);

  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');

  const [resume, setResume] = useState(null);
  const [presetRoles, setPresetRoles] = useState([]);
  const [jobListings, setJobListings] = useState([]);
  const [analysis, setAnalysis] = useState(null);
  const [roadmap, setRoadmap] = useState(null);

  // Actions state
  const [uploading, setUploading] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [ocrRunning, setOcrRunning] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [generatingRoadmap, setGeneratingRoadmap] = useState(false);
  const [updatingItemId, setUpdatingItemId] = useState('');

  // Target role selection
  const [roleMode, setRoleMode] = useState('preset'); // 'preset' | 'job' | 'custom'
  const [selectedRoleKey, setSelectedRoleKey] = useState('');
  const [selectedJobId, setSelectedJobId] = useState('');
  const [customTitle, setCustomTitle] = useState('');
  const [customRequired, setCustomRequired] = useState('');
  const [customPreferred, setCustomPreferred] = useState('');
  const [includeProfileSkills, setIncludeProfileSkills] = useState(true);

  // YouTube state
  const [ytLevel, setYtLevel] = useState('beginner');
  const [ytSkill, setYtSkill] = useState('');
  const [ytLoading, setYtLoading] = useState(false);
  const [ytError, setYtError] = useState('');
  const [ytResult, setYtResult] = useState(null);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setPageError('');
    try {
      const [rolesRes, resumeRes, latestRes, roadmapsRes] = await Promise.allSettled([
        intelligenceService.listTargetRoles(),
        resumesService.getMine(),
        intelligenceService.getLatestAnalysis(),
        intelligenceService.listRoadmaps(),
      ]);

      if (rolesRes.status === 'fulfilled') {
        const presets = rolesRes.value.presetRoles || [];
        const jobs = rolesRes.value.jobListings || [];
        setPresetRoles(presets);
        setJobListings(jobs);
        if (presets.length > 0) {
          setSelectedRoleKey((prev) => prev || presets[0].key);
        }
        if (jobs.length > 0) {
          setSelectedJobId((prev) => prev || jobs[0]._id);
        }
      } else {
        throw rolesRes.reason;
      }

      if (resumeRes.status === 'fulfilled') {
        setResume(resumeRes.value);
      } else {
        setResume(null);
      }

      if (latestRes.status === 'fulfilled') {
        setAnalysis(latestRes.value);
      } else {
        setAnalysis(null);
      }

      if (roadmapsRes.status === 'fulfilled' && Array.isArray(roadmapsRes.value)) {
        setRoadmap(roadmapsRes.value[0] || null);
      }
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404) {
        setPageError(
          'The backend endpoint /api/v1/intelligence/roles returned 404. Please restart the TalentIQ backend server so the Resume Intelligence routes are loaded.'
        );
      } else if (status === 403) {
        setPageError(
          'Resume Intelligence is restricted to Candidate accounts. Please sign in with a candidate account.'
        );
      } else {
        setPageError(extractErrorMessage(err, 'Unable to load Resume Intelligence workspace.'));
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadWorkspace();
    });
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  const handleUploadAndParse = async (file) => {
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      toast.error('Only PDF and DOCX files are accepted.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('File exceeds the 5 MB size limit.');
      return;
    }

    setUploading(true);
    try {
      const saved = await resumesService.upload(file);
      setResume(saved);
      toast.success('Resume uploaded. Extracting skills & sections...');
      const parsed = await intelligenceService.parseResume(saved._id);
      setAnalysis(parsed);
      if (parsed.processingStatus === 'ocr_required' || parsed.processingStatus === 'failed') {
        toast.error(
          parsed.parserWarnings?.[0] || 'Resume uploaded, but no readable text could be extracted.'
        );
      } else {
        toast.success('Resume parsed successfully.');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to upload and parse resume.'));
    } finally {
      setUploading(false);
    }
  };

  const handleParseCurrent = async ({ forceOcr = false } = {}) => {
    if (!resume?._id) {
      toast.error('Upload a PDF or DOCX resume first.');
      return;
    }
    if (forceOcr) setOcrRunning(true);
    else setParsing(true);
    try {
      const parsed = await intelligenceService.parseResume(resume._id, { forceOcr });
      setAnalysis(parsed);
      if (parsed.processingStatus === 'ocr_required' || parsed.processingStatus === 'failed') {
        toast.error(
          parsed.parserWarnings?.[0] || 'Could not extract readable text from this resume.'
        );
      } else {
        toast.success(
          parsed.parserSource === 'ocr_parser'
            ? 'OCR extraction completed.'
            : 'Resume extracted successfully.'
        );
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Resume parsing failed.'));
    } finally {
      setParsing(false);
      setOcrRunning(false);
    }
  };

  const handleAnalyze = async () => {
    if (!resume?._id) {
      toast.error('Please upload a PDF or DOCX resume before analyzing.');
      return;
    }

    let payload;
    if (roleMode === 'preset') {
      if (!selectedRoleKey) {
        toast.error('Select a target role.');
        return;
      }
      payload = {
        resumeId: resume._id,
        targetRoleKey: selectedRoleKey,
        includeProfileSkills,
      };
    } else if (roleMode === 'job') {
      if (!selectedJobId) {
        toast.error('Select a published TalentIQ job listing.');
        return;
      }
      payload = {
        resumeId: resume._id,
        jobId: selectedJobId,
        includeProfileSkills,
      };
    } else {
      const reqSkills = parseCommaList(customRequired);
      const prefSkills = parseCommaList(customPreferred);
      if (!customTitle.trim() || (reqSkills.length === 0 && prefSkills.length === 0)) {
        toast.error('Enter a role title and at least one skill (comma-separated).');
        return;
      }
      payload = {
        resumeId: resume._id,
        customRole: {
          title: customTitle.trim(),
          requiredSkills: reqSkills,
          preferredSkills: prefSkills,
        },
        includeProfileSkills,
      };
    }

    setAnalyzing(true);
    try {
      const result = await intelligenceService.analyzeSkillGap(payload);
      setAnalysis(result);
      if (result.processingStatus === 'ocr_required' || result.processingStatus === 'failed') {
        toast.error('No readable text extracted from resume; skill score was not computed.');
      } else {
        toast.success('Skill gap analysis completed.');
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Skill gap analysis failed.'));
    } finally {
      setAnalyzing(false);
    }
  };

  const fetchYoutube = async (skill, level = ytLevel) => {
    if (!skill) return;
    setYtSkill(skill);
    setYtLoading(true);
    setYtError('');
    try {
      const data = await intelligenceService.searchYoutube({
        skill,
        level,
        maxResults: 4,
      });
      setYtResult(data);
    } catch (err) {
      setYtError(extractErrorMessage(err, 'Unable to load YouTube tutorials.'));
    } finally {
      setYtLoading(false);
    }
  };

  const handleFindTutorials = (skill) => {
    youtubeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    fetchYoutube(skill, ytLevel);
  };

  const handleLevelChange = (nextLevel) => {
    setYtLevel(nextLevel);
    if (ytSkill) {
      fetchYoutube(ytSkill, nextLevel);
    }
  };

  const handleGenerateRoadmap = async () => {
    if (!analysis?._id) return;
    setGeneratingRoadmap(true);
    try {
      const saved = await intelligenceService.generateRoadmap({
        analysisId: analysis._id,
        level: ytLevel,
        maxVideosPerSkill: 3,
      });
      setRoadmap(saved);
      toast.success('Learning roadmap generated with YouTube recommendations.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to generate learning roadmap.'));
    } finally {
      setGeneratingRoadmap(false);
    }
  };

  const handleUpdateRoadmapStatus = async (roadmapId, itemId, status) => {
    setUpdatingItemId(itemId);
    try {
      const updated = await intelligenceService.updateRoadmapItem(roadmapId, itemId, { status });
      setRoadmap(updated);
      toast.success(`Progress updated to ${status.replace('_', ' ')}.`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update learning progress.'));
    } finally {
      setUpdatingItemId('');
    }
  };

  if (loading) return <Spinner label="Loading Resume Intelligence workspace..." />;
  if (pageError) return <ErrorState message={pageError} onRetry={loadWorkspace} />;

  const extracted = analysis?.extractedData;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="AI-Ready Career Intelligence"
        title="Resume Intelligence & Skill Gaps"
        description="Parse your PDF or DOCX resume, compare detected skills against a real TalentIQ job or target role, and build a trackable YouTube learning roadmap."
        action={
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                await handleUploadAndParse(file);
                e.target.value = '';
              }}
              className="hidden"
            />
            <Button
              variant="secondary"
              isLoading={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="border-white/20 bg-white/10 text-white hover:bg-white/20"
            >
              <UploadCloud className="h-4 w-4" />
              {resume ? 'Upload New Resume' : 'Upload Resume'}
            </Button>
            {resume && (
              <Button
                isLoading={parsing}
                onClick={() => handleParseCurrent({ forceOcr: false })}
                className="bg-[#3563F6] text-white hover:bg-[#2952DC]"
              >
                <Sparkles className="h-4 w-4" />
                Parse Resume
              </Button>
            )}
          </div>
        }
      />

      {/* Row 1: Resume Status & Target Role Selector */}
      <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
        <Card>
          <CardHeader
            title="Resume Status"
            description="Stored securely in TalentIQ private storage and parsed server-side."
          />
          <CardBody className="space-y-4">
            {resume ? (
              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#0B1020]">
                      {resume.originalFilename}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {formatFileSize(resume.fileSize)} · Uploaded {formatDateTime(resume.uploadedAt)}
                    </p>
                  </div>
                </div>

                {analysis && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-3">
                    <Badge
                      tone={
                        analysis.processingStatus === 'completed'
                          ? 'green'
                          : analysis.processingStatus === 'ocr_required' ||
                              analysis.processingStatus === 'failed'
                            ? 'red'
                            : 'amber'
                      }
                    >
                      {ocrRunning
                        ? 'OCR Processing...'
                        : analysis.processingStatus === 'completed'
                          ? 'Parsing Completed'
                          : analysis.processingStatus === 'ocr_required'
                            ? 'OCR Required'
                            : analysis.processingStatus === 'failed'
                              ? 'Parsing Failed'
                              : 'Partial Extract'}
                    </Badge>
                    <Badge tone="indigo">
                      Parser:{' '}
                      {analysis.parserSource === 'ocr_parser'
                        ? 'OCR Parser'
                        : analysis.parserSource === 'ml_service'
                          ? 'FastAPI ML Service'
                          : 'Node.js Fallback'}
                    </Badge>
                    {analysis.analysisMode === 'role_comparison' && (
                      <Badge
                        tone={
                          analysis.lexicalAnalysis?.matcherSource === 'ml_service_tfidf'
                            ? 'green'
                            : 'amber'
                        }
                      >
                        Matcher:{' '}
                        {analysis.lexicalAnalysis?.matcherSource === 'ml_service_tfidf'
                          ? 'FastAPI ML Service'
                          : 'Node.js Fallback'}
                      </Badge>
                    )}
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      {extracted?.wordCount || 0} words · {(extracted?.skills || []).length} skills
                    </span>
                    {resume?.mimeType === 'application/pdf' &&
                      (analysis.processingStatus === 'ocr_required' ||
                        analysis.processingStatus === 'partial' ||
                        analysis.processingStatus === 'failed') && (
                        <Button
                          size="sm"
                          variant="secondary"
                          isLoading={ocrRunning}
                          onClick={() => handleParseCurrent({ forceOcr: true })}
                          className="ml-auto"
                        >
                          Retry OCR
                        </Button>
                      )}
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 bg-[#F5F7FC] p-6 text-center">
                <FileText className="mx-auto h-7 w-7 text-slate-400" />
                <p className="mt-2 text-sm font-semibold text-[#0B1020]">No resume uploaded yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Upload a PDF or DOCX (max 5 MB) to extract skills and run gap analysis.
                </p>
                <Button
                  size="sm"
                  className="mt-4 bg-[#3563F6] text-white hover:bg-[#2952DC]"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadCloud className="h-4 w-4" />
                  Select PDF / DOCX
                </Button>
              </div>
            )}

            {(analysis?.parserWarnings || []).length > 0 && (
              <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                {analysis.parserWarnings.map((warning) => (
                  <p key={warning} className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                    <span>{warning}</span>
                  </p>
                ))}
              </div>
            )}
          </CardBody>
        </Card>

        {/* Target Role Selection */}
        <Card>
          <CardHeader
            title="Select Target Role"
            description="Compare your resume evidence against a curated role, a published TalentIQ job, or custom skills."
          />
          <CardBody className="space-y-4">
            <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FC] p-1">
              {[
                { id: 'preset', label: 'Target Role' },
                { id: 'job', label: `TalentIQ Jobs (${jobListings.length})` },
                { id: 'custom', label: 'Custom Skills' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleMode(tab.id)}
                  className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    roleMode === tab.id
                      ? 'bg-[#0B1020] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-white hover:text-[#0B1020]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {roleMode === 'preset' && (
              <div className="space-y-2">
                <label htmlFor="preset-role" className="block text-xs font-semibold text-slate-700">
                  Role Benchmark
                </label>
                <select
                  id="preset-role"
                  value={selectedRoleKey}
                  onChange={(e) => setSelectedRoleKey(e.target.value)}
                  className="block h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#0B1020] focus:border-[#3563F6] focus:outline-none"
                >
                  {presetRoles.map((role) => (
                    <option key={role.key} value={role.key}>
                      {role.title} ({role.requiredSkills.length} required skills)
                    </option>
                  ))}
                </select>
                {(() => {
                  const chosen = presetRoles.find((r) => r.key === selectedRoleKey);
                  if (!chosen) return null;
                  return (
                    <p className="text-xs text-slate-500">
                      Required: {chosen.requiredSkills.join(', ')}
                    </p>
                  );
                })()}
              </div>
            )}

            {roleMode === 'job' && (
              <div className="space-y-2">
                {jobListings.length === 0 ? (
                  <p className="rounded-xl border border-slate-200 bg-[#F5F7FC] px-3.5 py-3 text-xs text-slate-500">
                    No published TalentIQ job listings are available yet. Use a Target Role benchmark or Custom Skills.
                  </p>
                ) : (
                  <>
                    <label htmlFor="job-listing" className="block text-xs font-semibold text-slate-700">
                      Published Job Listing
                    </label>
                    <select
                      id="job-listing"
                      value={selectedJobId}
                      onChange={(e) => setSelectedJobId(e.target.value)}
                      className="block h-10 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-[#0B1020] focus:border-[#3563F6] focus:outline-none"
                    >
                      {jobListings.map((job) => (
                        <option key={job._id} value={job._id}>
                          {job.title} — {job.location}
                        </option>
                      ))}
                    </select>
                    {(() => {
                      const chosen = jobListings.find((j) => j._id === selectedJobId);
                      if (!chosen) return null;
                      return (
                        <p className="text-xs text-slate-500">
                          Required: {(chosen.requiredSkills || []).join(', ') || 'None specified'}
                        </p>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {roleMode === 'custom' && (
              <div className="space-y-3">
                <Input
                  label="Target Role Title"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder="e.g., Cloud Platform Engineer"
                />
                <Input
                  label="Required Skills (comma-separated)"
                  value={customRequired}
                  onChange={(e) => setCustomRequired(e.target.value)}
                  placeholder="Docker, Kubernetes, AWS, Linux"
                />
                <Input
                  label="Preferred Skills (comma-separated)"
                  value={customPreferred}
                  onChange={(e) => setCustomPreferred(e.target.value)}
                  placeholder="Terraform, CI/CD, Python"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={includeProfileSkills}
                  onChange={(e) => setIncludeProfileSkills(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#3563F6] focus:ring-[#3563F6]"
                />
                Include saved TalentIQ profile skills
              </label>

              <Button
                onClick={handleAnalyze}
                isLoading={analyzing}
                disabled={!resume || (roleMode === 'job' && jobListings.length === 0)}
                className="bg-[#3563F6] text-white hover:bg-[#2952DC]"
              >
                <Target className="h-4 w-4" />
                Analyze Skill Gaps
              </Button>
            </div>
          </CardBody>
        </Card>
      </div>

      {/* Row 2: Skill Gap Analysis Overview & Cards */}
      <SkillGapSection
        analysis={analysis}
        analyzing={analyzing}
        onFindTutorials={handleFindTutorials}
        onGenerateRoadmap={handleGenerateRoadmap}
        generatingRoadmap={generatingRoadmap}
      />

      {/* Row 3: Extracted Resume Details */}
      {extracted && (
        <Card>
          <CardHeader
            title="Extracted Resume Evidence"
            description="Structured sections detected from your uploaded resume."
          />
          <CardBody className="space-y-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Skills & Technologies ({(extracted.skills || []).length})
              </h3>
              {(extracted.skills || []).length === 0 ? (
                <p className="mt-2 text-xs text-slate-500">
                  No recognized skills were extracted. Ensure your resume contains selectable text.
                </p>
              ) : (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {extracted.skills.map((skill) => (
                    <span
                      key={skill}
                      className="rounded-lg border border-[#DDEAFF] bg-[#EEF3FF] px-2.5 py-1 text-xs font-semibold text-[#14234A]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1020]">
                  <Briefcase className="h-3.5 w-3.5 text-[#3563F6]" />
                  Work Experience ({(extracted.experience || []).length})
                </p>
                {(extracted.experience || []).length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No experience entries detected.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-700">
                    {extracted.experience.slice(0, 4).map((item, idx) => (
                      <li key={`${item.title}-${idx}`} className="rounded-lg bg-white p-2.5 shadow-2xs">
                        <p className="font-semibold text-[#0B1020]">
                          {item.title}
                          {item.company ? ` · ${item.company}` : ''}
                        </p>
                        {item.period && <p className="text-[11px] text-slate-500">{item.period}</p>}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1020]">
                  <FolderGit2 className="h-3.5 w-3.5 text-[#3563F6]" />
                  Projects ({(extracted.projects || []).length})
                </p>
                {(extracted.projects || []).length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No project entries detected.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-700">
                    {extracted.projects.slice(0, 4).map((proj, idx) => (
                      <li key={`${proj.name}-${idx}`} className="rounded-lg bg-white p-2.5 shadow-2xs">
                        <p className="font-semibold text-[#0B1020]">{proj.name}</p>
                        {proj.description && (
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                            {proj.description}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1020]">
                  <GraduationCap className="h-3.5 w-3.5 text-[#3563F6]" />
                  Education ({(extracted.education || []).length})
                </p>
                {(extracted.education || []).length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">No education entries detected.</p>
                ) : (
                  <ul className="mt-2.5 space-y-2 text-xs text-slate-700">
                    {extracted.education.slice(0, 3).map((edu, idx) => (
                      <li key={`${edu.degree}-${idx}`} className="rounded-lg bg-white p-2.5 shadow-2xs">
                        <p className="font-semibold text-[#0B1020]">{edu.degree}</p>
                        {(edu.institution || edu.period) && (
                          <p className="text-[11px] text-slate-500">
                            {[edu.institution, edu.period].filter(Boolean).join(' · ')}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-[#F5F7FC] p-4">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1020]">
                  <Award className="h-3.5 w-3.5 text-[#3563F6]" />
                  Certifications & Achievements
                </p>
                {(extracted.certifications || []).length === 0 &&
                (extracted.achievements || []).length === 0 ? (
                  <p className="mt-2 text-xs text-slate-500">
                    No certifications or achievements detected.
                  </p>
                ) : (
                  <ul className="mt-2.5 space-y-1.5 text-xs text-slate-700">
                    {[...(extracted.certifications || []), ...(extracted.achievements || [])]
                      .slice(0, 5)
                      .map((entry, idx) => (
                        <li key={`${entry}-${idx}`} className="flex items-start gap-1.5">
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#3563F6]" />
                          <span>{entry}</span>
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            </div>
          </CardBody>
        </Card>
      )}

      {/* Row 4: YouTube Learning Recommendations */}
      <div ref={youtubeRef} className="scroll-mt-20">
        <YoutubeRecommendationsPanel
          result={ytResult}
          loading={ytLoading}
          error={ytError}
          activeSkill={ytSkill}
          level={ytLevel}
          onLevelChange={handleLevelChange}
          onSearch={fetchYoutube}
        />
      </div>

      {/* Row 5: Learning Roadmap & Progress Tracking */}
      <LearningRoadmapSection
        roadmap={roadmap}
        updatingItemId={updatingItemId}
        onUpdateStatus={handleUpdateRoadmapStatus}
      />
    </div>
  );
}
