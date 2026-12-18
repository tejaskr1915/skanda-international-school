import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';

export interface AdmissionsState {
  currentStep: number;
  application: any | null;
  selectedBranchId: string | null;
  academicYear: string;
  curriculumSelections: {
    coreSubjects: string[];
    secondLanguage: string;
    additionalSubject: string;
    customSubject: string;
  };
  lateralEntryDetails: Record<string, any> | null;
  loading: boolean;
  saving: boolean;
  error: string | null;
}

const initialState: AdmissionsState = {
  currentStep: 1,
  application: null,
  selectedBranchId: null,
  academicYear: '2026-2027',
  curriculumSelections: {
    coreSubjects: [],
    secondLanguage: '',
    additionalSubject: '',
    customSubject: ''
  },
  lateralEntryDetails: null,
  loading: false,
  saving: false,
  error: null
};

export const saveAdmissionDraft = createAsyncThunk(
  'admissions/saveDraft',
  async (payload: any, { rejectWithValue }) => {
    try {
      const res = await api.saveApplicationDraft(payload);
      return res?.application || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to save admission draft.');
    }
  }
);

export const submitAdmissionApplication = createAsyncThunk(
  'admissions/submit',
  async (payload: any, { rejectWithValue }) => {
    try {
      const res = await api.submitApplication(payload);
      return res?.application || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to submit application.');
    }
  }
);

const admissionsSlice = createSlice({
  name: 'admissions',
  initialState,
  reducers: {
    setAdmissionStep(state, action: PayloadAction<number>) {
      state.currentStep = action.payload;
    },
    setAdmissionBranchContext(
      state,
      action: PayloadAction<{ branchId?: string | null; academicYear?: string }>
    ) {
      if (action.payload.branchId !== undefined) state.selectedBranchId = action.payload.branchId;
      if (action.payload.academicYear) state.academicYear = action.payload.academicYear;
    },
    setCurriculumSelections(
      state,
      action: PayloadAction<Partial<AdmissionsState['curriculumSelections']>>
    ) {
      state.curriculumSelections = { ...state.curriculumSelections, ...action.payload };
    },
    setLateralEntryDetails(state, action: PayloadAction<Record<string, any> | null>) {
      state.lateralEntryDetails = action.payload;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(saveAdmissionDraft.pending, (state) => {
        state.saving = true;
      })
      .addCase(saveAdmissionDraft.fulfilled, (state, action) => {
        state.saving = false;
        if (action.payload) {
          state.application = action.payload;
          if (typeof action.payload.currentStep === 'number') {
            state.currentStep = action.payload.currentStep;
          }
        }
      })
      .addCase(saveAdmissionDraft.rejected, (state, action) => {
        state.saving = false;
        state.error = (action.payload as string) || 'Failed to save draft.';
      })
      .addCase(submitAdmissionApplication.fulfilled, (state, action) => {
        if (action.payload) state.application = action.payload;
      });
  }
});

export const {
  setAdmissionStep,
  setAdmissionBranchContext,
  setCurriculumSelections,
  setLateralEntryDetails
} = admissionsSlice.actions;

export default admissionsSlice.reducer;
