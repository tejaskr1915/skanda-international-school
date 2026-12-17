import React, { useState } from 'react';
import { Platform, Pressable, StyleProp, ViewStyle } from 'react-native';

interface HoverCardProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  disabled?: boolean;
}

export const HoverCard: React.FC<HoverCardProps> = ({ children, style, onPress, disabled }) => {
  const webStaticStyle: any =
    Platform.OS === 'web'
      ? {
          cursor: onPress && !disabled ? 'pointer' : 'default',
        }
      : {};

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      style={[style, webStaticStyle]}
    >
      {children}
    </Pressable>
  );
};

export default HoverCard;
