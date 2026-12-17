import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';

interface FormFieldProps {
  label: string;
  required?: boolean;
  error?: string | null;
  helperText?: string | null;
  children: React.ReactNode;
  containerStyle?: ViewStyle;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required = false,
  error,
  helperText,
  children,
  containerStyle,
}) => {
  return (
    <View style={[styles.wrap, containerStyle]}>
      <Text style={styles.label}>
        {label} {required ? <Text style={styles.req}>*</Text> : null}
      </Text>
      {children}
      {error ? <Text style={styles.err}>⚠️ {error}</Text> : null}
      {!error && helperText ? <Text style={styles.helper}>{helperText}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { marginBottom: 12 },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  req: { color: '#DC2626', fontWeight: '800' },
  err: { fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 },
  helper: { fontSize: 11.5, color: '#64748B', marginTop: 4 },
});

export default FormField;
