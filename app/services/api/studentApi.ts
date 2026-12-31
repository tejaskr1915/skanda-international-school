import apiClient from '../apiClient';

export const studentApi = {
  async getStudentPortalView(studentId?: string) {
    return apiClient.get('/portal/student-view', { params: { studentId } });
  },

  async submitAssignment(assignmentId: string, content: string) {
    return apiClient.post(`/portal/assignments/${assignmentId}/submit`, { content });
  },

  async payPortalFee(invoiceId: string, amount: number) {
    return apiClient.post(`/portal/fees/${invoiceId}/pay`, { amount });
  },

  async submitLeaveRequest(payload: any) {
    return apiClient.post('/portal/leaves', payload);
  },

  async updateStudentLeave(id: string, payload: any) {
    return apiClient.put(`/portal/student/leaves/${id}`, payload);
  },

  async deleteStudentLeave(id: string) {
    return apiClient.delete(`/portal/student/leaves/${id}`);
  },

  async updateStudentProfile(payload: any) {
    return apiClient.put('/portal/student/profile', payload);
  },

  async getStudentStudyMaterials() {
    return apiClient.get('/portal/student/study-materials');
  },

  async getMyLibrary(studentId?: string) {
    return apiClient.get('/library/my-library', { params: { studentId } });
  },

  async reserveLibraryBook(bookId: string) {
    return apiClient.post('/library/reservations', { bookId });
  },

  async getMyBus(studentId?: string) {
    return apiClient.get('/transport/my-bus', { params: { studentId } });
  },

  async getMyGatePasses(studentId?: string) {
    return apiClient.get('/hostel/my-gate-passes', { params: { studentId } });
  },

  async requestGatePass(payload: {
    passType: string;
    reason: string;
    destination?: string;
    studentId?: string;
  }) {
    return apiClient.post('/hostel/gate-passes', payload);
  },

  async parentApproveGatePass(id: string) {
    return apiClient.post(`/hostel/gate-passes/${id}/parent-approve`, {});
  },

  async submitLabJournal(payload: { experimentId: string; submissionNotes: string }) {
    return apiClient.post('/labs/journals', payload);
  },

  async getActivities() {
    return apiClient.get('/activities');
  },

  async enrollActivity(activityId: string, studentId?: string) {
    return apiClient.post(`/activities/${activityId}/enroll`, { studentId });
  },

  async consentActivityEnrollment(enrollmentId: string, otpCode?: string) {
    return apiClient.post(`/activities/enrollments/${enrollmentId}/consent`, { otpCode });
  },

  async getCollegeRecords(studentId?: string) {
    return apiClient.get('/academics-ext/college-records', { params: { studentId } });
  },

  async getDocumentRequests() {
    return apiClient.get('/finance-docs/documents');
  },

  async requestDocument(payload: { docType: string; reason: string; studentId?: string }) {
    return apiClient.post('/finance-docs/documents', payload);
  },

  async bookPtmSlot(slotId: string, payload: { studentId?: string; notes?: string; swapFromSlotId?: string }) {
    return apiClient.post(`/comms/ptm/slots/${slotId}/book`, payload);
  },

  async cancelPtmSlot(slotId: string) {
    return apiClient.post(`/comms/ptm/slots/${slotId}/cancel`, {});
  },

  async requestPtmFollowUp(ptmId: string, payload: { studentId?: string; preferredDate?: string; note?: string }) {
    return apiClient.post(`/parent/ptm/${ptmId}/request-followup`, payload);
  },

  async applyPlacementDrive(driveId: string, studentId?: string) {
    return apiClient.post(`/placement/drives/${driveId}/apply`, { studentId });
  },

  // Notifications & Messages
  async getNotifications() {
    return apiClient.get('/notifications');
  },

  async markNotificationRead(id: string) {
    return apiClient.patch(`/notifications/${id}/read`);
  },

  async markAllNotificationsRead() {
    return apiClient.patch('/notifications/read-all');
  },

  async getMessages() {
    return apiClient.get('/messages');
  },

  async sendMessage(payload: {
    recipientId?: string;
    recipientName?: string;
    subject: string;
    body: string;
  }) {
    return apiClient.post('/messages', payload);
  },

  async replyMessage(id: string, body: string) {
    return apiClient.post(`/messages/${id}/reply`, { body });
  }
};

export default studentApi;
