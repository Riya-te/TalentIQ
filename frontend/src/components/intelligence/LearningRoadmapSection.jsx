import { BookOpenCheck, ExternalLink, PlayCircle } from 'lucide-react';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { AnimatedProgressRing } from '../ui/MotionPrimitives';

const STATUS_OPTIONS = [
  { value: 'not_started', label: 'Not Started', tone: 'neutral' },
  { value: 'learning', label: 'Learning', tone: 'blue' },
  { value: 'completed', label: 'Completed', tone: 'green' },
];

export function LearningRoadmapSection({
  roadmap,
  updatingItemId,
  onUpdateStatus,
}) {
  if (!roadmap) {
    return (
      <Card>
        <CardHeader
          title="Learning Roadmap"
          description="Generate a structured, trackable roadmap from any target-role skill-gap analysis."
        />
        <CardBody>
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-[#F5F7FC] px-6 py-10 text-center">
            <BookOpenCheck className="h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-[#0B1020]">No learning roadmap yet</p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Run a skill gap analysis against a target role or TalentIQ job listing, then click
              “Generate Learning Roadmap”.
            </p>
          </div>
        </CardBody>
      </Card>
    );
  }

  const items = roadmap.items || [];
  const completedCount = items.filter((i) => i.status === 'completed').length;
  const learningCount = items.filter((i) => i.status === 'learning').length;
  const progressPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0;

  return (
    <Card className="overflow-hidden">
      <div className="surface-midnight flex flex-wrap items-center justify-between gap-4 px-6 py-5 text-white">
        <div>
          <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
            Personalized Learning Roadmap
          </span>
          <h2 className="mt-1 text-xl font-bold text-white">{roadmap.targetRoleTitle}</h2>
          <p className="mt-1 text-xs text-slate-300 tabular-nums">
            {completedCount} completed · {learningCount} in progress · {items.length} total topics
          </p>
        </div>
        <AnimatedProgressRing value={progressPct} size={88} strokeWidth={7} dark label="Done" />
      </div>

      <CardBody className="space-y-4">
        {items.length === 0 ? (
          <p className="text-sm text-slate-600">
            No missing skills were identified for this roadmap.
          </p>
        ) : (
          items.map((item) => {
            const isUpdating = updatingItemId === item._id;
            return (
              <div
                key={item._id}
                className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs transition hover:border-[#BDD4FF] sm:p-5"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#0B1020]">{item.skill}</h3>
                      <Badge
                        tone={
                          item.priority === 'high'
                            ? 'red'
                            : item.priority === 'medium'
                              ? 'blue'
                              : 'neutral'
                        }
                        className="capitalize"
                      >
                        {item.priority} priority
                      </Badge>
                      <Badge tone={item.category === 'required' ? 'indigo' : 'neutral'} className="capitalize">
                        {item.category}
                      </Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-5 text-slate-600">
                      {item.learningObjective}
                    </p>
                  </div>

                  {/* Interactive Progress Status Switcher */}
                  <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-[#F5F7FC] p-1">
                    {STATUS_OPTIONS.map((opt) => {
                      const active = item.status === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          disabled={isUpdating}
                          onClick={() => onUpdateStatus(roadmap._id, item._id, opt.value)}
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                            active
                              ? opt.value === 'completed'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : opt.value === 'learning'
                                  ? 'bg-[#3563F6] text-white shadow-xs'
                                  : 'bg-[#0B1020] text-white shadow-xs'
                              : 'text-slate-600 hover:bg-white hover:text-[#0B1020]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Videos or Labeled Search Link Fallback */}
                <div className="mt-4">
                  {(item.recommendedVideos || []).length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {item.recommendedVideos.map((video) => (
                        <a
                          key={video.videoId}
                          href={video.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-[#F5F7FC] p-2.5 transition hover:border-[#3563F6]/50 hover:bg-[#EEF3FF]"
                        >
                          {video.thumbnailUrl ? (
                            <img
                              src={video.thumbnailUrl}
                              alt={video.title}
                              loading="lazy"
                              className="h-14 w-24 shrink-0 rounded-lg object-cover"
                            />
                          ) : (
                            <div className="flex h-14 w-24 shrink-0 items-center justify-center rounded-lg bg-[#14234A] text-white">
                              <PlayCircle className="h-5 w-5 text-[#A7A5FF]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="line-clamp-2 text-xs font-semibold text-[#0B1020] group-hover:text-[#3563F6]">
                              {video.title}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-slate-500">
                              {video.channelTitle || 'YouTube'}
                            </p>
                          </div>
                        </a>
                      ))}
                    </div>
                  ) : item.fallbackSearchUrl ? (
                    <a
                      href={item.fallbackSearchUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-900 transition hover:bg-amber-100"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Search YouTube tutorials for {item.skill} (Search Link)
                    </a>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </CardBody>
    </Card>
  );
}
