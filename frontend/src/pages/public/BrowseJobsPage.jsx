import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { jobsService } from '../../services/jobs.service';
import { extractErrorMessage } from '../../services/api';
import { JobCard } from '../../components/jobs/JobCard';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Select } from '../../components/ui/Select';
import { Pagination } from '../../components/ui/Pagination';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import {
  EMPLOYMENT_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  WORKPLACE_TYPE_OPTIONS,
} from '../../utils/constants';

export function BrowseJobsPage({ insideDashboard = false }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [jobs, setJobs] = useState([]);
  const [meta, setMeta] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const [filters, setFilters] = useState({
    keyword: searchParams.get('keyword') || '',
    skills: searchParams.get('skills') || '',
    location: searchParams.get('location') || '',
    employmentType: searchParams.get('employmentType') || '',
    workplaceType: searchParams.get('workplaceType') || '',
    experienceLevel: searchParams.get('experienceLevel') || '',
    page: Number(searchParams.get('page')) || 1,
  });

  const loadJobs = useCallback(async (params) => {
    setLoading(true);
    setError('');
    try {
      const hasSearch = Boolean(
        params.keyword ||
          params.skills ||
          params.location ||
          params.employmentType ||
          params.workplaceType ||
          params.experienceLevel
      );
      const result = hasSearch
        ? await jobsService.searchPublic({ ...params, limit: 10 })
        : await jobsService.listPublic({ page: params.page, limit: 10 });
      setJobs(result.items);
      setMeta(result.meta);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load published jobs.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadJobs(filters);
    });
    return () => {
      active = false;
    };
  }, [filters, loadJobs]);

  const syncUrlParams = (next) => {
    const sp = new URLSearchParams();
    Object.entries(next).forEach(([k, v]) => {
      if (v && !(k === 'page' && v === 1)) sp.set(k, String(v));
    });
    setSearchParams(sp, { replace: true });
  };

  const applyFilters = (e) => {
    e?.preventDefault();
    const form = new FormData(e.currentTarget);
    const next = {
      keyword: String(form.get('keyword') || '').trim(),
      skills: String(form.get('skills') || '').trim(),
      location: String(form.get('location') || '').trim(),
      employmentType: String(form.get('employmentType') || ''),
      workplaceType: String(form.get('workplaceType') || ''),
      experienceLevel: String(form.get('experienceLevel') || ''),
      page: 1,
    };
    setFilters(next);
    syncUrlParams(next);
  };

  const resetFilters = () => {
    const empty = {
      keyword: '',
      skills: '',
      location: '',
      employmentType: '',
      workplaceType: '',
      experienceLevel: '',
      page: 1,
    };
    setFilters(empty);
    syncUrlParams(empty);
  };

  const handlePageChange = (page) => {
    const next = { ...filters, page };
    setFilters(next);
    syncUrlParams(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const hasActiveFilters = Boolean(
    filters.keyword ||
      filters.skills ||
      filters.location ||
      filters.employmentType ||
      filters.workplaceType ||
      filters.experienceLevel
  );

  const formKey = JSON.stringify({
    k: filters.keyword,
    s: filters.skills,
    l: filters.location,
    et: filters.employmentType,
    wt: filters.workplaceType,
    el: filters.experienceLevel,
  });

  const searchBar = (
    <form
      key={formKey}
      onSubmit={applyFilters}
      className="rounded-2xl border border-slate-200/90 bg-white p-5 text-slate-900 shadow-[0_18px_45px_-24px_rgba(11,16,32,0.28)]"
    >
      <div className="grid gap-3 md:grid-cols-3">
        <Input
          name="keyword"
          label="Keyword"
          defaultValue={filters.keyword}
          placeholder="Title, skill, or description"
        />
        <Input
          name="skills"
          label="Skills"
          defaultValue={filters.skills}
          placeholder="React, Node.js, MongoDB"
        />
        <Input
          name="location"
          label="Location"
          defaultValue={filters.location}
          placeholder="City or Remote"
        />
      </div>

      <div className={`mt-3 grid gap-3 md:grid-cols-3 ${showFilters ? 'grid' : 'hidden sm:grid'}`}>
        <Select
          name="employmentType"
          label="Employment Type"
          defaultValue={filters.employmentType}
          placeholder="All types"
          options={EMPLOYMENT_TYPE_OPTIONS}
        />
        <Select
          name="workplaceType"
          label="Workplace Type"
          defaultValue={filters.workplaceType}
          placeholder="All modes"
          options={WORKPLACE_TYPE_OPTIONS}
        />
        <Select
          name="experienceLevel"
          label="Experience Level"
          defaultValue={filters.experienceLevel}
          placeholder="All levels"
          options={EXPERIENCE_LEVEL_OPTIONS}
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
        <p className="text-xs font-medium text-slate-500 tabular-nums">
          {loading
            ? 'Searching live jobs…'
            : `${meta.total ?? jobs.length} published role${(meta.total ?? jobs.length) === 1 ? '' : 's'} available`}
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
            className="sm:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filters
          </Button>
          {hasActiveFilters && (
            <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
              <X className="h-4 w-4" />
              Clear
            </Button>
          )}
          <Button type="submit" size="sm" className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
            <Search className="h-4 w-4" />
            Search Jobs
          </Button>
        </div>
      </div>
    </form>
  );

  return (
    <div className="space-y-6">
      {insideDashboard ? (
        <PageBanner
          eyebrow="Job Discovery"
          title="Find your next role"
          description="Search live published positions across TalentIQ organizations."
        >
          {searchBar}
        </PageBanner>
      ) : (
        <section className="surface-midnight relative overflow-hidden py-14">
          <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0" />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <span className="inline-flex items-center rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C7C5FF]">
              Public Job Board
            </span>
            <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              Explore open opportunities
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-300 sm:text-base">
              Real published listings queried directly from TalentIQ organizations.
            </p>
            <div className="mt-7">{searchBar}</div>
          </div>
        </section>
      )}

      <div className={insideDashboard ? '' : 'mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8'}>
        {loading ? (
          <ListSkeleton rows={5} />
        ) : error ? (
          <ErrorState message={error} onRetry={() => loadJobs(filters)} />
        ) : jobs.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No published jobs match your search"
            description={
              hasActiveFilters
                ? 'Try removing one or more filters or broadening your keyword.'
                : 'No organizations have published open roles yet. Check back soon.'
            }
            action={
              hasActiveFilters ? (
                <Button variant="secondary" size="sm" onClick={resetFilters}>
                  Reset filters
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="space-y-4">
            {jobs.map((job) => (
              <JobCard key={job._id} job={job} linkTo={`/jobs/${job._id}`} />
            ))}
            <Pagination meta={meta} onPageChange={handlePageChange} />
          </div>
        )}
      </div>
    </div>
  );
}
