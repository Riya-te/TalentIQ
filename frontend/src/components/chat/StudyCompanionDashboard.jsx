import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlignLeft,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Circle,
  Clock,
  Code2,
  Database,
  FileText,
  GraduationCap,
  ListChecks,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { studyPlannerService } from '../../services/studyPlanner.service';
import { extractErrorMessage } from '../../services/api';
import { formatDate } from '../../utils/formatters';
import { CHAT_MODES, STUDY_QUICK_ACTIONS, STUDY_SUBJECTS } from './chatPrompts';

const EMPTY_STATS = {
  total: 0,
  notStarted: 0,
  revising: 0,
  completed: 0,
  completionPercentage: 0,
  dueForRevision: 0,
};

const ACTION_ICONS = {
  exam_notes: FileText,
  short_long: AlignLeft,
  mcqs: ListChecks,
  code_debug: Code2,
  study_plan: CalendarDays,
};

const STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not Started' },
  { value: 'revising', label: 'Revising' },
  { value: 'completed', label: 'Completed' },
];

const FILTER_OPTIONS = [
  { value: 'all', label: 'All' },
  ...STATUS_OPTIONS,
];

function nextStatus(current) {
  if (current === 'not_started') return 'revising';
  if (current === 'revising') return 'completed';
  return 'not_started';
}

function toDateInputValue(isoValue) {
  if (!isoValue) return '';
  const date = new Date(isoValue);
  if (Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
}

function isRevisionDue(item) {
  if (item.status === 'completed' || !item.revisionDate) return false;
  const now = new Date();
  const endOfTodayUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    23,
    59,
    59,
    999
  );
  return new Date(item.revisionDate).getTime() <= endOfTodayUtc;
}

