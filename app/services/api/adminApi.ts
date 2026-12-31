import apiClient from '../apiClient';

export const adminApi = {
  // Branch KPIs & Admissions CRM
  async getBranchKpis() {
    return apiClient.get('/branch-admin/kpis');
  },

  async getBranchApplications() {
    return apiClient.get('/branch-admin/applications');
  },

  async updateBranchApplication(id: string, payload: any) {
    return apiClient.put(`/branch-admin/applications/${id}`, payload);
  },

  async updateBranchApplicationStatus(id: string, status: string) {
    return apiClient.patch(`/branch-admin/applications/${id}/status`, { status });
  },

  async convertApplicationToStudent(id: string, section = 'A') {
    return apiClient.post(`/branch-admin/applications/${id}/convert`, { section });
  },

  async deleteBranchApplication(id: string) {
    return apiClient.delete(`/admin/admissions/${id}`);
  },

  // Students & Staff/Teachers
  async getBranchStudents(params?: Record<string, any>) {
    return apiClient.get('/branch-admin/students', { params });
  },

  async createBranchStudent(payload: any) {
    return apiClient.post('/branch-admin/students', payload);
  },

  async createStudent(payload: any) {
    return apiClient.post('/branch-admin/students', payload);
  },

  async enrollStudent(payload: any) {
    return apiClient.post('/branch-admin/students', payload);
  },

  async updateBranchStudent(id: string, payload: any) {
    return apiClient.put(`/branch-admin/students/${id}`, payload);
  },

  async updateStudent(id: string, payload: any) {
    return apiClient.put(`/branch-admin/students/${id}`, payload);
  },

  async getBranchStaffUsers() {
    return apiClient.get('/branch-admin/users');
  },

  async getBranchTeachers() {
    return apiClient.get('/branch-admin/teachers');
  },

  async getBranchAcademicConfig() {
    return apiClient.get('/branch-admin/config');
  },

  async provisionStaff(payload: any, options?: { branchId?: string | null }) {
    return apiClient.post('/branch-admin/users', payload, options);
  },

  async createTeacher(payload: any) {
    return apiClient.post('/branch-admin/teachers', payload);
  },

  async updateTeacher(id: string, payload: any) {
    return apiClient.put(`/branch-admin/teachers/${id}`, payload);
  },

  async updateBranchTeacher(id: string, payload: any) {
    return apiClient.put(`/branch-admin/teachers/${id}`, payload);
  },

  async updateBranchUser(id: string, payload: any) {
    return apiClient.put(`/branch-admin/users/${id}`, payload);
  },

  async archiveTeacher(id: string) {
    return apiClient.patch(`/branch-admin/teachers/${id}/archive`, {});
  },

  async restoreTeacher(id: string) {
    return apiClient.patch(`/branch-admin/teachers/${id}/restore`, {});
  },

  // Attendance
  async getBranchAttendance(params?: {
    date?: string;
    classOrCourse?: string;
    section?: string;
    status?: string;
  }) {
    return apiClient.get('/branch-admin/attendance', { params });
  },

  async overrideAttendance(id: string, status: string) {
    return apiClient.put(`/branch-admin/attendance/${id}`, { status });
  },

  async overrideBranchAttendance(payload: {
    studentId: string;
    date?: string;
    status: string;
    reason: string;
  }) {
    return apiClient.post('/branch-admin/attendance/override', payload);
  },

  async alertAttendanceShortage(payload: {
    studentName: string;
    classOrCourse: string;
    percentage: number;
    parentPhone: string;
  }) {
    return apiClient.post('/branch-admin/attendance/alert-shortage', payload);
  },

  // Academic Setup & Timetable
  async saveAcademicSetup(payload: any) {
    return apiClient.put('/branch-admin/academic-setup', payload);
  },

  async getAvailableTeachers(day: string, periodNo: number) {
    return apiClient.get('/branch-admin/timetable/available-teachers', {
      params: { day, periodNo }
    });
  },

  async getBranchTimetable(classOrCourse?: string, section?: string) {
    return apiClient.get('/branch-admin/timetable', {
      params: { classOrCourse, section }
    });
  },

  async saveBranchTimetable(payload: any) {
    return apiClient.post('/branch-admin/timetable', payload);
  },

  // Notices & CMS
  async getBranchNotices() {
    return apiClient.get('/branch-admin/notices');
  },

  async publishBranchNotice(payload: {
    title: string;
    body: string;
    targetAudience?: string;
    targetClass?: string;
    broadcastToWhatsappGroup?: boolean;
  }) {
    return apiClient.post('/branch-admin/notices', payload);
  },

  async updateBranchNotice(id: string, payload: any) {
    return apiClient.put(`/branch-admin/notices/${id}`, payload);
  },

  async deleteBranchNotice(id: string) {
    return apiClient.delete(`/branch-admin/notices/${id}`);
  },

  async getBranchCms() {
    return apiClient.get('/branch-admin/cms');
  },

  async createBranchCms(payload: any) {
    return apiClient.post('/branch-admin/cms', payload);
  },

  async updateBranchCms(id: string, payload: any) {
    return apiClient.put(`/branch-admin/cms/${id}`, payload);
  },

  async deleteBranchCms(id: string) {
    return apiClient.delete(`/branch-admin/cms/${id}`);
  },

  // Reports & Leaves
  async getBranchReports(params?: {
    type?: string;
    classOrCourse?: string;
    section?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    return apiClient.get('/branch-admin/reports', { params });
  },

  async getBranchLeaves() {
    return apiClient.get('/branch-admin/leaves');
  },

  async getLeaveSubstituteRecommendations(leaveId: string) {
    return apiClient.get(`/branch-admin/leaves/${leaveId}/substitute-recommendations`);
  },

  async approveLeaveRequest(leaveId: string, payload: any) {
    return apiClient.post(`/branch-admin/leaves/${leaveId}/approve`, payload);
  },

  async updateBranchLeave(id: string, payload: any) {
    return apiClient.put(`/branch-admin/leaves/${id}`, payload);
  },

  // Exams
  async getBranchExams() {
    return apiClient.get('/branch-admin/exams');
  },

  async createBranchExam(payload: any) {
    return apiClient.post('/branch-admin/exams', payload);
  },

  async updateBranchExam(id: string, payload: any) {
    return apiClient.put(`/branch-admin/exams/${id}`, payload);
  },

  async deleteBranchExam(id: string) {
    return apiClient.delete(`/branch-admin/exams/${id}`);
  },

  async publishExamResults(examId: string) {
    return apiClient.post(`/branch-admin/exams/${examId}/publish`);
  },

  async issueExamHallTickets(examId: string) {
    return apiClient.post(`/branch-admin/exams/${examId}/hall-tickets`);
  },

  // Fees & Finance Docs
  async getBranchFees() {
    return apiClient.get('/branch-admin/fees');
  },

  async adjustBranchFee(invoiceId: string, payload: any) {
    return apiClient.put(`/branch-admin/fees/${invoiceId}`, payload);
  },

  async deleteBranchFee(invoiceId: string) {
    return apiClient.delete(`/branch-admin/fees/${invoiceId}`);
  },

  async applyScholarship(invoiceId: string, scholarshipDiscount: number) {
    return apiClient.post(`/branch-admin/fees/${invoiceId}/scholarship`, { scholarshipDiscount });
  },

  async recordBranchFeePayment(invoiceId: string, amount: number) {
    return apiClient.post(`/branch-admin/fees/${invoiceId}/pay`, { amount });
  },

  async getCheques() {
    return apiClient.get('/finance-docs/cheques');
  },

  async getReconciliations() {
    return apiClient.get('/finance-docs/reconciliations');
  },

  async decideDocumentRequest(id: string, status: string) {
    return apiClient.post(`/finance-docs/documents/${id}/decision`, { status });
  },

  // Library
  async getLibraryBooks(search?: string, category?: string) {
    return apiClient.get('/library/books', {
      params: { search, category: category && category !== 'ALL' ? category : undefined }
    });
  },

  async createLibraryBook(payload: any) {
    return apiClient.post('/library/books', payload);
  },

  async updateLibraryBook(id: string, payload: any) {
    return apiClient.put(`/library/books/${id}`, payload);
  },

  async deleteLibraryBook(id: string) {
    return apiClient.delete(`/library/books/${id}`);
  },

  async getLibraryIssues() {
    return apiClient.get('/library/issues');
  },

  async issueLibraryBook(payload: any) {
    return apiClient.post('/library/issue', payload);
  },

  async returnLibraryBook(issueId: string) {
    return apiClient.post(`/library/return/${issueId}`, {});
  },

  async syncOverdueLibraryFines() {
    return apiClient.post('/library/sync-overdue', {});
  },

  async getLibraryReservations() {
    return apiClient.get('/library/reservations');
  },

  // Transport & Live Bus Telemetry
  async getTransportVehicles() {
    return apiClient.get('/transport/vehicles');
  },

  async createTransportVehicle(payload: any) {
    return apiClient.post('/transport/vehicles', payload);
  },

  async updateTransportVehicle(id: string, payload: any) {
    return apiClient.put(`/transport/vehicles/${id}`, payload);
  },

  async deleteTransportVehicle(id: string) {
    return apiClient.delete(`/transport/vehicles/${id}`);
  },

  async getTransportComplianceAlerts() {
    return apiClient.get('/transport/compliance-alerts');
  },

  async getTransportRoutes() {
    return apiClient.get('/transport/routes');
  },

  async createTransportRoute(payload: any) {
    return apiClient.post('/transport/routes', payload);
  },

  async updateTransportRoute(id: string, payload: any) {
    return apiClient.put(`/transport/routes/${id}`, payload);
  },

  async deleteTransportRoute(id: string) {
    return apiClient.delete(`/transport/routes/${id}`);
  },

  async addRouteStop(routeId: string, payload: any) {
    return apiClient.post(`/transport/routes/${routeId}/stops`, payload);
  },

  async deleteRouteStop(stopId: string) {
    return apiClient.delete(`/transport/stops/${stopId}`);
  },

  async getTransportAllocations() {
    return apiClient.get('/transport/allocations');
  },

  async createTransportAllocation(payload: any) {
    return apiClient.post('/transport/allocations', payload);
  },

  async deleteTransportAllocation(id: string) {
    return apiClient.delete(`/transport/allocations/${id}`);
  },

  async getTransportTrips() {
    return apiClient.get('/transport/trips');
  },

  async startBusTrip(payload: { routeId: string; lat?: number; lng?: number }) {
    return apiClient.post('/transport/trips/start', payload);
  },

  async sendBusTelemetry(tripId: string, payload: { lat: number; lng: number; speed?: number }) {
    return apiClient.post(`/transport/trips/${tripId}/telemetry`, payload);
  },

  async arriveBusStop(tripId: string, stopOrder?: number) {
    return apiClient.post(`/transport/trips/${tripId}/arrive-stop`, { stopOrder });
  },

  async broadcastBusDelay(tripId: string, payload: { delayMinutes: number; delayMessage: string }) {
    return apiClient.post(`/transport/trips/${tripId}/delay`, payload);
  },

  async endBusTrip(tripId: string) {
    return apiClient.post(`/transport/trips/${tripId}/end`, {});
  },

  // Hostel, Gate Passes & No-Dues
  async getHostelOccupancy() {
    return apiClient.get('/hostel/occupancy');
  },

  async createHostelBlock(payload: { blockName: string; genderType: string }) {
    return apiClient.post('/hostel/blocks', payload);
  },

  async updateHostelBlock(id: string, payload: { blockName: string; genderType: string }) {
    return apiClient.put(`/hostel/blocks/${id}`, payload);
  },

  async createHostelRoom(payload: { blockId: string; roomNumber: string; floor: number; capacity: number }) {
    return apiClient.post('/hostel/rooms', payload);
  },

  async updateHostelRoom(id: string, payload: { blockId: string; roomNumber: string; floor: number; capacity: number }) {
    return apiClient.put(`/hostel/rooms/${id}`, payload);
  },

  async allocateHostelBed(payload: { roomId: string; bedNumber: number; emailOrAdmission: string }) {
    return apiClient.post('/hostel/allocate-bed', payload);
  },

  async vacateHostelBed(allocationId: string, maintenanceDue?: number) {
    return apiClient.post(`/hostel/vacate-bed/${allocationId}`, { maintenanceDue: maintenanceDue || 0 });
  },

  async getMessMenu() {
    return apiClient.get('/hostel/mess-menu');
  },

  async upsertMessMenu(payload: {
    dayOfWeek: string;
    breakfast: string;
    lunch: string;
    snacks: string;
    dinner: string;
  }) {
    return apiClient.post('/hostel/mess-menu', payload);
  },

  async getHostelTickets() {
    return apiClient.get('/hostel/tickets');
  },

  async createHostelTicket(payload: { roomId: string; title: string; description: string }) {
    return apiClient.post('/hostel/tickets', payload);
  },

  async updateHostelTicket(id: string, payload: { status: string; repairCost?: number }) {
    return apiClient.put(`/hostel/tickets/${id}`, payload);
  },

  async getHostelGatePasses() {
    return apiClient.get('/hostel/gate-passes');
  },

  async wardenApproveGatePass(id: string) {
    return apiClient.post(`/hostel/gate-passes/${id}/warden-approve`, {});
  },

  async rejectGatePass(id: string) {
    return apiClient.post(`/hostel/gate-passes/${id}/reject`, {});
  },

  async getNoDues(studentId: string) {
    return apiClient.get(`/no-dues/${studentId}`);
  },

  async toggleLabClearance(studentId: string, cleared: boolean) {
    return apiClient.post(`/no-dues/${studentId}/labs`, { cleared });
  },

  async generateTransferCertificate(studentId: string) {
    return apiClient.post(`/no-dues/${studentId}/generate-tc`, {});
  },

  // PTM, DLT Campaigns & WhatsApp
  async getPtmEvents() {
    return apiClient.get('/comms/ptm/events');
  },

  async createPtmEvent(payload: {
    title: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    slotMinutes?: number;
    meetingMode?: string;
    meetingLink?: string;
    targetClass?: string;
    targetSection?: string;
    targetStudentId?: string | null;
    teacherUserId?: string;
  }) {
    return apiClient.post('/branch-admin/ptm', payload);
  },

  async updatePtmEvent(id: string, payload: any) {
    return apiClient.put(`/branch-admin/ptm/${id}`, payload);
  },

  async managePtmSlot(slotId: string, payload: { status?: string; studentId?: string | null; notes?: string; attendanceStatus?: string }) {
    return apiClient.patch(`/comms/ptm/slots/${slotId}`, payload);
  },

  async markPtmAttendance(ptmId: string, payload: { studentId?: string; studentIds?: string[]; slotId?: string; attendanceStatus: string; teacherFeedback?: string }) {
    return apiClient.patch(`/branch-admin/ptm/${ptmId}/attendance`, payload);
  },

  async notifyMissedPtm(ptmId: string, payload: { studentId?: string; studentIds?: string[]; message?: string; teacherFeedback?: string; suggestedFollowUpDate?: string }) {
    return apiClient.post(`/branch-admin/ptm/${ptmId}/notify-missed`, payload);
  },

  async getDltTemplates() {
    return apiClient.get('/comms/dlt-templates');
  },

  async createDltTemplate(payload: {
    templateId: string;
    senderId: string;
    channel: string;
    eventTrigger: string;
    bodyWithPlaceholders: string;
  }) {
    return apiClient.post('/comms/dlt-templates', payload);
  },

  async updateDltTemplate(id: string, payload: any) {
    return apiClient.put(`/comms/dlt-templates/${id}`, payload);
  },

  async sendDltCampaign(payload: {
    templateId: string;
    targetAudience: string;
    variables: Record<string, string>;
  }) {
    return apiClient.post('/comms/campaigns/send', payload);
  },

  async getCampaignLogs() {
    return apiClient.get('/comms/logs');
  },

  async sendWhatsAppBotMessage(phone: string, message: string, sessionKey?: string) {
    return apiClient.post('/webhooks/whatsapp', { phone, message, sessionKey }, { skipAuth: true });
  },

  async sendTestWhatsApp(message?: string) {
    return apiClient.post('/whatsapp/test', { message });
  },

  async getWhatsAppLogs() {
    return apiClient.get('/whatsapp/logs');
  },

  // Activities, Rollover, Alumni & Placements
  async createActivity(payload: any) {
    return apiClient.post('/activities', payload);
  },

  async getRolloverYears() {
    return apiClient.get('/rollover/years');
  },

  async previewRollover(fromYearId: string) {
    return apiClient.post('/rollover/preview', { fromYearId });
  },

  async executeRollover(payload: {
    fromYearId: string;
    toYearName: string;
    exceptions?: Record<string, string>;
  }) {
    return apiClient.post('/rollover/execute', payload);
  },

  async getAlumni() {
    return apiClient.get('/placement/alumni');
  },

  async createAlumni(payload: any) {
    return apiClient.post('/placement/alumni', payload);
  },

  async verifyAlumni(id: string) {
    return apiClient.post(`/placement/alumni/${id}/verify`, {});
  },

  async updateAlumni(id: string, payload: any) {
    return apiClient.put(`/placement/alumni/${id}`, payload);
  },

  async deleteAlumni(id: string) {
    return apiClient.delete(`/placement/alumni/${id}`);
  },

  async getPlacementDrives() {
    return apiClient.get('/placement/drives');
  },

  async createPlacementDrive(payload: any) {
    return apiClient.post('/placement/drives', payload);
  },

  async updatePlacementDrive(id: string, payload: any) {
    return apiClient.put(`/placement/drives/${id}`, payload);
  },

  async getBranchSettings() {
    return apiClient.get('/branch-admin/settings');
  },

  async updateBranchSettings(payload: any) {
    return apiClient.put('/branch-admin/settings', payload);
  }
};

export default adminApi;
