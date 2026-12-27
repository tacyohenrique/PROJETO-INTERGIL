import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { portais, useAuth } from '../../context/AuthProvider';

export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();
  if (loading) return null;
  if (user?.role === role) return <Outlet/>;

  return <Navigate to={portais[role] || '/'} state={{ papel: role, de: pathname + search }} replace/>;
}
