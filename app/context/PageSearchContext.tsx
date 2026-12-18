import React, { useCallback } from 'react';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { clearPageSearchItems as clearItemsAction, setPageSearchItems } from '../store/slices/uiSlice';

export interface PageSearchItem {
  id: string;
  title: string;
  subtitle?: string;
  badge?: string;
  category?: string;
  keywords?: string;
  onSelect: () => void;
}

export const PageSearchProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return <>{children}</>;
};

export const usePageSearch = () => {
  const dispatch = useAppDispatch();
  const pageSearchItems = useAppSelector((s) => s.ui.pageSearch.items);

  const registerPageSearchItems = useCallback(
    (items: PageSearchItem[]) => {
      dispatch(setPageSearchItems(Array.isArray(items) ? items : []));
    },
    [dispatch]
  );

  const clearPageSearchItems = useCallback(() => {
    dispatch(clearItemsAction());
  }, [dispatch]);

  return {
    pageSearchItems,
    registerPageSearchItems,
    clearPageSearchItems
  };
};
