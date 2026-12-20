import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, ExternalLink, FileText, MapPin, Phone } from 'lucide-react';
import { candidatesService } from '../../services/candidates.service';
import { resumesService } from '../../services/resumes.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { formatDate, formatFileSize } from '../../utils/formatters';

export function RecruiterCandidateProfilePage() {
  const { candidateId } = useParams();
  const toast = useToast();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await candidatesService.getCandidateProfile(candidateId);
      setProfile(data);
    } catch (err) {
      setError(
        extractErrorMessage(
          err,
          'Candidate profile not found or you are not authorized to view it.'
        )
      );
    } finally {
      setLoading(false);
    }
  }, [candidateId]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadProfile();
    });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const handleDownloadResume = async () => {
    const resume = profile?.resumeId;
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

  if (loading) return <Spinner label="Loading candidate profile..." />;
  if (error || !profile) return <ErrorState message={error} onRetry={loadProfile} />;

  const resume = profile.resumeId && typeof profile.resumeId === 'object' ? profile.resumeId : null;

  return (
    <div className="space-y-6">
      <Link
        to="/recruiter/jobs"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to jobs
      </Link>

      <Card>
        <CardBody>
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {profile.fullName || 'Candidate Profile'}
              </h1>
              {profile.headline && <p className="mt-1 text-base text-slate-600">{profile.headline}</p>}
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                {profile.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    {profile.location}
                  </span>
                )}
                {profile.phone && (
                  <span className="inline-flex items-center gap-1">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {profile.phone}
                  </span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                {profile.portfolioUrl && (
                  <a href={profile.portfolioUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    Portfolio <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {profile.linkedInUrl && (
                  <a href={profile.linkedInUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    LinkedIn <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {profile.githubUrl && (
                  <a href={profile.githubUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">
                    GitHub <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
            <Badge tone="blue">{profile.profileCompletionPercentage}% complete</Badge>
          </div>

          {profile.professionalSummary && (
            <p className="mt-5 border-t border-slate-100 pt-4 text-sm leading-6 text-slate-700 whitespace-pre-line">
              {profile.professionalSummary}
            </p>
          )}
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {profile.skills?.length > 0 && (
            <Card>
              <CardHeader title="Skills" />
              <CardBody className="flex flex-wrap gap-2">
                {profile.skills.map((skill) => (
                  <Badge key={skill} tone="neutral">{skill}</Badge>
                ))}
              </CardBody>
            </Card>
          )}

          {profile.workExperience?.length > 0 && (
            <Card>
              <CardHeader title="Work Experience" />
              <CardBody className="divide-y divide-slate-100">
                {profile.workExperience.map((item, i) => (
                  <div key={i} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="text-xs text-slate-600">
                      {item.company}
                      {item.location ? ` · ${item.location}` : ''}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-400">
                      {item.startDate ? formatDate(item.startDate) : '—'} –{' '}
                      {item.isCurrent ? 'Present' : item.endDate ? formatDate(item.endDate) : '—'}
                    </p>
                    {item.description && (
                      <p className="mt-2 text-sm leading-6 text-slate-700">{item.description}</p>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}

          {profile.education?.length > 0 && (
            <Card>
              <CardHeader title="Education" />
              <CardBody className="divide-y divide-slate-100">
                {profile.education.map((item, i) => (
                  <div key={i} className="py-3 first:pt-0 last:pb-0">
                    <p className="text-sm font-semibold text-slate-900">{item.degree}</p>
                    <p className="text-xs text-slate-600">
                      {item.institution}
                      {item.fieldOfStudy ? ` · ${item.fieldOfStudy}` : ''}
                    </p>
                    {item.grade && <p className="mt-0.5 text-xs text-slate-500">Grade: {item.grade}</p>}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}

          {profile.projects?.length > 0 && (
            <Card>
              <CardHeader title="Projects" />
              <CardBody className="divide-y divide-slate-100">
                {profile.projects.map((item, i) => (
                  <div key={i} className="py-3 first:pt-0 last:pb-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-semibold text-slate-900">{item.name}</p>
                      {item.url && (
                        <a href={item.url} target="_blank" rel="noreferrer" className="text-blue-600">
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-sm text-slate-700">{item.description}</p>
                    )}
                    {item.technologies?.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {item.technologies.map((tech) => (
                          <Badge key={tech} tone="neutral">{tech}</Badge>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Resume" />
            <CardBody>
              {resume ? (
                <div className="space-y-3">
                  <div className="flex items-start gap-2.5">
                    <FileText className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900">
                        {resume.originalFilename}
                      </p>
                      <p className="text-xs text-slate-500">{formatFileSize(resume.fileSize)}</p>
                    </div>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={handleDownloadResume}
                    isLoading={downloading}
                  >
                    <Download className="h-4 w-4" />
                    Download Resume
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-slate-500">No resume uploaded.</p>
              )}
            </CardBody>
          </Card>

          {profile.certifications?.length > 0 && (
            <Card>
              <CardHeader title="Certifications" />
              <CardBody className="space-y-3">
                {profile.certifications.map((cert, i) => (
                  <div key={i} className="text-sm">
                    <p className="font-medium text-slate-900">{cert.name}</p>
                    {cert.issuer && <p className="text-xs text-slate-500">{cert.issuer}</p>}
                  </div>
                ))}
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
