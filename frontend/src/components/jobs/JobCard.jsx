import { Link } from 'react-router-dom';
import { Briefcase, Building2, Calendar, MapPin } from 'lucide-react';
import { Badge } from '../ui/Badge';
import {
  formatDate,
  formatEmploymentType,
  formatExperienceLevel,
  formatSalaryRange,
  formatWorkplaceType,
} from '../../utils/formatters';

export function JobCard({ job, linkTo }) {
  const orgName =
    job.organizationId && typeof job.organizationId === 'object'
      ? job.organizationId.name
      : null;

  return (
    <Link
      to={linkTo || `/jobs/${job._id}`}
      className="group block rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-blue-300 hover:shadow-md"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-slate-900 group-hover:text-blue-700">
            {job.title}
          </h3>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
            {orgName && (
              <span className="inline-flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-slate-400" />
                {orgName}
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-slate-400" />
              {job.location}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-slate-400" />
              {formatEmploymentType(job.employmentType)}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Badge tone="blue">{formatWorkplaceType(job.workplaceType)}</Badge>
          <Badge tone="neutral">{formatExperienceLevel(job.experienceLevel)}</Badge>
        </div>
      </div>

      {job.description && (
        <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-600">{job.description}</p>
      )}

      {Array.isArray(job.requiredSkills) && job.requiredSkills.length > 0 && (
        <div className="mt-3.5 flex flex-wrap gap-1.5">
          {job.requiredSkills.slice(0, 6).map((skill) => (
            <span
              key={skill}
              className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
            >
              {skill}
            </span>
          ))}
          {job.requiredSkills.length > 6 && (
            <span className="px-1.5 py-0.5 text-xs text-slate-500">
              +{job.requiredSkills.length - 6} more
            </span>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="font-medium text-slate-700">{formatSalaryRange(job.salaryRange)}</span>
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3.5 w-3.5 text-slate-400" />
          {job.applicationDeadline
            ? `Closes ${formatDate(job.applicationDeadline)}`
            : `Posted ${formatDate(job.publishedAt || job.createdAt)}`}
        </span>
      </div>
    </Link>
  );
}
