import { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, LayoutDashboard, ShieldCheck, Building2, LogOut } from 'lucide-react';
import { getDashboardPathForRole, useAuth } from '@/context/AuthContext';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

export function Navbar() {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isHome = location.pathname === '/';

  const isAdmin = user?.role === 'super_admin';
  const isOwner = user?.role === 'facility_owner' || user?.role === 'facility_manager';
  const isStaff = user?.role === 'facility_staff' || user?.role === 'staff';

  const portalPath = getDashboardPathForRole(user?.role);
  const portalLabel = isAdmin
    ? 'Admin Console'
    : isOwner
    ? 'Partner Console'
    : isStaff
    ? 'Staff Console'
    : 'My Account';

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    cn(
      'skyline-nav-link text-[13px] font-medium tracking-wide transition-colors duration-250',
      isHome
        ? isActive
          ? 'text-[#FFFFFF]'
          : 'text-[#F5F1E9]/82 hover:text-[#FFFFFF]'
        : isActive
        ? 'text-[#222321] font-semibold'
        : 'text-[#6F6A62] hover:text-[#222321]'
    );

  const handleLogout = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/login');
  };

  return (
    <header
      className={cn(
        'z-40 w-full transition-colors duration-300',
        isHome
          ? 'fixed top-0 left-0 right-0 bg-gradient-to-b from-[#222321]/75 via-[#222321]/40 to-transparent backdrop-blur-[6px]'
          : 'sticky top-0 border-b border-[rgba(34,35,33,0.1)] bg-[#F5F1E9]/92 backdrop-blur-xl'
      )}
    >
      <div className="mx-auto flex h-16 max-w-[1320px] items-center justify-between gap-4 px-4 sm:h-[80px] sm:gap-6 sm:px-6 lg:px-10">
        <Link to="/" className="inline-flex items-baseline gap-2" aria-label="PlayNexa Home">
          <span
            className={cn(
              'font-display text-2xl font-semibold tracking-tight',
              isHome ? 'text-[#FFFFFF]' : 'text-[#222321]'
            )}
          >
            PlayNexa<span className="text-[#A88962]">.</span>
          </span>
        </Link>

        <nav className="hidden items-center gap-7 lg:flex" aria-label="Primary Navigation">
          <NavLink to="/discover" className={navLinkClass}>
            Discover
          </NavLink>
          <NavLink to="/sports" className={navLinkClass}>
            Sports
          </NavLink>
          <NavLink to="/facilities" className={navLinkClass}>
            Facilities
          </NavLink>
          <NavLink to="/memberships" className={navLinkClass}>
            Memberships
          </NavLink>
          <NavLink to="/about" className={navLinkClass}>
            About
          </NavLink>
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          {user ? (
            <>
              <Link
                to={portalPath}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors',
                  isHome
                    ? 'border-[#F5F1E9]/30 bg-[#222321]/60 text-[#F5F1E9] hover:border-[#A88962]'
                    : 'border-[rgba(34,35,33,0.2)] bg-[#FFFFFF] text-[#222321] hover:border-[#A88962]'
                )}
              >
                {isAdmin ? (
                  <ShieldCheck className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" />
                ) : isOwner || isStaff ? (
                  <Building2 className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" />
                ) : (
                  <LayoutDashboard className="h-3.5 w-3.5 text-[#A88962]" aria-hidden="true" />
                )}
                {portalLabel}
              </Link>
              <Button
                variant={isHome ? 'ivory' : 'ghost'}
                size="sm"
                onClick={handleLogout}
                aria-label="Sign Out"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </>
          ) : (
            <>
              <Link
                to="/login"
                className={cn(
                  'px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] transition-colors',
                  isHome ? 'text-[#F5F1E9] hover:text-[#FFFFFF]' : 'text-[#222321] hover:text-[#A88962]'
                )}
              >
                Sign In
              </Link>
              <Link to="/register">
                <Button variant={isHome ? 'ivory' : 'primary'} size="sm">
                  Get Started
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className={cn(
            'inline-flex h-10 w-10 items-center justify-center rounded-full border lg:hidden cursor-pointer',
            isHome
              ? 'border-white/30 bg-[#222321]/50 text-[#FFFFFF]'
              : 'border-[rgba(34,35,33,0.2)] text-[#222321]'
          )}
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-[rgba(34,35,33,0.1)] bg-[#F5F1E9] px-5 py-6 text-[#222321] shadow-xl sm:px-6 lg:hidden">
          <div className="flex flex-col gap-3.5">
            <Link to="/discover" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Discover Near You
            </Link>
            <Link to="/sports" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Sports
            </Link>
            <Link to="/facilities" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Facilities
            </Link>
            <Link to="/memberships" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Memberships
            </Link>
            <Link to="/become-a-partner" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              Become a Partner
            </Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="text-sm font-medium">
              About PlayNexa
            </Link>
            <div className="my-1 h-px bg-[rgba(34,35,33,0.12)]" />
            {user ? (
              <>
                <Link
                  to={portalPath}
                  onClick={() => setMobileOpen(false)}
                  className="text-sm font-semibold text-[#A88962]"
                >
                  {portalLabel}
                </Link>
                <Button variant="outline" size="sm" onClick={handleLogout}>
                  Sign Out
                </Button>
              </>
            ) : (
              <div className="flex gap-3 pt-1">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button variant="outline" size="sm" className="w-full">
                    Sign In
                  </Button>
                </Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="flex-1">
                  <Button size="sm" className="w-full">
                    Get Started
                  </Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
