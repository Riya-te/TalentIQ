import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function RegisterCandidatePage() {
  const { registerCandidate } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    location: '',
    headline: '',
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
      const profile = {};
      if (form.location.trim()) profile.location = form.location.trim();
      if (form.headline.trim()) profile.headline = form.headline.trim();

      await registerCandidate({
        fullName: form.fullName.trim(),
        email: form.email.trim(),
        password: form.password,
        ...(Object.keys(profile).length > 0 ? { profile } : {}),
      });
      toast.success('Candidate account created.');
      navigate('/candidate/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to register account.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Candidate Onboarding"
      headline="One independent profile for every opportunity."
      description="Create your account, track profile readiness, upload a verified resume, and follow every application transparently."
      highlights={[
        'Apply across multiple organizations freely',
        'Upload & replace PDF/DOCX resumes securely',
        'Private recruiter notes are never exposed to candidates',
      ]}
      formTitle="Create candidate account"
      formSubtitle="Get started in under a minute."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#3563F6] hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}
        <Input
          label="Full name"
          name="fullName"
          autoComplete="name"
          required
          value={form.fullName}
          onChange={handleChange}
          placeholder="Ada Lovelace"
          error={fieldErrors.fullName}
        />
        <Input
          label="Email address"
          name="email"
          type="email"
          autoComplete="email"
          required
          value={form.email}
          onChange={handleChange}
          placeholder="ada@example.com"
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
            helperText="At least 8 characters with uppercase, lowercase, and a number."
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Headline (optional)"
            name="headline"
            value={form.headline}
            onChange={handleChange}
            placeholder="Backend Engineer"
            error={fieldErrors['profile.headline']}
          />
          <Input
            label="Location (optional)"
            name="location"
            value={form.location}
            onChange={handleChange}
            placeholder="Bengaluru, India"
            error={fieldErrors['profile.location']}
          />
        </div>
        <Button
          type="submit"
          size="lg"
          className="w-full bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.7)] hover:bg-[#2952DC]"
          isLoading={submitting}
        >
          Create Candidate Account
        </Button>
      </form>
    </AuthLayout>
  );
}
