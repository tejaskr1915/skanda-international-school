import apiClient from '../apiClient';

export const teacherApi = {
  async getTeacherPortalView() {
    return apiClient.get('/portal/teacher-view');
  },

  async getTeacherAttendanceHistory(params?: {
    classOrCourse?: string;
    section?: string;
    date?: string;
  }) {
    return apiClient.get('/portal/teacher/attendance', { params });
  },

  async syncTeacherAttendance(entries: any[], date?: string) {
    return apiClient.post('/portal/teacher/attendance/sync', { entries, date });
  },

  async saveTeacherTimetable(payload: any) {
    return apiClient.post('/portal/teacher/timetable', payload);
  },

  async createTeacherAssignment(payload: any) {
    return apiClient.post('/portal/teacher/assignments', payload);
  },

  async updateTeacherAssignment(id: string, payload: any) {
    return apiClient.put(`/portal/teacher/assignments/${id}`, payload);
  },

  async deleteTeacherAssignment(id: string) {
    return apiClient.delete(`/portal/teacher/assignments/${id}`);
  },

  async getAssignmentSubmissions(assignmentId: string) {
    return apiClient.get(`/portal/teacher/assignments/${assignmentId}/submissions`);
  },

  async gradeAssignmentSubmission(
    assignmentId: string,
    payload: { studentId: string; marks: number; feedback: string }
  ) {
    return apiClient.post(`/portal/teacher/assignments/${assignmentId}/grade`, payload);
  },

  async gradeSubmission(
    submissionId: string,
    marks: number,
    feedback: string,
    extra?: { assignmentId?: string; studentId?: string }
  ) {
    return apiClient.post(`/portal/teacher/submissions/${submissionId}/grade`, {
      marks,
      feedback,
      ...(extra || {})
    });
  },

  async getTeacherStudyMaterials() {
    return apiClient.get('/portal/teacher/study-materials');
  },

  async createTeacherStudyMaterial(payload: any) {
    return apiClient.post('/portal/teacher/study-materials', payload);
  },

  async updateTeacherStudyMaterial(id: string, payload: any) {
    return apiClient.put(`/portal/teacher/study-materials/${id}`, payload);
  },

  async deleteTeacherStudyMaterial(id: string) {
    return apiClient.delete(`/portal/teacher/study-materials/${id}`);
  },

  async generateAiQuestionPaper(payload: any) {
    return apiClient.post('/portal/teacher/ai/question-paper', payload);
  },

  async getTeacherMarks(params?: { examId?: string; subject?: string; classOrCourse?: string }) {
    return apiClient.get('/portal/teacher/marks', { params });
  },

  async enterExamMarks(payload: any) {
    return apiClient.post('/portal/teacher/marks', payload);
  },

  async getTeacherReports(params?: {
    classOrCourse?: string;
    section?: string;
    fromDate?: string;
    toDate?: string;
  }) {
    return apiClient.get('/portal/teacher/reports', { params });
  },

  async updateTeacherProfile(payload: { fullName?: string; mobile?: string; department?: string }) {
    return apiClient.put('/portal/teacher/profile', payload);
  },

  async changeTeacherPassword(payload: { currentPassword: string; newPassword: string }) {
    return apiClient.put('/portal/teacher/change-password', payload);
  },

  async getTeacherMessages() {
    return apiClient.get('/portal/teacher/messages');
  },

  async sendTeacherMessage(payload: any) {
    return apiClient.post('/portal/teacher/messages', payload);
  },

  async getTeacherPtms() {
    return apiClient.get('/portal/teacher/ptm');
  },

  async scheduleTeacherPtm(payload: any) {
    return apiClient.post('/portal/teacher/ptm', payload);
  },

  // Labs & Syllabus
  async getLabs() {
    return apiClient.get('/labs');
  },

  async createLab(payload: { name: string; labType: string; roomNo: string; capacity?: number }) {
    return apiClient.post('/labs', payload);
  },

  async addLabExperiment(labId: string, payload: { title: string; aim: string; maxMarks?: number }) {
    return apiClient.post(`/labs/${labId}/experiments`, payload);
  },

  async getLabBookings() {
    return apiClient.get('/labs/bookings');
  },

  async bookLabSlot(payload: any) {
    return apiClient.post('/labs/bookings', payload);
  },

  async decideLabBooking(id: string, decision: 'APPROVED' | 'DECLINED') {
    return apiClient.post(`/labs/bookings/${id}/decision`, { decision });
  },

  async reportLabEquipmentDamage(itemId: string, notes: string) {
    return apiClient.post(`/labs/equipment/${itemId}/report-damage`, { notes });
  },

  async getLabJournals() {
    return apiClient.get('/labs/journals');
  },

  async gradeLabJournal(
    id: string,
    payload: { observationMarks: number; recordMarks: number; vivaMarks: number }
  ) {
    return apiClient.post(`/labs/journals/${id}/grade`, payload);
  },

  async getSyllabus() {
    return apiClient.get('/academics-ext/syllabus');
  },

  async toggleSyllabusChapter(id: string) {
    return apiClient.post(`/academics-ext/syllabus/${id}/toggle`, {});
  }
};

export default teacherApi;
