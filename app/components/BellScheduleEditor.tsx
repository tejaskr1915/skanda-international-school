import React, { useState } from 'react';
import { Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';

export interface BellPeriodItem {
  id: string;
  period?: string;
  label?: string;
  time: string;
}

interface BellScheduleEditorProps {
  periods: BellPeriodItem[];
  onChange: (next: BellPeriodItem[]) => void;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

function parse12HourMinutes(raw: string): number | null {
  const m = String(raw || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3].toUpperCase();
  if (h < 1 || h > 12 || min < 0 || min > 59) return null;
  if (ampm === 'AM' && h === 12) h = 0;
  if (ampm === 'PM' && h !== 12) h += 12;
  return h * 60 + min;
}

function parseTimeRange(rangeStr: string): { start: number; end: number; startStr: string; endStr: string } | null {
  const parts = String(rangeStr || '').split(/\s*[-–]\s*/);
  if (parts.length !== 2) return null;
  const start = parse12HourMinutes(parts[0]);
  const end = parse12HourMinutes(parts[1]);
  if (start === null || end === null) return null;
  return { start, end, startStr: parts[0].trim().toUpperCase(), endStr: parts[1].trim().toUpperCase() };
}

export const BellScheduleEditor: React.FC<BellScheduleEditorProps> = ({ periods, onChange }) => {
  const lastParsed = periods.length > 0 ? parseTimeRange(periods[periods.length - 1].time) : null;
  const [periodName, setPeriodName] = useState('');
  const [startTime, setStartTime] = useState(lastParsed?.endStr || '09:00 AM');
  const [stopTime, setStopTime] = useState('09:45 AM');
  const [err, setErr] = useState<string | null>(null);

  const handleAddPeriod = () => {
    setErr(null);
    const cleanName = periodName.trim();
    if (!cleanName) {
      setErr('Period Name is required (e.g., Period 1, Short Break).');
      return;
    }
    const sMin = parse12HourMinutes(startTime);
    const eMin = parse12HourMinutes(stopTime);
    if (sMin === null || eMin === null) {
      setErr('Use valid 12-hour IST format (e.g., 09:00 AM and 09:45 AM).');
      return;
    }
    if (eMin <= sMin) {
      setErr('Stop Time (IST) must be strictly later than Start Time (IST).');
      return;
    }
    for (const p of periods) {
      const existing = parseTimeRange(p.time);
      if (existing && Math.max(sMin, existing.start) < Math.min(eMin, existing.end)) {
        setErr(`Time overlaps with "${p.period || p.label || 'Period'}" (${p.time}).`);
        return;
      }
    }

    const formattedRange = `${startTime.trim().toUpperCase()} - ${stopTime.trim().toUpperCase()}`;
    const newItem: BellPeriodItem = {
      id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      period: cleanName,
      label: cleanName,
      time: formattedRange,
    };

    const nextList = [...periods, newItem].sort((a, b) => {
      const pa = parseTimeRange(a.time);
      const pb = parseTimeRange(b.time);
      return (pa?.start ?? 0) - (pb?.start ?? 0);
    });

    onChange(nextList);
    setPeriodName('');
    setStartTime(stopTime.trim().toUpperCase());
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.subTitle}>Bell Schedule / Period Timings (12-Hour IST)</Text>

      {/* Dedicated Add Period / Break Inline Form */}
      <View style={styles.addCard}>
        <Text style={styles.addHeading}>Add Period / Break</Text>
        <View style={styles.formRow}>
          <View style={[styles.col, { flex: 1.4, minWidth: 160 }]}>
            <Text style={styles.label}>Period Name <Text style={styles.req}>*</Text></Text>
            <TextInput
              style={[styles.input, webNoOutline]}
              value={periodName}
              onChangeText={setPeriodName}
              placeholder="e.g., Period 1, Short Break"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <View style={[styles.col, { flex: 1, minWidth: 120 }]}>
            <Text style={styles.label}>Start Time (IST) <Text style={styles.req}>*</Text></Text>
            <TextInput
              style={[styles.input, webNoOutline]}
              value={startTime}
              onChangeText={setStartTime}
              placeholder="09:00 AM"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <View style={[styles.col, { flex: 1, minWidth: 120 }]}>
            <Text style={styles.label}>Stop / End Time (IST) <Text style={styles.req}>*</Text></Text>
            <TextInput
              style={[styles.input, webNoOutline]}
              value={stopTime}
              onChangeText={setStopTime}
              placeholder="09:45 AM"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <TouchableOpacity style={[styles.addBtn, webNoOutline]} onPress={handleAddPeriod}>
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {err ? <Text style={styles.errText}>⚠️ {err}</Text> : null}
      </View>

      {/* Added Periods List */}
      {periods.length === 0 ? (
        <Text style={styles.emptyText}>No periods added yet. Use the form above to add periods or breaks.</Text>
      ) : (
        <View style={styles.list}>
          {periods.map((b) => (
            <View key={b.id} style={styles.row}>
              <TextInput
                style={[styles.input, { flex: 1 }, webNoOutline]}
                value={b.period ?? b.label ?? ''}
                onChangeText={(v) =>
                  onChange(periods.map((p) => (p.id === b.id ? { ...p, period: v, label: v } : p)))
                }
                placeholder="Period Label"
                placeholderTextColor="#94A3B8"
              />
              <TextInput
                style={[styles.input, { flex: 1.3 }, webNoOutline]}
                value={b.time}
                onChangeText={(v) => onChange(periods.map((p) => (p.id === b.id ? { ...p, time: v } : p)))}
                placeholder="09:00 AM - 09:45 AM"
                placeholderTextColor="#94A3B8"
              />
              <TouchableOpacity
                style={[styles.removeBtn, webNoOutline]}
                onPress={() => onChange(periods.filter((p) => p.id !== b.id))}
                accessibilityLabel="Remove period"
              >
                <Text style={styles.removeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  subTitle: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
  addCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  addHeading: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  formRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  col: { gap: 4 },
  label: { fontSize: 12, fontWeight: '600', color: '#334155' },
  req: { color: '#DC2626', fontWeight: '800' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  addBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 9,
    minHeight: 38,
    justifyContent: 'center',
  },
  addBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  errText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  emptyText: { fontSize: 12, color: '#64748B', fontStyle: 'italic' },
  list: { gap: 6 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  removeBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBtnText: { color: '#DC2626', fontWeight: '900', fontSize: 13 },
});

export default BellScheduleEditor;
