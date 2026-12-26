import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';

export function AcceptInvitationPage() {
  const [searchParams] = useSearchParams();
  const { acceptInvitation } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    token: searchParams.get('token') || '',
    fullName: '',
    password: '',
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
      await acceptInvitation({
        token: form.token.trim(),
        fullName: form.fullName.trim(),
        password: form.password,
      });
      toast.success('Invitation accepted. Welcome to your organization workspace.');
      navigate('/recruiter/dashboard', { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to accept invitation.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Team Invitation"
      headline="Join your organization’s hiring workspace."
      description="Enter the single-use invitation token shared by your organization administrator to activate your recruiter account."
      highlights={[
        'Invitation tokens are SHA-256 hashed in MongoDB',
        'Single-use acceptance prevents token replay',
        'Automatically bound to the inviting organization',
      ]}
      formTitle="Accept recruiter invitation"
      formSubtitle="Complete your recruiter account setup below."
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
          label="Invitation token"
          name="token"
          autoComplete="one-time-code"
          required
          value={form.token}
          onChange={handleChange}
          placeholder="Paste token from your admin"
          error={fieldErrors.token}
        />
        <Input
          label="Full name"
          name="fullName"
          autoComplete="name"
          required
          value={form.fullName}
          onChange={handleChange}
          placeholder="Your full name"
          error={fieldErrors.fullName}
        />
        <div className="relative">
          <Input
            label="Create password"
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
        <Button
          type="submit"
          size="lg"
          className="w-full bg-[#3563F6] text-white shadow-[0_10px_28px_-10px_rgba(53,99,246,0.7)] hover:bg-[#2952DC]"
          isLoading={submitting}
        >
          Join Organization
        </Button>
      </form>
    </AuthLayout>
  );
}
