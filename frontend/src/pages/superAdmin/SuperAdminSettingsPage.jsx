import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { superAdminService } from '../../services/superAdmin.service';
import { extractErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { ErrorState, ListSkeleton } from '../../components/ui/Feedback';
import { PageBanner } from '../../components/ui/MotionPrimitives';
import { SettingsPage } from '../shared/SettingsPage';

export function SuperAdminSettingsPage() {
  const toast = useToast();
  const [tab, setTab] = useState('platform'); // 'platform' | 'account'
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [subConfig, setSubConfig] = useState(null);
  const [persisted, setPersisted] = useState(false);
  const [form, setForm] = useState({
    platformName: 'TalentIQ',
    supportEmail: '',
    maintenanceBannerEnabled: false,
    maintenanceBannerMessage: '',
    auditRetentionDays: 365,
    usageRetentionDays: 180,
    notifications: {
      onOrganizationRegistration: true,
      onPaymentFailure: true,
      onSecurityEvents: true,
    },
    assessmentDefaults: {
      enabled: false,
      passingScorePercent: 70,
      discountPercentOnPass: 0,
      maxAttemptsPerMonth: 3,
    },
  });

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await superAdminService.getSettings();
      const s = data?.settings || {};
      setSubConfig(data?.subscriptionConfig || null);
      setPersisted(Boolean(data?.persisted));
      setForm({
        platformName: s.platformName || 'TalentIQ',
        supportEmail: s.supportEmail || '',
        maintenanceBannerEnabled: Boolean(s.maintenanceBannerEnabled),
        maintenanceBannerMessage: s.maintenanceBannerMessage || '',
        auditRetentionDays: s.auditRetentionDays ?? 365,
        usageRetentionDays: s.usageRetentionDays ?? 180,
        notifications: {
          onOrganizationRegistration: s.notifications?.onOrganizationRegistration ?? true,
          onPaymentFailure: s.notifications?.onPaymentFailure ?? true,
          onSecurityEvents: s.notifications?.onSecurityEvents ?? true,
        },
        assessmentDefaults: {
          enabled: Boolean(s.assessmentDefaults?.enabled),
          passingScorePercent: s.assessmentDefaults?.passingScorePercent ?? 70,
          discountPercentOnPass: s.assessmentDefaults?.discountPercentOnPass ?? 0,
          maxAttemptsPerMonth: s.assessmentDefaults?.maxAttemptsPerMonth ?? 3,
        },
      });
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load platform settings.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) loadSettings();
    });
    return () => {
      active = false;
    };
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await superAdminService.updateSettings({
        platformName: form.platformName.trim(),
        supportEmail: form.supportEmail.trim(),
        maintenanceBannerEnabled: form.maintenanceBannerEnabled,
        maintenanceBannerMessage: form.maintenanceBannerMessage.trim(),
        auditRetentionDays: Number(form.auditRetentionDays),
        usageRetentionDays: Number(form.usageRetentionDays),
        notifications: form.notifications,
        assessmentDefaults: {
          enabled: form.assessmentDefaults.enabled,
          passingScorePercent: Number(form.assessmentDefaults.passingScorePercent),
          discountPercentOnPass: Number(form.assessmentDefaults.discountPercentOnPass),
          maxAttemptsPerMonth: Number(form.assessmentDefaults.maxAttemptsPerMonth),
        },
      });
      setPersisted(true);
      toast.success('Platform settings saved and audited.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Unable to save platform settings.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageBanner
        eyebrow="Platform Configuration"
        title="Super Admin Settings"
        description="MongoDB-persisted operational defaults, retention policies, and account security. Secret keys remain strictly server-side in environment variables."
      />

      <div className="flex gap-1.5 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        {[
          { id: 'platform', label: 'Platform Settings' },
          { id: 'account', label: 'My Account & Password' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
              tab === t.id ? 'bg-[#0B1020] text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'account' ? (
        <SettingsPage />
      ) : loading ? (
        <ListSkeleton rows={5} />
      ) : error ? (
        <ErrorState message={error} onRetry={loadSettings} />
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          <Card>
            <CardHeader
              title="Platform Information"
              description={persisted ? 'Loaded from MongoDB PlatformSetting.' : 'Using defaults until saved.'}
            />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Input label="Platform Name" required value={form.platformName} onChange={(e) => setForm((p) => ({ ...p, platformName: e.target.value }))} />
              <Input label="Support Email" type="email" value={form.supportEmail} onChange={(e) => setForm((p) => ({ ...p, supportEmail: e.target.value }))} placeholder="support@example.com" />
              <label className="flex items-center gap-2 text-xs text-slate-700 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.maintenanceBannerEnabled}
                  onChange={(e) => setForm((p) => ({ ...p, maintenanceBannerEnabled: e.target.checked }))}
                />
                Enable maintenance banner flag
              </label>
              <div className="sm:col-span-2">
                <Input label="Maintenance Message" value={form.maintenanceBannerMessage} onChange={(e) => setForm((p) => ({ ...p, maintenanceBannerMessage: e.target.value }))} placeholder="Optional scheduled maintenance notice" />
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Security & Subscription Configuration (Read-Only Secrets)" description="API keys and payment secrets are never sent to the browser." />
            <CardBody className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
                <div className="flex items-center gap-2 text-amber-900">
                  <ShieldCheck className="h-4 w-4 text-amber-600" />
                  <span>{subConfig?.note || 'Razorpay remains strictly in TEST MODE.'}</span>
                </div>
                <Badge tone="amber">TEST MODE LOCKED</Badge>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {(subConfig?.candidatePlans || []).map((pl) => (
                  <div key={pl.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="font-semibold text-[#0B1020]">{pl.name}</p>
                    <p className="text-slate-600">₹{pl.priceInr}{pl.durationDays ? ` / ${pl.durationDays} days` : ' forever'}</p>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Audit & Telemetry Retention Policy" description="Saved policy targets (no automatic destructive purge runs without explicit job approval)." />
            <CardBody className="grid gap-4 sm:grid-cols-2">
              <Input label="Audit Log Retention (days)" type="number" min="30" max="3650" value={form.auditRetentionDays} onChange={(e) => setForm((p) => ({ ...p, auditRetentionDays: e.target.value }))} />
              <Input label="Usage Event Retention (days)" type="number" min="7" max="1825" value={form.usageRetentionDays} onChange={(e) => setForm((p) => ({ ...p, usageRetentionDays: e.target.value }))} />
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Notification Preferences" description="Persisted admin notification preferences." />
            <CardBody className="space-y-2.5 text-xs text-slate-700">
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.notifications.onOrganizationRegistration} onChange={(e) => setForm((p) => ({ ...p, notifications: { ...p.notifications, onOrganizationRegistration: e.target.checked } }))} />
                Notify on new organization registration
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.notifications.onPaymentFailure} onChange={(e) => setForm((p) => ({ ...p, notifications: { ...p.notifications, onPaymentFailure: e.target.checked } }))} />
                Notify on payment failures
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.notifications.onSecurityEvents} onChange={(e) => setForm((p) => ({ ...p, notifications: { ...p.notifications, onSecurityEvents: e.target.checked } }))} />
                Notify on security warnings &amp; authorization denials
              </label>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Assessment & Discount Defaults (Phase 2 Draft)"
              description="Saved in MongoDB for the upcoming Phase 2 Candidate AI Assessment engine. Not enforced until Phase 2 launches."
            />
            <CardBody className="grid gap-4 sm:grid-cols-3">
              <Input label="Passing Score (%)" type="number" min="0" max="100" value={form.assessmentDefaults.passingScorePercent} onChange={(e) => setForm((p) => ({ ...p, assessmentDefaults: { ...p.assessmentDefaults, passingScorePercent: e.target.value } }))} />
              <Input label="Discount on Pass (%)" type="number" min="0" max="50" value={form.assessmentDefaults.discountPercentOnPass} onChange={(e) => setForm((p) => ({ ...p, assessmentDefaults: { ...p.assessmentDefaults, discountPercentOnPass: e.target.value } }))} />
              <Input label="Max Attempts / Month" type="number" min="1" max="20" value={form.assessmentDefaults.maxAttemptsPerMonth} onChange={(e) => setForm((p) => ({ ...p, assessmentDefaults: { ...p.assessmentDefaults, maxAttemptsPerMonth: e.target.value } }))} />
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" isLoading={saving}>Save Platform Settings</Button>
          </div>
        </form>
      )}
    </div>
  );
}
