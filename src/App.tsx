import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import PrivateRoute from './components/PrivateRoute';
import RoleRoute from './components/RoleRoute';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import DashboardPage from './pages/DashboardPage';
import ModelsPage from './pages/ModelsPage';
import ModelDetailPage from './pages/ModelDetailPage';
import ModelCreatePage from './pages/ModelCreatePage';
import ReportsPage from './pages/ReportsPage';
import KanbanPage from './pages/KanbanPage';
import UsersPage from './pages/UsersPage';
import PlaceholderPage from './pages/PlaceholderPage';
import DesignerDashboardPage from './pages/DesignerDashboardPage';
import ModelistDashboardPage from './pages/ModelistDashboardPage';
import OperatorDashboardPage from './pages/OperatorDashboardPage';
import CutterDashboardPage from './pages/CutterDashboardPage';
import MaterialPreparationDashboardPage from './pages/MaterialPreparationDashboardPage';
import FasonDashboardPage from './pages/FasonDashboardPage';
import PackagingDashboardPage from './pages/PackagingDashboardPage';
import PendingApprovalPage from './pages/PendingApprovalPage';
import { ErrorBoundary } from './components/ErrorBoundary';

// Role'e göre doğru sayfaya yönlendiren bileşen
function RoleRedirect() {
  const { user, isAuthenticated } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  switch (user?.role) {
    case 'PENDING':    return <Navigate to="/pending-approval" replace />;
    case 'STYLIST':    return <Navigate to="/designer-dashboard" replace />;
    case 'MODELIST':   return <Navigate to="/modelist-dashboard" replace />;
    case 'OPERATOR':   return <Navigate to="/operator-dashboard" replace />;
    case 'CUTTER':          return <Navigate to="/cutter-dashboard" replace />;
    case 'TRIM_SPECIALIST': return <Navigate to="/material-preparation-dashboard" replace />;
    case 'ATOLYE_MANAGER':       return <Navigate to="/fason-dashboard" replace />;
    case 'PACKAGING_SPECIALIST': return <Navigate to="/packaging-dashboard" replace />;
    default:                return <Navigate to="/dashboard" replace />;
  }
}

function App() {
  return (
  <BrowserRouter>
    <AuthProvider>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/pending-approval" element={<PendingApprovalPage />} />

          {/* Private */}
          {/* COMPANY_MANAGER only routes */}
          <Route
            path="/dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <ErrorBoundary>
                      <DashboardPage />
                    </ErrorBoundary>
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/models"
            element={
              <PrivateRoute>
                <Layout>
                  <ModelsPage />
                </Layout>
              </PrivateRoute>
            }
          />
          <Route
            path="/models/new"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <ModelCreatePage />
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/models/:id"
            element={
              <PrivateRoute>
                <Layout noPadding>
                  <ModelDetailPage />
                </Layout>
              </PrivateRoute>
            }
          />
          <Route
            path="/kanban"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <KanbanPage />
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/my-tasks"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <PlaceholderPage title="My Jobs" />
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <ReportsPage />
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />
          <Route
            path="/users"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['COMPANY_MANAGER']}>
                  <Layout>
                    <UsersPage />
                  </Layout>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Designer Dashboard */}
          <Route
            path="/designer-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['STYLIST']}>
                  <ErrorBoundary>
                    <DesignerDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Modelist Dashboard */}
          <Route
            path="/modelist-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['MODELIST']}>
                  <ErrorBoundary>
                    <ModelistDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Operator Dashboard */}
          <Route
            path="/operator-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['OPERATOR']}>
                  <ErrorBoundary>
                    <OperatorDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Cutter Dashboard */}
          <Route
            path="/cutter-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['CUTTER']}>
                  <ErrorBoundary>
                    <CutterDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Material Preparation Dashboard */}
          <Route
            path="/material-preparation-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['TRIM_SPECIALIST']}>
                  <ErrorBoundary>
                    <MaterialPreparationDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Fason Dashboard */}
          <Route
            path="/fason-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['ATOLYE_MANAGER']}>
                  <ErrorBoundary>
                    <FasonDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Packaging / Depo Dashboard */}
          <Route
            path="/packaging-dashboard"
            element={
              <PrivateRoute>
                <RoleRoute allowedRoles={['PACKAGING_SPECIALIST']}>
                  <ErrorBoundary>
                    <PackagingDashboardPage />
                  </ErrorBoundary>
                </RoleRoute>
              </PrivateRoute>
            }
          />

          {/* Fallback — role'e göre yönlendir */}
          <Route path="*" element={<RoleRedirect />} />
        </Routes>
    </AuthProvider>
      </BrowserRouter>
  );
}

export default App;
