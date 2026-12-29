import React, { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import api from '../services/api';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  logoutUser,
  markPasswordResolved,
  setAuthSessionState,
  setCurrentRoute,
  setLanguageState,
  skipPasswordForSession,
  updateApplicationState,
  loginUser
} from '../store/slices/authSlice';
import { setActiveBranchWorkspace, setSuperAdminBranchScope } from '../store/slices/branchSlice';
import { switchActiveChild } from '../store/slices/studentParentSlice';

export interface ApplicantUser {
  id: string;
  fullName: string;
  mobile: string;
  email: string;
  isVerified: boolean;
}

export interface ApplicationData {
  id: string;
  applicationNo: string;
  applicantUserId: string;
  academicYear: string;
  status: 'DRAFT' | 'SUBMITTED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED';
  currentStep: number;
  institutionType?: 'SCHOOL' | 'COLLEGE';
  classOrCourse?: string;
  board?: 'CBSE' | 'ICSE_ISC' | 'STATE';
  specializationOrStream?: string;
  mode?: string;
  selectedSubjects?: any;
  studentDetails?: any;
  parentDetails?: any;
  previousEducation?: any;
  facilities?: {
    hostel?: { opted: boolean; roomType?: string | null };
    transport?: { opted: boolean; pickupArea?: string | null };
    library?: boolean;
  };
  documents?: any;
  submittedAt?: string | null;
  updatedAt?: string;
  createdAt?: string;
  applicantUser?: ApplicantUser;
  branchId?: string | null;
  preferredBranchId?: string | null;
  stateUt?: string | null;
  regionalLanguage?: string | null;
  programmeCode?: string | null;
  boardOrUniversity?: string | null;
  streamOrSpecialization?: string | null;
  subjectCombination?: string | null;
  coreSubjectsJson?: any;
  secondLanguage?: string | null;
  additionalSubject?: string | null;
  customSubjectText?: string | null;
  mediumOfInstruction?: string | null;
  admissionType?: string | null;
  lateralEntryDetailsJson?: any;
  specialEducationalSupport?: string | null;
  aadhaarNumber?: string | null;
  course?: string | null;
  attendanceMode?: string | null;
  hostelRequired?: boolean;
  transportRequired?: boolean;
  competitiveExams?: any;
  previousInstitution?: string | null;
  previousBoardOrUniversity?: string | null;
  previousClassOrCourse?: string | null;
  previousAcademicYear?: string | null;
}

export interface PortalUser {
  id: string;
  fullName: string;
  email: string;
  mobile?: string;
  role: string;
  branchId?: string | null;
  branch?: { id: string; code: string; name: string; city: string; institutionMode: string } | null;
  permissions?: Record<string, string[]>;
  department?: string | null;
  children?: any[];
  studentProfile?: any;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const dispatch = useAppDispatch();
  const application = useAppSelector((s) => s.auth.application);
  const portalUserId = useAppSelector((s) => s.auth.portalUser?.id);

  // Synchronize browser popstate with Redux currentRoute
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const path = window.location.pathname || '/';
    const fullRoute = `${path}${window.location.search || ''}`;
    if (application && application.status !== 'DRAFT' && (path.startsWith('/apply') || path === '/apply')) {
      window.history.replaceState({}, '', '/student/dashboard');
      dispatch(setCurrentRoute('/student/dashboard'));
    } else {
      dispatch(setCurrentRoute(fullRoute));
    }

    const handlePopState = () => {
      const currentPath = window.location.pathname || '/';
      const currentFull = `${currentPath}${window.location.search || ''}`;
      if (application && application.status !== 'DRAFT' && (currentPath.startsWith('/apply') || currentPath === '/apply')) {
        window.history.replaceState({}, '', '/student/dashboard');
        dispatch(setCurrentRoute('/student/dashboard'));
        return;
      }
      dispatch(setCurrentRoute(currentFull));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [application, dispatch]);

  // Consolidated 30-minute inactivity timeout for authenticated portal sessions
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !portalUserId) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        dispatch(logoutUser());
        dispatch(setCurrentRoute('/login'));
        window.history.replaceState({}, '', '/login');
      }, 30 * 60 * 1000);
    };
    resetTimer();
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [portalUserId, dispatch]);

  return <>{children}</>;
};

