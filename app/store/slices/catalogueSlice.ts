import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import api from '../../services/api';

export interface CatalogueState {
  statesAndUTs: any[];
  citiesByState: Record<string, string[]>;
  programmes: any[];
  boards: any[];
  coursesByBoard: Record<string, any[]>;
  streamsSpecializations: any[];
  curriculum: {
    coreSubjects: any[];
    secondLanguageOptions: string[];
    additionalSubjects: string[];
    syllabusPdfUrl: string | null;
    textbookList: any[];
  };
  branchOfferings: any[];
  loading: boolean;
  error: string | null;
}

const initialState: CatalogueState = {
  statesAndUTs: [],
  citiesByState: {},
  programmes: [],
  boards: [],
  coursesByBoard: {},
  streamsSpecializations: [],
  curriculum: {
    coreSubjects: [],
    secondLanguageOptions: [],
    additionalSubjects: [],
    syllabusPdfUrl: null,
    textbookList: []
  },
  branchOfferings: [],
  loading: false,
  error: null
};

export const fetchStates = createAsyncThunk('catalogue/fetchStates', async (_, { rejectWithValue }) => {
  try {
    const res = await api.getCatalogueStates();
    return res?.states || res?.statesAndUTs || [];
  } catch (err: any) {
    return rejectWithValue(err?.message || 'Failed to load states.');
  }
});

export const fetchProgrammes = createAsyncThunk('catalogue/fetchProgrammes', async (_, { rejectWithValue }) => {
  try {
    const res = await api.getCatalogueProgrammes();
    return res?.programmes || [];
  } catch (err: any) {
    return rejectWithValue(err?.message || 'Failed to load programmes.');
  }
});

export const fetchBoards = createAsyncThunk(
  'catalogue/fetchBoards',
  async (params: { stateUtId?: string; programmeCode?: string } | undefined, { rejectWithValue }) => {
    try {
      const res = await api.getCatalogueBoards(params);
      return res?.boards || [];
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load boards.');
    }
  }
);

export const fetchCourses = createAsyncThunk(
  'catalogue/fetchCourses',
  async (
    params: { boardId?: string; boardCode?: string; programmeCode?: string },
    { rejectWithValue }
  ) => {
    try {
      const res = await api.getCatalogueCourses(params);
      return {
        key: params.boardId || params.boardCode || params.programmeCode || 'ALL',
        courses: res?.courses || [],
        streams: res?.streams || res?.streamsSpecializations || []
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load courses.');
    }
  }
);

export const fetchCurriculum = createAsyncThunk(
  'catalogue/fetchCurriculum',
  async (params: Record<string, any>, { rejectWithValue }) => {
    try {
      const res = await api.getCatalogueCurriculum(params);
      return {
        coreSubjects: res?.coreSubjects || [],
        secondLanguageOptions: res?.secondLanguageOptions || [],
        additionalSubjects: res?.additionalSubjects || [],
        syllabusPdfUrl: res?.syllabusPdfUrl || null,
        textbookList: res?.textbookList || []
      };
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to load curriculum.');
    }
  }
);

export const saveBranchOffering = createAsyncThunk(
  'catalogue/saveBranchOffering',
  async (payload: any, { rejectWithValue }) => {
    try {
      const res = await api.saveBranchOffering(payload);
      return res?.offering || res;
    } catch (err: any) {
      return rejectWithValue(err?.message || 'Failed to save branch offering.');
    }
  }
);

const catalogueSlice = createSlice({
  name: 'catalogue',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchStates.fulfilled, (state, action) => {
        state.statesAndUTs = action.payload;
      })
      .addCase(fetchProgrammes.fulfilled, (state, action) => {
        state.programmes = action.payload;
      })
      .addCase(fetchBoards.fulfilled, (state, action) => {
        state.boards = action.payload;
      })
      .addCase(fetchCourses.fulfilled, (state, action) => {
        state.coursesByBoard[action.payload.key] = action.payload.courses;
        if (action.payload.streams.length > 0) {
          state.streamsSpecializations = action.payload.streams;
        }
      })
      .addCase(fetchCurriculum.fulfilled, (state, action) => {
        state.curriculum = action.payload;
      })
      .addCase(saveBranchOffering.fulfilled, (state, action) => {
        if (action.payload?.id) {
          const idx = state.branchOfferings.findIndex((o) => o.id === action.payload.id);
          if (idx === -1) state.branchOfferings.push(action.payload);
          else state.branchOfferings[idx] = action.payload;
        }
      });
  }
});

export default catalogueSlice.reducer;
