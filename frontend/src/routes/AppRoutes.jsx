import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Layouts & Guards
import { DashboardLayout } from '../components/layout/DashboardLayout';
import { RoleGuard } from '../components/layout/RoleGuard';

// Public Pages
import { LandingPage } from '../pages/public/LandingPage';
import { LoginPage } from '../pages/public/LoginPage';
import { RegisterPage } from '../pages/public/RegisterPage';
import { ForgotPasswordPage } from '../pages/public/ForgotPasswordPage';
import { AuthCallbackPage } from '../pages/public/AuthCallbackPage';
import { SharedPosterPage } from '../pages/public/SharedPosterPage';

// Student Pages
import { StudentDashboard } from '../pages/student/StudentDashboard';
import { AddAchievementPage } from '../pages/student/AddAchievementPage';
import { AddParticipationPage } from '../pages/student/AddParticipationPage';
import { MyAchievementsPage } from '../pages/student/MyAchievementsPage';
import { StudentProfilePage } from '../pages/student/StudentProfilePage';

// Faculty Pages
import { FacultyDashboard } from '../pages/faculty/FacultyDashboard';
import { PendingVerificationsPage } from '../pages/faculty/PendingVerificationsPage';
import { AllRecordsPage } from '../pages/faculty/AllRecordsPage';
import { GeneratePosterPage } from '../pages/faculty/GeneratePosterPage';
import { PosterTemplatesPage } from '../pages/faculty/PosterTemplatesPage';
import { ReportsPage } from '../pages/faculty/ReportsPage';

// Admin Pages
import { AdminDashboard } from '../pages/admin/AdminDashboard';
import { ManageUsersPage } from '../pages/admin/ManageUsersPage';

// Error & Status Pages
import { ForbiddenPage } from '../pages/errors/ForbiddenPage';
import { NotFoundPage } from '../pages/errors/NotFoundPage';
import { SessionExpiredPage } from '../pages/errors/SessionExpiredPage';

export const AppRoutes = () => {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/callback" element={<AuthCallbackPage />} />
      <Route path="/403" element={<ForbiddenPage />} />
      <Route path="/session-expired" element={<SessionExpiredPage />} />

      {/* Authenticated Poster View (own verified achievement poster for students; scoped access for staff) */}
      <Route element={<RoleGuard allowedRoles={['STUDENT', 'COORDINATOR', 'HOD', 'ADMIN']} />}>
        <Route path="/share/poster/:posterId" element={<SharedPosterPage />} />
      </Route>

      {/* Student Protected Routes */}
      <Route element={<RoleGuard allowedRoles={['STUDENT']} />}>
        <Route path="/student" element={<DashboardLayout />}>
          <Route index element={<Navigate to="/student/dashboard" replace />} />
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="add-achievement" element={<AddAchievementPage />} />
          <Route path="edit-achievement/:id" element={<AddAchievementPage />} />
          <Route path="add-participation" element={<AddParticipationPage />} />
          <Route path="edit-participation/:id" element={<AddParticipationPage />} />
          <Route path="my-achievements" element={<MyAchievementsPage />} />
          <Route path="profile" element={<StudentProfilePage />} />
        </Route>
      </Route>

      {/* Coordinator Protected Routes (Faculty role is strictly excluded) */}
      <Route element={<RoleGuard allowedRoles={['COORDINATOR']} />}>
        <Route path="/faculty" element={<DashboardLayout />}>
          <Route index element={<Navigate to="/faculty/dashboard" replace />} />
          <Route path="dashboard" element={<FacultyDashboard />} />
          <Route path="pending-verifications" element={<PendingVerificationsPage />} />
          <Route path="all-records" element={<AllRecordsPage />} />
          <Route path="generate-poster" element={<GeneratePosterPage />} />
          <Route path="poster-studio" element={<Navigate to="/faculty/generate-poster" replace />} />
          <Route path="poster-templates" element={<PosterTemplatesPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* Coordinator Path Alias */}
      <Route path="/coordinator/*" element={<Navigate to="/faculty/dashboard" replace />} />

      {/* HOD Protected Routes */}
      <Route element={<RoleGuard allowedRoles={['HOD']} />}>
        <Route path="/hod" element={<DashboardLayout />}>
          <Route index element={<Navigate to="/hod/dashboard" replace />} />
          <Route path="dashboard" element={<FacultyDashboard />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* Admin Protected Routes */}
      <Route element={<RoleGuard allowedRoles={['ADMIN']} />}>
        <Route path="/admin" element={<DashboardLayout />}>
          <Route index element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="dashboard" element={<AdminDashboard />} />
          <Route path="manage-users" element={<ManageUsersPage />} />
          <Route path="poster-templates" element={<PosterTemplatesPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>
      </Route>

      {/* 404 Catch-All */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
};
