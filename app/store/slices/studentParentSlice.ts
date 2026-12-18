import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';

export interface StudentParentState {
  profile: any | null;
  academicDetails: any | null;
  subjects: any[];
  attendance: any[];
  timetable: any[];
  homework: any[];
  exams: any[];
  fees: any[];
  library: any[];
  transport: any | null;
  hostel: any | null;
  notices: any[];
  activeChildId: string | null;
  loading: boolean;
  error: string | null;
}

const initialState: StudentParentState = {
  profile: null,
  academicDetails: null,
  subjects: [],
  attendance: [],
  timetable: [],
  homework: [],
  exams: [],
  fees: [],
  library: [],
  transport: null,
  hostel: null,
  notices: [],
  activeChildId: null,
  loading: false,
  error: null
};

export const fetchStudentDashboard = createAsyncThunk(
  'studentParent/fetchDashboard',
  async (studentId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getStudentDashboard(studentId);
      return res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load student dashboard.');
    }
  }
);

export const fetchStudentProfile = createAsyncThunk(
  'studentParent/fetchProfile',
  async (studentId: string | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getStudentProfile(studentId);
      return res?.profile || res?.student || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load student profile.');
    }
  }
);

const studentParentSlice = createSlice({
  name: 'studentParent',
  initialState,
  reducers: {
    switchActiveChild(state, action: PayloadAction<string | null>) {
      state.activeChildId = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchStudentDashboard.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchStudentDashboard.fulfilled, (state, action) => {
        state.loading = false;
        const d = action.payload || {};
        if (d.student || d.profile) state.profile = d.student || d.profile;
        if (d.academicDetails) state.academicDetails = d.academicDetails;
        if (Array.isArray(d.subjects)) state.subjects = d.subjects;
        if (Array.isArray(d.attendance)) state.attendance = d.attendance;
        if (Array.isArray(d.timetable)) state.timetable = d.timetable;
        if (Array.isArray(d.homework)) state.homework = d.homework;
        if (Array.isArray(d.exams)) state.exams = d.exams;
        if (Array.isArray(d.fees)) state.fees = d.fees;
        if (Array.isArray(d.library)) state.library = d.library;
        if (d.transport !== undefined) state.transport = d.transport;
        if (d.hostel !== undefined) state.hostel = d.hostel;
        if (Array.isArray(d.notices)) state.notices = d.notices;
      })
      .addCase(fetchStudentDashboard.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || 'Failed to load student dashboard.';
      })
      .addCase(fetchStudentProfile.fulfilled, (state, action) => {
        state.profile = action.payload;
      });
  }
});

export const { switchActiveChild } = studentParentSlice.actions;

export default studentParentSlice.reducer;
