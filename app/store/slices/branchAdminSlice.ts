import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';

function computeAttendanceSummary(records: any[]) {
  const list = Array.isArray(records) ? records : [];
  let present = 0;
  let absent = 0;
  let late = 0;
  let unmarked = 0;
  for (const r of list) {
    const st = String(r?.status || 'UNMARKED').toUpperCase();
    if (st === 'PRESENT') present += 1;
    else if (st === 'ABSENT') absent += 1;
    else if (st === 'LATE') late += 1;
    else unmarked += 1;
  }
  return { present, absent, late, unmarked };
}

export interface BranchAdminState {
  kpis: any | null;
  admissions: { list: any[]; selected: any | null; filters: Record<string, any>; loading: boolean };
  students: { list: any[]; selected: any | null; filters: Record<string, any>; loading: boolean };
  teachers: { list: any[]; selected: any | null; subjects: any[]; loading: boolean };
  attendance: {
    records: any[];
    summary: { present: number; absent: number; late: number; unmarked: number };
    overrideModal: {
      visible: boolean;
      student: any | null;
      status: 'PRESENT' | 'ABSENT' | 'LATE';
      reason: string;
      submitting: boolean;
      error: string | null;
    };
    selectedDate: string;
    selectedClass: string;
    selectedSection: string;
    loading: boolean;
  };
  timetable: {
    slots: any[];
    workingDays: 'MON_FRI' | 'MON_SAT';
    availableTeachers: any[];
    assignModal: {
      visible: boolean;
      day: string;
      period: string;
      slot: any | null;
      submitting: boolean;
      error: string | null;
    };
    loading: boolean;
  };
  exams: any[];
  fees: any[];
  notices: any[];
  leaves: any[];
  library: any[];
  transport: { routes: any[]; stops: any[]; assignments: any[]; loading: boolean };
  hostel: any[];
  gateVisitors: { visitors: any[]; pickups: any[]; loading: boolean };
  ptm: any[];
  academicSetup: any | null;
  error: string | null;
}

const initialState: BranchAdminState = {
  kpis: null,
  admissions: { list: [], selected: null, filters: {}, loading: false },
  students: { list: [], selected: null, filters: {}, loading: false },
  teachers: { list: [], selected: null, subjects: [], loading: false },
  attendance: {
    records: [],
    summary: { present: 0, absent: 0, late: 0, unmarked: 0 },
    overrideModal: {
      visible: false,
      student: null,
      status: 'PRESENT',
      reason: '',
      submitting: false,
      error: null
    },
    selectedDate: new Date().toISOString().slice(0, 10),
    selectedClass: 'ALL',
    selectedSection: 'ALL',
    loading: false
  },
  timetable: {
    slots: [],
    workingDays: 'MON_SAT',
    availableTeachers: [],
    assignModal: { visible: false, day: 'Monday', period: 'Period 1', slot: null, submitting: false, error: null },
    loading: false
  },
  exams: [],
  fees: [],
  notices: [],
  leaves: [],
  library: [],
  transport: { routes: [], stops: [], assignments: [], loading: false },
  hostel: [],
  gateVisitors: { visitors: [], pickups: [], loading: false },
  ptm: [],
  academicSetup: null,
  error: null
};

export const fetchBranchKpis = createAsyncThunk('branchAdmin/fetchKpis', async () => {
  return api.getAdminKpis();
});

export const fetchAdminAdmissions = createAsyncThunk(
  'branchAdmin/fetchAdmissions',
  async (params?: Record<string, any>) => {
    const res = await api.getAdminApplications(params);
    return res?.applications || res || [];
  }
);

export const updateAdminApplication = createAsyncThunk(
  'branchAdmin/updateApplication',
  async ({ id, payload }: { id: string; payload: any }) => {
    const res = await api.updateAdminApplication(id, payload);
    return res?.application || res;
  }
);

export const fetchAdminStudents = createAsyncThunk(
  'branchAdmin/fetchStudents',
  async (params?: Record<string, any>) => {
    const res = await api.getBranchStudents(params);
    return res?.students || res || [];
  }
);

