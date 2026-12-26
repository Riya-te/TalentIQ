import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function RegisterRecruiterPage() {
  const { registerRecruiter } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    orgName: '',
    companyEmail: '',
    website: '',
    industry: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      const organization = {
        name: form.orgName.trim(),
        companyEmail: form.companyEmail.trim(),
      };
      if (form.website.trim()) organization.website = form.website.trim();
      if (form.industry.trim()) organization.industry = form.industry.trim();

      await registerRecruiter({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        organization,
      });
      toast.success('Organization created. You are signed in as the organization admin.');
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to register organization.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Employer Onboarding"
      headline="Launch an isolated hiring workspace for your team."
      description="The founding recruiter receives organization admin access inside a transactional setup, ready to publish jobs and invite recruiters."
      highlights={[
        'Atomic MongoDB transaction creates org & admin together',
        'Strict organizationId isolation on every record',
        'Single-use hashed invitations for additional recruiters',
      ]}
      formTitle="Register organization"
      formSubtitle="Set up your admin account and company profile."
      footer={
        <div className="space-y-1.5">
          <p>
            Joining an existing team?{' '}
            <Link to="/accept-invitation" className="font-semibold text-[#3563F6] hover:underline">
              Accept recruiter invitation
            </Link>
          </p>
          <p>
            Already registered?{' '}
            <Link to="/login" className="font-semibold text-[#3563F6] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3563F6]">
            1. Administrator Account
          </p>
          <Input
            label="Full name"
            name="fullName"
            autoComplete="name"
            required
            value={form.fullName}
            onChange={handleChange}
            placeholder="Grace Hopper"
            error={fieldErrors.fullName}
          />
          <Input
            label="Work email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={handleChange}
            placeholder="grace@company.com"
            error={fieldErrors.email}
          />
          <div className="relative">
            <Input
              label="Password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              value={form.password}
              onChange={handleChange}
              placeholder="Min 8 chars, upper, lower, and number"
              className="pr-10"
              error={fieldErrors.password}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-[34px] text-slate-400 hover:text-slate-600"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="space-y-3.5 border-t border-slate-100 pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#3563F6]">
            2. Organization Details
          </p>
          <Input
            label="Organization name"
            name="orgName"
            autoComplete="organization"
            required
            value={form.orgName}
            onChange={handleChange}
            placeholder="Acme Corp"
            error={fieldErrors['organization.name']}
          />
          <Input
            label="Company email"
            name="companyEmail"
            type="email"
            autoComplete="email"
            required
            value={form.companyEmail}
            onChange={handleChange}
            placeholder="hiring@company.com"
            error={fieldErrors['organization.companyEmail']}
          />
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label="Industry (optional)"
              name="industry"
              value={form.industry}
              onChange={handleChange}
              placeholder="Software"
              error={fieldErrors['organization.industry']}
            />
            <Input
              label="Website (optional)"
              name="website"
              type="url"
              autoComplete="url"
              value={form.website}
              onChange={handleChange}
              placeholder="https://company.com"
              error={fieldErrors['organization.website']}
            />
          </div>
        </div>

        <Button
          type="submit"
          size="lg"
          className="w-full bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.7)] hover:bg-[#2952DC]"
          isLoading={submitting}
        >
          Create Organization Workspace
        </Button>
      </form>
    </AuthLayout>
  );
}
