import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { authService } from '../../services/auth.service';
import { extractErrorMessage, extractFieldErrors } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Card, CardBody, CardHeader } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';
import { Button } from '../../components/ui/Button';
import { PageBanner } from '../../components/ui/MotionPrimitives';

export function SettingsPage() {
  const { user, setUser, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [accountForm, setAccountForm] = useState({
    fullName: user?.fullName || '',
    phone: user?.profile?.phone || '',
    location: user?.profile?.location || '',
    headline: user?.profile?.headline || '',
  });
  const [savingAccount, setSavingAccount] = useState(false);
  const [accountErrors, setAccountErrors] = useState({});

  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState({});

  const handleSaveAccount = async (e) => {
    e.preventDefault();
    setSavingAccount(true);
    setAccountErrors({});
    try {
      const data = await authService.updateProfile({
        fullName: accountForm.fullName.trim(),
        profile: {
          phone: accountForm.phone.trim(),
          location: accountForm.location.trim(),
          headline: accountForm.headline.trim(),
        },
      });
      setUser(data.user);
      toast.success('Account details updated.');
    } catch (err) {
      setAccountErrors(extractFieldErrors(err));
      toast.error(extractErrorMessage(err, 'Unable to update account.'));
    } finally {
      setSavingAccount(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPasswordErrors({});
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setPasswordErrors({ confirmPassword: 'Passwords do not match.' });
      return;
    }

    setSavingPassword(true);
    try {
      const data = await authService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      if (data?.user) setUser(data.user);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      toast.success('Password changed. Previous sessions have been revoked.');
    } catch (err) {
      setPasswordErrors(extractFieldErrors(err));
      toast.error(extractErrorMessage(err, 'Unable to change password.'));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageBanner
        eyebrow="Preferences & Security"
        title="Account Settings"
        description="Manage your profile information, password, and active session."
      />

      <Card>
        <CardHeader title="Account Information" description={user?.email} />
        <CardBody>
          <form onSubmit={handleSaveAccount} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Full Name"
                required
                value={accountForm.fullName}
                onChange={(e) => setAccountForm((p) => ({ ...p, fullName: e.target.value }))}
                error={accountErrors.fullName}
              />
              <Input
                label="Phone"
                value={accountForm.phone}
                onChange={(e) => setAccountForm((p) => ({ ...p, phone: e.target.value }))}
                error={accountErrors['profile.phone']}
              />
              <Input
                label="Location"
                value={accountForm.location}
                onChange={(e) => setAccountForm((p) => ({ ...p, location: e.target.value }))}
                error={accountErrors['profile.location']}
              />
              <Input
                label="Headline"
                value={accountForm.headline}
                onChange={(e) => setAccountForm((p) => ({ ...p, headline: e.target.value }))}
                error={accountErrors['profile.headline']}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" isLoading={savingAccount}>
                Save Changes
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader
          title="Change Password"
          description="Changing your password revokes all other active sessions immediately."
        />
        <CardBody>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <Input
              label="Current Password"
              type="password"
              required
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(e) => setPasswordForm((p) => ({ ...p, currentPassword: e.target.value }))}
              error={passwordErrors.currentPassword}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="New Password"
                type="password"
                required
                autoComplete="new-password"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm((p) => ({ ...p, newPassword: e.target.value }))}
                helperText="Min 8 chars, upper, lower, and a number."
                error={passwordErrors.newPassword}
              />
              <Input
                label="Confirm New Password"
                type="password"
                required
                autoComplete="new-password"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                error={passwordErrors.confirmPassword}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" isLoading={savingPassword}>
                Update Password
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Session" description="Revoke your current refresh token and sign out." />
        <CardBody>
          <Button variant="dangerOutline" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </CardBody>
      </Card>
    </div>
  );
}
