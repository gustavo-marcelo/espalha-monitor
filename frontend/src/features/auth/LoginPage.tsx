import { useState, type FormEvent } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { ApiError } from '@/lib/api';
import { useAuth } from './useAuth';

interface LocationState {
  from?: string;
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/" replace />;
  }

  const state = location.state as LocationState | null;
  const destination = state?.from ?? '/';

  const onSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      await login(email.trim(), password);
      navigate(destination, { replace: true });
    } catch (loginError) {
      setError(
        loginError instanceof ApiError
          ? loginError.message
          : 'Não foi possível entrar. Tente novamente.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen bg-slate-950 lg:grid-cols-2">
      <section className="hidden flex-col justify-between p-12 text-slate-100 lg:flex">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-400">LSM</p>
          <h1 className="mt-3 text-3xl font-semibold">Linux Server Manager</h1>
          <p className="mt-4 max-w-md text-slate-400">
            Monitoramento e manutenção de servidores Ubuntu via SSH, sem agentes, com acesso
            restrito à VPN.
          </p>
        </div>
        <ul className="space-y-3 text-sm text-slate-400">
          <li>• Inventário único de servidores e identidades SSH</li>
          <li>• Jobs persistentes com histórico e auditoria</li>
          <li>• Métricas, discos e atualizações em um só painel</li>
        </ul>
      </section>

      <section className="flex items-center justify-center bg-slate-50 px-6 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 lg:hidden">
            <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan-700">LSM</p>
            <h1 className="mt-2 text-2xl font-semibold text-slate-900">Linux Server Manager</h1>
          </div>

          <h2 className="text-2xl font-semibold text-slate-900">Entrar</h2>
          <p className="mt-1 text-sm text-slate-500">Use o usuário criado pelo seed do backend.</p>

          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            {error ? <Alert variant="error">{error}</Alert> : null}

            <Field label="E-mail" htmlFor="email" required>
              <Input
                id="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="admin@lsm.local"
              />
            </Field>

            <Field label="Senha" htmlFor="password" required>
              <Input
                id="password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </Field>

            <Button type="submit" className="w-full" loading={submitting}>
              Entrar
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
}
