import { useEffect } from 'react';
import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes, Navigate } from 'react-router-dom';
import PageNotFound from './lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';

import ScrollToTop from './components/ScrollToTop';
import ProtectedRoute from '@/components/ProtectedRoute';
import Login from '@/pages/Login';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import ChangePassword from '@/pages/ChangePassword';
import { GlossaryProvider } from '@/lib/GlossaryContext';
import { UserProfileProvider } from '@/lib/UserProfileContext';
import Layout from '@/components/Layout';
// Add page imports here
import Dashboard from '@/pages/Dashboard';
import Projects from '@/pages/Projects';
import Users from '@/pages/Users';
import Evaluations from '@/pages/Evaluations';
import Coaching from '@/pages/Coaching';
import CoachingDashboard from '@/pages/CoachingDashboard';
import AgentPerformance from '@/pages/AgentPerformance';
import AgentManagement from '@/pages/AgentManagement';
import DataClearance from '@/pages/DataClearance';
import Calibration from '@/pages/Calibration';
import RepeatedFailure from '@/pages/RepeatedFailure';
import MonthlyExam from '@/pages/MonthlyExam';
import Notifications from '@/pages/Notifications';
import AuditLogs from '@/pages/AuditLogs';
import SystemSettings from '@/pages/SystemSettings';
import SystemCustomization from '@/pages/SystemCustomization';
import Reports from '@/pages/Reports';
import AIAnalytics from '@/pages/AIAnalytics';
import Analysis from '@/pages/Analysis';
import UserGuide from '@/pages/UserGuide';
import SampleSize from '@/pages/SampleSize';
import ProgramRandomization from '@/pages/ProgramRandomization';
import Performance from '@/pages/Performance';
import CodePage from '@/pages/CodePage';

const AuthenticatedApp = () => {
  const { isLoadingAuth, authError, checkUserAuth } = useAuth();

  useEffect(() => {
    if (authError?.type === 'auth_required') {
      const timer = setTimeout(() => checkUserAuth(), 2000);
      return () => clearTimeout(timer);
    }
  }, [authError, checkUserAuth]);

  if (isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  if (authError && authError.type === 'auth_required') {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-sm text-slate-500">Connecting...</p>
        </div>
      </div>
    );
  }

  return (
    <GlossaryProvider>
      <UserProfileProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/change-password" element={<ChangePassword />} />
          <Route element={<ProtectedRoute unauthenticatedElement={<Navigate to="/" replace />} />}>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/projects" element={<Projects />} />
              <Route path="/users" element={<Users />} />
              <Route path="/evaluations" element={<Evaluations />} />
              <Route path="/coaching" element={<Coaching />} />
              <Route path="/coaching-dashboard" element={<CoachingDashboard />} />
              <Route path="/agent-performance" element={<AgentPerformance />} />
              <Route path="/agent-management" element={<AgentManagement />} />
              <Route path="/data-clearance" element={<DataClearance />} />
              <Route path="/calibration" element={<Calibration />} />
              <Route path="/repeated-failure" element={<RepeatedFailure />} />
              <Route path="/exams" element={<MonthlyExam />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/audit-logs" element={<AuditLogs />} />
              <Route path="/system-settings" element={<SystemSettings />} />
              <Route path="/system-customization" element={<SystemCustomization />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/ai-analytics" element={<AIAnalytics />} />
              <Route path="/analysis" element={<Analysis />} />
              <Route path="/user-guide" element={<UserGuide />} />
              <Route path="/sample-size" element={<SampleSize />} />
              <Route path="/program-randomization" element={<ProgramRandomization />} />
              <Route path="/performance" element={<Performance />} />
              <Route path="/code" element={<CodePage />} />
            </Route>
          </Route>
          <Route path="*" element={<PageNotFound />} />
        </Routes>
      </UserProfileProvider>
    </GlossaryProvider>
  );
};


function App() {

  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <Toaster />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App