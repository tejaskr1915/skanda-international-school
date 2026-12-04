import { useWindowDimensions } from 'react-native';

export interface ResponsiveLayout {
  width: number;
  height: number;
  isMobile: boolean;
  isTablet: boolean;
  isLaptop: boolean;
  isWideDesktop: boolean;
  isCompactNav: boolean;
  isNarrowForm: boolean;
  paddingHorizontal: number;
  containerMaxWidth: number | '100%';
  containerStyle: {
    width: '100%';
    maxWidth: number | '100%';
    paddingHorizontal: number;
    alignSelf: 'center';
  };
}

export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();

  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;
  const isLaptop = width >= 1024 && width < 1440;
  const isWideDesktop = width >= 1440;
  const isCompactNav = width < 900;
  const isNarrowForm = width < 768;

  const paddingHorizontal = isMobile ? 14 : isTablet ? 20 : isLaptop ? 28 : 36;
  const containerMaxWidth: number | '100%' =
    isMobile || isTablet ? '100%' : isLaptop ? 1360 : 1520;

  return {
    width,
    height,
    isMobile,
    isTablet,
    isLaptop,
    isWideDesktop,
    isCompactNav,
    isNarrowForm,
    paddingHorizontal,
    containerMaxWidth,
    containerStyle: {
      width: '100%',
      maxWidth: containerMaxWidth,
      paddingHorizontal,
      alignSelf: 'center'
    }
  };
}

export default useResponsiveLayout;
