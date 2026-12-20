import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import { BrandLogo } from '../ui/BrandLogo';
import { Button } from '../ui/Button';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../utils/constants';

export function PublicLayout() {
  const { isAuthenticated, user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isLanding = location.pathname === '/';
  const useDarkNav = isLanding && !scrolled && !menuOpen;
  const dashboardPath = ROLE_HOME[user?.role] || '/login';

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    navigate('/');
  };

  const navClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      useDarkNav
        ? isActive
          ? 'text-white'
          : 'text-slate-300 hover:text-white'
        : isActive
          ? 'text-[#3563F6]'
          : 'text-slate-600 hover:text-[#10172A]'
    }`;

  const anchorClass = `text-sm font-medium transition-colors ${
    useDarkNav ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-[#10172A]'
  }`;

  return (
    <div className="flex min-h-screen flex-col bg-[#F7F8FC]">
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-all duration-300 ${
          useDarkNav
            ? 'border-b border-white/10 bg-[#10172A]/70 backdrop-blur-md'
            : 'border-b border-slate-200/90 bg-white/95 shadow-xs backdrop-blur-md'
        }`}
      >
        <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link to="/" className="focus:outline-none">
            <BrandLogo dark={useDarkNav} />
          </Link>

          <nav className="hidden items-center gap-7 md:flex" aria-label="Primary navigation">
            {isLanding ? (
              <a href="#product" className={anchorClass}>
                Product
              </a>
            ) : (
              <Link to="/#product" className={anchorClass}>
                Product
              </Link>
            )}
            <NavLink to="/jobs" className={navClass}>
              Browse Jobs
            </NavLink>
            <NavLink to="/register/recruiter" className={navClass}>
              For Employers
            </NavLink>
            <NavLink to="/about" className={navClass}>
              About
            </NavLink>
          </nav>

          <div className="hidden items-center gap-2.5 md:flex">
            {isAuthenticated ? (
              <>
                <Button
                  variant={useDarkNav ? 'secondary' : 'secondary'}
                  size="sm"
                  onClick={() => navigate(dashboardPath)}
                  className={
                    useDarkNav
                      ? 'border-white/20 bg-white/10 text-white hover:bg-white/20'
                      : ''
                  }
                >
                  Dashboard
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  className={useDarkNav ? 'text-slate-200 hover:bg-white/10 hover:text-white' : ''}
                >
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link to="/login">
                  <Button
                    variant="ghost"
                    size="sm"
                    className={useDarkNav ? 'text-slate-200 hover:bg-white/10 hover:text-white' : ''}
                  >
                    Sign In
                  </Button>
                </Link>
                <Link to="/register/recruiter">
                  <Button
                    size="sm"
                    className="bg-[#3563F6] text-white shadow-sm hover:bg-[#2952DC]"
                  >
                    Get Started
                  </Button>
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className={`rounded-lg p-2 md:hidden ${
              useDarkNav ? 'text-slate-200 hover:bg-white/10' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {menuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden">
            <div className="flex flex-col gap-3">
              <Link
                to="/#product"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-[#3563F6]"
              >
                Product
              </Link>
              <NavLink
                to="/jobs"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-[#3563F6]"
              >
                Browse Jobs
              </NavLink>
              <NavLink
                to="/register/recruiter"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-[#3563F6]"
              >
                For Employers
              </NavLink>
              <NavLink
                to="/about"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-[#3563F6]"
              >
                About
              </NavLink>
              <NavLink
                to="/accept-invitation"
                onClick={() => setMenuOpen(false)}
                className="text-sm font-medium text-slate-700 hover:text-[#3563F6]"
              >
                Accept Invite
              </NavLink>
              <div className="mt-2 flex flex-col gap-2 border-t border-slate-100 pt-3">
                {isAuthenticated ? (
                  <>
                    <Button
                      onClick={() => {
                        setMenuOpen(false);
                        navigate(dashboardPath);
                      }}
                    >
                      Dashboard
                    </Button>
                    <Button variant="secondary" onClick={handleLogout}>
                      Sign Out
                    </Button>
                  </>
                ) : (
                  <>
                    <Link to="/login" onClick={() => setMenuOpen(false)}>
                      <Button variant="secondary" className="w-full">
                        Sign In
                      </Button>
                    </Link>
                    <Link to="/register/recruiter" onClick={() => setMenuOpen(false)}>
                      <Button className="w-full bg-[#3563F6] hover:bg-[#2952DC]">
                        Get Started
                      </Button>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      <main className={`flex-1 ${isLanding ? '' : 'pt-[72px]'}`}>
        <Outlet />
      </main>

      <footer className="border-t border-slate-800 bg-[#0A0F1D] text-slate-400">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-5">
            <div className="sm:col-span-2">
              <BrandLogo dark size="sm" />
              <p className="mt-4 max-w-sm text-sm leading-6 text-slate-400">
                AI-powered recruitment and candidate intelligence platform unifying hiring teams,
                isolated organization workspaces, verified resume handling, and transparent
                application pipelines.
              </p>
              <p className="mt-4 text-xs text-slate-400">
                Contact:{' '}
                <a
                  href="mailto:riyakumari1011.2006@gmail.com"
                  className="text-slate-300 underline-offset-2 transition hover:text-white hover:underline"
                >
                  riyakumari1011.2006@gmail.com
                </a>
              </p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Product
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/#product" className="hover:text-white">Platform Overview</Link></li>
                <li><Link to="/#workflow" className="hover:text-white">How It Works</Link></li>
                <li><Link to="/#showcase" className="hover:text-white">Interface Showcase</Link></li>
                <li><Link to="/about" className="hover:text-white">About TalentIQ</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Candidates
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/jobs" className="hover:text-white">Browse Jobs</Link></li>
                <li><Link to="/register/candidate" className="hover:text-white">Create Profile</Link></li>
                <li><Link to="/login" className="hover:text-white">Candidate Sign In</Link></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
                Employers
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><Link to="/register/recruiter" className="hover:text-white">Register Organization</Link></li>
                <li><Link to="/accept-invitation" className="hover:text-white">Accept Invitation</Link></li>
                <li><Link to="/login" className="hover:text-white">Workspace Sign In</Link></li>
              </ul>
            </div>
          </div>
          <div className="mt-12 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center">
            <div className="space-y-1">
              <p>© {new Date().getFullYear()} TalentIQ. All rights reserved.</p>
              <p className="text-[11px] text-slate-500">
                Designed and developed by Riya Kumari · B.Tech Computer Science &amp; Engineering — TalentIQ Project
              </p>
            </div>
            <div className="flex gap-5">
              <span>Privacy Policy (coming soon)</span>
              <span>Terms of Service (coming soon)</span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
