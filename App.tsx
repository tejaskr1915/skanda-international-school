import React, { useEffect, useState } from 'react';
import { StyleSheet, View, SafeAreaView, StatusBar, Platform, ActivityIndicator } from 'react-native';
import { Provider } from 'react-redux';
import { store } from './app/store';
import { useAppDispatch, useAppSelector } from './app/store/hooks';
import { hydrateAuthSession, setHasSuperAdmin } from './app/store/slices/authSlice';
import { hydrateBranchState } from './app/store/slices/branchSlice';
import { AuthProvider, useAuth } from './app/context/AuthContext';
import { PageSearchProvider } from './app/context/PageSearchContext';
import api, {
  getToken,
  isTokenDueForRefresh,
  refreshJwtToken,
  registerSessionExpiredHandler,
  startTokenAutoRefresh,
  stopTokenAutoRefresh
} from './app/services/api';
import { SetupSuperAdminScreen } from './app/screens/SetupSuperAdminScreen';
import { HomeScreen } from './app/screens/HomeScreen';
import { GalleryScreen } from './app/screens/GalleryScreen';
import { ApplyLandingScreen } from './app/screens/ApplyLandingScreen';
import { ApplicantVerifyScreen } from './app/screens/ApplicantVerifyScreen';
import { AdmissionWizardScreen } from './app/screens/AdmissionWizardScreen';
import { StudentDashboardScreen } from './app/screens/StudentDashboardScreen';
import { SuperAdminScreen } from './app/screens/SuperAdminScreen';
import { BranchAdminScreen } from './app/screens/BranchAdminScreen';
import { RolePortalScreen } from './app/screens/RolePortalScreen';
import { GateKioskScreen } from './app/screens/GateKioskScreen';
import { TeacherPortalView } from './app/components/TeacherPortalView';
import { PortalErrorBoundary } from './app/components/PortalErrorBoundary';
import {
  UnifiedLoginScreen,
  ForgotPasswordScreen,
  VerifyOtpResetScreen,
  FirstLoginResetScreen
} from './app/screens/AuthFlowScreens';
import { colors } from './app/theme/theme';

