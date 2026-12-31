import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export interface FloatingSelectOption {
  label: string;
  value: string;
}

interface FloatingSelectProps {
  label?: string;
  required?: boolean;
  value: string;
  options: Array<FloatingSelectOption | string>;
  onSelect: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const FloatingSelect: React.FC<FloatingSelectProps> = ({
  label,
  required,
  value,
  options,
  onSelect,
  placeholder = 'Select...',
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
  } | null>(null);
  const triggerRef = useRef<any>(null);

  const normalizedOptions: FloatingSelectOption[] = (Array.isArray(options) ? options : [])
    .filter((opt) => opt !== null && opt !== undefined)
    .map((opt) =>
      typeof opt === 'string' ? { label: opt, value: opt } : opt
    );
  const selectedOption = normalizedOptions.find((o) => o.value === value);

  const computeAndOpen = () => {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && triggerRef.current) {
      const el = triggerRef.current as HTMLElement;
      const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
      if (rect) {
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const spaceAbove = rect.top - 12;
        const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
        const maxH = Math.min(240, Math.max(120, openUpward ? spaceAbove : spaceBelow));
        const top = openUpward ? Math.max(8, rect.top - maxH - 4) : rect.bottom + 4;
        setMenuPos({
          top,
          left: Math.max(8, rect.left),
          width: Math.max(160, rect.width),
          maxHeight: maxH,
        });
      }
    }
    setOpen(true);
  };

  useEffect(() => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onScrollOrResize = () => {
      if (!triggerRef.current) return;
      const el = triggerRef.current as HTMLElement;
      if (typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const spaceAbove = rect.top - 12;
        const openUpward = spaceBelow < 220 && spaceAbove > spaceBelow;
        const maxH = Math.min(240, Math.max(120, openUpward ? spaceAbove : spaceBelow));
        const top = openUpward ? Math.max(8, rect.top - maxH - 4) : rect.bottom + 4;
        setMenuPos({
          top,
          left: Math.max(8, rect.left),
          width: Math.max(160, rect.width),
          maxHeight: maxH,
        });
      }
    };
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  const renderWebPortalMenu = () => {
    if (!open || Platform.OS !== 'web' || typeof document === 'undefined' || !menuPos) return null;
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const ReactDOM = require('react-dom');
    return ReactDOM.createPortal(
      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 999998,
        }}
        onClick={() => setOpen(false)}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            top: menuPos.top,
            left: menuPos.left,
            width: menuPos.width,
            maxHeight: menuPos.maxHeight,
            overflowY: 'auto',
            backgroundColor: '#FFFFFF',
            border: '1.5px solid #1D4ED8',
            borderRadius: 10,
            boxShadow: '0 12px 28px rgba(15, 23, 42, 0.18)',
            zIndex: 999999,
            paddingBottom: 12,
          }}
        >
          {normalizedOptions.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onSelect(opt.value);
                  setOpen(false);
                }}
                style={{
                  display: 'block',
                  width: '100%',
                  textAlign: 'left',
                  padding: '9px 12px',
                  border: 'none',
                  borderBottom: '1px solid #F1F5F9',
                  backgroundColor: active ? '#EFF6FF' : '#FFFFFF',
                  color: active ? '#1D4ED8' : '#0F172A',
                  fontWeight: active ? 800 : 600,
                  fontSize: 13,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>,
      document.body
    );
  };

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={styles.label}>
          {label} {required ? <Text style={styles.req}>*</Text> : null}
        </Text>
      ) : null}
      <TouchableOpacity
        ref={triggerRef}
        disabled={disabled}
        activeOpacity={0.8}
        onPress={computeAndOpen}
        style={[
          styles.trigger,
          open && styles.triggerOpen,
          disabled && { opacity: 0.6 },
          webNoOutline,
        ]}
      >
        <Text
          numberOfLines={1}
          style={[
            styles.triggerText,
            !selectedOption && { color: '#94A3B8', fontWeight: '500' },
          ]}
        >
          {selectedOption ? selectedOption.label : placeholder}
        </Text>
        <Text style={[styles.chevron, open && { color: '#1D4ED8' }]}>{open ? '▲' : '▼'}</Text>
      </TouchableOpacity>

      {renderWebPortalMenu()}

      {Platform.OS !== 'web' && open && (
        <Modal transparent animationType="fade" visible={open} onRequestClose={() => setOpen(false)}>
          <Pressable style={styles.nativeBackdrop} onPress={() => setOpen(false)}>
            <View style={styles.nativeSheet}>
              <ScrollView style={{ maxHeight: 300 }}>
                {normalizedOptions.map((opt) => {
                  const active = opt.value === value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.nativeItem, active && styles.nativeItemActive]}
                      onPress={() => {
                        onSelect(opt.value);
                        setOpen(false);
                      }}
                    >
                      <Text style={[styles.nativeItemText, active && { color: '#1D4ED8', fontWeight: '800' }]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          </Pressable>
        </Modal>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 4 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 2 },
  req: { color: '#DC2626', fontWeight: '800' },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    minHeight: 38,
    gap: 8,
  },
  triggerOpen: {
    borderColor: '#1D4ED8',
    borderWidth: 1.5,
  },
  triggerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    flex: 1,
  },
  chevron: {
    fontSize: 10,
    color: '#64748B',
    fontWeight: '800',
  },
  nativeBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  nativeSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    overflow: 'hidden',
  },
  nativeItem: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  nativeItemActive: {
    backgroundColor: '#EFF6FF',
  },
  nativeItemText: {
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '600',
  },
});

export default FloatingSelect;
