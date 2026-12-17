import React, { createContext, useContext, useState, useEffect } from 'react';
import { Platform } from 'react-native';
import api, {
  clearToken,
  getToken,
  saveToken,
  setActiveBranchId as persistBranchId
} from '../services/api';

function decodeJwtPayload(token: string): Record<string, any> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const json = typeof atob === 'function' ? atob(base64) : '';
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}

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

interface AuthContextType {
  user: ApplicantUser | null;
  application: ApplicationData | null;
  token: string | null;
  portalUser: PortalUser | null;
  portalToken: string | null;
  activeBranchId: string | null;
  activeChildId: string | null;
  isLoading: boolean;
  isHydrating: boolean;
  isAuthHydrated: boolean;
  isFirstLoginSkipped: boolean;
  skipFirstLoginPasswordChange: (userId?: string) => Promise<void>;
  markFirstLoginPasswordResolved: (updatedUser?: Partial<PortalUser>) => void;
  currentRoute: string;
  navigateTo: (route: string, options?: { replace?: boolean }) => void;
  setAuthSession: (token: string, user: ApplicantUser, application: ApplicationData) => void;
  logout: () => void;
  portalLogin: (email: string, password: string, roleTab?: string) => Promise<PortalUser>;
  portalLogout: () => void;
  switchBranch: (branchId: string) => void;
  switchChild: (studentId: string) => void;
  refreshApplication: () => Promise<ApplicationData | null>;
  updateApplicationLocally: (application: ApplicationData) => void;
  language: string;
  setLanguage: (lang: string) => void;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<ApplicantUser | null>(null);
  const [application, setApplication] = useState<ApplicationData | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [portalUser, setPortalUser] = useState<PortalUser | null>(null);
  const [portalToken, setPortalToken] = useState<string | null>(api.getPortalToken());
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [activeChildId, setActiveChildId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isFirstLoginSkipped, setIsFirstLoginSkipped] = useState<boolean>(false);
  const [language, setLanguage] = useState<string>('English');
  const [currentRoute, setCurrentRoute] = useState<string>('/');

  // Synchronize route with browser URL if on Web (preserving query params like ?tab=admin)
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = window.location.pathname || '/';
      const fullRoute = `${path}${window.location.search || ''}`;
      // If submitted, block initial landing on apply wizard
      if (application && application.status !== 'DRAFT' && (path.startsWith('/apply') || path === '/apply')) {
        window.history.replaceState({}, '', '/student/dashboard');
        setCurrentRoute('/student/dashboard');
      } else {
        setCurrentRoute(fullRoute);
      }

