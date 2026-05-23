import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import ManusaFabricLogo from './ManusaFabricLogo';

const ROLE_LABELS: Record<string, string> = {
  COMPANY_MANAGER: 'Manager',
  STYLIST: 'Designer',
  MODELIST: 'Modelist',
  OPERATOR: 'Operator',
  CUTTER: 'Cutting',
  TRIM_SPECIALIST: 'Trim Specialist',
  ATOLYE_MANAGER: 'Workshop',
  PACKAGING_SPECIALIST: 'Packaging',
  PENDING: 'Pending',
};

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/models', label: 'Models', icon: 'layers' },
  { to: '/kanban', label: 'Kanban', icon: 'view_kanban' },
  { to: '/my-tasks', label: 'My Tasks', icon: 'task_alt' },
  { to: '/reports', label: 'Reports', icon: 'bar_chart' },
  { to: '/users', label: 'Users', icon: 'group', managerOnly: true },
];

export default function Layout({ children, noPadding }: { children: React.ReactNode; noPadding?: boolean }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const Sidebar = () => (
    <div className="flex flex-col h-full" style={{ background: 'var(--c-surface-low)' }}>
      {/* Logo */}
      <div className="flex flex-col px-6 py-5 mb-2 gap-1">
        <ManusaFabricLogo height={22} color="var(--c-on-bg)" />
        <p className="text-[10px] uppercase tracking-widest font-bold" style={{ color: 'var(--c-on-surface-var)' }}>
          Production Control
        </p>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 space-y-1">
        {NAV_ITEMS.filter(item => !item.managerOnly || user?.role === 'COMPANY_MANAGER').map(({ to, label, icon }) => {
          const active = location.pathname === to;
          return (
            <Link
              key={to}
              to={to}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold font-manrope transition-all"
              style={active ? {
                background: 'var(--c-surface-lowest)',
                color: 'var(--c-primary)',
                boxShadow: '0 1px 8px -2px rgba(0,88,190,0.10)',
              } : {
                color: 'var(--c-on-surface-var)',
              }}
              onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.color = 'var(--c-on-bg)'; }}
              onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.color = 'var(--c-on-surface-var)'; }}
            >
              <span className={`icon${active ? ' icon-fill' : ''}`} style={{ fontSize: 20 }}>{icon}</span>
              {label}
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="px-3 pb-5 pt-4" style={{ borderTop: '1px solid var(--c-outline-var)' }}>
        <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl mb-1"
          style={{ background: 'var(--c-surface-med)' }}>
          <div className="w-9 h-9 rounded-full flex items-center justify-center text-white silk-gradient text-xs font-bold font-manrope flex-shrink-0">
            {user?.email?.charAt(0).toUpperCase()}
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold truncate font-manrope" style={{ color: 'var(--c-on-bg)' }}>
              {user?.email}
            </p>
            <p className="text-[10px] truncate" style={{ color: 'var(--c-on-surface-var)' }}>
              {ROLE_LABELS[user?.role || ''] || user?.role}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-sm transition-all"
          style={{ color: 'var(--c-on-surface-var)' }}
          onMouseEnter={e => {
            (e.currentTarget as HTMLElement).style.background = 'var(--c-error-container)';
            (e.currentTarget as HTMLElement).style.color = 'var(--c-error)';
          }}
          onMouseLeave={e => {
            (e.currentTarget as HTMLElement).style.background = 'transparent';
            (e.currentTarget as HTMLElement).style.color = 'var(--c-on-surface-var)';
          }}
        >
          <span className="icon" style={{ fontSize: 18 }}>logout</span>
          <span className="text-sm font-medium">Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex" style={{ background: 'var(--c-surface)', ...(noPadding ? { height: '100vh', overflow: 'hidden' } : { minHeight: '100vh' }) }}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 fixed inset-y-0 left-0 z-30 border-r"
        style={{ borderColor: 'var(--c-outline-var)', background: 'var(--c-surface-low)' }}>
        <Sidebar />
      </aside>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 bg-black/40 z-40 lg:hidden" onClick={() => setMobileOpen(false)} />
      )}

      {/* Mobile sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 lg:hidden transition-transform duration-300 border-r ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}
        style={{ borderColor: 'var(--c-outline-var)', background: 'var(--c-surface-low)' }}
      >
        <div className="absolute top-4 right-3">
          <button onClick={() => setMobileOpen(false)} className="p-1.5 rounded-lg"
            style={{ color: 'var(--c-on-surface-var)' }}>
            <span className="icon" style={{ fontSize: 20 }}>close</span>
          </button>
        </div>
        <Sidebar />
      </aside>

      {/* Main */}
      <div className="flex-1 lg:ml-64 flex flex-col" style={noPadding ? { height: '100vh' } : { minHeight: '100vh' }}>
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-16 flex justify-between items-center px-6 lg:px-8 border-b backdrop-blur-md"
          style={{ background: 'rgba(249,249,255,0.85)', borderColor: 'var(--c-outline-var)' }}>
          <div className="flex items-center gap-4">
            <button className="lg:hidden p-2 rounded-xl" style={{ color: 'var(--c-on-surface-var)' }}
              onClick={() => setMobileOpen(true)}>
              <span className="icon" style={{ fontSize: 22 }}>menu</span>
            </button>
            <span className="font-manrope font-extrabold text-lg tracking-tight hidden sm:block"
              style={{ color: 'var(--c-on-bg)' }}>
              Manusa Fabric
            </span>
          </div>
          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative hidden lg:block">
              <span className="icon absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ fontSize: 18, color: 'var(--c-outline)' }}>search</span>
              <input
                type="text"
                placeholder="Quick Search"
                className="text-sm pl-10 pr-4 py-2 rounded-xl border-none outline-none w-56 focus:w-72 transition-all duration-200"
                style={{ background: 'var(--c-surface-low)', color: 'var(--c-on-bg)' }}
              />
            </div>
            <button className="p-2 rounded-full transition-colors"
              style={{ color: 'var(--c-on-surface-var)' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-high)'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
              <span className="icon" style={{ fontSize: 22 }}>notifications</span>
            </button>
            <button className="p-2 rounded-full transition-colors"
              style={{ color: 'var(--c-on-surface-var)' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-high)'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
              <span className="icon" style={{ fontSize: 22 }}>settings</span>
            </button>
            <button className="p-2 rounded-full transition-colors"
              style={{ color: 'var(--c-on-surface-var)' }}
              onMouseEnter={e => (e.currentTarget as HTMLElement).style.background = 'var(--c-surface-high)'}
              onMouseLeave={e => (e.currentTarget as HTMLElement).style.background = 'transparent'}>
              <span className="icon" style={{ fontSize: 22 }}>account_circle</span>
            </button>
          </div>
        </header>

        <main className={noPadding ? 'flex-1 flex flex-col' : 'flex-1 p-6 lg:p-8'} style={noPadding ? { minHeight: 0 } : undefined}>
          {children}
        </main>
      </div>
    </div>
  );
}
