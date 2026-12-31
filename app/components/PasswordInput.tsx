import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
  StyleProp,
  ViewStyle,
  TextStyle,
  TextInputProps
} from 'react-native';

interface PasswordInputProps extends Omit<TextInputProps, 'secureTextEntry'> {
  label?: string;
  required?: boolean;
  error?: string | null;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
  iconColor?: string;
  defaultVisible?: boolean;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  label,
  required = false,
  error,
  containerStyle,
  inputStyle,
  iconColor = '#64748B',
  defaultVisible = false,
  onFocus,
  onBlur,
  ...rest
}) => {
  const [visible, setVisible] = useState(defaultVisible);
  const [focused, setFocused] = useState(false);

  const stroke = focused ? '#1D4ED8' : iconColor;

  return (
    <View>
      {label ? (
        <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>
          {label} {required ? <Text style={{ color: '#DC2626', fontWeight: '800' }}>*</Text> : null}
        </Text>
      ) : null}
      <View
        style={[
          styles.container,
          focused && styles.containerFocused,
          containerStyle
        ]}
      >
      <TextInput
        {...rest}
        secureTextEntry={!visible}
        style={[
          styles.input,
          Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null,
          inputStyle
        ]}
        placeholderTextColor={rest.placeholderTextColor || '#94A3B8'}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
      />
      <TouchableOpacity
        onPress={() => setVisible((v) => !v)}
        style={styles.toggleBtn}
        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        accessibilityLabel={visible ? 'Hide password' : 'Show password'}
      >
        {Platform.OS === 'web' ? (
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke={stroke}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {visible ? (
              <>
                <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
                <line x1="1" y1="1" x2="23" y2="23" />
              </>
            ) : (
              <>
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </>
            )}
          </svg>
        ) : (
          <Text style={[styles.nativeToggleText, { color: stroke }]}>{visible ? 'Hide' : 'Show'}</Text>
        )}
      </TouchableOpacity>
      </View>
      {error ? <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 }}>⚠️ {error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14
  },
  containerFocused: {
    borderColor: '#1D4ED8'
  },
  input: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 2,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: 'transparent'
  },
  toggleBtn: {
    paddingLeft: 8,
    paddingVertical: 6,
    justifyContent: 'center',
    alignItems: 'center'
  },
  nativeToggleText: {
    fontSize: 12,
    fontWeight: '700'
  }
});

export default PasswordInput;
