import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ForbiddenPage } from '../../pages/errors/ForbiddenPage';

export const RoleGuard = ({ allowedRoles = [] }) => {
  const { user, isAuthenticated, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-maroon-700/20 border-t-maroon-700 rounded-full animate-spin" />
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Verifying Session Access...
          </p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) {
    return <Navigate to="/login" replace />;
  }

  const userRole = (user.role || '').toUpperCase();
  const isAllowed =
    allowedRoles.length === 0 ||
    allowedRoles.some((r) => r.toUpperCase() === userRole) ||
    (allowedRoles.includes('FACULTY') && userRole === 'COORDINATOR') ||
    (allowedRoles.includes('COORDINATOR') && userRole === 'FACULTY');

  if (!isAllowed) {
    return <ForbiddenPage requiredRoles={allowedRoles} currentRole={user.role} />;
  }

  return <Outlet />;
};
