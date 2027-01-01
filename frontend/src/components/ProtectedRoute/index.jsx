import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthProvider';

export default function ProtectedRoute({ role }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (user?.role === role) return <Outlet/>;

  const portal = { gestao: '/login-admin', monitor: '/login-monitor', aluno: '/login' }[role];
  return <Navigate to={portal || '/'} replace state={location.state?.sessaoExpirada ? location.state : undefined}/>;
}