export const createAdminStudent = createAsyncThunk(
  'branchAdmin/createStudent',
  async (payload: any) => {
    const res = await api.createAdminStudent(payload);
    return res?.student || res;
  }
);

export const updateAdminStudent = createAsyncThunk(
  'branchAdmin/updateStudent',
  async ({ id, payload }: { id: string; payload: any }) => {
    const res = await api.updateAdminStudent(id, payload);
    return res?.student || res;
  }
);

export const fetchAdminTeachers = createAsyncThunk('branchAdmin/fetchTeachers', async () => {
  const res = await api.getAdminTeachers();
  return res?.teachers || res || [];
});

export const fetchAdminAttendance = createAsyncThunk(
  'branchAdmin/fetchAttendance',
  async (params: { date?: string; classOrCourse?: string; section?: string } | undefined) => {
    const res = await api.getAdminAttendance(params || {});
    return res?.records || res?.attendance || res || [];
  }
);

export const overrideStudentAttendance = createAsyncThunk(
  'branchAdmin/overrideAttendance',
  async (payload: { studentId: string; date: string; status: 'PRESENT' | 'ABSENT' | 'LATE'; reason?: string }) => {
    const res = await api.overrideAdminAttendance(payload);
    return {
      studentId: payload.studentId,
      status: payload.status,
      reason: payload.reason || 'Marked by Branch Admin',
      record: res?.record || res?.attendance || res
    };
  }
);

export const fetchAdminTimetable = createAsyncThunk(
  'branchAdmin/fetchTimetable',
  async (params?: Record<string, any>) => {
    const res = await api.getAdminTimetable(params || {});
    return {
      slots: res?.slots || res?.timetable || (Array.isArray(res) ? res : []),
      workingDays: res?.workingDays === 'MON_FRI' ? ('MON_FRI' as const) : ('MON_SAT' as const)
    };
  }
);

export const fetchAvailableTimetableTeachers = createAsyncThunk(
  'branchAdmin/fetchAvailableTeachers',
  async (params?: Record<string, any>) => {
    const res = await api.getAvailableTimetableTeachers(params || {});
    return res?.teachers || res || [];
  }
);

export const assignTimetableSlot = createAsyncThunk(
  'branchAdmin/assignTimetableSlot',
  async (payload: any) => {
    const res = await api.saveAdminTimetableSlot(payload);
    return res?.slot || res;
  }
);

export const fetchAdminGateData = createAsyncThunk('branchAdmin/fetchGateData', async () => {
  const [vRes, pRes] = await Promise.all([api.getGateVisitors(), api.getGatePickups()]);
  const visitors = Array.isArray(vRes) ? vRes : Array.isArray(vRes?.visitors) ? vRes.visitors : [];
  const pickups = Array.isArray(pRes) ? pRes : Array.isArray(pRes?.pickups) ? pRes.pickups : [];
  return { visitors, pickups };
});

