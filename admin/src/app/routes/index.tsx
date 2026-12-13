import { Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import { LoginPage } from '../../features/auth/LoginPage';
import { OAuthCallbackPage } from '../../features/auth/OAuthCallbackPage';
import { AccessDeniedPage } from '../../features/auth/AccessDeniedPage';
import { ProtectedRoute } from '../../features/auth/ProtectedRoute';
import { AdminLayout } from '../../components/layout/AdminLayout';
import { Dashboard } from '../../features/dashboard/Dashboard';
import { ComplaintsPage } from '../../features/complaints/ComplaintsPage';
import { DepartmentsPage } from '../../features/departments/DepartmentsPage';
import { LazyTerritoriesPage } from '../../features/territories/LazyTerritoriesPage';

export const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/oauth2/callback',
    element: <OAuthCallbackPage />,
  },
  {
    path: '/access-denied',
    element: <AccessDeniedPage />,
  },
  {
    path: '/',
    element: (
      <ProtectedRoute requireAdmin>
        <AdminLayout>
          <Dashboard />
        </AdminLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: '/complaints',
    element: (
      <ProtectedRoute requireAdmin>
        <AdminLayout>
          <ComplaintsPage />
        </AdminLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: '/departments',
    element: (
      <ProtectedRoute requireAdmin>
        <AdminLayout>
          <DepartmentsPage />
        </AdminLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: '/territories',
    element: (
      <ProtectedRoute requireAdmin>
        <AdminLayout>
          <Suspense
            fallback={
              <div className="card" style={{ padding: 36, textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading territory workspace...
              </div>
            }
          >
            <LazyTerritoriesPage />
          </Suspense>
        </AdminLayout>
      </ProtectedRoute>
    ),
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]);
