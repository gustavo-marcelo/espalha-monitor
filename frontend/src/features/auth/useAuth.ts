import { useContext } from 'react';
import type { UserRole } from '@/lib/types';
import { AuthContext, type AuthContextValue } from './auth-context';

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth deve ser usado dentro de AuthProvider');
  }

  return context;
}

export function useHasRole(...roles: UserRole[]): boolean {
  const { user } = useAuth();

  return Boolean(user && roles.includes(user.role));
}