      const handlePopState = () => {
        const currentPath = window.location.pathname || '/';
        const currentFull = `${currentPath}${window.location.search || ''}`;
        // Submitted Route Guard on Browser Back navigation
        if (application && application.status !== 'DRAFT' && (currentPath.startsWith('/apply') || currentPath === '/apply')) {
          window.history.replaceState({}, '', '/student/dashboard');
          setCurrentRoute('/student/dashboard');
          return;
        }
        setCurrentRoute(currentFull);
      };
      window.addEventListener('popstate', handlePopState);
      return () => window.removeEventListener('popstate', handlePopState);
    }
  }, [application]);

  const navigateTo = (route: string, options?: { replace?: boolean }) => {
    // CRITICAL NAVIGATION GUARD:
    // If application is already SUBMITTED / not DRAFT, block navigating to /apply or wizard steps
    const routePath = (route || '/').split('?')[0];
    if (user && application && application.status !== 'DRAFT') {
      if (routePath === '/apply' || routePath.startsWith('/apply/step/')) {
        route = '/student/dashboard';
        options = { ...options, replace: true };
      }
    }

    // If attempting to go to /student/dashboard while application is DRAFT, redirect to current step
    if (routePath === '/student/dashboard') {
      if (!user && !portalUser) {
        route = '/apply';
      } else if (!portalUser && application && application.status === 'DRAFT') {
        const step = application.currentStep || 1;
        route = `/apply/step/${step}`;
      }
    }

    setCurrentRoute(route);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (options?.replace) {
        window.history.replaceState({}, '', route);
      } else {
        window.history.pushState({}, '', route);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Initial load
  useEffect(() => {
    async function initAuth() {
      try {
        const existingToken = await getToken();
        if (existingToken) {
          const decoded = decodeJwtPayload(existingToken);
          if (decoded?.portalUserId) {
            const pRes = await api.getPortalMe();
            if (pRes.success && pRes.user) {
              setPortalToken(existingToken);
              setPortalUser(pRes.user);
              if (pRes.user.branchId) {
                setActiveBranchId(pRes.user.branchId);
                await persistBranchId(pRes.user.branchId);
              }
              if (pRes.user.children && pRes.user.children.length > 0) {
                setActiveChildId(pRes.user.children[0].studentId);
              }
            }
          } else {
            const res = await api.getMe();
            if (res.success && res.application) {
              setUser(res.application.applicantUser || null);
              setApplication(res.application);
              setToken(existingToken);

              // Guard check on initial page load if user landed directly on /student/dashboard
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                const currentPath = window.location.pathname;
                if (currentPath === '/student/dashboard' && res.application.status === 'DRAFT') {
                  const targetStep = `/apply/step/${res.application.currentStep || 1}`;
                  setCurrentRoute(targetStep);
                  window.history.replaceState({}, '', targetStep);
                }
              }
            }
          }
        }
      } catch (e) {
        console.warn('Session expired or error loading profile:', e);
        await clearToken();
        setToken(null);
        setPortalToken(null);
        setUser(null);
        setPortalUser(null);
        setApplication(null);
      } finally {
        setIsLoading(false);
      }
    }

    initAuth();
  }, []);

  const setAuthSession = (newToken: string, newUser: ApplicantUser, newApp: ApplicationData) => {
    void saveToken(newToken);
    setToken(newToken);
    setUser(newUser);
    setApplication(newApp);

    // Apply strict navigation guard rule:
    // If status !== 'SUBMITTED', automatically redirect to resume at current step!
    if (newApp.status !== 'SUBMITTED') {
      const step = newApp.currentStep || 1;
      navigateTo(`/apply/step/${step}`);
    } else {
      navigateTo('/student/dashboard');
    }
  };

  const logout = () => {
    void clearToken();
    setToken(null);
    setUser(null);
    setApplication(null);
    navigateTo('/');
  };

  // Consolidated 30-minute inactivity timeout for authenticated portal sessions
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || !portalUser?.id) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const resetTimer = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void clearToken();
        void persistBranchId(null);
        setPortalToken(null);
        setPortalUser(null);
        setActiveBranchId(null);
        setActiveChildId(null);
        navigateTo('/login', { replace: true });
      }, 30 * 60 * 1000);
    };
    resetTimer();
    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetTimer, { passive: true }));
    return () => {
      if (timer) clearTimeout(timer);
      events.forEach((ev) => window.removeEventListener(ev, resetTimer));
    };
  }, [portalUser?.id]);

  const skipFirstLoginPasswordChange = async (userId?: string) => {
    const uid = userId || portalUser?.id;
    setIsFirstLoginSkipped(true);
    if (uid && Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(`skanda_skip_pwd_change_${uid}`, 'true');
      } catch {}
    }
  };

  const markFirstLoginPasswordResolved = (updatedUser?: Partial<PortalUser>) => {
    setIsFirstLoginSkipped(true);
    setPortalUser((prev) => (prev ? { ...prev, ...(updatedUser || {}), mustChangePassword: false } : prev));
  };

  const portalLogin = async (email: string, password: string, roleTab?: string): Promise<PortalUser> => {
    const res = await api.portalLogin(email, password, roleTab);
    await saveToken(res.token);
    setPortalToken(res.token);
    setPortalUser(res.user);
    if (res.user.branchId) {
      setActiveBranchId(res.user.branchId);
      await persistBranchId(res.user.branchId);
    }
    if (res.user.children && res.user.children.length > 0) {
      setActiveChildId(res.user.children[0].studentId);
    }
    const normalizedRole = String(res.user.role || '').trim().toUpperCase();
    const skippedInSession =
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      window.sessionStorage &&
      window.sessionStorage.getItem(`skanda_skip_pwd_change_${res.user.id}`) === 'true';

    if ((res.mustChangePassword || res.user.mustChangePassword) && !skippedInSession) {
      setIsFirstLoginSkipped(false);
      navigateTo('/first-login-reset');
      return res.user;
    }
    if (skippedInSession) setIsFirstLoginSkipped(true);
    if (normalizedRole === 'SUPER_ADMIN') {
      navigateTo('/super-admin');
    } else if (normalizedRole === 'SECURITY_GUARD') {
      navigateTo('/kiosk/gate');
    } else if (
      [
        'ADMIN',
        'BRANCH_ADMIN',
        'ACCOUNTANT',
        'ADMISSION_OFFICER',
        'EXAM_CONTROLLER',
        'LIBRARIAN',
        'TRANSPORT_MANAGER',
        'DRIVER',
        'HOSTEL_WARDEN',
        'LAB_ASSISTANT',
        'ACTIVITY_COORDINATOR',
        'PLACEMENT_OFFICER'
      ].includes(normalizedRole)
    ) {
      navigateTo('/branch-admin');
    } else if (normalizedRole === 'STUDENT') {
      navigateTo('/student/dashboard');
    } else {
      navigateTo('/portal');
    }
    return res.user;
  };

  const portalLogout = () => {
    const uid = portalUser?.id;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        if (uid) window.sessionStorage.removeItem(`skanda_skip_pwd_change_${uid}`);
      } catch {}
    }
    setIsFirstLoginSkipped(false);
    void clearToken();
    void persistBranchId(null);
    setPortalToken(null);
    setPortalUser(null);
    setActiveBranchId(null);
    setActiveChildId(null);
    navigateTo('/');
  };

  const switchBranch = (branchId: string) => {
    setActiveBranchId(branchId);
    void persistBranchId(branchId);
  };

  const switchChild = (studentId: string) => {
    setActiveChildId(studentId);
  };

  const refreshApplication = async (): Promise<ApplicationData | null> => {
    try {
      const res = await api.getMe();
      if (res.success && res.application) {
        setApplication(res.application);
        if (res.application.applicantUser) {
          setUser(res.application.applicantUser);
        }
        return res.application;
      }
    } catch (err) {
      console.warn('Error refreshing application:', err);
    }
    return null;
  };

  const updateApplicationLocally = (newApp: ApplicationData) => {
    setApplication(newApp);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        application,
        token,
        portalUser,
        portalToken,
        activeBranchId,
        activeChildId,
        isLoading,
        isHydrating: isLoading,
        isAuthHydrated: !isLoading,
        isFirstLoginSkipped,
        skipFirstLoginPasswordChange,
        markFirstLoginPasswordResolved,
        currentRoute,
        navigateTo,
        setAuthSession,
        logout,
        portalLogin,
        portalLogout,
        switchBranch,
        switchChild,
        refreshApplication,
        updateApplicationLocally,
        language,
        setLanguage
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export default AuthContext;
