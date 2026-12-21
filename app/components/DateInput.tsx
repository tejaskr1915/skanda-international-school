import React, { useRef } from 'react';
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View, ViewStyle } from 'react-native';

interface DateInputProps {
  label?: string;
  required?: boolean;
  value: string;
  onChangeText?: (val: string) => void;
  onChange?: (val: string) => void;
  placeholder?: string;
  minDate?: string;
  maxDate?: string;
  error?: string | null;
  containerStyle?: ViewStyle;
  editable?: boolean;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const DateInput: React.FC<DateInputProps> = ({
  label,
  required = false,
  value,
  onChangeText,
  onChange,
  placeholder = 'YYYY-MM-DD',
  minDate,
  maxDate,
  error,
  containerStyle,
  editable = true,
}) => {
  const nativeDateRef = useRef<any>(null);

  const emitChange = (val: string) => {
    onChangeText?.(val);
    onChange?.(val);
  };

  const handleOpenPicker = () => {
    if (!editable || Platform.OS !== 'web') return;
    const el = nativeDateRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
      } else {
        el.focus();
        el.click();
      }
    } catch {
      try {
        el.focus();
        el.click();
      } catch {}
    }
  };

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <Text style={styles.label}>
          {label} {required ? <Text style={styles.req}>*</Text> : null}
        </Text>
      ) : null}
      <View style={[styles.inputBox, error ? styles.inputBoxErr : null, !editable ? styles.inputBoxDisabled : null]}>
        <TextInput
          style={[styles.input, webNoOutline]}
          value={value}
          onChangeText={emitChange}
          placeholder={placeholder}
          placeholderTextColor="#94A3B8"
          editable={editable}
          maxLength={10}
        />
        <View style={styles.iconWrap}>
          <TouchableOpacity
            onPress={handleOpenPicker}
            disabled={!editable}
            style={[styles.iconBtn, webNoOutline]}
            accessibilityLabel={`Open calendar for ${label || 'date'}`}
          >
            {Platform.OS === 'web' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={editable ? '#1D4ED8' : '#94A3B8'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            ) : (
              <Text style={{ fontSize: 15, color: editable ? '#1D4ED8' : '#94A3B8' }}>📅</Text>
            )}
          </TouchableOpacity>
          {Platform.OS === 'web' && editable ? (
            <input
              ref={nativeDateRef}
              type="date"
              value={/^\d{4}-\d{2}-\d{2}$/.test(value || '') ? value : ''}
              min={minDate}
              max={maxDate}
              onClick={handleOpenPicker}
              onChange={(e) => {
                if (e.target.value) emitChange(e.target.value);
              }}
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                opacity: 0,
                cursor: 'pointer',
              }}
              tabIndex={-1}
              aria-label={`Select ${label || 'date'}`}
            />
          ) : null}
        </View>
      </View>
      {error ? <Text style={styles.errText}>⚠️ {error}</Text> : null}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    marginBottom: 4,
    width: '100%',
    minWidth: 0,
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {})
  },
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  req: { color: '#DC2626', fontWeight: '800' },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minWidth: 0,
    overflow: 'hidden',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 42,
    position: 'relative',
    ...(Platform.OS === 'web' ? ({ boxSizing: 'border-box' } as any) : {})
  },
  inputBoxErr: { borderColor: '#DC2626', backgroundColor: '#FEF2F2' },
  inputBoxDisabled: { opacity: 0.65, backgroundColor: '#F1F5F9' },
  input: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    color: '#0F172A',
    paddingVertical: 10,
    paddingRight: 6,
  },
  iconWrap: { position: 'relative', width: 28, height: 28, flexShrink: 0, justifyContent: 'center', alignItems: 'center' },
  iconBtn: { padding: 4, borderRadius: 6 },
  errText: { fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 4 },
});

export default DateInput;
