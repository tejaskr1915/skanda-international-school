import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, StyleProp, StyleSheet, Text, TextInput, View, ViewStyle } from 'react-native';
import api from '../services/api';

export interface PincodeVerificationResult {
  valid: boolean;
  matchedState?: string;
  matchedDistrict?: string;
  matchedCity?: string;
  message?: string;
}

interface PincodeInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangeText: (val: string) => void;
  state?: string;
  district?: string;
  city?: string;
  onVerified?: (result: PincodeVerificationResult) => void;
  placeholder?: string;
  error?: string | null;
  containerStyle?: StyleProp<ViewStyle>;
}

export const PincodeInput: React.FC<PincodeInputProps> = ({
  label = 'Pincode',
  required = false,
  value,
  onChangeText,
  state = '',
  district = '',
  city = '',
  onVerified,
  placeholder = 'e.g. 560001',
  error,
  containerStyle
}) => {
  const [checking, setChecking] = useState(false);
  const [result, setResult] = useState<PincodeVerificationResult | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => {
    const clean = String(value || '').replace(/\D/g, '');
    if (clean.length < 6) {
      setResult(null);
      onVerified?.({ valid: clean.length === 0 });
      return;
    }

    const currentReqId = ++reqIdRef.current;
    const timer = setTimeout(async () => {
      setChecking(true);
      try {
        const res = await api.verifyPincode({
          pincode: clean,
          state: state || undefined,
          district: district || undefined,
          city: city || undefined
        });
        if (reqIdRef.current !== currentReqId) return;
        const parsed: PincodeVerificationResult = {
          valid: Boolean(res?.valid),
          matchedState: res?.matchedState || '',
          matchedDistrict: res?.matchedDistrict || '',
          matchedCity: res?.matchedCity || '',
          message: res?.message || ''
        };
        setResult(parsed);
        onVerified?.(parsed);
      } catch {
        if (reqIdRef.current !== currentReqId) return;
        setResult(null);
      } finally {
        if (reqIdRef.current === currentReqId) setChecking(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [value, state, district, city]);

  const showMismatch = Boolean(result && !result.valid && result.message);
  const showVerified = Boolean(result && result.valid && result.message);

  return (
    <View style={containerStyle}>
      <Text style={styles.label}>
        {label} {required ? <Text style={styles.req}>*</Text> : null}
      </Text>
      <View style={[styles.inputWrap, showMismatch && styles.inputWrapError, showVerified && styles.inputWrapOk]}>
        <TextInput
          style={[styles.input, Platform.OS === 'web' ? ({ outlineStyle: 'none', boxSizing: 'border-box' } as any) : null]}
          value={value}
          onChangeText={(v) => onChangeText(v.replace(/\D/g, '').slice(0, 6))}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          keyboardType="numeric"
          maxLength={6}
        />
        {checking ? <ActivityIndicator size="small" color="#1D4ED8" style={{ marginRight: 10 }} /> : null}
      </View>
      {error ? (
        <Text style={styles.errText}>⚠️ {error}</Text>
      ) : showMismatch ? (
        <Text style={styles.errText}>⚠️ {result?.message}</Text>
      ) : showVerified ? (
        <Text style={styles.okText}>✓ {result?.message}</Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  req: { color: '#DC2626', fontWeight: '800' },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    backgroundColor: '#FFFFFF'
  },
  inputWrapError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2'
  },
  inputWrapOk: {
    borderColor: '#16A34A'
  },
  input: {
    flex: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: 'transparent',
    minWidth: 0
  },
  errText: { fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 },
  okText: { fontSize: 11.5, fontWeight: '700', color: '#15803D', marginTop: 4 }
});

export default PincodeInput;
