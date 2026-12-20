import { Building2, ExternalLink, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { StatusBadge } from '../../components/ui/Badge';

export function RecruiterOrganizationPage() {
  const { organization, user } = useAuth();

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Organization</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your hiring workspace details fetched from the authenticated session.
        </p>
      </div>

      <Card>
        <CardHeader
          title={organization?.name || 'Organization'}
          action={organization?.status ? <StatusBadge status={organization.status} type="user" /> : null}
        />
        <CardBody className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Company Email</p>
            <p className="mt-0.5 font-medium text-slate-900">{organization?.companyEmail || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Industry</p>
            <p className="mt-0.5 font-medium text-slate-900">{organization?.industry || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Workspace Slug</p>
            <p className="mt-0.5 font-mono text-xs text-slate-700">{organization?.slug || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Website</p>
            {organization?.website ? (
              <a
                href={organization.website}
                target="_blank"
                rel="noreferrer"
                className="mt-0.5 inline-flex items-center gap-1 font-medium text-blue-600 hover:underline"
              >
                {organization.website}
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            ) : (
              <p className="mt-0.5 text-slate-500">—</p>
            )}
          </div>
        </CardBody>
      </Card>

      {user?.role !== 'admin' && (
        <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
          <Lock className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" />
          <div>
            <p className="font-medium text-slate-900">Member & invitation management requires Admin role</p>
            <p className="mt-1">
              The backend restricts <code className="rounded bg-slate-100 px-1 py-0.5 text-xs">/api/v1/organization/*</code>{' '}
              management endpoints to organization administrators. Ask your organization admin to
              invite recruiters or update organization settings.
            </p>
          </div>
        </div>
      )}

      {!organization && (
        <div className="flex items-center gap-2 text-sm text-slate-500">
          <Building2 className="h-4 w-4" />
          No organization details attached to this session.
        </div>
      )}
    </div>
  );
}
