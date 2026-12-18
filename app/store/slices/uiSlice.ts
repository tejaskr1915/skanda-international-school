import { createAsyncThunk, createSlice, PayloadAction } from '@reduxjs/toolkit';
import api from '../../services/api';
import type { PageSearchItem } from '../../context/PageSearchContext';

export interface UiState {
  notifications: {
    items: any[];
    unreadCount: number;
    isOpen: boolean;
    loading: boolean;
  };
  pageSearch: {
    items: PageSearchItem[];
    query: string;
    focused: boolean;
  };
  toast: { message: string; type: 'success' | 'error' | 'info' } | null;
}

const initialState: UiState = {
  notifications: {
    items: [],
    unreadCount: 0,
    isOpen: false,
    loading: false
  },
  pageSearch: {
    items: [],
    query: '',
    focused: false
  },
  toast: null
};

export const fetchNotifications = createAsyncThunk('ui/fetchNotifications', async () => {
  const res = await api.getNotifications();
  return res?.notifications || [];
});

export const markNotificationRead = createAsyncThunk('ui/markNotificationRead', async (id: string) => {
  await api.markNotificationRead(id);
  return id;
});

export const markAllNotificationsRead = createAsyncThunk('ui/markAllNotificationsRead', async () => {
  await api.markAllNotificationsRead();
  return true;
});

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    setNotificationsOpen(state, action: PayloadAction<boolean>) {
      state.notifications.isOpen = action.payload;
    },
    setPageSearchItems(state, action: PayloadAction<PageSearchItem[]>) {
      state.pageSearch.items = Array.isArray(action.payload) ? action.payload : [];
    },
    clearPageSearchItems(state) {
      state.pageSearch.items = [];
    },
    setSearchQuery(state, action: PayloadAction<string>) {
      state.pageSearch.query = action.payload;
    },
    setSearchFocused(state, action: PayloadAction<boolean>) {
      state.pageSearch.focused = action.payload;
    },
    showToast(state, action: PayloadAction<{ message: string; type?: 'success' | 'error' | 'info' }>) {
      state.toast = { message: action.payload.message, type: action.payload.type || 'info' };
    },
    clearToast(state) {
      state.toast = null;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotifications.pending, (state) => {
        state.notifications.loading = true;
      })
      .addCase(fetchNotifications.fulfilled, (state, action) => {
        state.notifications.loading = false;
        state.notifications.items = action.payload;
        state.notifications.unreadCount = action.payload.filter((n: any) => !n.isRead).length;
      })
      .addCase(fetchNotifications.rejected, (state) => {
        state.notifications.loading = false;
      })
      .addCase(markNotificationRead.fulfilled, (state, action) => {
        state.notifications.items = state.notifications.items.map((n) =>
          n.id === action.payload ? { ...n, isRead: true } : n
        );
        state.notifications.unreadCount = state.notifications.items.filter((n) => !n.isRead).length;
      })
      .addCase(markAllNotificationsRead.fulfilled, (state) => {
        state.notifications.items = state.notifications.items.map((n) => ({ ...n, isRead: true }));
        state.notifications.unreadCount = 0;
      });
  }
});

export const {
  setNotificationsOpen,
  setPageSearchItems,
  clearPageSearchItems,
  setSearchQuery,
  setSearchFocused,
  showToast,
  clearToast
} = uiSlice.actions;

export default uiSlice.reducer;