const MainNavigator: React.FC = () => {
  const dispatch = useAppDispatch();
  const hasSuperAdmin = useAppSelector((s) => s.auth.hasSuperAdmin);
  const { currentRoute, application, user, portalUser, isAuthHydrated, navigateTo } = useAuth();

  useEffect(() => {
    void dispatch(hydrateAuthSession());
    void dispatch(hydrateBranchState());
  }, [dispatch]);

  useEffect(() => {
    registerSessionExpiredHandler(() => {
      navigateTo('/login', { replace: true });
    });

    let mounted = true;
    (async () => {
      const token = await getToken();
      if (!mounted || !token) return;
      if (await isTokenDueForRefresh()) {
        await refreshJwtToken();
      }
      if (mounted) {
        startTokenAutoRefresh();
      }
    })();

    return () => {
      mounted = false;
      stopTokenAutoRefresh();
    };
  }, []);

  useEffect(() => {
    if (hasSuperAdmin === true) return;
    api
      .getBootstrapStatus()
      .then((res) => {
        if (typeof res?.hasSuperAdmin === 'boolean') dispatch(setHasSuperAdmin(res.hasSuperAdmin));
        else dispatch(setHasSuperAdmin(true));
      })
      .catch(() => dispatch(setHasSuperAdmin(true)));
  }, [currentRoute, hasSuperAdmin, dispatch]);

  const renderCurrentScreen = () => {
    const routePath = (currentRoute || '/').split('?')[0];

    // 0. Credential-Gated Super Admin Setup & Auto-Redirect when hasSuperAdmin === false
    if (routePath === '/setup-super-admin') {
      return <SetupSuperAdminScreen onSetupComplete={() => dispatch(setHasSuperAdmin(true))} />;
    }
    const isPortalOrAuthRoute =
      routePath === '/login' ||
      routePath === '/forgot-password' ||
      routePath === '/verify-otp-reset' ||
      routePath === '/first-login-reset' ||
      routePath === '/branch-admin' ||
      routePath === '/portal' ||
      routePath.startsWith('/super-admin') ||
      routePath.startsWith('/admin/') ||
      routePath.startsWith('/teacher/') ||
      routePath.startsWith('/student/');
    if (hasSuperAdmin === false && isPortalOrAuthRoute) {
      return <SetupSuperAdminScreen onSetupComplete={() => setHasSuperAdmin(true)} />;
    }
    // Wait until auth hydration finishes before evaluating protected role guards
    const isProtectedRoute =
      routePath.startsWith('/student/') ||
      routePath.startsWith('/teacher/') ||
      routePath.startsWith('/admin/') ||
      routePath.startsWith('/super-admin') ||
      routePath === '/branch-admin' ||
      routePath === '/portal' ||
      routePath === '/first-login-reset' ||
      routePath.startsWith('/apply/step/');
    if (!isAuthHydrated && isProtectedRoute) {
      return (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#FFFFFF' }}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      );
    }
    // 1. Home Page
    if (routePath === '/' || routePath === '') {
      return <HomeScreen />;
    }

    // 1.5 Gallery Page
    if (routePath === '/gallery') {
      return <GalleryScreen />;
    }

    // 1.6 Unified Auth Routes (Wireframes pp. 3, 32-34)
    if (routePath === '/login') {
      return <UnifiedLoginScreen />;
    }
    if (routePath === '/forgot-password') {
      return <ForgotPasswordScreen />;
    }
    if (routePath === '/verify-otp-reset') {
      return <VerifyOtpResetScreen />;
    }
    if (routePath === '/first-login-reset') {
      return <FirstLoginResetScreen />;
    }

    // 2. Apply Landing
    if (routePath === '/apply') {
      if (user && application && application.status !== 'DRAFT') {
        return <StudentDashboardScreen lockNotice="Your application has already been submitted and locked for review" />;
      }
      return <ApplyLandingScreen />;
    }
    if (routePath === '/apply/verify') {
      return <ApplicantVerifyScreen />;
    }

    // 3. Multi-Step Wizard (/apply/step/1 through /apply/step/9)
    if (routePath.startsWith('/apply/step/')) {
      if (user && application && application.status !== 'DRAFT') {
        return <StudentDashboardScreen lockNotice="Your application has already been submitted and locked for review" />;
      }
      const stepParam = parseInt(routePath.replace('/apply/step/', ''), 10);
      const stepNumber = !isNaN(stepParam) && stepParam >= 1 && stepParam <= 9 ? stepParam : 1;
      return <AdmissionWizardScreen initialStep={stepNumber} />;
    }

    // 4. Student Portal & Dashboard (/student/*)
    if (routePath.startsWith('/student/')) {
      if ((application && application.status !== 'DRAFT') || portalUser?.role === 'STUDENT' || portalUser?.role === 'PARENT') {
        const slug = routePath.replace('/student/', '').toLowerCase();
        const slugMap: Record<string, string> = {
          dashboard: 'Dashboard',
          attendance: 'Attendance',
          timetable: 'Timetable',
          homework: 'Homework',
          exams: 'Exams',
          fees: 'Fees',
          'study-material': 'Study',
          notices: 'Notices',
          leave: 'Leave',
          messages: 'Messages',
          ptm: 'PTM',
          library: 'Library',
          transport: 'Transport',
          hostel: 'Hostel',
          labs: 'Labs',
          activities: 'Activities',
          documents: 'Documents',
          placements: 'Placements',
          profile: 'Profile'
        };
        return <StudentDashboardScreen initialTab={slugMap[slug] || 'Dashboard'} />;
      }
      // If draft or unauthenticated, redirect to wizard step
      const step = application?.currentStep || 1;
      return <AdmissionWizardScreen initialStep={step} />;
    }

    // 5. Phase 2 Super Admin Portal (/super-admin & /super-admin/*)
    if (routePath === '/super-admin' || routePath.startsWith('/super-admin/')) {
      if (portalUser?.role === 'SUPER_ADMIN') {
        const slug = routePath.replace('/super-admin/', '').replace('/super-admin', '').toLowerCase();
        const superMap: Record<string, any> = {
          dashboard: 'Dashboard',
          branches: 'Branches',
          admins: 'AdminAccounts',
          settings: 'GlobalSettings',
          'audit-logs': 'AuditLogs'
        };
        return <SuperAdminScreen initialTab={superMap[slug] || 'Dashboard'} />;
      }
      return <UnifiedLoginScreen />;
    }

    // 6. Phase 2 Branch Admin / Principal / Sub-Admin Portal (/branch-admin & /admin/*)
    if (routePath === '/branch-admin' || routePath.startsWith('/admin/')) {
      if (
        portalUser &&
        ['SUPER_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'PRINCIPAL', 'ACCOUNTANT', 'ADMISSION_OFFICER', 'EXAM_CONTROLLER', 'LIBRARIAN', 'TRANSPORT_MANAGER', 'DRIVER', 'HOSTEL_WARDEN', 'LAB_ASSISTANT', 'ACTIVITY_COORDINATOR', 'PLACEMENT_OFFICER', 'RECEPTIONIST', 'CLEANING_STAFF'].includes(
          String(portalUser.role || '').trim().toUpperCase()
        )
      ) {
        const slug = routePath.replace('/admin/', '').replace('/branch-admin', '').toLowerCase();
        const adminMap: Record<string, any> = {
          dashboard: 'kpis',
          admissions: 'admissions',
          students: 'students',
          'students/new': 'students',
          teachers: 'teachers',
          'teachers/new': 'teachers',
          'academic-setup': 'academic',
          timetable: 'timetable',
          attendance: 'attendance',
          exams: 'exams',
          fees: 'fees',
          notices: 'notices',
          leave: 'leaves',
          library: 'library',
          transport: 'transport',
          hostel: 'hostel',
          gate: 'gate',
          ptm: 'ptm',
          placements: 'placement',
          copilot: 'copilot',
          reports: 'reports',
          cms: 'kpis',
          users: 'users',
          settings: 'settings'
        };
        const createMode =
          slug === 'students/new' ? 'student' : slug === 'teachers/new' ? 'teacher' : undefined;
        return <BranchAdminScreen initialTab={adminMap[slug]} initialCreateMode={createMode} />;
      }
      return <UnifiedLoginScreen />;
    }

    // 7. Phase 2 Teacher Portal (/teacher/*)
    if (routePath.startsWith('/teacher/')) {
      if (portalUser?.role === 'TEACHER') {
        const slug = routePath.replace('/teacher/', '').toLowerCase();
        const teacherMap: Record<string, string> = {
          dashboard: 'Dashboard',
          classes: 'MyClasses',
          attendance: 'Attendance',
          timetable: 'Timetable',
          homework: 'Homework',
          'study-material': 'StudyMaterial',
          marks: 'ExamsMarks',
          students: 'Students',
          leave: 'Leave',
          messages: 'Messages',
          ptm: 'PTM',
          labs: 'Labs',
          library: 'Library',
          reports: 'Reports',
          profile: 'Profile'
        };
        return <TeacherPortalView initialTab={teacherMap[slug] || 'Dashboard'} />;
      }
      return <UnifiedLoginScreen />;
    }

    // 8. Phase 2 Student / Parent / Teacher Portal (/portal)
    if (routePath === '/portal') {
      if (portalUser && ['STUDENT', 'PARENT', 'TEACHER'].includes(portalUser.role)) {
        return <RolePortalScreen />;
      }
      return <UnifiedLoginScreen />;
    }

    // 9. Phase 2 Smart Gate & Visitor Kiosk (/kiosk/gate)
    if (routePath === '/kiosk/gate') {
      return <GateKioskScreen />;
    }

    // Default fallback to Home
    return <HomeScreen />;
  };

  const activeRoutePath = (currentRoute || '/').split('?')[0];

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={colors.brandDark} />
      <PortalErrorBoundary
        resetKey={activeRoutePath}
        onBackToDashboard={() =>
          navigateTo(
            portalUser?.role === 'SUPER_ADMIN'
              ? '/super-admin'
              : portalUser
              ? '/branch-admin'
              : '/',
            { replace: true }
          )
        }
      >
        <View
          key={activeRoutePath}
          style={styles.appContainer}
          {...(Platform.OS === 'web' ? ({ className: 'skanda-fade-up' } as any) : {})}
        >
          {renderCurrentScreen()}
        </View>
      </PortalErrorBoundary>
    </SafeAreaView>
  );
};