const branchAdminSlice = createSlice({
  name: 'branchAdmin',
  initialState,
  reducers: {
    setAdmissionsList(state, action: PayloadAction<any[]>) {
      state.admissions.list = action.payload;
    },
    setSelectedApplication(state, action: PayloadAction<any | null>) {
      state.admissions.selected = action.payload;
    },
    setStudentsList(state, action: PayloadAction<any[]>) {
      state.students.list = action.payload;
    },
    setTeachersList(state, action: PayloadAction<any[]>) {
      state.teachers.list = action.payload;
    },
    patchTeacherInList(state, action: PayloadAction<any>) {
      const updated = action.payload;
      if (!updated?.id) return;
      state.teachers.list = state.teachers.list.map((t) => (t.id === updated.id ? { ...t, ...updated } : t));
    },
    patchStudentInList(state, action: PayloadAction<any>) {
      const updated = action.payload;
      if (!updated?.id) return;
      state.students.list = state.students.list.map((s) => (s.id === updated.id ? { ...s, ...updated } : s));
    },
    setAttendanceRecords(state, action: PayloadAction<any[]>) {
      state.attendance.records = action.payload;
      state.attendance.summary = computeAttendanceSummary(action.payload);
    },
    setAttendanceFilters(
      state,
      action: PayloadAction<{ date?: string; classOrCourse?: string; section?: string }>
    ) {
      if (action.payload.date !== undefined) state.attendance.selectedDate = action.payload.date;
      if (action.payload.classOrCourse !== undefined) state.attendance.selectedClass = action.payload.classOrCourse;
      if (action.payload.section !== undefined) state.attendance.selectedSection = action.payload.section;
    },
    openAttendanceOverrideModal(
      state,
      action: PayloadAction<{ student: any; status?: 'PRESENT' | 'ABSENT' | 'LATE' }>
    ) {
      state.attendance.overrideModal = {
        visible: true,
        student: action.payload.student,
        status: action.payload.status || 'PRESENT',
        reason: '',
        submitting: false,
        error: null
      };
    },
    setAttendanceOverrideFields(
      state,
      action: PayloadAction<{ status?: 'PRESENT' | 'ABSENT' | 'LATE'; reason?: string }>
    ) {
      if (action.payload.status) state.attendance.overrideModal.status = action.payload.status;
      if (action.payload.reason !== undefined) state.attendance.overrideModal.reason = action.payload.reason;
    },
    closeAttendanceOverrideModal(state) {
      state.attendance.overrideModal.visible = false;
      state.attendance.overrideModal.error = null;
    },
    setTimetableSlots(state, action: PayloadAction<any[]>) {
      state.timetable.slots = action.payload;
    },
    openAssignPeriodModal(
      state,
      action: PayloadAction<{ day: string; period: string; slot?: any }>
    ) {
      state.timetable.assignModal = {
        visible: true,
        day: action.payload.day,
        period: action.payload.period,
        slot: action.payload.slot || null,
        submitting: false,
        error: null
      };
    },
    closeAssignPeriodModal(state) {
      state.timetable.assignModal.visible = false;
      state.timetable.assignModal.error = null;
    },
    setFeesList(state, action: PayloadAction<any[]>) {
      state.fees = action.payload;
    },
    setNoticesList(state, action: PayloadAction<any[]>) {
      state.notices = action.payload;
    },
    setLeavesList(state, action: PayloadAction<any[]>) {
      state.leaves = action.payload;
    },
    setExamsList(state, action: PayloadAction<any[]>) {
      state.exams = action.payload;
    },
    setTransportData(
      state,
      action: PayloadAction<{ routes?: any[]; stops?: any[]; assignments?: any[] }>
    ) {
      if (action.payload.routes) state.transport.routes = action.payload.routes;
      if (action.payload.stops) state.transport.stops = action.payload.stops;
      if (action.payload.assignments) state.transport.assignments = action.payload.assignments;
    },
    setAcademicSetup(state, action: PayloadAction<any>) {
      state.academicSetup = action.payload;
    },
    setPtmEvents(state, action: PayloadAction<any[]>) {
      state.ptm = Array.isArray(action.payload) ? action.payload : [];
    },
    upsertPtmEvent(state, action: PayloadAction<any>) {
      const ev = action.payload;
      if (!ev?.id) return;
      const idx = state.ptm.findIndex((p) => p.id === ev.id);
      if (idx === -1) state.ptm.unshift(ev);
      else state.ptm[idx] = ev;
    },
    patchPtmSlotInEvent(state, action: PayloadAction<{ eventId: string; slot: any }>) {
      const { eventId, slot } = action.payload || {};
      if (!eventId || !slot?.id) return;
      const ev = state.ptm.find((p) => p.id === eventId);
      if (!ev) return;
      const slots = Array.isArray(ev.slots) ? ev.slots : [];
      const sIdx = slots.findIndex((s: any) => s.id === slot.id);
      if (sIdx === -1) slots.push(slot);
      else slots[sIdx] = { ...slots[sIdx], ...slot };
      ev.slots = slots;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchBranchKpis.fulfilled, (state, action) => {
        state.kpis = action.payload;
      })
      .addCase(fetchAdminAdmissions.pending, (state) => {
        state.admissions.loading = true;
      })
      .addCase(fetchAdminAdmissions.fulfilled, (state, action) => {
        state.admissions.loading = false;
        state.admissions.list = action.payload;
      })
      .addCase(updateAdminApplication.fulfilled, (state, action) => {
        const updated = action.payload;
        if (updated?.id) {
          state.admissions.list = state.admissions.list.map((a) =>
            a.id === updated.id ? { ...a, ...updated } : a
          );
        }
      })
      .addCase(fetchAdminStudents.pending, (state) => {
        state.students.loading = true;
      })
      .addCase(fetchAdminStudents.fulfilled, (state, action) => {
        state.students.loading = false;
        state.students.list = action.payload;
      })
      .addCase(createAdminStudent.fulfilled, (state, action) => {
        if (action.payload?.id) {
          state.students.list = [action.payload, ...state.students.list];
        }
      })
      .addCase(updateAdminStudent.fulfilled, (state, action) => {
        const updated = action.payload;
        if (updated?.id) {
          state.students.list = state.students.list.map((s) =>
            s.id === updated.id ? { ...s, ...updated } : s
          );
        }
      })
      .addCase(fetchAdminTeachers.pending, (state) => {
        state.teachers.loading = true;
      })
      .addCase(fetchAdminTeachers.fulfilled, (state, action) => {
        state.teachers.loading = false;
        state.teachers.list = action.payload;
      })
      .addCase(fetchAdminAttendance.pending, (state) => {
        state.attendance.loading = true;
      })
      .addCase(fetchAdminAttendance.fulfilled, (state, action) => {
        state.attendance.loading = false;
        state.attendance.records = action.payload;
        state.attendance.summary = computeAttendanceSummary(action.payload);
      })
      .addCase(overrideStudentAttendance.pending, (state) => {
        state.attendance.overrideModal.submitting = true;
        state.attendance.overrideModal.error = null;
      })
      .addCase(overrideStudentAttendance.fulfilled, (state, action) => {
        state.attendance.overrideModal.submitting = false;
        state.attendance.overrideModal.visible = false;
        state.attendance.records = state.attendance.records.map((r) =>
          r.studentId === action.payload.studentId || r.id === action.payload.studentId
            ? { ...r, status: action.payload.status, reason: action.payload.reason }
            : r
        );
        state.attendance.summary = computeAttendanceSummary(state.attendance.records);
      })
      .addCase(overrideStudentAttendance.rejected, (state, action) => {
        state.attendance.overrideModal.submitting = false;
        state.attendance.overrideModal.error = action.error?.message || 'Failed to override attendance.';
      })
      .addCase(fetchAdminTimetable.fulfilled, (state, action) => {
        state.timetable.slots = action.payload.slots;
        state.timetable.workingDays = action.payload.workingDays;
      })
      .addCase(fetchAvailableTimetableTeachers.fulfilled, (state, action) => {
        state.timetable.availableTeachers = action.payload;
      })
      .addCase(assignTimetableSlot.fulfilled, (state, action) => {
        state.timetable.assignModal.visible = false;
        const slot = action.payload;
        if (slot?.id) {
          const idx = state.timetable.slots.findIndex((s) => s.id === slot.id);
          if (idx === -1) state.timetable.slots.push(slot);
          else state.timetable.slots[idx] = slot;
        }
      })
      .addCase(fetchAdminGateData.fulfilled, (state, action) => {
        state.gateVisitors.visitors = action.payload.visitors;
        state.gateVisitors.pickups = action.payload.pickups;
      });
  }
});

export const {
  setAdmissionsList,
  setSelectedApplication,
  setStudentsList,
  setTeachersList,
  patchTeacherInList,
  patchStudentInList,
  setAttendanceRecords,
  setAttendanceFilters,
  openAttendanceOverrideModal,
  setAttendanceOverrideFields,
  closeAttendanceOverrideModal,
  setTimetableSlots,
  openAssignPeriodModal,
  closeAssignPeriodModal,
  setFeesList,
  setNoticesList,
  setLeavesList,
  setExamsList,
  setTransportData,
  setAcademicSetup,
  setPtmEvents,
  upsertPtmEvent,
  patchPtmSlotInEvent
} = branchAdminSlice.actions;

export default branchAdminSlice.reducer;
