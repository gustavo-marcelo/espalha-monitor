import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './layout/AppLayout';
import { AdminRoute, ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { ServersPage } from '@/features/servers/ServersPage';
import { ServerDetailPage } from '@/features/servers/ServerDetailPage';
import { JobsPage } from '@/features/jobs/JobsPage';
import { JobDetailPage } from '@/features/jobs/JobDetailPage';
import { MaintenancePage } from '@/features/maintenance/MaintenancePage';
import { UpdatesPage } from '@/features/updates/UpdatesPage';
import { AuditPage } from '@/features/audit/AuditPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="servers" element={<ServersPage />} />
          <Route path="servers/:id" element={<ServerDetailPage />} />
          <Route path="jobs" element={<JobsPage />} />
          <Route path="jobs/:id" element={<JobDetailPage />} />
          <Route path="maintenance" element={<MaintenancePage />} />
          <Route
            path="history"
            element={
              <JobsPage
                title="Histórico"
                description="Histórico completo de jobs, incluindo falhas, aprovações e tentativas."
              />
            }
          />
          <Route path="updates" element={<UpdatesPage />} />

          <Route element={<AdminRoute />}>
            <Route path="audit" element={<AuditPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Route>
    </Routes>
  );
}
