import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './context/ToastContext.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { Layout } from './components/Layout.jsx';

import { HomePage } from './pages/HomePage.jsx';
import { GamesPage } from './pages/GamesPage.jsx';
import { GameDetailPage } from './pages/GameDetailPage.jsx';
import { TournamentsPage } from './pages/TournamentsPage.jsx';
import { TournamentDetailPage } from './pages/TournamentDetailPage.jsx';
import { CollegesPage } from './pages/CollegesPage.jsx';
import { CollegeDetailPage } from './pages/CollegeDetailPage.jsx';
import { PlayersDirectoryPage } from './pages/PlayersDirectoryPage.jsx';
import { GamerPassportPage } from './pages/GamerPassportPage.jsx';
import {
  LoginPage,
  RegisterPage,
  ResetPasswordPage,
  VerifyEmailPage,
} from './pages/AuthPages.jsx';
import { RecruitmentPage } from './pages/RecruitmentPage.jsx';
import { RecruitmentDetailPage } from './pages/RecruitmentDetailPage.jsx';
import { NexusLeaguePage } from './pages/NexusLeaguePage.jsx';
import { PlayerDashboardPage } from './pages/PlayerDashboardPage.jsx';
import { TeamsPage } from './pages/TeamsPage.jsx';
import { TeamDetailPage } from './pages/TeamDetailPage.jsx';
import { RecruitmentManagePage } from './pages/RecruitmentManagePage.jsx';
import { CollegeHubPage } from './pages/CollegeHubPage.jsx';
import { OrganiserPage } from './pages/OrganiserPage.jsx';
import { ReviewerDashboardPage } from './pages/ReviewerDashboardPage.jsx';
import { AdminDashboardPage } from './pages/AdminDashboardPage.jsx';
import { NotificationsPage } from './pages/NotificationsPage.jsx';

function RequireAuth({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">
        Verifying session...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return children;
}

function RequireRole({ roles, children }) {
  const { user, loading, hasRole } = useAuth();
  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-sm text-[#77776D]">
        Verifying permissions...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (!hasRole(...roles)) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-12">
        <div className="editorial-panel p-6 text-sm text-[#A65E3C]">
          Access restricted. Required role: {roles.join(' or ')}.
        </div>
      </div>
    );
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Layout>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/games" element={<GamesPage />} />
              <Route path="/games/:slug" element={<GameDetailPage />} />
              <Route path="/tournaments" element={<TournamentsPage />} />
              <Route path="/tournaments/:slug" element={<TournamentDetailPage />} />
              <Route path="/colleges" element={<CollegesPage />} />
              <Route path="/colleges/:slug" element={<CollegeDetailPage />} />
              <Route path="/players" element={<PlayersDirectoryPage />} />
              <Route path="/passport/:gamerId" element={<GamerPassportPage />} />
              <Route path="/teams" element={<TeamsPage />} />
              <Route path="/teams/:slug" element={<TeamDetailPage />} />
              <Route path="/recruitment" element={<RecruitmentPage />} />
              <Route path="/recruitment/:id" element={<RecruitmentDetailPage />} />
              <Route path="/league" element={<NexusLeaguePage />} />

              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route
                path="/dashboard"
                element={
                  <RequireAuth>
                    <PlayerDashboardPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/notifications"
                element={
                  <RequireAuth>
                    <NotificationsPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/recruitment/manage"
                element={
                  <RequireAuth>
                    <RecruitmentManagePage />
                  </RequireAuth>
                }
              />
              <Route
                path="/college-hub"
                element={
                  <RequireAuth>
                    <CollegeHubPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/organiser"
                element={
                  <RequireAuth>
                    <OrganiserPage />
                  </RequireAuth>
                }
              />
              <Route
                path="/reviewer"
                element={
                  <RequireRole roles={['reviewer', 'admin']}>
                    <ReviewerDashboardPage />
                  </RequireRole>
                }
              />
              <Route
                path="/admin"
                element={
                  <RequireRole roles={['admin']}>
                    <AdminDashboardPage />
                  </RequireRole>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
