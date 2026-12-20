import { useState } from 'react';
import { ExternalLink, PlayCircle, Search, Video } from 'lucide-react';
import { Card, CardBody, CardHeader } from '../ui/Card';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Spinner } from '../ui/Feedback';

const REASON_LABELS = {
  API_KEY_NOT_CONFIGURED: 'YouTube API Key Not Configured',
  API_NOT_ENABLED: 'YouTube Data API v3 Not Enabled',
  API_KEY_INVALID_OR_RESTRICTED: 'API Key Invalid or Restricted',
  QUOTA_EXCEEDED: 'Daily Quota Exceeded',
  YOUTUBE_API_UNAVAILABLE: 'YouTube Unreachable',
  YOUTUBE_API_ERROR: 'YouTube API Error',
  NO_RESULTS: 'No Videos Returned',
};

export function YoutubeRecommendationsPanel({
  result,
  loading,
  error,
  activeSkill,
  level,
  onLevelChange,
  onSearch,
}) {
  const [manualTopic, setManualTopic] = useState('');

  const handleManualSubmit = (e) => {
    e.preventDefault();
    const cleaned = manualTopic.trim();
    if (!cleaned || !onSearch) return;
    onSearch(cleaned, level);
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader
        title="YouTube Learning Recommendations"
        description="Real tutorials fetched server-side using generic skill topics only—no resume text or personal data is ever sent."
        action={
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F5F7FC] p-1">
            {['beginner', 'intermediate'].map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => onLevelChange(lvl)}
                className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize transition ${
                  level === lvl
                    ? 'bg-[#0B1020] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1020]'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        }
      />
      <CardBody className="space-y-4">
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={manualTopic}
            onChange={(e) => setManualTopic(e.target.value)}
            placeholder="Search tutorials for a skill (e.g., Docker, Terraform, Ansible, Jenkins)"
            maxLength={60}
            className="block h-10 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-[#0B1020] placeholder:text-slate-400 focus:border-[#3563F6] focus:outline-none"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={!manualTopic.trim() || loading}
            className="shrink-0"
          >
            <Search className="h-4 w-4 text-[#3563F6]" />
            Search Skill
          </Button>
        </form>

        {loading ? (
          <Spinner label={`Searching YouTube tutorials for ${activeSkill || 'skill'}...`} />
        ) : error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        ) : !result ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-[#F5F7FC] px-6 py-10 text-center">
            <Video className="h-8 w-8 text-slate-400" />
            <p className="mt-2 text-sm font-semibold text-[#0B1020]">
              Select any skill gap above or enter a skill to load tutorial videos
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-500">
              Results are cached on the server to minimize YouTube Data API v3 quota usage.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-[#0B1020]">
                  Topic: {result.topic}
                </span>
                <Badge tone="blue" className="capitalize">{result.level}</Badge>
                {result.source === 'youtube_api' && <Badge tone="green">YouTube API (Live)</Badge>}
                {result.source === 'youtube_cache' && <Badge tone="indigo">Cached Result</Badge>}
                {result.source === 'search_link_fallback' && (
                  <Badge tone="amber">
                    {REASON_LABELS[result.reason] || 'Direct Search Link'}
                  </Badge>
                )}
              </div>

              {onSearch && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => onSearch(result.topic, level)}
                >
                  <Search className="h-3.5 w-3.5" />
                  Refresh
                </Button>
              )}
            </div>

            {result.source === 'search_link_fallback' || (result.videos || []).length === 0 ? (
              <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-[#0B1020]">
                    YouTube recommendations unavailable ({REASON_LABELS[result.reason] || result.reason || 'Fallback'})
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-600">
                    {result.message ||
                      'Open YouTube directly to browse tutorials for this skill.'}
                  </p>
                </div>
                <a
                  href={result.fallbackSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#0B1020] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#14234A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Search on YouTube
                </a>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {result.videos.map((video) => (
                  <a
                    key={video.videoId}
                    href={video.watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs transition-all hover:-translate-y-0.5 hover:border-[#3563F6]/50 hover:shadow-md"
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-100">
                      {video.thumbnailUrl ? (
                        <img
                          src={video.thumbnailUrl}
                          alt={video.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full items-center justify-center bg-[#14234A] text-white">
                          <PlayCircle className="h-8 w-8 text-[#A7A5FF]" />
                        </div>
                      )}
                      <span className="absolute right-2 bottom-2 inline-flex items-center gap-1 rounded-md bg-[#0B1020]/85 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur-xs">
                        <PlayCircle className="h-3 w-3 text-[#A7A5FF]" />
                        Watch
                      </span>
                    </div>
                    <div className="flex flex-1 flex-col p-3.5">
                      <p className="line-clamp-2 text-xs font-semibold leading-4 text-[#0B1020] group-hover:text-[#3563F6]">
                        {video.title}
                      </p>
                      <p className="mt-1.5 truncate text-[11px] text-slate-500">
                        {video.channelTitle || 'YouTube'}
                      </p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
