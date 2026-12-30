import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, ExternalLink, MapPin, Video } from 'lucide-react';
import { interviewsService } from '../../services/interviews.service';
import { extractErrorMessage } from '../../services/api';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDateTime } from '../../utils/formatters';

const STATUS_TONES = {
  scheduled: 'blue',
  rescheduled: 'amber',
  completed: 'green',
  cancelled: 'red',
};

export function CandidateInterviewsPage() {
  const [interviews, setInterviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setInterviews(await interviewsService.listMy());
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load your interview schedule.'));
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

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Interview Schedule"
        title="My Interviews"
        description="View upcoming and completed interview rounds scheduled by hiring teams."
      />

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : interviews.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="No interviews scheduled yet"
          description="When a recruiter schedules an interview for one of your applications, details will appear here."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {interviews.map((iv) => {
            const isUrl = /^https?:\/\//i.test(iv.meetingLinkOrLocation || '');
            return (
              <Card key={iv._id}>
                <CardBody className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-[#3563F6]">{iv.organizationId?.name || 'Hiring Organization'}</p>
                      <h3 className="text-base font-bold text-[#0B1020]">{iv.jobId?.title || 'Role'}</h3>
                      <p className="text-xs text-slate-600">{iv.roundName}</p>
                    </div>
                    <Badge tone={STATUS_TONES[iv.status] || 'neutral'}>{iv.status}</Badge>
                  </div>

                  <div className="space-y-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-slate-400" />
                      <span className="tabular-nums">{formatDateTime(iv.scheduledAt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock className="h-3.5 w-3.5 text-slate-400" />
                      <span>{iv.durationMinutes} minutes · <span className="capitalize">{iv.mode}</span></span>
                    </div>
                    {iv.meetingLinkOrLocation && (
                      <div className="flex items-center gap-2">
                        {iv.mode === 'online' ? (
                          <Video className="h-3.5 w-3.5 text-slate-400" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5 text-slate-400" />
                        )}
                        {isUrl ? (
                          <a
                            href={iv.meetingLinkOrLocation}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-medium text-[#3563F6] hover:underline"
                          >
                            Join Meeting <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span>{iv.meetingLinkOrLocation}</span>
                        )}
                      </div>
                    )}
                  </div>
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
