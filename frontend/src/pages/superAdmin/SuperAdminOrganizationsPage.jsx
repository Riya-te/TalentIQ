import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { formatDate } from '../../utils/formatters';

export function SuperAdminOrganizationsPage() {
  const toast = useToast();
  const [orgs, setOrgs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [verificationFilter, setVerificationFilter] = useState('');
  const [busyId, setBusyId] = useState('');

  const loadOrgs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (search.trim()) params.search = search.trim();
      if (verificationFilter) params.verificationStatus = verificationFilter;
      const { items } = await superAdminService.listOrganizations(params);
      setOrgs(items);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load organizations.'));
    } finally {
      setLoading(false);
    }
  }, [search, verificationFilter]);

  useEffect(() => {
    let active = true;
    const t = setTimeout(() => {
      if (active) loadOrgs();
    }, 200);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [loadOrgs]);

  const handleVerification = async (org, next) => {
    setBusyId(org._id);
    try {
      await superAdminService.updateOrganizationVerification(org._id, {
        verificationStatus: next,
        notes: `Updated by Super Admin to ${next}`,
      });
      toast.success(`${org.name} marked ${next}.`);
      loadOrgs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update verification.'));
    } finally {
      setBusyId('');
    }
  };

  const handleStatus = async (org, nextStatus) => {
    setBusyId(org._id);
    try {
      await superAdminService.updateOrganizationStatus(org._id, {
        status: nextStatus,
        reason: `Super Admin updated status to ${nextStatus}`,
      });
      toast.success(`${org.name} status updated to ${nextStatus}.`);
      loadOrgs();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to update organization status.'));
    } finally {
      setBusyId('');
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Tenant Registry"
        title="Organization Management"
        description="Verify registered hiring organizations, monitor team activity, and manage company status."
      />

      <div className="flex flex-wrap gap-3">
        <div className="min-w-[220px] flex-1">
          <Input
            placeholder="Search by company name, email, or industry..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select
          value={verificationFilter}
          onChange={(e) => setVerificationFilter(e.target.value)}
          className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700"
        >
          <option value="">All Verification</option>
          <option value="verified">Verified</option>
          <option value="pending">Pending</option>
          <option value="unverified">Unverified</option>
        </select>
      </div>

      <Card>
        <CardBody className="p-0">
          {loading ? (
            <div className="p-6"><ListSkeleton rows={4} /></div>
          ) : error ? (
            <div className="p-6"><ErrorState message={error} onRetry={loadOrgs} /></div>
          ) : orgs.length === 0 ? (
            <div className="p-8"><EmptyState title="No organizations found" description="Registered companies will appear here." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Organization</th>
                    <th className="px-4 py-3">Activity</th>
                    <th className="px-4 py-3">Verification</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {orgs.map((org) => (
                    <tr key={org._id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#0B1020]">{org.name}</p>
                        <p className="text-[11px] text-slate-500">{org.companyEmail}{org.industry ? ` · ${org.industry}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-600">
                        {org.memberCount ?? 0} members · {org.jobCount ?? 0} jobs · {org.applicationCount ?? 0} apps
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          tone={
                            org.verificationStatus === 'verified'
                              ? 'green'
                              : org.verificationStatus === 'pending'
                                ? 'amber'
                                : 'neutral'
                          }
                        >
                          {org.verificationStatus || 'unverified'}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={org.status === 'active' ? 'green' : org.status === 'suspended' ? 'red' : 'neutral'}>
                          {org.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{formatDate(org.createdAt)}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {org.verificationStatus !== 'verified' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === org._id}
                              onClick={() => handleVerification(org, 'verified')}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                              Verify
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={busyId === org._id}
                              onClick={() => handleVerification(org, 'unverified')}
                            >
                              Unverify
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant={org.status === 'active' ? 'dangerOutline' : 'secondary'}
                            disabled={busyId === org._id}
                            onClick={() => handleStatus(org, org.status === 'active' ? 'suspended' : 'active')}
                          >
                            {org.status === 'active' ? 'Suspend' : 'Activate'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
