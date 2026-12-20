import { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { candidatesService } from '../../services/candidates.service';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Textarea } from '../../components/ui/Textarea';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, Spinner } from '../../components/ui/Feedback';
import { formatDateInput, splitCommaList } from '../../utils/formatters';

function normalizeForm(profile) {
  return {
    fullName: profile?.fullName || '',
    phone: profile?.phone || '',
    headline: profile?.headline || '',
    location: profile?.location || '',
    professionalSummary: profile?.professionalSummary || '',
    skills: (profile?.skills || []).join(', '),
    portfolioUrl: profile?.portfolioUrl || '',
    linkedInUrl: profile?.linkedInUrl || '',
    githubUrl: profile?.githubUrl || '',
    education: (profile?.education || []).map((e) => ({
      institution: e.institution || '',
      degree: e.degree || '',
      fieldOfStudy: e.fieldOfStudy || '',
      startDate: formatDateInput(e.startDate),
      endDate: formatDateInput(e.endDate),
      grade: e.grade || '',
    })),
    workExperience: (profile?.workExperience || []).map((w) => ({
      company: w.company || '',
      title: w.title || '',
      location: w.location || '',
      startDate: formatDateInput(w.startDate),
      endDate: formatDateInput(w.endDate),
      isCurrent: Boolean(w.isCurrent),
      description: w.description || '',
    })),
    projects: (profile?.projects || []).map((p) => ({
      name: p.name || '',
      description: p.description || '',
      technologies: (p.technologies || []).join(', '),
      url: p.url || '',
    })),
    certifications: (profile?.certifications || []).map((c) => ({
      name: c.name || '',
      issuer: c.issuer || '',
      issuedAt: formatDateInput(c.issuedAt),
      credentialUrl: c.credentialUrl || '',
    })),
  };
}

