import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import type { UserRole } from '@/lib/types';
import { useAuth } from '@/features/auth/useAuth';

interface NavItem {
  label: string;
  to: string;
  roles?: UserRole[];
  disabled?: boolean;
}

const navigation: NavItem[] = [
  { label: 'Dashboard', to: '/' },
  { label: 'Servidores', to: '/servers' },
  { label: 'Atualizações', to: '/updates' },
  { label: 'Jobs', to: '/jobs' },
  { label: 'Manutenção', to: '/maintenance' },
  { label: 'Histórico', to: '/history' },
  { label: 'Auditoria', to: '/audit', roles: ['ADMIN'] },
  { label: 'Configurações', to: '/settings', roles: ['ADMIN'] },
];

const roleLabels: Record<UserRole, string> = {
  ADMIN: 'Administrador',
  OPERATOR: 'Operador',
  VIEWER: 'Visualizador',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [loggingOut, setLoggingOut] = useState(false);

  const health = useQuery({
    queryKey: ['health'],
    queryFn: () => api.health(),
    refetchInterval: 30_000,
  });

  const visibleNavigation = navigation.filter(
    (item) => !item.roles || (user && item.roles.includes(user.role)),
  );

  const currentItem =
    visibleNavigation.find((item) =>
      item.to === '/' ? location.pathname === '/' : location.pathname.startsWith(item.to),
    ) ?? visibleNavigation[0];

  const onLogout = async (): Promise<void> => {
    setLoggingOut(true);
    await logout();
    setLoggingOut(false);
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:flex-row">
      <aside className="flex w-full shrink-0 flex-col border-b border-slate-800 bg-slate-900 text-slate-100 md:w-64 md:border-b-0 md:border-r">
        <div className="border-b border-slate-800 px-5 py-5">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">LSM</p>
          <h1 className="mt-1 text-lg font-semibold">Linux Server Manager</h1>
          <p className="mt-1 text-xs text-slate-400">Gestão de servidores Ubuntu</p>
        </div>

        <nav className="flex gap-1 overflow-x-auto p-3 md:flex-1 md:flex-col md:space-y-1 md:overflow-visible">
          {visibleNavigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                cn(
                  'shrink-0 rounded-lg px-3 py-2 text-sm transition',
                  isActive
                    ? 'bg-cyan-500 font-medium text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white',
                )
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="space-y-3 border-t border-slate-800 p-4 text-xs">
          <div>
            <p className="text-slate-400">API</p>
            <p className={health.isSuccess ? 'text-emerald-400' : 'text-rose-400'}>
              {health.isSuccess ? 'online' : health.isError ? 'offline' : 'verificando...'}
            </p>
          </div>
          {user ? (
            <div className="rounded-lg bg-slate-800/60 p-3">
              <p className="truncate text-sm font-medium text-white">{user.displayName}</p>
              <p className="truncate text-slate-400">{user.email}</p>
              <p className="mt-1 text-cyan-300">{roleLabels[user.role]}</p>
              <button
                type="button"
                onClick={() => void onLogout()}
                disabled={loggingOut}
                className="mt-2 text-slate-300 underline-offset-2 hover:text-white hover:underline disabled:opacity-60"
              >
                {loggingOut ? 'Saindo...' : 'Sair'}
              </button>
            </div>
          ) : null}
        </div>
      </aside>

      <main className="min-w-0 flex-1">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white px-6 py-4">
          <h2 className="text-sm font-semibold text-slate-700">{currentItem?.label}</h2>
          <p className="text-xs text-slate-500">Acesso restrito à VPN</p>
        </header>
        <div className="p-6 lg:p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
