import { useCallback, useEffect, useState } from 'react';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/Badge';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { ErrorState, Spinner } from '../../components/ui/Feedback';

export function AdminOrganizationPage() {
  const { setOrganization } = useAuth();
  const toast = useToast();

  const [org, setOrg] = useState(null);
  const [form, setForm] = useState({ name: '', companyEmail: '', website: '', industry: '' });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const loadOrg = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await organizationsService.get();
      setOrg(data);
      setForm({
        name: data.name || '',
        companyEmail: data.companyEmail || '',
        website: data.website || '',
        industry: data.industry || '',
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organization details.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadOrg();
    });
    return () => {
      active = false;
    };
  }, [loadOrg]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFieldErrors({});
    try {
      const updated = await organizationsService.update({
        name: form.name.trim(),
        companyEmail: form.companyEmail.trim(),
        website: form.website.trim(),
        industry: form.industry.trim(),
      });
      setOrg(updated);
      setOrganization(updated);
      toast.success('Organization details updated.');
    } catch (err) {
      setFieldErrors(extractFieldErrors(err));
      toast.error(extractErrorMessage(err, 'Unable to update organization.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <Spinner label="Loading organization..." />;
  if (error || !org) return <ErrorState message={error} onRetry={loadOrg} />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageBanner
        eyebrow="Workspace Profile"
        title={org.name || 'Organization Settings'}
        description={`Workspace slug: ${org.slug}`}
        action={<StatusBadge status={org.status} type="user" />}
      />

      <Card>
        <CardHeader title="Organization Profile" />
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Organization Name"
              required
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              error={fieldErrors.name}
            />
            <Input
              label="Company Email"
              type="email"
              required
              value={form.companyEmail}
              onChange={(e) => setForm((p) => ({ ...p, companyEmail: e.target.value }))}
              error={fieldErrors.companyEmail}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Industry"
                value={form.industry}
                onChange={(e) => setForm((p) => ({ ...p, industry: e.target.value }))}
                error={fieldErrors.industry}
              />
              <Input
                label="Website"
                type="url"
                value={form.website}
                onChange={(e) => setForm((p) => ({ ...p, website: e.target.value }))}
                placeholder="https://company.com"
                error={fieldErrors.website}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" isLoading={saving}>
                Save Organization
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
