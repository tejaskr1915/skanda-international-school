// API Client for Skanda International School admissions & auth
import { Platform } from 'react-native';
import { getApiBaseUrl, getServerBaseUrl, resolveFileUrl } from '../config/api';

class ApiService {
  private token: string | null = null;
  private portalToken: string | null = null;
  private activeBranchId: string | null = null;

  constructor() {
    this.loadToken();
  }

  public getBaseUrl(): string {
    return getApiBaseUrl();
  }

  public getServerUrl(): string {
    return getServerBaseUrl();
  }

  public resolveFileUrl(filePath?: string | null): string {
    return resolveFileUrl(filePath);
  }

  private loadToken() {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      this.token = window.localStorage.getItem('skanda_token');
      this.portalToken = window.localStorage.getItem('skanda_portal_token');
      this.activeBranchId = window.localStorage.getItem('skanda_active_branch_id');
    }
  }

  public setPortalToken(token: string | null) {
    this.portalToken = token;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      if (token) window.localStorage.setItem('skanda_portal_token', token);
      else window.localStorage.removeItem('skanda_portal_token');
    }
  }

  public getPortalToken() {
    if (!this.portalToken && Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      this.portalToken = window.localStorage.getItem('skanda_portal_token');
    }
    return this.portalToken;
  }

  public setActiveBranchId(branchId: string | null) {
    this.activeBranchId = branchId;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      if (branchId) window.localStorage.setItem('skanda_active_branch_id', branchId);
      else window.localStorage.removeItem('skanda_active_branch_id');
    }
  }

  public setToken(token: string | null) {
    this.token = token;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      if (token) {
        window.localStorage.setItem('skanda_token', token);
      } else {
        window.localStorage.removeItem('skanda_token');
      }
    }
  }

  public getToken() {
    if (!this.token && Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
      this.token = window.localStorage.getItem('skanda_token');
    }
    return this.token;
  }

  private async request(endpoint: string, options: RequestInit = {}) {
    const url = `${this.getBaseUrl()}${endpoint}`;
    const token = this.getToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers as Record<string, string> || {})
    };

    try {
      const response = await fetch(url, {
        ...options,
        headers
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.message || `Request failed with status ${response.status}`);
      }

      return data;
    } catch (error: any) {
      console.warn(`[API] ${options.method || 'GET'} ${endpoint} error:`, error.message);
      throw error;
    }
  }

  // --- Auth APIs ---
  async registerStep1(payload: {
    fullName: string;
    mobile: string;
    email: string;
    password: string;
  }) {
    const data = await this.request('/auth/register-step1', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async sendOtp(mobile: string) {
    return this.request('/auth/send-otp', {
      method: 'POST',
      body: JSON.stringify({ mobile })
    });
  }

  async verifyOtp(mobile: string, otp: string) {
    const data = await this.request('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ mobile, otp })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async loginPassword(mobile: string, password: string) {
    const data = await this.request('/auth/login-password', {
      method: 'POST',
      body: JSON.stringify({ mobile, password })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  // --- Applications APIs ---
  async getMe() {
    return this.request('/applications/me');
  }

  async statusLookup(applicationNo: string, mobile?: string) {
    return this.request('/applications/status-lookup', {
      method: 'POST',
      body: JSON.stringify({ applicationNo, mobile })
    });
  }

  async saveStep(stepNumber: number, payload: any) {
    return this.request(`/applications/step/${stepNumber}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async sendAdmissionVerifyOtp(payload: { mobileNumber: string; branchId?: string; academicYear?: string; fullName?: string; email?: string }) {
    return this.request('/admissions/verify/send-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async confirmAdmissionVerifyOtp(payload: {
    mobileNumber: string;
    phone?: string;
    otp: string;
    code?: string;
    branchId?: string;
    academicYear?: string;
    fullName?: string;
    email?: string;
    password?: string;
    forceNew?: boolean;
  }) {
    return this.request('/admissions/verify/confirm-otp', {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async saveAdmissionStep(applicationId: string, payload: any) {
    return this.request(`/admissions/${applicationId}/save-step`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async submitApplication() {
    return this.request('/applications/submit', {
      method: 'POST'
    });
  }

  // --- Academic Metadata ---
  async getAcademicMetadata() {
    return this.request('/academic/academic-metadata');
  }
  async getPublicBranches() {
    return this.request('/public/branches');
  }
  async getPublicBranchConfig(branchId: string) {
    return this.request(`/public/branches/${branchId}/config`);
  }

  async getAcademicSubjects(classOrCourse: string, board?: string, department?: string, institutionType?: string) {
    const params: Record<string, string> = {};
    if (classOrCourse) params.classOrCourse = classOrCourse;
    if (board) params.board = board;
    if (department) params.department = department;
    if (institutionType) params.institutionType = institutionType;
    const query = new URLSearchParams(params).toString();
    return this.request(`/academic/academic-subjects?${query}`);
  }

  // ============================================================================
  // PHASE 2: MULTI-BRANCH, RBAC & ROLE PORTAL APIs
  // ============================================================================
  private async portalRequest(endpoint: string, options: RequestInit = {}) {
    const token = this.getPortalToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>)
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    if (this.activeBranchId) headers['x-branch-id'] = this.activeBranchId;

    const res = await fetch(`${this.getBaseUrl()}${endpoint}`, { ...options, headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Portal request failed');
    return data;
  }

  async portalLogin(email: string, password: string, roleTab?: string) {
    return this.portalRequest('/portal-auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, identifier: email, password, roleTab })
    });
  }

  async forgotPortalPassword(identifier: string) {
    return this.portalRequest('/portal-auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier })
    });
  }

  async verifyOtpResetPassword(identifier: string, otp: string, newPassword: string) {
    return this.portalRequest('/portal-auth/verify-otp-reset', {
      method: 'POST',
      body: JSON.stringify({ identifier, otp, newPassword })
    });
  }

  async firstLoginResetPassword(temporaryPassword: string, newPassword: string) {
    return this.portalRequest('/portal-auth/first-login-reset', {
      method: 'POST',
      body: JSON.stringify({ temporaryPassword, newPassword })
    });
  }

  async getNotifications() {
    return this.portalRequest('/notifications');
  }
  async markNotificationRead(id: string) {
    return this.portalRequest(`/notifications/${id}/read`, { method: 'PATCH' });
  }
  async getMessages() {
    return this.portalRequest('/messages');
  }
  async sendMessage(payload: { recipientId?: string; recipientName?: string; subject: string; body: string }) {
    return this.portalRequest('/messages', { method: 'POST', body: JSON.stringify(payload) });
  }
  async replyMessage(id: string, body: string) {
    return this.portalRequest(`/messages/${id}/reply`, { method: 'POST', body: JSON.stringify({ body }) });
  }

  async getPortalMe() {
    return this.portalRequest('/portal-auth/me');
  }

  // Super Admin
  async getBranches() {
    return this.portalRequest('/super-admin/branches');
  }
  async createBranch(payload: any) {
    return this.portalRequest('/super-admin/branches', { method: 'POST', body: JSON.stringify(payload) });
  }
  async createCompleteBranch(payload: any) {
    return this.portalRequest('/super-admin/branches/complete', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getGlobalSettings() {
    return this.portalRequest('/super-admin/global-settings');
  }
  async saveGlobalSettings(payload: any) {
    return this.portalRequest('/super-admin/global-settings', { method: 'PUT', body: JSON.stringify(payload) });
  }
  async reopenAcademicYear(payload: { branchId?: string; academicYearName?: string; reason: string }) {
    return this.portalRequest('/super-admin/reopen-year', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getAuditAnalytics(params: { branchId?: string; institutionType?: string; fromDate?: string; toDate?: string; category?: string }) {
    const qs = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== undefined && v !== '') as [string, string][]
    ).toString();
    return this.portalRequest(`/super-admin/audit-analytics${qs ? `?${qs}` : ''}`);
  }
  async updateBranch(id: string, payload: any) {
    return this.portalRequest(`/super-admin/branches/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteBranch(id: string) {
    return this.portalRequest(`/super-admin/branches/${id}`, { method: 'DELETE' });
  }
  async getBranchConfig(branchId: string) {
    return this.portalRequest(`/super-admin/branches/${branchId}/config`);
  }
  async addBranchSyllabus(branchId: string, payload: any) {
    return this.portalRequest(`/super-admin/branches/${branchId}/syllabi`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async addBranchGrade(branchId: string, payload: any) {
    return this.portalRequest(`/super-admin/branches/${branchId}/grades`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async addBranchSubject(branchId: string, payload: any) {
    return this.portalRequest(`/super-admin/branches/${branchId}/subjects`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async addBranchFeeStructure(branchId: string, payload: any) {
    return this.portalRequest(`/super-admin/branches/${branchId}/fee-structures`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async getStaffUsers(branchId?: string) {
    const q = branchId ? `?branchId=${branchId}` : '';
    return this.portalRequest(`/super-admin/users${q}`);
  }
  async provisionStaffUser(payload: any) {
    return this.portalRequest('/super-admin/users', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateStaffPermissions(userId: string, payload: any) {
    return this.portalRequest(`/super-admin/users/${userId}/permissions`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateSyllabus(id: string, payload: any) {
    return this.portalRequest(`/super-admin/syllabi/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteSyllabus(id: string) {
    return this.portalRequest(`/super-admin/syllabi/${id}`, { method: 'DELETE' });
  }
  async updateGrade(id: string, payload: any) {
    return this.portalRequest(`/super-admin/grades/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateSubject(id: string, payload: any) {
    return this.portalRequest(`/super-admin/subjects/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateFeeStructure(id: string, payload: any) {
    return this.portalRequest(`/super-admin/fee-structures/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateStaffUser(id: string, payload: any) {
    return this.portalRequest(`/super-admin/users/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteGrade(id: string) {
    return this.portalRequest(`/super-admin/grades/${id}`, { method: 'DELETE' });
  }
  async deleteSubject(id: string) {
    return this.portalRequest(`/super-admin/subjects/${id}`, { method: 'DELETE' });
  }
  async deleteFeeStructure(id: string) {
    return this.portalRequest(`/super-admin/fee-structures/${id}`, { method: 'DELETE' });
  }
  async deleteStaffUser(id: string) {
    return this.portalRequest(`/super-admin/users/${id}`, { method: 'DELETE' });
  }

  // Branch Admin / Principal
  async getBranchKpis() {
    return this.portalRequest('/branch-admin/kpis');
  }
  async getBranchApplications() {
    return this.portalRequest('/branch-admin/applications');
  }
  async updateBranchApplicationStatus(id: string, status: string) {
    return this.portalRequest(`/branch-admin/applications/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }
  async convertApplicationToStudent(id: string, section = 'A') {
    return this.portalRequest(`/branch-admin/applications/${id}/convert`, { method: 'POST', body: JSON.stringify({ section }) });
  }
  async getBranchAttendance(params?: { date?: string; classOrCourse?: string; section?: string; status?: string }) {
    const q = new URLSearchParams(
      Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== ''))
    ).toString();
    return this.portalRequest(`/branch-admin/attendance${q ? `?${q}` : ''}`);
  }
  async overrideAttendance(id: string, status: string) {
    return this.portalRequest(`/branch-admin/attendance/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
  }
  async overrideBranchAttendance(payload: { studentId: string; date?: string; status: string; reason: string }) {
    return this.portalRequest('/branch-admin/attendance/override', { method: 'POST', body: JSON.stringify(payload) });
  }
  async alertAttendanceShortage(payload: { studentName: string; classOrCourse: string; percentage: number; parentPhone: string }) {
    return this.portalRequest('/branch-admin/attendance/alert-shortage', { method: 'POST', body: JSON.stringify(payload) });
  }
  async saveAcademicSetup(payload: any) {
    return this.portalRequest('/branch-admin/academic-setup', { method: 'PUT', body: JSON.stringify(payload) });
  }
  async getBranchNotices() {
    return this.portalRequest('/branch-admin/notices');
  }
  async publishBranchNotice(payload: { title: string; body: string; targetAudience?: string; targetClass?: string; broadcastToWhatsappGroup?: boolean }) {
    return this.portalRequest('/branch-admin/notices', { method: 'POST', body: JSON.stringify(payload) });
  }
  async deleteBranchNotice(id: string) {
    return this.portalRequest(`/branch-admin/notices/${id}`, { method: 'DELETE' });
  }
  async getBranchReports(params?: { type?: string; classOrCourse?: string; section?: string; fromDate?: string; toDate?: string }) {
    const q = new URLSearchParams(
      Object.fromEntries(Object.entries(params || {}).filter(([, v]) => v !== undefined && v !== ''))
    ).toString();
    return this.portalRequest(`/branch-admin/reports${q ? `?${q}` : ''}`);
  }
  async getBranchLeaves() {
    return this.portalRequest('/branch-admin/leaves');
  }
  async getLeaveSubstituteRecommendations(leaveId: string) {
    return this.portalRequest(`/branch-admin/leaves/${leaveId}/substitute-recommendations`);
  }
  async approveLeaveRequest(leaveId: string, payload: any) {
    return this.portalRequest(`/branch-admin/leaves/${leaveId}/approve`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async getBranchExams() {
    return this.portalRequest('/branch-admin/exams');
  }
  async publishExamResults(examId: string) {
    return this.portalRequest(`/branch-admin/exams/${examId}/publish`, { method: 'POST' });
  }
  async issueExamHallTickets(examId: string) {
    return this.portalRequest(`/branch-admin/exams/${examId}/hall-tickets`, { method: 'POST' });
  }
  async getBranchFees() {
    return this.portalRequest('/branch-admin/fees');
  }
  async applyScholarship(invoiceId: string, scholarshipDiscount: number) {
    return this.portalRequest(`/branch-admin/fees/${invoiceId}/scholarship`, { method: 'POST', body: JSON.stringify({ scholarshipDiscount }) });
  }
  async recordBranchFeePayment(invoiceId: string, amount: number) {
    return this.portalRequest(`/branch-admin/fees/${invoiceId}/pay`, { method: 'POST', body: JSON.stringify({ amount }) });
  }
  async getBranchCms() {
    return this.portalRequest('/branch-admin/cms');
  }
  async createBranchCms(payload: any) {
    return this.portalRequest('/branch-admin/cms', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateBranchCms(id: string, payload: any) {
    return this.portalRequest(`/branch-admin/cms/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async getBranchStudents() {
    return this.portalRequest('/branch-admin/students');
  }
  async createBranchStudent(payload: any) {
    return this.portalRequest('/branch-admin/students', { method: 'POST', body: JSON.stringify(payload) });
  }
  async createBranchExam(payload: any) {
    return this.portalRequest('/branch-admin/exams', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getAvailableTeachers(day: string, periodNo: number) {
    return this.portalRequest(`/branch-admin/timetable/available-teachers?day=${encodeURIComponent(day)}&periodNo=${periodNo}`);
  }
  async getBranchTimetable(classOrCourse?: string, section?: string) {
    const q = new URLSearchParams({ ...(classOrCourse ? { classOrCourse } : {}), ...(section ? { section } : {}) }).toString();
    return this.portalRequest(`/branch-admin/timetable${q ? `?${q}` : ''}`);
  }
  async saveBranchTimetable(payload: any) {
    return this.portalRequest('/branch-admin/timetable', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateAlumni(id: string, payload: any) {
    return this.portalRequest(`/placement/alumni/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteAlumni(id: string) {
    return this.portalRequest(`/placement/alumni/${id}`, { method: 'DELETE' });
  }
  async getPublicAlumni() {
    return this.request('/public/alumni');
  }
  async sendTestWhatsApp(message?: string) {
    return this.portalRequest('/whatsapp/test', { method: 'POST', body: JSON.stringify({ message }) });
  }
  async getWhatsAppLogs() {
    return this.portalRequest('/whatsapp/logs');
  }

  // System Bootstrap & Factory Reset
  async getBootstrapStatus() {
    return this.request('/system/bootstrap-status');
  }
  async resetDatabase(setupToken?: string) {
    if (setupToken) {
      return this.request('/system/reset-database', {
        method: 'POST',
        headers: { 'x-setup-token': setupToken }
      });
    }
    return this.portalRequest('/system/reset-database', { method: 'POST' });
  }
  async getSeedableTables(setupToken?: string) {
    if (setupToken) {
      return this.request('/system/seedable-tables', {
        headers: { 'x-setup-token': setupToken }
      });
    }
    return this.portalRequest('/system/seedable-tables');
  }
  async seedDummyData(selections: Array<{ tableKey: string; count: number }>, setupToken?: string) {
    if (setupToken) {
      return this.request('/system/seed-dummy-data', {
        method: 'POST',
        headers: { 'x-setup-token': setupToken },
        body: JSON.stringify({ selections })
      });
    }
    return this.portalRequest('/system/seed-dummy-data', {
      method: 'POST',
      body: JSON.stringify({ selections })
    });
  }
  async verifySetupKey(username: string, password: string) {
    return this.request('/system/verify-setup-key', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
  }
  async createSuperAdmin(setupToken: string, payload: { fullName: string; email: string; phone: string; password: string }) {
    return this.request('/system/create-super-admin', {
      method: 'POST',
      headers: { 'x-setup-token': setupToken },
      body: JSON.stringify(payload)
    });
  }
  async updateSuperAdmin(setupToken: string, payload: { fullName: string; email: string; phone: string; password?: string }) {
    return this.request('/system/super-admin', {
      method: 'PUT',
      headers: { 'x-setup-token': setupToken },
      body: JSON.stringify(payload)
    });
  }
  async updateBranchApplication(id: string, payload: any) {
    return this.portalRequest(`/branch-admin/applications/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateBranchExam(id: string, payload: any) {
    return this.portalRequest(`/branch-admin/exams/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async adjustBranchFee(invoiceId: string, payload: any) {
    return this.portalRequest(`/branch-admin/fees/${invoiceId}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateTeacherAssignment(id: string, payload: any) {
    return this.portalRequest(`/portal/teacher/assignments/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateStudentLeave(id: string, payload: any) {
    return this.portalRequest(`/portal/student/leaves/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async updateStudentProfile(payload: any) {
    return this.portalRequest('/portal/student/profile', { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteBranchApplication(id: string) {
    return this.portalRequest(`/admin/admissions/${id}`, { method: 'DELETE' });
  }
  async deleteBranchExam(id: string) {
    return this.portalRequest(`/branch-admin/exams/${id}`, { method: 'DELETE' });
  }
  async deleteBranchFee(invoiceId: string) {
    return this.portalRequest(`/branch-admin/fees/${invoiceId}`, { method: 'DELETE' });
  }
  async deleteBranchCms(id: string) {
    return this.portalRequest(`/branch-admin/cms/${id}`, { method: 'DELETE' });
  }
  async deleteTeacherAssignment(id: string) {
    return this.portalRequest(`/portal/teacher/assignments/${id}`, { method: 'DELETE' });
  }
  async deleteStudentLeave(id: string) {
    return this.portalRequest(`/portal/student/leaves/${id}`, { method: 'DELETE' });
  }

  // Student / Parent / Teacher Portals
  async getStudentPortalView(studentId?: string) {
    const q = studentId ? `?studentId=${studentId}` : '';
    return this.portalRequest(`/portal/student-view${q}`);
  }
  async submitAssignment(assignmentId: string, content: string) {
    return this.portalRequest(`/portal/assignments/${assignmentId}/submit`, { method: 'POST', body: JSON.stringify({ content }) });
  }
  async payPortalFee(invoiceId: string, amount: number) {
    return this.portalRequest(`/portal/fees/${invoiceId}/pay`, { method: 'POST', body: JSON.stringify({ amount }) });
  }
  async submitLeaveRequest(payload: any) {
    return this.portalRequest('/portal/leaves', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getTeacherPortalView() {
    return this.portalRequest('/portal/teacher-view');
  }
  async getTeacherAttendanceHistory(params?: { classOrCourse?: string; section?: string; date?: string }) {
    const qs = new URLSearchParams();
    if (params?.classOrCourse) qs.set('classOrCourse', params.classOrCourse);
    if (params?.section) qs.set('section', params.section);
    if (params?.date) qs.set('date', params.date);
    const s = qs.toString();
    return this.portalRequest(`/portal/teacher/attendance${s ? `?${s}` : ''}`);
  }
  async gradeAssignmentSubmission(assignmentId: string, payload: { studentId: string; marks: number; feedback: string }) {
    return this.portalRequest(`/portal/teacher/assignments/${assignmentId}/grade`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }
  async addLabExperiment(labId: string, payload: { title: string; aim: string; maxMarks?: number }) {
    return this.portalRequest(`/labs/${labId}/experiments`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async decideLabBooking(id: string, decision: 'APPROVED' | 'DECLINED') {
    return this.portalRequest(`/labs/bookings/${id}/decision`, { method: 'POST', body: JSON.stringify({ decision }) });
  }
  async getMyLibrary() {
    return this.portalRequest('/library/my-library');
  }
  async reserveLibraryBook(bookId: string) {
    return this.portalRequest('/library/reservations', { method: 'POST', body: JSON.stringify({ bookId }) });
  }
  async getTeacherReports(params?: { classOrCourse?: string; section?: string; fromDate?: string; toDate?: string }) {
    const qs = new URLSearchParams();
    if (params?.classOrCourse) qs.set('classOrCourse', params.classOrCourse);
    if (params?.section) qs.set('section', params.section);
    if (params?.fromDate) qs.set('fromDate', params.fromDate);
    if (params?.toDate) qs.set('toDate', params.toDate);
    const s = qs.toString();
    return this.portalRequest(`/portal/teacher/reports${s ? `?${s}` : ''}`);
  }
  async updateTeacherProfile(payload: { fullName?: string; mobile?: string; department?: string }) {
    return this.portalRequest('/portal/teacher/profile', { method: 'PUT', body: JSON.stringify(payload) });
  }
  async changeTeacherPassword(payload: { currentPassword: string; newPassword: string }) {
    return this.portalRequest('/portal/teacher/change-password', { method: 'PUT', body: JSON.stringify(payload) });
  }
  async syncTeacherAttendance(entries: any[], date?: string) {
    return this.portalRequest('/portal/teacher/attendance/sync', { method: 'POST', body: JSON.stringify({ entries, date }) });
  }
  async saveTeacherTimetable(payload: any) {
    return this.portalRequest('/portal/teacher/timetable', { method: 'POST', body: JSON.stringify(payload) });
  }
  async createTeacherAssignment(payload: any) {
    return this.portalRequest('/portal/teacher/assignments', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getAssignmentSubmissions(assignmentId: string) {
    return this.portalRequest(`/portal/teacher/assignments/${assignmentId}/submissions`);
  }
  async gradeSubmission(submissionId: string, marks: number, feedback: string, extra?: { assignmentId?: string; studentId?: string }) {
    return this.portalRequest(`/portal/teacher/submissions/${submissionId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ marks, feedback, ...(extra || {}) })
    });
  }
  async getTeacherStudyMaterials() {
    return this.portalRequest('/portal/teacher/study-materials');
  }
  async createTeacherStudyMaterial(payload: any) {
    return this.portalRequest('/portal/teacher/study-materials', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateTeacherStudyMaterial(id: string, payload: any) {
    return this.portalRequest(`/portal/teacher/study-materials/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteTeacherStudyMaterial(id: string) {
    return this.portalRequest(`/portal/teacher/study-materials/${id}`, { method: 'DELETE' });
  }
  async getStudentStudyMaterials() {
    return this.portalRequest('/portal/student/study-materials');
  }
  async generateAiQuestionPaper(payload: any) {
    return this.portalRequest('/portal/teacher/ai/question-paper', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getTeacherMarks(params?: { examId?: string; subject?: string; classOrCourse?: string }) {
    const qs = new URLSearchParams();
    if (params?.examId) qs.set('examId', params.examId);
    if (params?.subject) qs.set('subject', params.subject);
    if (params?.classOrCourse) qs.set('classOrCourse', params.classOrCourse);
    const s = qs.toString();
    return this.portalRequest(`/portal/teacher/marks${s ? `?${s}` : ''}`);
  }
  async enterExamMarks(payload: any) {
    return this.portalRequest('/portal/teacher/marks', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getTeacherMessages() {
    return this.portalRequest('/portal/teacher/messages');
  }
  async sendTeacherMessage(payload: any) {
    return this.portalRequest('/portal/teacher/messages', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getTeacherPtms() {
    return this.portalRequest('/portal/teacher/ptm');
  }
  async scheduleTeacherPtm(payload: any) {
    return this.portalRequest('/portal/teacher/ptm', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getLabBookings() {
    return this.portalRequest('/labs/bookings');
  }
  async bookLabSlot(payload: any) {
    return this.portalRequest('/labs/bookings', { method: 'POST', body: JSON.stringify(payload) });
  }
  async reportLabEquipmentDamage(itemId: string, notes: string) {
    return this.portalRequest(`/labs/equipment/${itemId}/report-damage`, { method: 'POST', body: JSON.stringify({ notes }) });
  }

  // Library Management & Automated Fine Sync
  async getLibraryBooks(search?: string, category?: string) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category && category !== 'ALL') params.set('category', category);
    const qs = params.toString();
    return this.portalRequest(`/library/books${qs ? `?${qs}` : ''}`);
  }
  async createLibraryBook(payload: any) {
    return this.portalRequest('/library/books', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateLibraryBook(id: string, payload: any) {
    return this.portalRequest(`/library/books/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async deleteLibraryBook(id: string) {
    return this.portalRequest(`/library/books/${id}`, { method: 'DELETE' });
  }
  async getLibraryIssues() {
    return this.portalRequest('/library/issues');
  }
  async issueLibraryBook(payload: any) {
    return this.portalRequest('/library/issue', { method: 'POST', body: JSON.stringify(payload) });
  }
  async returnLibraryBook(issueId: string) {
    return this.portalRequest(`/library/return/${issueId}`, { method: 'POST', body: JSON.stringify({}) });
  }
  async syncOverdueLibraryFines() {
    return this.portalRequest('/library/sync-overdue', { method: 'POST', body: JSON.stringify({}) });
  }
  async getLibraryReservations() {
    return this.portalRequest('/library/reservations');
  }
  async reserveLibraryBook(bookId: string) {
    return this.portalRequest('/library/reservations', { method: 'POST', body: JSON.stringify({ bookId }) });
  }
  async getMyLibrary(studentId?: string) {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
    return this.portalRequest(`/library/my-library${qs}`);
  }

  // Transport Management & Live Smartphone Bus ETA
  async getTransportVehicles() {
    return this.portalRequest('/transport/vehicles');
  }
  async createTransportVehicle(payload: any) {
    return this.portalRequest('/transport/vehicles', { method: 'POST', body: JSON.stringify(payload) });
  }
  async deleteTransportVehicle(id: string) {
    return this.portalRequest(`/transport/vehicles/${id}`, { method: 'DELETE' });
  }
  async getTransportComplianceAlerts() {
    return this.portalRequest('/transport/compliance-alerts');
  }
  async getTransportRoutes() {
    return this.portalRequest('/transport/routes');
  }
  async createTransportRoute(payload: any) {
    return this.portalRequest('/transport/routes', { method: 'POST', body: JSON.stringify(payload) });
  }
  async deleteTransportRoute(id: string) {
    return this.portalRequest(`/transport/routes/${id}`, { method: 'DELETE' });
  }
  async addRouteStop(routeId: string, payload: any) {
    return this.portalRequest(`/transport/routes/${routeId}/stops`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async deleteRouteStop(stopId: string) {
    return this.portalRequest(`/transport/stops/${stopId}`, { method: 'DELETE' });
  }
  async getTransportAllocations() {
    return this.portalRequest('/transport/allocations');
  }
  async createTransportAllocation(payload: any) {
    return this.portalRequest('/transport/allocations', { method: 'POST', body: JSON.stringify(payload) });
  }
  async deleteTransportAllocation(id: string) {
    return this.portalRequest(`/transport/allocations/${id}`, { method: 'DELETE' });
  }
  async getTransportTrips() {
    return this.portalRequest('/transport/trips');
  }
  async startBusTrip(payload: { routeId: string; lat?: number; lng?: number }) {
    return this.portalRequest('/transport/trips/start', { method: 'POST', body: JSON.stringify(payload) });
  }
  async sendBusTelemetry(tripId: string, payload: { lat: number; lng: number; speed?: number }) {
    return this.portalRequest(`/transport/trips/${tripId}/telemetry`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async arriveBusStop(tripId: string, stopOrder?: number) {
    return this.portalRequest(`/transport/trips/${tripId}/arrive-stop`, { method: 'POST', body: JSON.stringify({ stopOrder }) });
  }
  async broadcastBusDelay(tripId: string, payload: { delayMinutes: number; delayMessage: string }) {
    return this.portalRequest(`/transport/trips/${tripId}/delay`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async endBusTrip(tripId: string) {
    return this.portalRequest(`/transport/trips/${tripId}/end`, { method: 'POST', body: JSON.stringify({}) });
  }
  async getMyBus(studentId?: string) {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
    return this.portalRequest(`/transport/my-bus${qs}`);
  }

  // Hostel, QR Out-Passes, Gate Kiosk & No-Dues Clearance
  async getHostelOccupancy() {
    return this.portalRequest('/hostel/occupancy');
  }
  async createHostelBlock(payload: { blockName: string; genderType: string }) {
    return this.portalRequest('/hostel/blocks', { method: 'POST', body: JSON.stringify(payload) });
  }
  async createHostelRoom(payload: { blockId: string; roomNumber: string; floor: number; capacity: number }) {
    return this.portalRequest('/hostel/rooms', { method: 'POST', body: JSON.stringify(payload) });
  }
  async allocateHostelBed(payload: { roomId: string; bedNumber: number; emailOrAdmission: string }) {
    return this.portalRequest('/hostel/allocate-bed', { method: 'POST', body: JSON.stringify(payload) });
  }
  async vacateHostelBed(allocationId: string, maintenanceDue?: number) {
    return this.portalRequest(`/hostel/vacate-bed/${allocationId}`, {
      method: 'POST',
      body: JSON.stringify({ maintenanceDue: maintenanceDue || 0 })
    });
  }
  async getMessMenu() {
    return this.portalRequest('/hostel/mess-menu');
  }
  async upsertMessMenu(payload: { dayOfWeek: string; breakfast: string; lunch: string; snacks: string; dinner: string }) {
    return this.portalRequest('/hostel/mess-menu', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getHostelTickets() {
    return this.portalRequest('/hostel/tickets');
  }
  async createHostelTicket(payload: { roomId: string; title: string; description: string }) {
    return this.portalRequest('/hostel/tickets', { method: 'POST', body: JSON.stringify(payload) });
  }
  async updateHostelTicket(id: string, payload: { status: string; repairCost?: number }) {
    return this.portalRequest(`/hostel/tickets/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
  }
  async getHostelGatePasses() {
    return this.portalRequest('/hostel/gate-passes');
  }
  async getMyGatePasses(studentId?: string) {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
    return this.portalRequest(`/hostel/my-gate-passes${qs}`);
  }
  async requestGatePass(payload: { passType: string; reason: string; destination?: string; studentId?: string }) {
    return this.portalRequest('/hostel/gate-passes', { method: 'POST', body: JSON.stringify(payload) });
  }
  async parentApproveGatePass(id: string) {
    return this.portalRequest(`/hostel/gate-passes/${id}/parent-approve`, { method: 'POST', body: JSON.stringify({}) });
  }
  async wardenApproveGatePass(id: string) {
    return this.portalRequest(`/hostel/gate-passes/${id}/warden-approve`, { method: 'POST', body: JSON.stringify({}) });
  }
  async rejectGatePass(id: string) {
    return this.portalRequest(`/hostel/gate-passes/${id}/reject`, { method: 'POST', body: JSON.stringify({}) });
  }
  async getNoDues(studentId: string) {
    return this.portalRequest(`/no-dues/${studentId}`);
  }
  async toggleLabClearance(studentId: string, cleared: boolean) {
    return this.portalRequest(`/no-dues/${studentId}/labs`, { method: 'POST', body: JSON.stringify({ cleared }) });
  }
  async generateTransferCertificate(studentId: string) {
    return this.portalRequest(`/no-dues/${studentId}/generate-tc`, { method: 'POST', body: JSON.stringify({}) });
  }

  // Smart Gate Kiosk (Public / Tablet Interface)
  async getKioskBranches() {
    return this.request('/kiosk/branches');
  }
  async getKioskVisitors(branchId?: string) {
    const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
    return this.request(`/kiosk/visitors${qs}`);
  }
  async requestVisitorOtp(payload: { branchId?: string; visitorName: string; visitorPhone: string; purpose: string; hostStudentAdmissionNo?: string }) {
    return this.request('/kiosk/visitors/request-otp', { method: 'POST', body: JSON.stringify(payload) });
  }
  async verifyVisitorOtp(payload: { visitorLogId: string; otpCode: string }) {
    return this.request('/kiosk/visitors/verify-otp', { method: 'POST', body: JSON.stringify(payload) });
  }
  async checkoutVisitor(id: string) {
    return this.request(`/kiosk/visitors/${id}/checkout`, { method: 'POST', body: JSON.stringify({}) });
  }
  async scanGatePassQr(qrPayload: string) {
    return this.request('/kiosk/scan-qr', { method: 'POST', body: JSON.stringify({ qrPayload }) });
  }

  // PTM Slot Booker, DLT Campaigns & WhatsApp Parent Bot Simulator
  async getPtmEvents() {
    return this.portalRequest('/comms/ptm/events');
  }
  async createPtmEvent(payload: { title: string; eventDate: string; startTime: string; endTime: string; slotMinutes?: number; meetingMode?: string }) {
    return this.portalRequest('/comms/ptm/events', { method: 'POST', body: JSON.stringify(payload) });
  }
  async bookPtmSlot(slotId: string, payload: { studentId?: string; notes?: string }) {
    return this.portalRequest(`/comms/ptm/slots/${slotId}/book`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async cancelPtmSlot(slotId: string) {
    return this.portalRequest(`/comms/ptm/slots/${slotId}/cancel`, { method: 'POST', body: JSON.stringify({}) });
  }
  async getDltTemplates() {
    return this.portalRequest('/comms/dlt-templates');
  }
  async createDltTemplate(payload: { templateId: string; senderId: string; channel: string; eventTrigger: string; bodyWithPlaceholders: string }) {
    return this.portalRequest('/comms/dlt-templates', { method: 'POST', body: JSON.stringify(payload) });
  }
  async sendDltCampaign(payload: { templateId: string; targetAudience: string; variables: Record<string, string> }) {
    return this.portalRequest('/comms/campaigns/send', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getCampaignLogs() {
    return this.portalRequest('/comms/logs');
  }
  async sendWhatsAppBotMessage(phone: string, message: string, sessionKey?: string) {
    return this.request('/webhooks/whatsapp', { method: 'POST', body: JSON.stringify({ phone, message, sessionKey }) });
  }

  // Sprint 7: Labs, Activities, Rollover, Extended Academics, Accounts/Docs & Placement
  async getLabs() {
    return this.portalRequest('/labs');
  }
  async createLab(payload: { name: string; labType: string; roomNo: string; capacity?: number }) {
    return this.portalRequest('/labs', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getLabJournals() {
    return this.portalRequest('/labs/journals');
  }
  async submitLabJournal(payload: { experimentId: string; submissionNotes: string }) {
    return this.portalRequest('/labs/journals', { method: 'POST', body: JSON.stringify(payload) });
  }
  async gradeLabJournal(id: string, payload: { observationMarks: number; recordMarks: number; vivaMarks: number }) {
    return this.portalRequest(`/labs/journals/${id}/grade`, { method: 'POST', body: JSON.stringify(payload) });
  }
  async getActivities() {
    return this.portalRequest('/activities');
  }
  async createActivity(payload: any) {
    return this.portalRequest('/activities', { method: 'POST', body: JSON.stringify(payload) });
  }
  async enrollActivity(activityId: string, studentId?: string) {
    return this.portalRequest(`/activities/${activityId}/enroll`, { method: 'POST', body: JSON.stringify({ studentId }) });
  }
  async consentActivityEnrollment(enrollmentId: string, otpCode?: string) {
    return this.portalRequest(`/activities/enrollments/${enrollmentId}/consent`, { method: 'POST', body: JSON.stringify({ otpCode }) });
  }
  async getRolloverYears() {
    return this.portalRequest('/rollover/years');
  }
  async previewRollover(fromYearId: string) {
    return this.portalRequest('/rollover/preview', { method: 'POST', body: JSON.stringify({ fromYearId }) });
  }
  async executeRollover(payload: { fromYearId: string; toYearName: string; exceptions?: Record<string, string> }) {
    return this.portalRequest('/rollover/execute', { method: 'POST', body: JSON.stringify(payload) });
  }
  async getSyllabus() {
    return this.portalRequest('/academics-ext/syllabus');
  }
  async toggleSyllabusChapter(id: string) {
    return this.portalRequest(`/academics-ext/syllabus/${id}/toggle`, { method: 'POST', body: JSON.stringify({}) });
  }
  async getCollegeRecords(studentId?: string) {
    const qs = studentId ? `?studentId=${encodeURIComponent(studentId)}` : '';
    return this.portalRequest(`/academics-ext/college-records${qs}`);
  }
  async getCheques() {
    return this.portalRequest('/finance-docs/cheques');
  }
  async getReconciliations() {
    return this.portalRequest('/finance-docs/reconciliations');
  }
  async getDocumentRequests() {
    return this.portalRequest('/finance-docs/documents');
  }
  async requestDocument(payload: { docType: string; reason: string; studentId?: string }) {
    return this.portalRequest('/finance-docs/documents', { method: 'POST', body: JSON.stringify(payload) });
  }
  async decideDocumentRequest(id: string, status: string) {
    return this.portalRequest(`/finance-docs/documents/${id}/decision`, { method: 'POST', body: JSON.stringify({ status }) });
  }
  async getAlumni() {
    return this.portalRequest('/placement/alumni');
  }
  async verifyAlumni(id: string) {
    return this.portalRequest(`/placement/alumni/${id}/verify`, { method: 'POST', body: JSON.stringify({}) });
  }
  async getPlacementDrives() {
    return this.portalRequest('/placement/drives');
  }
  async createPlacementDrive(payload: any) {
    return this.portalRequest('/placement/drives', { method: 'POST', body: JSON.stringify(payload) });
  }
  async applyPlacementDrive(driveId: string, studentId?: string) {
    return this.portalRequest(`/placement/drives/${driveId}/apply`, { method: 'POST', body: JSON.stringify({ studentId }) });
  }
}

export const api = new ApiService();
export default api;
