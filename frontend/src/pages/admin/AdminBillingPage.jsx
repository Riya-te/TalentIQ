import { useCallback, useEffect, useState } from 'react';
import { CreditCard, ShieldCheck } from 'lucide-react';
import { organizationsService } from '../../services/organizations.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';

export function AdminBillingPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [policies, setPolicies] = useState({
    allowGlobalQuestionLibrary: true,
    requireOrgAdminPublishApproval: false,
    defaultPassingPercentage: 70,
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await organizationsService.getBilling();
      setData(res);
      setPolicies({
        allowGlobalQuestionLibrary: res?.policies?.allowGlobalQuestionLibrary ?? true,
        requireOrgAdminPublishApproval: res?.policies?.requireOrgAdminPublishApproval ?? false,
        defaultPassingPercentage: res?.policies?.defaultPassingPercentage ?? 70,
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load billing and policy settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const handleSavePolicies = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await organizationsService.updatePolicies({
        allowGlobalQuestionLibrary: Boolean(policies.allowGlobalQuestionLibrary),
        requireOrgAdminPublishApproval: Boolean(policies.requireOrgAdminPublishApproval),
        defaultPassingPercentage: Number(policies.defaultPassingPercentage),
      });
      setPolicies(updated);
      toast.success('Organization policies saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save organization policies.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <ListSkeleton rows={3} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Governance & Plan"
        title="Organization Policies & Billing"
        description="Configure recruiter assessment guardrails and review your organization subscription status."
      />

      <Card>
        <CardHeader
          title="Subscription & Billing Status"
          description="Read-only plan summary managed by TalentIQ Platform Owner."
        />
        <CardBody className="space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EEF3FF] text-[#3563F6]">
                <CreditCard className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-[#0B1020]">{data?.billing?.planName || 'Organization Foundation'}</p>
                <p className="text-xs text-slate-500">Verification: {data?.organization?.verificationStatus || 'unverified'}</p>
              </div>
            </div>
            <Badge tone="amber">{data?.billing?.billingStatus || 'not_enforced'}</Badge>
          </div>
          <p className="rounded-xl border border-blue-100 bg-[#EEF3FF]/60 p-3 text-xs text-slate-700">
            {data?.billing?.testModeNotice}
          </p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Hiring & Assessment Policies"
          description="Control how your recruiters use the optional global question bank and publish org assessments."
        />
        <CardBody>
          <form onSubmit={handleSavePolicies} className="space-y-4">
            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-4 hover:border-blue-200">
              <div>
                <p className="text-sm font-semibold text-[#0B1020]">Allow Global Question Library</p>
                <p className="text-xs text-slate-500">
                  When disabled, recruiters may only build assessments from your organization&apos;s own custom questions.
                </p>
              </div>
              <input
                type="checkbox"
                checked={policies.allowGlobalQuestionLibrary}
                onChange={(e) => setPolicies((p) => ({ ...p, allowGlobalQuestionLibrary: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#3563F6]"
              />
            </label>

            <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200 p-4 hover:border-blue-200">
              <div>
                <p className="text-sm font-semibold text-[#0B1020]">Require Organization Admin Approval to Publish</p>
                <p className="text-xs text-slate-500">
                  When enabled, recruiters can save draft assessments, but only an Organization Admin can publish them.
                </p>
              </div>
              <input
                type="checkbox"
                checked={policies.requireOrgAdminPublishApproval}
                onChange={(e) => setPolicies((p) => ({ ...p, requireOrgAdminPublishApproval: e.target.checked }))}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-[#3563F6]"
              />
            </label>

            <div className="max-w-xs">
              <Input
                type="number"
                min={0}
                max={100}
                label="Default Passing Percentage (%)"
                value={policies.defaultPassingPercentage}
                onChange={(e) => setPolicies((p) => ({ ...p, defaultPassingPercentage: e.target.value }))}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={saving}>
                <ShieldCheck className="h-4 w-4" />
                Save Organization Policies
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