export const useAuth = () => {
  const dispatch = useAppDispatch();
  const auth = useAppSelector((s) => s.auth);
  const branch = useAppSelector((s) => s.branch);
  const activeChildId = useAppSelector((s) => s.studentParent.activeChildId);

  const navigateTo = useCallback(
    (route: string, options?: { replace?: boolean }) => {
      const routePath = (route || '/').split('?')[0];
      if (auth.user && auth.application && auth.application.status !== 'DRAFT') {
        if (routePath === '/apply' || routePath.startsWith('/apply/step/')) {
          route = '/student/dashboard';
          options = { ...options, replace: true };
        }
      }
      if (routePath === '/student/dashboard') {
        if (!auth.user && !auth.portalUser) {
          route = '/apply';
        } else if (!auth.portalUser && auth.application && auth.application.status === 'DRAFT') {
          const step = auth.application.currentStep || 1;
          route = `/apply/step/${step}`;
        }
      }
      dispatch(setCurrentRoute(route));
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        if (options?.replace) {
          window.history.replaceState({}, '', route);
        } else {
          window.history.pushState({}, '', route);
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [auth.user, auth.application, auth.portalUser, dispatch]
  );

  const setAuthSession = useCallback(
    (newToken: string, newUser: ApplicantUser, newApp: ApplicationData) => {
      void api.saveToken(newToken);
      dispatch(setAuthSessionState({ token: newToken, user: newUser, application: newApp }));
      if (newApp.status !== 'SUBMITTED') {
        navigateTo(`/apply/step/${newApp.currentStep || 1}`);
      } else {
        navigateTo('/student/dashboard');
      }
    },
    [dispatch, navigateTo]
  );

  const logout = useCallback(() => {
    dispatch(logoutUser());
    navigateTo('/');
  }, [dispatch, navigateTo]);

  const portalLogin = useCallback(
    async (email: string, password: string, roleTab?: string): Promise<PortalUser> => {
      const result = await dispatch(loginUser({ email, password, roleTab })).unwrap();
      if (result.user.branchId) {
        dispatch(setActiveBranchWorkspace(result.user.branchId));
      }
      if (result.user.children && result.user.children.length > 0) {
        dispatch(switchActiveChild(result.user.children[0].studentId));
      }
      const normalizedRole = String(result.user.role || '').trim().toUpperCase();
      if (result.mustChangePassword && !result.skippedInSession) {
        navigateTo('/first-login-reset');
        return result.user;
      }
      if (normalizedRole === 'SUPER_ADMIN') {
        navigateTo('/super-admin');
      } else if (normalizedRole === 'SECURITY_GUARD') {
        navigateTo('/kiosk/gate');
      } else if (
        [
          'ADMIN',
          'BRANCH_ADMIN',
          'PRINCIPAL',
          'ACCOUNTANT',
          'ADMISSION_OFFICER',
          'EXAM_CONTROLLER',
          'LIBRARIAN',
          'TRANSPORT_MANAGER',
          'DRIVER',
          'HOSTEL_WARDEN',
          'LAB_ASSISTANT',
          'ACTIVITY_COORDINATOR',
          'PLACEMENT_OFFICER',
          'RECEPTIONIST',
          'CLEANING_STAFF'
        ].includes(normalizedRole)
      ) {
        navigateTo('/branch-admin');
      } else if (normalizedRole === 'STUDENT') {
        navigateTo('/student/dashboard');
      } else {
        navigateTo('/portal');
      }
      return result.user;
    },
    [dispatch, navigateTo]
  );

  const portalLogout = useCallback(() => {
    dispatch(logoutUser());
    navigateTo('/');
  }, [dispatch, navigateTo]);

  const switchBranch = useCallback(
    (branchId: string) => {
      dispatch(setActiveBranchWorkspace(branchId));
    },
    [dispatch]
  );

  const switchSuperAdminBranch = useCallback(
    (branchId: string) => {
      dispatch(setSuperAdminBranchScope(branchId));
    },
    [dispatch]
  );

  const switchChild = useCallback(
    (studentId: string) => {
      dispatch(switchActiveChild(studentId));
    },
    [dispatch]
  );

  const refreshApplication = useCallback(async (): Promise<ApplicationData | null> => {
    try {
      const res = await api.getMe();
      if (res.success && res.application) {
        dispatch(updateApplicationState(res.application));
        return res.application;
      }
    } catch (err) {
      console.warn('Error refreshing application:', err);
    }
    return null;
  }, [dispatch]);

  const updateApplicationLocally = useCallback(
    (newApp: ApplicationData) => {
      dispatch(updateApplicationState(newApp));
    },
    [dispatch]
  );

  const skipFirstLoginPasswordChange = useCallback(
    async (userId?: string) => {
      dispatch(skipPasswordForSession(userId));
    },
    [dispatch]
  );

  const markFirstLoginPasswordResolved = useCallback(
    (updatedUser?: Partial<PortalUser>) => {
      dispatch(markPasswordResolved(updatedUser));
    },
    [dispatch]
  );

  const setLanguage = useCallback(
    (lang: string) => {
      dispatch(setLanguageState(lang));
    },
    [dispatch]
  );

  return {
    user: auth.user,
    application: auth.application,
    token: auth.token,
    portalUser: auth.portalUser,
    portalToken: auth.portalToken,
    activeBranchId: branch.activeBranchId,
    activeSuperAdminBranchId: branch.activeSuperAdminBranchId,
    activeChildId,
    isLoading: auth.isAuthHydrating,
    isHydrating: auth.isAuthHydrating,
    isAuthHydrated: !auth.isAuthHydrating,
    isFirstLoginSkipped: auth.passwordPromptSkippedForSession,
    skipFirstLoginPasswordChange,
    markFirstLoginPasswordResolved,
    currentRoute: auth.currentRoute,
    navigateTo,
    setAuthSession,
    logout,
    portalLogin,
    portalLogout,
    switchBranch,
    switchSuperAdminBranch,
    switchChild,
    refreshApplication,
    updateApplicationLocally,
    language: auth.language,
    setLanguage
  };
};

export default AuthProvider;
