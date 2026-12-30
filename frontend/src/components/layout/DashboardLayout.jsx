import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  Briefcase,
  Building2,
  Calendar,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Crown,
  FileText,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  MailPlus,
  Menu,
  MessageSquare,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { NotificationBell } from '../notifications/NotificationBell';
import { useAuth } from '../../context/AuthContext';
import { getInitials } from '../../utils/formatters';

const NAV_BY_ROLE = {
  super_admin: [
    { to: '/super-admin/dashboard', label: 'Platform Overview', icon: LayoutDashboard },
    { to: '/super-admin/payments', label: 'Financials & Billing', icon: IndianRupee },
    { to: '/super-admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
    { to: '/super-admin/users', label: 'Users', icon: Users },
    { to: '/super-admin/organizations', label: 'Organizations', icon: Building2 },
    { to: '/super-admin/assessments', label: 'Assessments', icon: ClipboardCheck },
    { to: '/super-admin/costs', label: 'AI & Infra Costs', icon: Activity },
    { to: '/super-admin/audit-logs', label: 'Security & Audit', icon: ShieldCheck },
    { to: '/super-admin/settings', label: 'Settings', icon: Settings },
  ],
  candidate: [
    { to: '/candidate/dashboard', label: 'Overview', icon: LayoutDashboard },
    { to: '/candidate/profile', label: 'My Profile', icon: User },
    { to: '/candidate/resume', label: 'Resume', icon: FileText },
    { to: '/candidate/intelligence', label: 'Resume Intelligence', icon: Sparkles },
    { to: '/candidate/assessments', label: 'AI Skill Assessments', icon: ClipboardCheck },
    { to: '/candidate/companion', label: 'AI Companion', icon: MessageSquare },
    { to: '/candidate/jobs', label: 'Find Jobs', icon: Search },
    { to: '/candidate/applications', label: 'Applications', icon: Briefcase },
    { to: '/candidate/interviews', label: 'My Interviews', icon: Calendar },
    { to: '/candidate/premium', label: 'Premium Plan', icon: Crown },
    { to: '/candidate/settings', label: 'Settings', icon: Settings },
  ],
  recruiter: [
    { to: '/recruiter/dashboard', label: 'Hiring Overview', icon: LayoutDashboard },
    { to: '/recruiter/intelligence', label: 'Candidate Ranking', icon: Sparkles },
    { to: '/recruiter/assessments', label: 'Assessments', icon: ClipboardCheck },
    { to: '/recruiter/interviews', label: 'Interviews', icon: Calendar },
    { to: '/recruiter/reports', label: 'Reports', icon: BarChart3 },
    { to: '/recruiter/jobs', label: 'Jobs & Pipeline', icon: Briefcase },
    { to: '/recruiter/organization', label: 'My Company', icon: Building2 },
    { to: '/recruiter/settings', label: 'Settings', icon: Settings },
  ],
  admin: [
    { to: '/admin/dashboard', label: 'Company Overview', icon: LayoutDashboard },
    { to: '/admin/organization', label: 'Company Profile', icon: Building2 },
    { to: '/admin/members', label: 'Team Members', icon: Users },
    { to: '/admin/invitations', label: 'Invite Recruiters', icon: MailPlus },
    { to: '/admin/assessments', label: 'Org Assessments', icon: ClipboardCheck },
    { to: '/admin/reports', label: 'Org Reports', icon: BarChart3 },
    { to: '/admin/billing', label: 'Policies & Billing', icon: CreditCard },
    { to: '/admin/jobs', label: 'Company Jobs', icon: Briefcase },
    { to: '/recruiter/intelligence', label: 'Hiring Operations', icon: Sparkles },
    { to: '/admin/settings', label: 'Settings', icon: Settings },
  ],
};

const ROLE_LABELS = {
  super_admin: 'Platform Owner Console',
  candidate: 'Candidate Workspace',
  recruiter: 'Recruiter Hiring Ops',
  admin: 'Organization Admin',
};

const ROLE_BADGE_STYLES = {
  super_admin: 'bg-violet-500/20 border-violet-300/30 text-violet-200',
  admin: 'bg-emerald-500/20 border-emerald-300/30 text-emerald-200',
  recruiter: 'bg-blue-500/20 border-blue-300/30 text-blue-200',
  candidate: 'bg-white/[0.06] border-white/10 text-[#C7C5FF]',
};

const ROLE_DISPLAY_NAMES = {
  super_admin: 'Super Admin',
  admin: 'Organization Admin',
  recruiter: 'Recruiter',
  candidate: 'Candidate',
};

export function DashboardLayout() {
  const { user, organization, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const navigate = useNavigate();

  const role = user?.role || 'candidate';
  const navItems = NAV_BY_ROLE[role] || NAV_BY_ROLE.candidate;
  const settingsPath =
    role === 'super_admin' ? '/super-admin/settings' : `/${role}/settings`;
  const activeNavClass =
    role === 'super_admin'
      ? 'bg-gradient-to-r from-violet-600 to-[#3563F6] text-white shadow-[0_8px_22px_-10px_rgba(124,58,237,0.9)]'
      : 'bg-[#3563F6] text-white shadow-[0_8px_22px_-10px_rgba(53,99,246,0.9)]';

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const renderNavLinks = (onNavigate) => (
    <nav className="space-y-1 px-3 py-4" aria-label="Dashboard navigation">
      {navItems.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${isActive
                ? activeNavClass
                : 'text-slate-300 hover:bg-white/[0.08] hover:text-white'
              }`
            }
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );

  const sidebarContent = (onNavigate) => (
    <div className="surface-midnight relative flex h-full flex-col overflow-hidden text-white">
      <div aria-hidden="true" className="hero-grid pointer-events-none absolute inset-0 opacity-45" />
      <div className="relative flex h-16 items-center justify-between border-b border-white/10 px-5">
        <Link to="/" onClick={onNavigate}>
          <BrandLogo dark size="sm" />
        </Link>
        {onNavigate && (
          <button
            type="button"
            aria-label="Close navigation"
            onClick={onNavigate}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className={`relative mx-3 mt-4 rounded-xl border px-3.5 py-2.5 backdrop-blur-xs ${ROLE_BADGE_STYLES[role] || ROLE_BADGE_STYLES.candidate}`}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.15em]">
          {ROLE_LABELS[role]}
        </p>
        <p className="mt-0.5 truncate text-xs font-medium text-white/90">
          {role === 'super_admin'
            ? 'TalentIQ Global Platform'
            : organization?.name || user?.email || 'Independent Account'}
        </p>
      </div>

      <div className="relative flex-1 overflow-y-auto">{renderNavLinks(onNavigate)}</div>

      <div className="relative border-t border-white/10 p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-slate-300 transition-colors hover:bg-rose-500/15 hover:text-rose-200"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F7FC]">
      {/* Fixed deep-navy desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block shadow-xl">
        {sidebarContent()}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1020]/65 backdrop-blur-[2px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="fixed inset-y-0 left-0 w-72 shadow-2xl">
            {sidebarContent(() => setSidebarOpen(false))}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200/80 bg-white/88 px-4 backdrop-blur-md sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open navigation"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <Link
              to="/jobs"
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-blue-200 hover:bg-[#EEF3FF] hover:text-[#3563F6] sm:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              Public Job Board
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            {role === 'candidate' && <NotificationBell />}
            <div className="relative">
              <button
              type="button"
              onClick={() => setUserMenuOpen((prev) => !prev)}
              className="flex items-center gap-2.5 rounded-xl border border-transparent px-2.5 py-1.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-[#3563F6] to-[#121B35] text-xs font-semibold text-white shadow-xs">
                {getInitials(user?.fullName)}
              </span>
              <span className="hidden sm:block">
                <span className="block text-sm font-semibold leading-4 text-[#0B1020]">
                  {user?.fullName}
                </span>
                <span className="block text-[11px] text-slate-500">
                  {ROLE_DISPLAY_NAMES[role] || role}
                </span>
              </span>
              <ChevronDown className="h-4 w-4 text-slate-400" />
            </button>

            {userMenuOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setUserMenuOpen(false)} />
                <div className="animate-tiq-panel-in absolute right-0 z-20 mt-2 w-56 rounded-xl border border-slate-200 bg-white py-1.5 shadow-xl">
                  <div className="border-b border-slate-100 px-3.5 py-2.5">
                    <p className="truncate text-sm font-semibold text-[#0B1020]">{user?.fullName}</p>
                    <p className="truncate text-xs text-slate-500">{user?.email}</p>
                  </div>
                  <Link
                    to={settingsPath}
                    onClick={() => setUserMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 hover:bg-slate-50"
                  >
                    <Settings className="h-4 w-4 text-slate-400" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-sm text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign Out
                  </button>
                </div>
              </>
            )}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 animate-tiq-panel-in">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
