import { useCallback, useEffect, useState } from 'react';
import { Copy, MailPlus, Trash2 } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/Badge';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { EmptyState, ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { formatDateTime } from '../../utils/formatters';

export function AdminInvitationsPage() {
  const toast = useToast();
  const [invitations, setInvitations] = useState([]);
  const [email, setEmail] = useState('');
  const [creating, setCreating] = useState(false);
  const [emailError, setEmailError] = useState('');
  const [latestToken, setLatestToken] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [revoking, setRevoking] = useState(false);

  const loadInvitations = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await organizationsService.listInvitations();
      setInvitations(data);
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load invitations.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadInvitations();
    });
    return () => {
      active = false;
    };
  }, [loadInvitations]);

  const handleInvite = async (e) => {
    e.preventDefault();
    setCreating(true);
    setEmailError('');
    try {
      const result = await organizationsService.createInvitation(email.trim());
      setLatestToken({
        email: result.invitation.email,
        token: result.invitationToken,
      });
      setEmail('');
      toast.success('Recruiter invitation created.');
      await loadInvitations();
    } catch (err) {
      const fields = extractFieldErrors(err);
      setEmailError(fields.email || '');
      toast.error(extractErrorMessage(err, 'Unable to create invitation.'));
    } finally {
      setCreating(false);
    }
  };

  const handleCopy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard.');
    } catch {
      toast.error('Unable to copy automatically.');
    }
  };

  const handleRevoke = async () => {
    if (!revokeTarget) return;
    setRevoking(true);
    try {
      await organizationsService.revokeInvitation(revokeTarget._id);
      toast.success('Invitation revoked.');
      setRevokeTarget(null);
      await loadInvitations();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to revoke invitation.'));
    } finally {
      setRevoking(false);
    }
  };

  const inviteLink = latestToken
    ? `${window.location.origin}/accept-invitation?token=${latestToken.token}`
    : '';

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Recruiter Onboarding"
        title="Recruiter Invitations"
        description="Invite new recruiters to join your organization securely with single-use hashed tokens."
      />

      <Card>
        <CardHeader title="Send Invitation" />
        <CardBody className="space-y-4">
          <form onSubmit={handleInvite} className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1">
              <Input
                label="Recruiter Email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="recruiter@company.com"
                error={emailError}
              />
            </div>
            <Button type="submit" isLoading={creating}>
              <MailPlus className="h-4 w-4" />
              Create Invitation
            </Button>
          </form>

          {latestToken && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm">
              <p className="font-medium text-blue-900">
                Invitation token for {latestToken.email} (shown once)
              </p>
              <p className="mt-1 text-xs text-blue-800">
                Share this link securely with the invitee — email delivery is not configured yet.
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <code className="flex-1 truncate rounded border border-blue-200 bg-white px-2.5 py-1.5 text-xs text-slate-800">
                  {inviteLink}
                </code>
                <Button variant="secondary" size="sm" onClick={() => handleCopy(inviteLink)}>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </Button>
                <Button variant="secondary" size="sm" onClick={() => handleCopy(latestToken.token)}>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Token
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadInvitations} />
      ) : invitations.length === 0 ? (
        <EmptyState
          icon={MailPlus}
          title="No invitations sent"
          description="Issue an invitation above to add a recruiter to your organization."
        />
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Email</th>
                  <th className="px-5 py-3">Role</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3">Expires</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invitations.map((inv) => (
                  <tr key={inv._id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-medium text-slate-900">{inv.email}</td>
                    <td className="px-5 py-3.5 capitalize text-slate-600">{inv.role}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={inv.status} type="user" />
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">
                      {formatDateTime(inv.expiresAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {inv.status === 'pending' && (
                        <Button
                          variant="dangerOutline"
                          size="sm"
                          onClick={() => setRevokeTarget(inv)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Revoke
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        onConfirm={handleRevoke}
        title="Revoke invitation?"
        description="The invitation token will immediately become invalid."
        confirmLabel="Revoke"
        isLoading={revoking}
      />
    </div>
  );
}
