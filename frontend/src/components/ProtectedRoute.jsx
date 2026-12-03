import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import Loader from './Loader.jsx';

// <ProtectedRoute roles={['ADMIN','TEACHER']}>…</ProtectedRoute>  (SUPER_ADMIN always passes)
export default function ProtectedRoute({ roles, children }) {
  const { user, booting } = useAuth();
  const location = useLocation();

  if (booting) return <Loader label="Starting Rising Star…" />;
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />;
  if (roles && user.role !== 'SUPER_ADMIN' && !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
