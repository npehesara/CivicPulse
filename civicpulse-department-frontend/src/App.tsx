import { createBrowserRouter, Navigate, RouterProvider } from 'react-router-dom';
import { LoginPage } from './features/auth/LoginPage';
import { OAuthCallbackPage } from './features/auth/OAuthCallbackPage';
import { AccessDeniedPage } from './features/auth/AccessDeniedPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { DepartmentDashboard } from './features/dashboard/DepartmentDashboard';

const router = createBrowserRouter([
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
      <ProtectedRoute requireOfficial>
        <DepartmentDashboard />
      </ProtectedRoute>
    ),
  },
  {
    path: '*',
    element: <Navigate to="/" replace />,
  },
]);

export function App() {
  return <RouterProvider router={router} />;
}

export default App;
