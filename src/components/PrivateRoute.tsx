import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function PrivateRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, user } = useAuth();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  // PENDING users cannot access private pages — redirect to approval-waiting page
  if (user?.role === 'PENDING') return <Navigate to="/pending-approval" replace />;
  return <>{children}</>;
}
