import { useState } from 'react';
import { Input } from '../ui/Input';
import { Select } from '../ui/Select';
import { Textarea } from '../ui/Textarea';
import { Button } from '../ui/Button';
import { Card, CardBody, CardHeader } from '../ui/Card';
import {
  EMPLOYMENT_TYPE_OPTIONS,
  EXPERIENCE_LEVEL_OPTIONS,
  WORKPLACE_TYPE_OPTIONS,
} from '../../utils/constants';
import { formatDateInput, splitCommaList, splitLines } from '../../utils/formatters';

export function JobForm({
  initialValues = null,
  onSubmit,
  submitLabel = 'Create Job',
  isSubmitting = false,
  fieldErrors = {},
  onCancel,
}) {
  const [form, setForm] = useState({
    title: initialValues?.title || '',
    department: initialValues?.department || '',
    location: initialValues?.location || '',
    employmentType: initialValues?.employmentType || 'full_time',
    workplaceType: initialValues?.workplaceType || 'remote',
    experienceLevel: initialValues?.experienceLevel || 'mid',
    minimumExperience: initialValues?.minimumExperience ?? 0,
    maximumExperience: initialValues?.maximumExperience ?? '',
    openings: initialValues?.openings ?? 1,
    salaryMin: initialValues?.salaryRange?.minimum ?? '',
    salaryMax: initialValues?.salaryRange?.maximum ?? '',
    currency: initialValues?.salaryRange?.currency || 'USD',
    applicationDeadline: formatDateInput(initialValues?.applicationDeadline),
    requiredSkills: (initialValues?.requiredSkills || []).join(', '),
    preferredSkills: (initialValues?.preferredSkills || []).join(', '),
    description: initialValues?.description || '',
    responsibilities: (initialValues?.responsibilities || []).join('\n'),
    requirements: (initialValues?.requirements || []).join('\n'),
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const payload = {
      title: form.title.trim(),
      department: form.department.trim(),
      location: form.location.trim(),
      employmentType: form.employmentType,
      workplaceType: form.workplaceType,
      experienceLevel: form.experienceLevel,
      minimumExperience: Number(form.minimumExperience) || 0,
      maximumExperience: form.maximumExperience === '' ? null : Number(form.maximumExperience),
      openings: Math.max(1, parseInt(form.openings, 10) || 1),
      salaryRange: {
        minimum: form.salaryMin === '' ? null : Number(form.salaryMin),
        maximum: form.salaryMax === '' ? null : Number(form.salaryMax),
        currency: (form.currency || 'USD').trim().toUpperCase(),
      },
      applicationDeadline: form.applicationDeadline || null,
      requiredSkills: splitCommaList(form.requiredSkills),
      preferredSkills: splitCommaList(form.preferredSkills),
      description: form.description.trim(),
      responsibilities: splitLines(form.responsibilities),
      requirements: splitLines(form.requirements),
    };
    onSubmit(payload);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <Card>
        <CardHeader title="Role Details" description="Core information shown to candidates once published." />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Input
              label="Job Title"
              name="title"
              required
              value={form.title}
              onChange={handleChange}
              placeholder="e.g., Senior Backend Engineer"
              error={fieldErrors.title}
            />
          </div>
          <Input
            label="Department"
            name="department"
            value={form.department}
            onChange={handleChange}
            placeholder="e.g., Engineering"
            error={fieldErrors.department}
          />
          <Input
            label="Location"
            name="location"
            required
            value={form.location}
            onChange={handleChange}
            placeholder="e.g., Bengaluru, India"
            error={fieldErrors.location}
          />
          <Select
            label="Employment Type"
            name="employmentType"
            required
            value={form.employmentType}
            onChange={handleChange}
            options={EMPLOYMENT_TYPE_OPTIONS}
            error={fieldErrors.employmentType}
          />
          <Select
            label="Workplace Type"
            name="workplaceType"
            required
            value={form.workplaceType}
            onChange={handleChange}
            options={WORKPLACE_TYPE_OPTIONS}
            error={fieldErrors.workplaceType}
          />
          <Select
            label="Experience Level"
            name="experienceLevel"
            required
            value={form.experienceLevel}
            onChange={handleChange}
            options={EXPERIENCE_LEVEL_OPTIONS}
            error={fieldErrors.experienceLevel}
          />
          <Input
            label="Openings"
            name="openings"
            type="number"
            min="1"
            max="1000"
            value={form.openings}
            onChange={handleChange}
            error={fieldErrors.openings}
          />
          <Input
            label="Minimum Experience (years)"
            name="minimumExperience"
            type="number"
            min="0"
            max="50"
            value={form.minimumExperience}
            onChange={handleChange}
            error={fieldErrors.minimumExperience}
          />
          <Input
            label="Maximum Experience (years)"
            name="maximumExperience"
            type="number"
            min="0"
            max="50"
            value={form.maximumExperience}
            onChange={handleChange}
            placeholder="Optional"
            error={fieldErrors.maximumExperience}
          />
          <Input
            label="Application Deadline"
            name="applicationDeadline"
            type="date"
            value={form.applicationDeadline}
            onChange={handleChange}
            error={fieldErrors.applicationDeadline}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Compensation" description="Optional salary range disclosed on the job listing." />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Minimum Salary"
            name="salaryMin"
            type="number"
            min="0"
            value={form.salaryMin}
            onChange={handleChange}
            placeholder="e.g., 100000"
            error={fieldErrors['salaryRange.minimum']}
          />
          <Input
            label="Maximum Salary"
            name="salaryMax"
            type="number"
            min="0"
            value={form.salaryMax}
            onChange={handleChange}
            placeholder="e.g., 140000"
            error={fieldErrors['salaryRange.maximum']}
          />
          <Input
            label="Currency"
            name="currency"
            value={form.currency}
            onChange={handleChange}
            placeholder="USD"
            maxLength={10}
            error={fieldErrors['salaryRange.currency']}
          />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Skills & Description" />
        <CardBody className="space-y-4">
          <Input
            label="Required Skills"
            name="requiredSkills"
            value={form.requiredSkills}
            onChange={handleChange}
            placeholder="Node.js, Express, MongoDB"
            helperText="Separate skills with commas."
            error={fieldErrors.requiredSkills}
          />
          <Input
            label="Preferred Skills"
            name="preferredSkills"
            value={form.preferredSkills}
            onChange={handleChange}
            placeholder="Docker, FastAPI, Redis"
            helperText="Separate skills with commas."
            error={fieldErrors.preferredSkills}
          />
          <Textarea
            label="Job Description"
            name="description"
            required
            rows={5}
            value={form.description}
            onChange={handleChange}
            placeholder="Provide a clear overview of the role, team, and impact (at least 20 characters)."
            error={fieldErrors.description}
          />
          <Textarea
            label="Responsibilities"
            name="responsibilities"
            rows={4}
            value={form.responsibilities}
            onChange={handleChange}
            placeholder="One responsibility per line"
            helperText="Enter one item per line."
          />
          <Textarea
            label="Requirements"
            name="requirements"
            rows={4}
            value={form.requirements}
            onChange={handleChange}
            placeholder="One requirement per line"
            helperText="Enter one item per line."
          />
        </CardBody>
      </Card>

      <div className="flex items-center justify-end gap-3">
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" isLoading={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