export function StudyCompanionDashboard({ user, onSendPrompt, disabled = false }) {
  const [selectedSubject, setSelectedSubject] = useState(STUDY_SUBJECTS[0]);
  const [customSubject, setCustomSubject] = useState('');
  const [topic, setTopic] = useState('');

  // Persistent MongoDB-backed study planner state
  const [items, setItems] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loadingPlanner, setLoadingPlanner] = useState(true);
  const [plannerError, setPlannerError] = useState('');
  const [savingNew, setSavingNew] = useState(false);
  const [busyId, setBusyId] = useState(null);

  const [newItemText, setNewItemText] = useState('');
  const [newRevisionDate, setNewRevisionDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const loadPlanner = useCallback(async () => {
    setLoadingPlanner(true);
    setPlannerError('');
    try {
      const data = await studyPlannerService.listTopics();
      setItems(data.items);
      setStats(data.stats);
    } catch (err) {
      setPlannerError(extractErrorMessage(err, 'Unable to load your saved study planner.'));
    } finally {
      setLoadingPlanner(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadPlanner();
    });
    return () => {
      active = false;
    };
  }, [loadPlanner]);

  const activeSubject =
    selectedSubject === '__custom__' ? customSubject.trim() || 'Computer Science' : selectedSubject;

  const activeTopic = topic.trim() || `core concepts in ${activeSubject}`;

  const firstName = useMemo(() => {
    const raw = String(user?.fullName || '').trim();
    return raw ? raw.split(/\s+/)[0] : 'Student';
  }, [user?.fullName]);

  const visibleItems = useMemo(() => {
    if (statusFilter === 'all') return items;
    return items.filter((item) => item.status === statusFilter);
  }, [items, statusFilter]);

  const handleAddTopic = async (e) => {
    e.preventDefault();
    const label = (newItemText || topic).trim();
    if (!label || savingNew) return;

    setSavingNew(true);
    setPlannerError('');
    try {
      const payload = {
        subject: activeSubject,
        topic: label.slice(0, 160),
        status: 'not_started',
      };
      if (newRevisionDate) {
        payload.revisionDate = newRevisionDate;
      }

      const data = await studyPlannerService.createTopic(payload);
      if (data?.item) {
        setItems((prev) => [data.item, ...prev]);
      }
      if (data?.stats) {
        setStats(data.stats);
      }
      setNewItemText('');
      setNewRevisionDate('');
    } catch (err) {
      setPlannerError(extractErrorMessage(err, 'Unable to save this study topic.'));
    } finally {
      setSavingNew(false);
    }
  };

  const handleUpdateTopic = async (topicId, patch) => {
    if (!topicId || busyId) return;
    setBusyId(topicId);
    setPlannerError('');
    try {
      const data = await studyPlannerService.updateTopic(topicId, patch);
      if (data?.item) {
        setItems((prev) => prev.map((it) => (it._id === topicId ? data.item : it)));
      }
      if (data?.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setPlannerError(extractErrorMessage(err, 'Unable to update this study topic.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleRemoveTopic = async (topicId) => {
    if (!topicId || busyId) return;
    setBusyId(topicId);
    setPlannerError('');
    try {
      const data = await studyPlannerService.deleteTopic(topicId);
      setItems((prev) => prev.filter((it) => it._id !== topicId));
      if (data?.stats) {
        setStats(data.stats);
      }
    } catch (err) {
      setPlannerError(extractErrorMessage(err, 'Unable to delete this study topic.'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      {/* Lavender / Purple Academic Header */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#2B1B5E] via-[#4C2DA8] to-[#6D4AFF] p-6 text-white shadow-[0_20px_50px_-24px_rgba(76,45,168,0.55)] sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 h-56 w-56 rounded-full bg-[#C7B8FF]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-12 h-52 w-52 rounded-full bg-[#A7A5FF]/20 blur-3xl"
        />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#EDE9FE]">
              <GraduationCap className="h-3.5 w-3.5 text-[#DDD6FE]" />
              Academic Study Studio
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-white sm:text-[26px]">
              Ready to study, {firstName}?
            </h2>
            <p className="max-w-2xl text-sm leading-6 text-[#EDE9FE]/90">
              {CHAT_MODES.study.tagline} Focused purely on learning — your resume data is never
              loaded in Study Mode.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-xl border border-white/15 bg-white/10 px-4 py-3 backdrop-blur-xs">
            <BookOpen className="h-5 w-5 text-[#DDD6FE]" />
            <div>
              <p className="text-[11px] text-[#DDD6FE]">Active Subject</p>
              <p className="max-w-[160px] truncate text-sm font-bold text-white">{activeSubject}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Subject & Topic Workbench */}
      <section className="rounded-2xl border border-[#DDD6FE] bg-white p-5 shadow-[0_12px_32px_-20px_rgba(109,74,255,0.22)] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#2B1B5E]">1. Choose Subject &amp; Topic</h3>
          <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-medium text-[#6D28D9]">
            Tailors every quick action below
          </span>
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          {STUDY_SUBJECTS.map((subj) => {
            const active = selectedSubject === subj;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-[#6D28D9] text-white shadow-sm'
                    : 'border border-[#E9D5FF] bg-[#F7F5FF] text-[#4C1D95] hover:border-[#A78BFA] hover:bg-[#EDE9FE]'
                }`}
              >
                {subj}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setSelectedSubject('__custom__')}
            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
              selectedSubject === '__custom__'
                ? 'bg-[#6D28D9] text-white shadow-sm'
                : 'border border-dashed border-[#C4B5FD] bg-white text-[#5B21B6] hover:bg-[#F5F3FF]'
            }`}
          >
            + Custom Subject
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {selectedSubject === '__custom__' && (
            <div>
              <label
                htmlFor="study-custom-subject"
                className="mb-1 block text-[11px] font-semibold text-[#4C1D95]"
              >
                Custom Subject Name
              </label>
              <input
                id="study-custom-subject"
                type="text"
                value={customSubject}
                onChange={(e) => setCustomSubject(e.target.value)}
                placeholder="e.g. Compiler Design, Discrete Math"
                className="w-full rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2 text-sm text-[#1E1642] placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#A78BFA]/25"
              />
            </div>
          )}

          <div className={selectedSubject === '__custom__' ? '' : 'sm:col-span-2'}>
            <label
              htmlFor="study-topic-input"
              className="mb-1 block text-[11px] font-semibold text-[#4C1D95]"
            >
              Topic / Chapter to Study
            </label>
            <input
              id="study-topic-input"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g. Deadlocks, Normalization (BCNF), TCP vs UDP, Recursion..."
              className="w-full rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3.5 py-2.5 text-sm text-[#1E1642] placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white focus:outline-none focus:ring-3 focus:ring-[#A78BFA]/25"
            />
          </div>
        </div>

        {/* Study Quick Actions */}
        <h3 className="mt-6 mb-3 text-sm font-bold text-[#2B1B5E]">
          2. Launch a Study Format
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {STUDY_QUICK_ACTIONS.map((action) => {
            const Icon = ACTION_ICONS[action.id] || Sparkles;
            return (
              <button
                key={action.id}
                type="button"
                disabled={disabled}
                onClick={() => onSendPrompt(action.buildPrompt(activeSubject, activeTopic))}
                className="group flex flex-col items-start rounded-xl border border-[#E9D5FF] bg-gradient-to-br from-[#FAF8FF] to-[#F3EEFF]/60 p-4 text-left transition hover:-translate-y-0.5 hover:border-[#8B5CF6] hover:from-white hover:to-[#EDE9FE]/80 hover:shadow-md disabled:opacity-50"
              >
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6D28D9] text-white shadow-xs transition group-hover:bg-[#5B21B6]">
                  <Icon className="h-4.5 w-4.5" />
                </div>
                <p className="mt-3 text-sm font-bold text-[#2B1B5E]">{action.title}</p>
                <p className="mt-1 text-xs leading-5 text-slate-600">{action.description}</p>
                <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#6D28D9]">
                  Generate for {activeSubject}
                  <Sparkles className="h-3 w-3" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Persistent Study Planner (MongoDB-backed REST API, no Gemini required) */}
      <section className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
        <div className="rounded-2xl border border-[#DDD6FE] bg-white p-5 shadow-2xs sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#2B1B5E]">Study Planner Checklist</h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <Database className="h-2.5 w-2.5" />
                  Synced to account
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500">
                Subjects, topics, revision dates, and completion history are saved to your account.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[#F5F3FF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D28D9] tabular-nums">
                {stats.completed}/{stats.total} completed
              </span>
              <button
                type="button"
                onClick={loadPlanner}
                disabled={loadingPlanner}
                title="Refresh study planner"
                aria-label="Refresh study planner"
                className="rounded-lg p-1.5 text-[#6D28D9] transition hover:bg-[#F5F3FF] disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingPlanner ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {plannerError && (
            <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
              <span className="flex-1">{plannerError}</span>
              <button
                type="button"
                onClick={loadPlanner}
                className="font-semibold underline underline-offset-2"
              >
                Retry
              </button>
            </div>
          )}

          {/* Add Topic Form */}
          <form onSubmit={handleAddTopic} className="mt-3.5 grid gap-2 sm:grid-cols-[1fr_auto_auto]">
            <input
              type="text"
              value={newItemText}
              onChange={(e) => setNewItemText(e.target.value)}
              maxLength={160}
              placeholder={
                topic.trim()
                  ? `Add "${topic.trim()}" under ${activeSubject}...`
                  : `Add a topic under ${activeSubject}...`
              }
              className="rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-3 py-2 text-xs text-[#1E1642] placeholder:text-slate-400 focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
            <input
              type="date"
              value={newRevisionDate}
              onChange={(e) => setNewRevisionDate(e.target.value)}
              aria-label="Target revision date"
              title="Optional target revision date"
              className="rounded-xl border border-[#DDD6FE] bg-[#FAF8FF] px-2.5 py-2 text-xs text-[#1E1642] focus:border-[#7C3AED] focus:bg-white focus:outline-none"
            />
            <button
              type="submit"
              disabled={savingNew || (!newItemText.trim() && !topic.trim())}
              className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl bg-[#6D28D9] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#5B21B6] disabled:opacity-45"
            >
              <Plus className="h-3.5 w-3.5" />
              {savingNew ? 'Saving...' : 'Add'}
            </button>
          </form>

          {/* Status Filter Pills */}
          {items.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {FILTER_OPTIONS.map((opt) => {
                const active = statusFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStatusFilter(opt.value)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium transition ${
                      active
                        ? 'bg-[#6D28D9] text-white'
                        : 'bg-[#F5F3FF] text-[#4C1D95] hover:bg-[#EDE9FE]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Topics List */}
          {loadingPlanner ? (
            <div className="mt-4 space-y-2">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-14 animate-pulse rounded-xl bg-[#F5F3FF]" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF8FF] px-4 py-6 text-center">
              <p className="text-xs font-semibold text-[#4C1D95]">Your study planner is empty</p>
              <p className="mt-1 text-[11px] text-slate-500">
                Add topics above with an optional revision date. Your checklist persists across
                logins and browser refreshes.
              </p>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-[#DDD6FE] bg-[#FAF8FF] px-4 py-5 text-center text-xs text-slate-500">
              No topics match this status filter.
            </div>
          ) : (
            <ul className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
              {visibleItems.map((item) => {
                const id = item._id;
                const isDone = item.status === 'completed';
                const isRevising = item.status === 'revising';
                const isBusy = busyId === id;
                const due = isRevisionDue(item);

                return (
                  <li
                    key={id}
                    className={`rounded-xl border px-3 py-2.5 transition ${
                      due
                        ? 'border-amber-200 bg-amber-50/50'
                        : 'border-[#EDE9FE] bg-[#FAF8FF]'
                    } ${isBusy ? 'opacity-65' : ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleUpdateTopic(id, { status: nextStatus(item.status) })}
                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                        title="Click to cycle status"
                      >
                        {isDone ? (
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                        ) : isRevising ? (
                          <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#7C3AED]" />
                        ) : (
                          <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-300" />
                        )}
                        <div className="min-w-0 flex-1">
                          <p
                            className={`truncate text-xs font-semibold ${
                              isDone ? 'text-slate-400 line-through' : 'text-[#1E1642]'
                            }`}
                          >
                            {item.topic}
                          </p>
                          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                            <span>{item.subject}</span>
                            {item.revisionDate && (
                              <span className={due ? 'font-semibold text-amber-700' : ''}>
                                · Revise {formatDate(item.revisionDate)}
                                {due ? ' (due)' : ''}
                              </span>
                            )}
                            {isDone && item.completedAt && (
                              <span className="text-emerald-700">
                                · Done {formatDate(item.completedAt)}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          disabled={isBusy}
                          value={toDateInputValue(item.revisionDate)}
                          aria-label={`Revision date for ${item.topic}`}
                          onChange={(e) =>
                            handleUpdateTopic(id, {
                              revisionDate: e.target.value || null,
                            })
                          }
                          className="w-[116px] rounded-lg border border-[#DDD6FE] bg-white px-1.5 py-1 text-[10px] text-[#1E1642] focus:border-[#7C3AED] focus:outline-none"
                        />
                        <select
                          disabled={isBusy}
                          aria-label={`Status for ${item.topic}`}
                          value={item.status}
                          onChange={(e) => handleUpdateTopic(id, { status: e.target.value })}
                          className={`rounded-lg border px-2 py-1 text-[10px] font-semibold focus:outline-none ${
                            isDone
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                              : isRevising
                                ? 'border-[#C4B5FD] bg-[#EDE9FE] text-[#6D28D9]'
                                : 'border-slate-200 bg-white text-slate-600'
                          }`}
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={isBusy}
                          aria-label={`Remove ${item.topic}`}
                          onClick={() => handleRemoveTopic(id)}
                          className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-45"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Server-Computed Revision Progress */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#DDD6FE] bg-gradient-to-br from-[#F5F3FF] via-white to-[#EDE9FE]/60 p-5 sm:p-6">
          <div>
            <h3 className="text-sm font-bold text-[#2B1B5E]">Revision Progress</h3>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Calculated directly from your saved MongoDB study planner records — no fabricated
              scores or local-only estimates.
            </p>

            <div className="mt-5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#4C1D95]">
                <span>Topics Completed</span>
                <span className="tabular-nums">{stats.completionPercentage}%</span>
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#E9D5FF]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#A78BFA] transition-all duration-300"
                  style={{ width: `${stats.completionPercentage}%` }}
                />
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white/85 p-2.5 ring-1 ring-[#EDE9FE]">
                <p className="text-base font-bold text-[#2B1B5E] tabular-nums">{stats.notStarted}</p>
                <p className="text-[10px] text-slate-500">Not Started</p>
              </div>
              <div className="rounded-lg bg-white/85 p-2.5 ring-1 ring-[#EDE9FE]">
                <p className="text-base font-bold text-[#6D28D9] tabular-nums">{stats.revising}</p>
                <p className="text-[10px] text-slate-500">Revising</p>
              </div>
              <div className="rounded-lg bg-white/85 p-2.5 ring-1 ring-[#EDE9FE]">
                <p className="text-base font-bold text-emerald-700 tabular-nums">
                  {stats.completed}
                </p>
                <p className="text-[10px] text-slate-500">Completed</p>
              </div>
            </div>

            {stats.dueForRevision > 0 && (
              <div className="mt-3 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-amber-800">
                <CalendarDays className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                <span>
                  <strong className="tabular-nums">{stats.dueForRevision}</strong> topic
                  {stats.dueForRevision === 1 ? '' : 's'} due for revision today or overdue.
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const pending = items
                .filter((i) => i.status !== 'completed')
                .slice(0, 6)
                .map((i) => `${i.topic} (${i.subject})`)
                .join(', ');
              onSendPrompt(
                pending
                  ? `Build a focused revision timetable covering these topics I still need to finish: ${pending}. Present it as a Markdown table.`
                  : `Create a balanced 7-day university exam revision timetable for ${activeSubject} focusing on ${activeTopic}.`
              );
            }}
            className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#6D28D9] px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-[#5B21B6] disabled:opacity-50"
          >
            <CalendarDays className="h-3.5 w-3.5" />
            Build Revision Plan from Checklist
          </button>
        </div>
      </section>

      {/* Study Suggested Prompts */}
      <section>
        <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#6D28D9]">
          Study Conversation Starters
        </h3>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {CHAT_MODES.study.prompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={disabled}
              onClick={() => onSendPrompt(prompt)}
              className="group rounded-xl border border-[#E9D5FF] bg-white px-4 py-3 text-left text-xs font-medium text-[#1E1642] shadow-2xs transition hover:-translate-y-0.5 hover:border-[#8B5CF6] hover:bg-[#F5F3FF] hover:shadow-sm disabled:opacity-50"
            >
              <span className="flex items-start justify-between gap-2">
                <span>{prompt}</span>
                <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C4B5FD] transition group-hover:text-[#6D28D9]" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
