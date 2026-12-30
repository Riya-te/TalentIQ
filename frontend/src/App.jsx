import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { ProtectedRoute } from './components/guards/ProtectedRoute';
import { RoleRoute } from './components/guards/RoleRoute';
import { PublicLayout } from './components/layout/PublicLayout';
import { DashboardLayout } from './components/layout/DashboardLayout';

import { LandingPage } from './pages/public/LandingPage';
import { AboutPage } from './pages/public/AboutPage';
import { BrowseJobsPage } from './pages/public/BrowseJobsPage';
import { JobDetailsPage } from './pages/public/JobDetailsPage';
import { LoginPage } from './pages/public/LoginPage';
import { RegisterCandidatePage } from './pages/public/RegisterCandidatePage';
import { RegisterRecruiterPage } from './pages/public/RegisterRecruiterPage';
import { AcceptInvitationPage } from './pages/public/AcceptInvitationPage';
import { UnauthorizedPage } from './pages/public/UnauthorizedPage';
import { NotFoundPage } from './pages/public/NotFoundPage';

import { CandidateDashboard } from './pages/candidate/CandidateDashboard';
import { CandidateProfilePage } from './pages/candidate/CandidateProfilePage';
import { CandidateResumePage } from './pages/candidate/CandidateResumePage';
import { ResumeIntelligencePage } from './pages/candidate/ResumeIntelligencePage';
import { AICompanionPage } from './pages/candidate/AICompanionPage';
import { CandidateApplicationsPage } from './pages/candidate/CandidateApplicationsPage';
import { CandidateApplicationDetailPage } from './pages/candidate/CandidateApplicationDetailPage';
import { CandidateInterviewsPage } from './pages/candidate/CandidateInterviewsPage';
import { CandidatePremiumPage } from './pages/candidate/CandidatePremiumPage';
import { CandidateAssessmentsPage } from './pages/candidate/CandidateAssessmentsPage';
import { CandidateAssessmentAttemptPage } from './pages/candidate/CandidateAssessmentAttemptPage';
import { CandidateAssessmentResultPage } from './pages/candidate/CandidateAssessmentResultPage';
import { CandidateAssessmentPerformancePage } from './pages/candidate/CandidateAssessmentPerformancePage';
import { AdminHiringOversightPage } from './pages/admin/AdminHiringOversightPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminBillingPage } from './pages/admin/AdminBillingPage';
import { RecruiterAssessmentsPage } from './pages/recruiter/RecruiterAssessmentsPage';
import { RecruiterInterviewsPage } from './pages/recruiter/RecruiterInterviewsPage';
import { RecruiterReportsPage } from './pages/recruiter/RecruiterReportsPage';

import { RecruiterDashboard } from './pages/recruiter/RecruiterDashboard';
import { RecruiterIntelligencePage } from './pages/recruiter/RecruiterIntelligencePage';
import { RecruiterJobsPage } from './pages/recruiter/RecruiterJobsPage';
import { RecruiterJobFormPage } from './pages/recruiter/RecruiterJobFormPage';
import { RecruiterJobDetailPage } from './pages/recruiter/RecruiterJobDetailPage';
import { RecruiterJobApplicationsPage } from './pages/recruiter/RecruiterJobApplicationsPage';
import { RecruiterApplicationDetailPage } from './pages/recruiter/RecruiterApplicationDetailPage';
import { RecruiterCandidateProfilePage } from './pages/recruiter/RecruiterCandidateProfilePage';
import { RecruiterOrganizationPage } from './pages/recruiter/RecruiterOrganizationPage';

import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminOrganizationPage } from './pages/admin/AdminOrganizationPage';
import { AdminMembersPage } from './pages/admin/AdminMembersPage';
import { AdminInvitationsPage } from './pages/admin/AdminInvitationsPage';

import { SuperAdminDashboard } from './pages/superAdmin/SuperAdminDashboard';
import { SuperAdminPaymentsPage } from './pages/superAdmin/SuperAdminPaymentsPage';
import { SuperAdminSubscriptionsPage } from './pages/superAdmin/SuperAdminSubscriptionsPage';
import { SuperAdminUsersPage } from './pages/superAdmin/SuperAdminUsersPage';
import { SuperAdminOrganizationsPage } from './pages/superAdmin/SuperAdminOrganizationsPage';
import { SuperAdminAssessmentsPage } from './pages/superAdmin/SuperAdminAssessmentsPage';
import { SuperAdminCostsPage } from './pages/superAdmin/SuperAdminCostsPage';
import { SuperAdminAuditLogsPage } from './pages/superAdmin/SuperAdminAuditLogsPage';
import { SuperAdminSettingsPage } from './pages/superAdmin/SuperAdminSettingsPage';