export function CandidateProfilePage() {
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [completion, setCompletion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const profile = await candidatesService.getMyProfile();
      setForm(normalizeForm(profile));
      setCompletion(profile?.profileCompletionPercentage ?? 0);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load candidate profile.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadProfile();
    });
    return () => {
      active = false;
    };
  }, [loadProfile]);

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const addItem = (key, template) => {
    setForm((prev) => ({ ...prev, [key]: [...prev[key], template] }));
  };

  const updateItem = (key, index, field, value) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].map((item, i) => (i === index ? { ...item, [field]: value } : item)),
    }));
  };

  const removeItem = (key, index) => {
    setForm((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, i) => i !== index),
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const payload = {
        fullName: form.fullName.trim(),
        phone: form.phone.trim(),
        headline: form.headline.trim(),
        location: form.location.trim(),
        professionalSummary: form.professionalSummary.trim(),
        skills: splitCommaList(form.skills),
        portfolioUrl: form.portfolioUrl.trim(),
        linkedInUrl: form.linkedInUrl.trim(),
        githubUrl: form.githubUrl.trim(),
        education: form.education
          .filter((e) => e.institution.trim() && e.degree.trim())
          .map((e) => ({
            institution: e.institution.trim(),
            degree: e.degree.trim(),
            fieldOfStudy: e.fieldOfStudy.trim(),
            startDate: e.startDate || null,
            endDate: e.endDate || null,
            grade: e.grade.trim(),
          })),
        workExperience: form.workExperience
          .filter((w) => w.company.trim() && w.title.trim())
          .map((w) => ({
            company: w.company.trim(),
            title: w.title.trim(),
            location: w.location.trim(),
            startDate: w.startDate || null,
            endDate: w.isCurrent ? null : w.endDate || null,
            isCurrent: Boolean(w.isCurrent),
            description: w.description.trim(),
          })),
        projects: form.projects
          .filter((p) => p.name.trim())
          .map((p) => ({
            name: p.name.trim(),
            description: p.description.trim(),
            technologies: splitCommaList(p.technologies),
            url: p.url.trim(),
          })),
        certifications: form.certifications
          .filter((c) => c.name.trim())
          .map((c) => ({
            name: c.name.trim(),
            issuer: c.issuer.trim(),
            issuedAt: c.issuedAt || null,
            credentialUrl: c.credentialUrl.trim(),
          })),
      };

      const updated = await candidatesService.updateMyProfile(payload);
      setForm(normalizeForm(updated));
      setCompletion(updated?.profileCompletionPercentage ?? 0);
      toast.success('Profile saved successfully.');
    } catch (err) {
      setFieldErrors(extractFieldErrors(err));
      toast.error(extractErrorMessage(err, 'Unable to update profile.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading profile..." />;
  if (error || !form) return <ErrorState message={error} onRetry={loadProfile} />;

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <PageBanner
        eyebrow="Candidate Profile"
        title="Your Professional Profile"
        description={`Profile completion: ${completion}% — calculated automatically by the backend.`}
        action={
          <Button type="submit" isLoading={saving} className="bg-[#3563F6] text-white hover:bg-[#2952DC]">
            Save Profile
          </Button>
        }
      >
        <div className="h-2 overflow-hidden rounded-full bg-white/15">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#3563F6] to-[#A7A5FF] transition-all"
            style={{ width: `${completion}%` }}
          />
        </div>
      </PageBanner>

      <Card>
        <CardHeader title="Basic Information" />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Full Name"
            name="fullName"
            value={form.fullName}
            onChange={(e) => setField('fullName', e.target.value)}
            error={fieldErrors.fullName}
          />
          <Input
            label="Phone"
            name="phone"
            value={form.phone}
            onChange={(e) => setField('phone', e.target.value)}
            placeholder="+1-555-0100"
            error={fieldErrors.phone}
          />
          <Input
            label="Headline"
            name="headline"
            value={form.headline}
            onChange={(e) => setField('headline', e.target.value)}
            placeholder="e.g., Full-Stack Software Engineer"
            error={fieldErrors.headline}
          />
          <Input
            label="Location"
            name="location"
            value={form.location}
            onChange={(e) => setField('location', e.target.value)}
            placeholder="e.g., Bengaluru, India"
            error={fieldErrors.location}
          />
          <div className="sm:col-span-2">
            <Textarea
              label="Professional Summary"
              name="professionalSummary"
              rows={4}
              value={form.professionalSummary}
              onChange={(e) => setField('professionalSummary', e.target.value)}
              placeholder="Summarize your experience, strengths, and career goals."
              error={fieldErrors.professionalSummary}
            />
          </div>
          <div className="sm:col-span-2">
            <Input
              label="Skills"
              name="skills"
              value={form.skills}
              onChange={(e) => setField('skills', e.target.value)}
              placeholder="JavaScript, React, Node.js, MongoDB, Python"
              helperText="Separate skills with commas."
              error={fieldErrors.skills}
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Links" />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Portfolio URL"
            type="url"
            value={form.portfolioUrl}
            onChange={(e) => setField('portfolioUrl', e.target.value)}
            placeholder="https://yoursite.com"
            error={fieldErrors.portfolioUrl}
          />
          <Input
            label="LinkedIn URL"
            type="url"
            value={form.linkedInUrl}
            onChange={(e) => setField('linkedInUrl', e.target.value)}
            placeholder="https://linkedin.com/in/..."
            error={fieldErrors.linkedInUrl}
          />
          <Input
            label="GitHub URL"
            type="url"
            value={form.githubUrl}
            onChange={(e) => setField('githubUrl', e.target.value)}
            placeholder="https://github.com/..."
            error={fieldErrors.githubUrl}
          />
        </CardBody>
      </Card>

      {/* Work Experience */}
      <Card>
        <CardHeader
          title="Work Experience"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                addItem('workExperience', {
                  company: '',
                  title: '',
                  location: '',
                  startDate: '',
                  endDate: '',
                  isCurrent: false,
                  description: '',
                })
              }
            >
              <Plus className="h-4 w-4" />
              Add Experience
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {form.workExperience.length === 0 && (
            <p className="text-sm text-slate-500">No work experience entries added yet.</p>
          )}
          {form.workExperience.map((item, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Experience #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem('workExperience', idx)}
                  className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Company"
                  required
                  value={item.company}
                  onChange={(e) => updateItem('workExperience', idx, 'company', e.target.value)}
                />
                <Input
                  label="Job Title"
                  required
                  value={item.title}
                  onChange={(e) => updateItem('workExperience', idx, 'title', e.target.value)}
                />
                <Input
                  label="Location"
                  value={item.location}
                  onChange={(e) => updateItem('workExperience', idx, 'location', e.target.value)}
                />
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={item.isCurrent}
                      onChange={(e) => updateItem('workExperience', idx, 'isCurrent', e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600"
                    />
                    Currently working here
                  </label>
                </div>
                <Input
                  label="Start Date"
                  type="date"
                  value={item.startDate}
                  onChange={(e) => updateItem('workExperience', idx, 'startDate', e.target.value)}
                />
                {!item.isCurrent && (
                  <Input
                    label="End Date"
                    type="date"
                    value={item.endDate}
                    onChange={(e) => updateItem('workExperience', idx, 'endDate', e.target.value)}
                  />
                )}
              </div>
              <Textarea
                label="Description"
                rows={3}
                value={item.description}
                onChange={(e) => updateItem('workExperience', idx, 'description', e.target.value)}
              />
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Education */}
      <Card>
        <CardHeader
          title="Education"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                addItem('education', {
                  institution: '',
                  degree: '',
                  fieldOfStudy: '',
                  startDate: '',
                  endDate: '',
                  grade: '',
                })
              }
            >
              <Plus className="h-4 w-4" />
              Add Education
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {form.education.length === 0 && (
            <p className="text-sm text-slate-500">No education entries added yet.</p>
          )}
          {form.education.map((item, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Education #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem('education', idx)}
                  className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Institution"
                  required
                  value={item.institution}
                  onChange={(e) => updateItem('education', idx, 'institution', e.target.value)}
                />
                <Input
                  label="Degree"
                  required
                  value={item.degree}
                  onChange={(e) => updateItem('education', idx, 'degree', e.target.value)}
                />
                <Input
                  label="Field of Study"
                  value={item.fieldOfStudy}
                  onChange={(e) => updateItem('education', idx, 'fieldOfStudy', e.target.value)}
                />
                <Input
                  label="Grade / GPA"
                  value={item.grade}
                  onChange={(e) => updateItem('education', idx, 'grade', e.target.value)}
                />
                <Input
                  label="Start Date"
                  type="date"
                  value={item.startDate}
                  onChange={(e) => updateItem('education', idx, 'startDate', e.target.value)}
                />
                <Input
                  label="End Date"
                  type="date"
                  value={item.endDate}
                  onChange={(e) => updateItem('education', idx, 'endDate', e.target.value)}
                />
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Projects */}
      <Card>
        <CardHeader
          title="Projects"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                addItem('projects', { name: '', description: '', technologies: '', url: '' })
              }
            >
              <Plus className="h-4 w-4" />
              Add Project
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {form.projects.length === 0 && (
            <p className="text-sm text-slate-500">No projects added yet.</p>
          )}
          {form.projects.map((item, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Project #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem('projects', idx)}
                  className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Project Name"
                  required
                  value={item.name}
                  onChange={(e) => updateItem('projects', idx, 'name', e.target.value)}
                />
                <Input
                  label="Project URL"
                  type="url"
                  value={item.url}
                  onChange={(e) => updateItem('projects', idx, 'url', e.target.value)}
                  placeholder="https://github.com/..."
                />
              </div>
              <Input
                label="Technologies"
                value={item.technologies}
                onChange={(e) => updateItem('projects', idx, 'technologies', e.target.value)}
                placeholder="React, Node.js, MongoDB"
              />
              <Textarea
                label="Description"
                rows={2}
                value={item.description}
                onChange={(e) => updateItem('projects', idx, 'description', e.target.value)}
              />
            </div>
          ))}
        </CardBody>
      </Card>

      {/* Certifications */}
      <Card>
        <CardHeader
          title="Certifications"
          action={
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                addItem('certifications', { name: '', issuer: '', issuedAt: '', credentialUrl: '' })
              }
            >
              <Plus className="h-4 w-4" />
              Add Certification
            </Button>
          }
        />
        <CardBody className="space-y-4">
          {form.certifications.length === 0 && (
            <p className="text-sm text-slate-500">No certifications added yet.</p>
          )}
          {form.certifications.map((item, idx) => (
            <div key={idx} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-500">Certification #{idx + 1}</span>
                <button
                  type="button"
                  onClick={() => removeItem('certifications', idx)}
                  className="text-xs text-rose-600 hover:underline inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Certification Name"
                  required
                  value={item.name}
                  onChange={(e) => updateItem('certifications', idx, 'name', e.target.value)}
                />
                <Input
                  label="Issuer"
                  value={item.issuer}
                  onChange={(e) => updateItem('certifications', idx, 'issuer', e.target.value)}
                />
                <Input
                  label="Issued Date"
                  type="date"
                  value={item.issuedAt}
                  onChange={(e) => updateItem('certifications', idx, 'issuedAt', e.target.value)}
                />
                <Input
                  label="Credential URL"
                  type="url"
                  value={item.credentialUrl}
                  onChange={(e) => updateItem('certifications', idx, 'credentialUrl', e.target.value)}
                />
              </div>
            </div>
          ))}
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button type="submit" isLoading={saving}>
          Save Profile
        </Button>
      </div>
    </form>
  );
}
