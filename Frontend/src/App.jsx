import { lazy, Suspense } from 'react'
import { Routes, Route, Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { useOrgAuth } from './context/OrgAuthContext'
import LandingPage          from './pages/LandingPage'
import ProtectedRoute       from './components/layout/ProtectedRoute'

// Code-split routes for optimal performance and minimal landing bundle
const LoginPage              = lazy(() => import('./pages/LoginPage'))
const RegisterPage           = lazy(() => import('./pages/RegisterPage'))
const ForgotPasswordPage     = lazy(() => import('./pages/ForgotPasswordPage'))
const DashboardPage          = lazy(() => import('./pages/DashboardPage'))
const CreateInterviewPage    = lazy(() => import('./pages/CreateInterviewPage'))
const InterviewRoomPage      = lazy(() => import('./pages/InterviewRoomPage'))
const ReportPage             = lazy(() => import('./pages/ReportPage'))
const ProfilePage            = lazy(() => import('./pages/ProfilePage'))
const JoinInterviewPage      = lazy(() => import('./pages/JoinInterviewPage'))
const OrgRegisterPage        = lazy(() => import('./pages/org/OrgRegisterPage'))
const OrgLoginPage           = lazy(() => import('./pages/org/OrgLoginPage'))
const OrgDashboardPage       = lazy(() => import('./pages/org/OrgDashboardPage'))
const OrgCreateInterviewPage = lazy(() => import('./pages/org/OrgCreateInterviewPage'))
const OrgLeaderboardPage     = lazy(() => import('./pages/org/OrgLeaderboardPage'))
const CandidateDetailPage    = lazy(() => import('./pages/org/CandidateDetailPage'))
const AptitudeSetupPage      = lazy(() => import('./pages/AptitudeSetupPage'))
const AptitudeTestScreen     = lazy(() => import('./pages/AptitudeTestScreen'))
const AptitudeReportPage     = lazy(() => import('./pages/AptitudeReportPage'))
const AptitudeDashboardPage  = lazy(() => import('./pages/AptitudeDashboardPage'))
const AdminPanelPage         = lazy(() => import('./pages/AdminPanelPage'))
const OrgAptitudeCreatePage  = lazy(() => import('./pages/org/OrgAptitudeCreatePage'))
const OrgAptitudeResultsPage = lazy(() => import('./pages/org/OrgAptitudeResultsPage'))
const AptitudeJoinPage       = lazy(() => import('./pages/AptitudeJoinPage'))
const VoiceTestPage          = lazy(() => import('./pages/VoiceTestPage'))
const QwenTestPage           = lazy(() => import('./pages/QwenTestPage'))
const OfflineModelHub        = lazy(() => import('./pages/OfflineModelHub'))

function PageFallback() {
  return (
    <div className="grid min-h-dvh place-items-center bg-canvas">
      <div className="flex flex-col items-center gap-3">
        <span role="status" aria-label="Loading page" className="h-8 w-8 animate-spin rounded-full border-2 border-hairline-strong border-t-accent" />
        <span className="text-2xs font-mono text-muted">IntervuSetu</span>
      </div>
    </div>
  )
}

function OrgProtectedRoute() {
  const { org, orgLoading } = useOrgAuth()
  if (orgLoading) return <PageFallback />
  return org ? <Outlet /> : <Navigate to="/org/login" replace />
}

export default function App() {
  const { user, loading } = useAuth()

  if (loading) return <PageFallback />

  return (
    <Suspense fallback={<PageFallback />}>
      <Routes>
      {/* Public */}
      <Route path="/"          element={<LandingPage />} />
      <Route path="/login"     element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/register"  element={user ? <Navigate to="/dashboard" replace /> : <RegisterPage />} />
      <Route path="/forgot-password" element={user ? <Navigate to="/dashboard" replace /> : <ForgotPasswordPage />} />
      <Route path="/interview/join/:shareCode" element={<JoinInterviewPage />} />
      <Route path="/aptitude/join/:shareCode"   element={<AptitudeJoinPage />} />
      <Route path="/voice-test" element={<VoiceTestPage />} />
      <Route path="/test-voice" element={<VoiceTestPage />} />
      <Route path="/qwen-test"  element={<QwenTestPage />} />
      <Route path="/ai-test"    element={<QwenTestPage />} />
      <Route path="/qwen"       element={<QwenTestPage />} />
      <Route path="/offline-ai" element={<OfflineModelHub />} />
      <Route path="/models"     element={<OfflineModelHub />} />
      <Route path="/model-hub"  element={<OfflineModelHub />} />

      {/* Org auth */}
      <Route path="/org/register" element={<OrgRegisterPage />} />
      <Route path="/org/login"    element={<OrgLoginPage />} />
      <Route path="/org/forgot-password" element={<ForgotPasswordPage isOrg={true} />} />

      {/* Org protected */}
      <Route element={<OrgProtectedRoute />}>
        <Route path="/org/dashboard"                                    element={<OrgDashboardPage />} />
        <Route path="/org/interview/create"                             element={<OrgCreateInterviewPage />} />
        <Route path="/org/interview/:templateId/leaderboard"            element={<OrgLeaderboardPage />} />
        <Route path="/org/interview/:templateId/candidate/:interviewId" element={<CandidateDetailPage />} />
        <Route path="/org/aptitude/create"                              element={<OrgAptitudeCreatePage />} />
        <Route path="/org/aptitude/:testId/results"                     element={<OrgAptitudeResultsPage />} />
      </Route>

      {/* Candidate protected */}
      <Route element={<ProtectedRoute />}>
        <Route path="/dashboard"              element={<DashboardPage />} />
        <Route path="/profile"                element={<ProfilePage />} />
        <Route path="/interview/create"       element={<CreateInterviewPage />} />
        <Route path="/interview/:id/room"     element={<InterviewRoomPage />} />
        <Route path="/interview/:id/report"   element={<ReportPage />} />
        
        {/* Aptitude */}
        <Route path="/aptitude"               element={<AptitudeDashboardPage />} />
        <Route path="/aptitude/setup"         element={<AptitudeSetupPage />} />
        <Route path="/aptitude/:attemptId/test"   element={<AptitudeTestScreen />} />
        <Route path="/aptitude/:attemptId/report" element={<AptitudeReportPage />} />
        
        {/* Admin protected */}
        <Route path="/admin"                  element={<AdminPanelPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  </Suspense>
  )
}