import { SettingsPage } from './pages/shared/SettingsPage';

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Public website */}
            <Route element={<PublicLayout />}>
              <Route path="/" element={<LandingPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/jobs" element={<BrowseJobsPage />} />
              <Route path="/jobs/:jobId" element={<JobDetailsPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register/candidate" element={<RegisterCandidatePage />} />
              <Route path="/register/recruiter" element={<RegisterRecruiterPage />} />
              <Route path="/accept-invitation" element={<AcceptInvitationPage />} />
              <Route path="/unauthorized" element={<UnauthorizedPage />} />
            </Route>

            {/* Candidate Portal */}
            <Route
              path="/candidate"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['candidate']}>
                    <DashboardLayout />
                  </RoleRoute>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/candidate/dashboard" replace />} />
              <Route path="dashboard" element={<CandidateDashboard />} />
              <Route path="profile" element={<CandidateProfilePage />} />
              <Route path="resume" element={<CandidateResumePage />} />
              <Route path="intelligence" element={<ResumeIntelligencePage />} />
              <Route path="assessments" element={<CandidateAssessmentsPage />} />
              <Route path="assessments/performance" element={<CandidateAssessmentPerformancePage />} />
              <Route path="assessments/attempts/:attemptId" element={<CandidateAssessmentAttemptPage />} />
              <Route path="assessments/attempts/:attemptId/result" element={<CandidateAssessmentResultPage />} />
              <Route path="companion" element={<AICompanionPage />} />
              <Route path="jobs" element={<BrowseJobsPage insideDashboard />} />
              <Route path="applications" element={<CandidateApplicationsPage />} />
              <Route path="applications/:applicationId" element={<CandidateApplicationDetailPage />} />
              <Route path="interviews" element={<CandidateInterviewsPage />} />
              <Route path="premium" element={<CandidatePremiumPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Recruiter Workspace (admins also have org-scoped job & applicant permissions) */}
            <Route
              path="/recruiter"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['recruiter', 'admin']}>
                    <DashboardLayout />
                  </RoleRoute>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/recruiter/dashboard" replace />} />
              <Route path="dashboard" element={<RecruiterDashboard />} />
              <Route path="intelligence" element={<RecruiterIntelligencePage />} />
              <Route path="assessments" element={<RecruiterAssessmentsPage />} />
              <Route path="interviews" element={<RecruiterInterviewsPage />} />
              <Route path="reports" element={<RecruiterReportsPage />} />
              <Route path="jobs" element={<RecruiterJobsPage />} />
              <Route path="jobs/create" element={<RecruiterJobFormPage mode="create" />} />
              <Route path="jobs/:jobId" element={<RecruiterJobDetailPage />} />
              <Route path="jobs/:jobId/edit" element={<RecruiterJobFormPage mode="edit" />} />
              <Route path="jobs/:jobId/applications" element={<RecruiterJobApplicationsPage />} />
              <Route path="candidates/:candidateId" element={<RecruiterCandidateProfilePage />} />
              <Route path="applications/:applicationId" element={<RecruiterApplicationDetailPage />} />
              <Route path="organization" element={<RecruiterOrganizationPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Super Admin Platform Owner Console */}
            <Route
              path="/super-admin"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['super_admin']}>
                    <DashboardLayout />
                  </RoleRoute>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/super-admin/dashboard" replace />} />
              <Route path="dashboard" element={<SuperAdminDashboard />} />
              <Route path="payments" element={<SuperAdminPaymentsPage />} />
              <Route path="subscriptions" element={<SuperAdminSubscriptionsPage />} />
              <Route path="users" element={<SuperAdminUsersPage />} />
              <Route path="organizations" element={<SuperAdminOrganizationsPage />} />
              <Route path="assessments" element={<SuperAdminAssessmentsPage />} />
              <Route path="costs" element={<SuperAdminCostsPage />} />
              <Route path="audit-logs" element={<SuperAdminAuditLogsPage />} />
              <Route path="settings" element={<SuperAdminSettingsPage />} />
            </Route>

            {/* Organization Admin Console */}
            <Route
              path="/admin"
              element={
                <ProtectedRoute>
                  <RoleRoute allowedRoles={['admin']}>
                    <DashboardLayout />
                  </RoleRoute>
                </ProtectedRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboard />} />
              <Route path="organization" element={<AdminOrganizationPage />} />
              <Route path="members" element={<AdminMembersPage />} />
              <Route path="invitations" element={<AdminInvitationsPage />} />
              <Route path="assessments" element={<Navigate to="/admin/hiring-oversight" replace />} />
              <Route path="hiring-oversight" element={<AdminHiringOversightPage />} />
              <Route path="reports" element={<AdminReportsPage />} />
              <Route path="billing" element={<AdminBillingPage />} />
              <Route path="jobs" element={<RecruiterJobsPage heading="Organization Jobs" />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* Catch-all 404 route (must remain last, after all protected route branches) */}
            <Route element={<PublicLayout />}>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
