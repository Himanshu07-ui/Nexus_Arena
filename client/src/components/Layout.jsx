import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Menu, X, ShieldCheck, ChevronDown, LogOut, User, Briefcase, Building2, Trophy, Database } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const PRIMARY_NAV = [
  { to: '/games', label: 'Games' },
  { to: '/tournaments', label: 'Tournaments' },
  { to: '/recruitment', label: 'Recruitment' },
  { to: '/colleges', label: 'Colleges' },
  { to: '/league', label: 'Nexus League' },
  { to: '/players', label: 'Players' },
];

export function Layout({ children }) {
  const { user, logout, hasRole } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    setMenuOpen(false);
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#E9E2D3] text-[#252923]">
      {/* Editorial Top Bar */}
      <header className="sticky top-0 z-40 bg-[#F6F2E9]/95 backdrop-blur-xs border-b border-[#D4CCBD]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Brand Wordmark */}
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <img
              src="/images/nexus-logo.jpg"
              alt="Nexus Logo"
              className="w-9 h-9 object-cover rounded-[3px] border border-[#D4CCBD]"
            />
            <div className="leading-none">
              <span className="font-display font-bold text-base tracking-tight block">
                NEXUS ARENA
              </span>
              <span className="text-[11px] text-[#77776D] tracking-wide hidden sm:block">
                Competitive Esports India
              </span>
            </div>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-7">
            {PRIMARY_NAV.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `text-sm font-medium transition-colors pb-0.5 border-b-2 ${
                    isActive
                      ? 'text-[#A65E3C] border-[#A65E3C]'
                      : 'text-[#252923] border-transparent hover:text-[#A65E3C]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Auth / Workspace Controls */}
          <div className="flex items-center gap-3">
            {user ? (
              <>
                <Link
                  to="/notifications"
                  className="relative p-2 border border-[#D4CCBD] rounded-[3px] hover:border-[#252923] transition-colors"
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {user.unreadNotifications > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 bg-[#A65E3C] text-[#F6F2E9] text-[10px] font-mono font-semibold flex items-center justify-center rounded-[2px]">
                      {user.unreadNotifications > 9 ? '9+' : user.unreadNotifications}
                    </span>
                  )}
                </Link>

                <div className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((o) => !o)}
                    className="flex items-center gap-2.5 px-3 py-1.5 border border-[#D4CCBD] bg-[#E9E2D3] hover:border-[#252923] rounded-[3px] text-sm"
                  >
                    <span className="font-mono text-xs text-[#A65E3C] font-semibold">
                      {user.playerProfile?.gamerId || 'ACCOUNT'}
                    </span>
                    <span className="font-medium max-w-[120px] truncate">{user.displayName}</span>
                    <ChevronDown className="w-3.5 h-3.5 text-[#77776D]" />
                  </button>

                  {menuOpen && (
                    <div
                      onMouseLeave={() => setMenuOpen(false)}
                      className="absolute right-0 mt-1.5 w-64 editorial-panel shadow-md py-1.5 z-50"
                    >
                      <div className="px-3.5 py-2 border-b border-[#D4CCBD]">
                        <p className="text-xs text-[#77776D]">Signed in as</p>
                        <p className="text-sm font-semibold truncate">{user.displayName}</p>
                        <p className="font-mono text-xs text-[#A65E3C]">
                          {user.playerProfile?.gamerId}
                        </p>
                      </div>
                      <Link
                        to="/dashboard"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-[#E9E2D3]"
                      >
                        <User className="w-4 h-4 text-[#77776D]" /> Player Dashboard
                      </Link>
                      {user.playerProfile?.gamerId && (
                        <Link
                          to={`/passport/${user.playerProfile.gamerId}`}
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-[#E9E2D3]"
                        >
                          <ShieldCheck className="w-4 h-4 text-[#777B63]" /> Public Gamer Passport
                        </Link>
                      )}
                      <Link
                        to="/recruitment/manage"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-[#E9E2D3]"
                      >
                        <Briefcase className="w-4 h-4 text-[#77776D]" /> Team & Recruitment Hub
                      </Link>
                      <Link
                        to="/college-hub"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-[#E9E2D3]"
                      >
                        <Building2 className="w-4 h-4 text-[#77776D]" /> College Management
                      </Link>
                      <Link
                        to="/organiser"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 px-3.5 py-2 text-sm hover:bg-[#E9E2D3]"
                      >
                        <Trophy className="w-4 h-4 text-[#77776D]" /> Organiser Desk
                      </Link>

                      {hasRole('reviewer', 'admin') && (
                        <Link
                          to="/reviewer"
                          onClick={() => setMenuOpen(false)}
                          className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#777B63] font-medium hover:bg-[#E9E2D3] border-t border-[#D4CCBD]"
                        >
                          <ShieldCheck className="w-4 h-4" /> Verification Reviewer Queue
                        </Link>
                      )}
                      {hasRole('admin') && (
                        <>
                          <Link
                            to="/admin"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#A65E3C] font-medium hover:bg-[#E9E2D3]"
                          >
                            <ShieldCheck className="w-4 h-4" /> Platform Administration
                          </Link>
                          <Link
                            to="/admin?tab=database"
                            onClick={() => setMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-sm text-[#252923] font-medium hover:bg-[#E9E2D3]"
                          >
                            <Database className="w-4 h-4 text-[#A65E3C]" /> Database Explorer
                          </Link>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-left hover:bg-[#E9E2D3] border-t border-[#D4CCBD] text-[#A65E3C]"
                      >
                        <LogOut className="w-4 h-4" /> Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="hidden sm:flex items-center gap-2.5">
                <Link to="/login" className="btn-ghost px-3.5 py-1.5 text-sm">
                  Sign In
                </Link>
                <Link to="/register" className="btn-primary px-4 py-1.5 text-sm">
                  Create Gamer ID
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2 border border-[#D4CCBD] rounded-[3px]"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="lg:hidden border-t border-[#D4CCBD] bg-[#F6F2E9] px-4 py-4 space-y-3">
            <div className="grid grid-cols-2 gap-2">
              {PRIMARY_NAV.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `px-3 py-2 text-sm font-medium border rounded-[3px] ${
                      isActive
                        ? 'border-[#A65E3C] bg-[#A65E3C]/10 text-[#A65E3C]'
                        : 'border-[#D4CCBD] bg-[#E9E2D3]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </div>
            {user ? (
              <div className="pt-3 border-t border-[#D4CCBD] space-y-2">
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="block px-3 py-2 text-sm font-semibold bg-[#252923] text-[#F6F2E9] rounded-[3px]"
                >
                  Player Dashboard ({user.playerProfile?.gamerId})
                </Link>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <Link
                    to="/recruitment/manage"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 border border-[#D4CCBD] rounded-[3px]"
                  >
                    Teams & Offers
                  </Link>
                  <Link
                    to="/college-hub"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 border border-[#D4CCBD] rounded-[3px]"
                  >
                    College Hub
                  </Link>
                  <Link
                    to="/organiser"
                    onClick={() => setMobileOpen(false)}
                    className="px-3 py-2 border border-[#D4CCBD] rounded-[3px]"
                  >
                    Organiser Desk
                  </Link>
                  {hasRole('reviewer', 'admin') && (
                    <Link
                      to="/reviewer"
                      onClick={() => setMobileOpen(false)}
                      className="px-3 py-2 border border-[#777B63] text-[#252923] rounded-[3px]"
                    >
                      Reviewer Queue
                    </Link>
                  )}
                  {hasRole('admin') && (
                    <Link
                      to="/admin"
                      onClick={() => setMobileOpen(false)}
                      className="px-3 py-2 border border-[#A65E3C] text-[#A65E3C] rounded-[3px]"
                    >
                      Admin Console
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2 text-sm border border-[#A65E3C] text-[#A65E3C] rounded-[3px]"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <div className="flex gap-2 pt-2 border-t border-[#D4CCBD]">
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center btn-ghost py-2 text-sm"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 text-center btn-primary py-2 text-sm"
                >
                  Create Gamer ID
                </Link>
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Deep Charcoal Editorial Footer */}
      <footer className="bg-[#252923] text-[#E9E2D3] border-t border-[#3A4037] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-10 border-b border-[#3A4037]">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-3">
                <img
                  src="/images/nexus-logo.jpg"
                  alt="Nexus Logo"
                  className="w-9 h-9 object-cover rounded-[3px] border border-[#3A4037]"
                />
                <span className="font-display font-bold text-lg tracking-tight">NEXUS ARENA</span>
              </div>
              <p className="text-sm text-[#D4CCBD] max-w-md leading-relaxed">
                More than a game. A place to compete, connect and get discovered. Built for
                India’s individual competitors, independent squads, collegiate esports clubs, and
                tournament organisers.
              </p>
              <p className="text-xs text-[#77776D]">
                One platform. Every player. Every game. Every opportunity.
              </p>
            </div>

            <div className="md:col-span-2 space-y-2 text-sm">
              <p className="font-display font-semibold text-[#F6F2E9]">Competitions</p>
              <ul className="space-y-1.5 text-[#D4CCBD]">
                <li><Link to="/games" className="hover:text-[#A65E3C]">Games Directory</Link></li>
                <li><Link to="/tournaments" className="hover:text-[#A65E3C]">Tournaments</Link></li>
                <li><Link to="/league" className="hover:text-[#A65E3C]">Nexus League</Link></li>
                <li><Link to="/teams" className="hover:text-[#A65E3C]">Registered Teams</Link></li>
              </ul>
            </div>

            <div className="md:col-span-2 space-y-2 text-sm">
              <p className="font-display font-semibold text-[#F6F2E9]">Ecosystem</p>
              <ul className="space-y-1.5 text-[#D4CCBD]">
                <li><Link to="/recruitment" className="hover:text-[#A65E3C]">Recruitment</Link></li>
                <li><Link to="/colleges" className="hover:text-[#A65E3C]">Colleges</Link></li>
                <li><Link to="/players" className="hover:text-[#A65E3C]">Gamer Passports</Link></li>
                <li><Link to="/register" className="hover:text-[#A65E3C]">Create Gamer ID</Link></li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2 text-sm">
              <p className="font-display font-semibold text-[#F6F2E9]">Verification & Fair Play</p>
              <p className="text-xs text-[#D4CCBD] leading-relaxed">
                Nexus Arena never asks for game account passwords or OTPs. Verification indicates
                that submitted evidence was reviewed according to platform rules.
              </p>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-xs text-[#77776D]">
            <span>© {new Date().getFullYear()} Nexus Arena India. All schedules displayed in IST.</span>
            <span>eFootball · Battlegrounds Mobile India (BGMI) · Garena Free Fire</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
