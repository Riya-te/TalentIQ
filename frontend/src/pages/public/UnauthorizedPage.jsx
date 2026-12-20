import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../utils/constants';

export function UnauthorizedPage() {
  const { isAuthenticated, user } = useAuth();
  const home = isAuthenticated ? ROLE_HOME[user?.role] || '/' : '/';

  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-24 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
        <ShieldAlert className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold text-slate-900">Access restricted</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">
        Your current account role does not have permission to view this page. All permissions are
        also enforced by the TalentIQ backend.
      </p>
      <div className="mt-6 flex gap-3">
        <Link to={home}>
          <Button>Go to Dashboard</Button>
        </Link>
        <Link to="/jobs">
          <Button variant="secondary">Browse Jobs</Button>
        </Link>
      </div>
    </div>
  );
}
