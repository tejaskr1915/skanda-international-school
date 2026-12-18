import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../services/api';

export interface TeacherState {
  teacher: any | null;
  assignedClasses: any[];
  subjects: any[];
  timetable: any[];
  attendanceSheet: any[];
  homework: any[];
  studyMaterials: any[];
  examMarks: any[];
  leaveRequests: any[];
  notices: any[];
  students: any[];
  loading: boolean;
  error: string | null;
}

const initialState: TeacherState = {
  teacher: null,
  assignedClasses: [],
  subjects: [],
  timetable: [],
  attendanceSheet: [],
  homework: [],
  studyMaterials: [],
  examMarks: [],
  leaveRequests: [],
  notices: [],
  students: [],
  loading: false,
  error: null
};

export const fetchTeacherPortalData = createAsyncThunk(
  'teacher/fetchPortalData',
  async (_, { rejectWithValue }) => {
    try {
      const res = await api.getTeacherPortalView();
      return res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load teacher portal.');
    }
  }
);

export const postTeacherHomework = createAsyncThunk(
  'teacher/postHomework',
  async (payload: any, { rejectWithValue }) => {
    try {
      const res = await api.createTeacherHomework(payload);
      return res?.homework || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to post homework.');
    }
  }
);

const teacherSlice = createSlice({
  name: 'teacher',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTeacherPortalData.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchTeacherPortalData.fulfilled, (state, action) => {
        state.loading = false;
        const d = action.payload || {};
        state.teacher = d.teacher || null;
        state.assignedClasses = d.assignedClasses || [];
        state.subjects = d.subjects || [];
        state.timetable = d.timetable || [];
        state.homework = d.homework || [];
        state.studyMaterials = d.studyMaterials || [];
        state.notices = d.notices || [];
        state.students = d.students || [];
      })
      .addCase(fetchTeacherPortalData.rejected, (state, action) => {
        state.loading = false;
        state.error = (action.payload as string) || 'Failed to load teacher portal.';
      })
      .addCase(postTeacherHomework.fulfilled, (state, action) => {
        if (action.payload) {
          state.homework = [action.payload, ...state.homework];
        }
      });
  }
});

export default teacherSlice.reducer;
