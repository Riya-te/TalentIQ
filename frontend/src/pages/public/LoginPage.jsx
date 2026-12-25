import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { AuthLayout } from '../../components/layout/AuthLayout';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ROLE_HOME } from '../../utils/constants';

function isPathAllowedForRole(pathname, role) {
  if (!pathname || !pathname.startsWith('/') || pathname === '/unauthorized' || pathname === '/login') {
    return false;
  }
  if (pathname === '/candidate' || pathname.startsWith('/candidate/')) {
    return role === 'candidate';
  }
  if (pathname === '/recruiter' || pathname.startsWith('/recruiter/')) {
    return role === 'recruiter' || role === 'admin';
  }
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return role === 'admin';
  }
  return true;
}

export function LoginPage() {
  const { user, isAuthenticated, isLoading, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

  // Avoid showing the login form when a valid session already exists
  if (!isLoading && isAuthenticated && user?.role) {
    return <Navigate to={ROLE_HOME[user.role] || '/'} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      const data = await login({ email: email.trim(), password });
      const role = data.user.role;
      toast.success(`Welcome back, ${data.user.fullName}.`);
      const fromPath = location.state?.from?.pathname;
      const fromSearch = location.state?.from?.search || '';
      // Never redirect a newly signed-in user to a protected page disallowed for their role
      const target = isPathAllowedForRole(fromPath, role)
        ? `${fromPath}${fromSearch}`
        : ROLE_HOME[role] || '/';
      navigate(target, { replace: true });
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password.'));
      setFieldErrors(extractFieldErrors(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      eyebrow="Secure Sign In"
      headline="Welcome back to your recruitment workspace."
      description="Sign in to access your role-specific dashboard—Candidate Portal, Recruiter Command Center, or Organization Admin Console."
      formTitle="Sign in to TalentIQ"
      formSubtitle="Enter your account email and password to continue."
      footer={
        <div className="space-y-1.5">
          <p>
            Looking for a job?{' '}
            <Link to="/register/candidate" className="font-semibold text-[#3563F6] hover:underline">
              Create candidate account
            </Link>
          </p>
          <p>
            Hiring for a team?{' '}
            <Link to="/register/recruiter" className="font-semibold text-[#3563F6] hover:underline">
              Register organization
            </Link>
          </p>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
            {error}
          </div>
        )}
        <Input
          label="Email address"
          name="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@company.com"
          error={fieldErrors.email}
        />
        <div className="relative">
          <Input
            label="Password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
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
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