// Global responsive web styles & lightweight animations
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  const styleId = 'skanda-global-responsive-styles';
  if (!document.getElementById(styleId)) {
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.innerHTML = `
      html, body, #root {
        overflow-x: hidden !important;
        max-width: 100vw !important;
        width: 100% !important;
        margin: 0 !important;
        padding: 0 !important;
      }
      *, *::before, *::after {
        box-sizing: border-box !important;
      }

      @keyframes skandaFadeUp {
        from {
          opacity: 0;
          transform: translateY(12px);
        }
        to {
          opacity: 1;
          transform: translateY(0);
        }
      }
      .skanda-fade-up {
        animation: skandaFadeUp 250ms cubic-bezier(0.16, 1, 0.3, 1) both;
      }

      @keyframes skandaBackdropFade {
        from { opacity: 0; }
        to { opacity: 1; }
      }
      @keyframes skandaScaleIn {
        from {
          opacity: 0;
          transform: scale(0.95);
        }
        to {
          opacity: 1;
          transform: scale(1);
        }
      }
      .skanda-modal-backdrop {
        animation: skandaBackdropFade 200ms ease-out both;
        backdrop-filter: blur(4px);
        -webkit-backdrop-filter: blur(4px);
      }
      .skanda-modal-card {
        animation: skandaScaleIn 200ms ease-out both;
      }

      .skanda-gallery-card {
        transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease !important;
      }
      .skanda-gallery-card:hover {
        transform: translateY(-4px);
        box-shadow: 0 12px 24px -6px rgba(29, 78, 216, 0.16) !important;
        border-color: #93C5FD !important;
      }
      .skanda-gallery-card img {
        transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1) !important;
      }
      .skanda-gallery-card:hover img {
        transform: scale(1.05);
      }
      .skanda-zoom-pill {
        transition: transform 200ms ease, box-shadow 200ms ease !important;
      }
      .skanda-gallery-card:hover .skanda-zoom-pill {
        transform: translateY(-2px);
        box-shadow: 0 4px 12px rgba(29, 78, 216, 0.35);
      }

      [data-testid="skanda-branch-trigger"]:focus,
      [data-testid="skanda-branch-trigger"]:focus-visible,
      .skanda-branch-menu-button:focus,
      .skanda-branch-menu-button:focus-visible {
        outline: none !important;
        box-shadow: none !important;
      }

      .skanda-kpi-card {
        transition: transform 200ms ease, box-shadow 200ms ease !important;
      }
      .skanda-kpi-card:hover {
        transform: translateY(-4px);
        box-shadow: 0 10px 20px -5px rgba(15, 23, 42, 0.12) !important;
      }

      .skanda-campus-card {
        transition: transform 200ms ease, box-shadow 200ms ease, border-color 200ms ease !important;
      }
      .skanda-campus-card:hover {
        border-color: #1D4ED8 !important;
        box-shadow: 0 8px 16px -4px rgba(29, 78, 216, 0.12) !important;
      }

      .skanda-btn-primary {
        transition: transform 150ms ease, background-color 150ms ease, box-shadow 150ms ease !important;
      }
      .skanda-btn-primary:active {
        transform: scale(0.98) !important;
      }

      input:focus, textarea:focus, select:focus,
      input:focus-visible, textarea:focus-visible, select:focus-visible {
        outline: none !important;
        box-shadow: none !important;
      }

      input[type="password"]::-ms-reveal,
      input[type="password"]::-ms-clear {
        display: none !important;
      }

      input::placeholder,
      textarea::placeholder {
        color: #94A3B8 !important;
        opacity: 1 !important;
      }

      ::-webkit-scrollbar {
        height: 6px;
        width: 6px;
      }
      ::-webkit-scrollbar-track {
        background: #F1F5F9;
        border-radius: 999px;
      }
      ::-webkit-scrollbar-thumb {
        background: #94A3B8;
        border-radius: 999px;
      }
      ::-webkit-scrollbar-thumb:hover {
        background: #1D4ED8;
      }

      @media print {
        .no-print {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(styleEl);
  }
}

export default function App() {
  return (
    <Provider store={store}>
      <AuthProvider>
        <PageSearchProvider>
          <MainNavigator />
        </PageSearchProvider>
      </AuthProvider>
    </Provider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.bgPage,
    width: '100%',
    maxWidth: '100vw' as any,
    ...(Platform.OS === 'web' ? ({ overflowX: 'hidden' } as any) : {})
  },
  appContainer: {
    flex: 1,
    backgroundColor: colors.bgPage,
    minHeight: Platform.OS === 'web' ? ('100vh' as any) : undefined,
    width: '100%',
    maxWidth: '100vw' as any,
    ...(Platform.OS === 'web' ? ({ overflowX: 'hidden' } as any) : {})
  }
});
