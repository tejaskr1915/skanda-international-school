import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { FloatingSelect } from './FloatingSelect';
import { formatMinutesToIst, parseIstTimeToMinutes } from '../utils/bellSchedule';

export interface BellPeriodItem {
  id: string;
  period?: string;
  label?: string;
  time: string;
}

interface BellScheduleEditorProps {
  periods: BellPeriodItem[];
  onChange: (next: BellPeriodItem[]) => void;
  bellIntervalMinutes?: number;
  onChangeInterval?: (minutes: number) => void;
  splitByGroup?: boolean;
  preSchoolPeriods?: BellPeriodItem[];
  onChangePreSchool?: (next: BellPeriodItem[]) => void;
  gradePeriods?: BellPeriodItem[];
  onChangeGrades?: (next: BellPeriodItem[]) => void;
  gradeRangeLabel?: string;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

const INTERVAL_PRESETS = [40, 45, 60] as const;

// Generate 5-minute increments from 06:00 AM (360m) to 08:00 PM (1200m)
const IST_TIME_OPTIONS: string[] = (() => {
  const list: string[] = [];
  for (let m = 6 * 60; m <= 20 * 60; m += 5) {
    list.push(formatMinutesToIst(m));
  }
  return list;
})();

function parseTimeRange(rangeStr: string): { start: number; end: number; startStr: string; endStr: string } | null {
  const parts = String(rangeStr || '').split(/\s*[-–]\s*/);
  if (parts.length !== 2) return null;
  const start = parseIstTimeToMinutes(parts[0]);
  const end = parseIstTimeToMinutes(parts[1]);
  if (start === null || end === null) return null;
  return {
    start,
    end,
    startStr: formatMinutesToIst(start),
    endStr: formatMinutesToIst(end),
  };
}

export const BellScheduleEditor: React.FC<BellScheduleEditorProps> = ({
  periods,
  onChange,
  bellIntervalMinutes = 45,
  onChangeInterval,
  splitByGroup = false,
  preSchoolPeriods = [],
  onChangePreSchool,
  gradePeriods = [],
  onChangeGrades,
  gradeRangeLabel = 'Grades 1–12',
}) => {
  const [targetGroup, setTargetGroup] = useState<'PRE_SCHOOL' | 'GRADES'>('PRE_SCHOOL');
  const [selectedInterval, setSelectedInterval] = useState<number>(
    INTERVAL_PRESETS.includes(bellIntervalMinutes as any) ? bellIntervalMinutes : 45
  );
  const [isCustomBreakMode, setIsCustomBreakMode] = useState<boolean>(false);

  const activePeriods = splitByGroup
    ? targetGroup === 'PRE_SCHOOL'
      ? preSchoolPeriods
      : gradePeriods
    : periods;

  const lastParsed = activePeriods.length > 0 ? parseTimeRange(activePeriods[activePeriods.length - 1].time) : null;
  const initialStart = lastParsed?.endStr || '09:00 AM';
  const initialStartMin = parseIstTimeToMinutes(initialStart) ?? 9 * 60;

  const [periodName, setPeriodName] = useState('');
  const [startTime, setStartTime] = useState(initialStart);
  const [stopTime, setStopTime] = useState(formatMinutesToIst(initialStartMin + selectedInterval));
  const [err, setErr] = useState<string | null>(null);

  const handleSwitchTargetGroup = (nextGroup: 'PRE_SCHOOL' | 'GRADES') => {
    setErr(null);
    setTargetGroup(nextGroup);
    const list = nextGroup === 'PRE_SCHOOL' ? preSchoolPeriods : gradePeriods;
    const parsed = list.length > 0 ? parseTimeRange(list[list.length - 1].time) : null;
    const nextStart = parsed?.endStr || '09:00 AM';
    const nextStartMin = parseIstTimeToMinutes(nextStart) ?? 9 * 60;
    setStartTime(nextStart);
    setStopTime(formatMinutesToIst(Math.min(20 * 60, nextStartMin + selectedInterval)));
  };

  useEffect(() => {
    if (INTERVAL_PRESETS.includes(bellIntervalMinutes as any) && bellIntervalMinutes !== selectedInterval) {
      setSelectedInterval(bellIntervalMinutes);
      setIsCustomBreakMode(false);
      const sMin = parseIstTimeToMinutes(startTime);
      if (sMin !== null) {
        setStopTime(formatMinutesToIst(Math.min(20 * 60, sMin + bellIntervalMinutes)));
      }
    }
  }, [bellIntervalMinutes]);

  const stopOptions = useMemo(() => {
    const sMin = parseIstTimeToMinutes(startTime);
    if (sMin === null) return IST_TIME_OPTIONS;
    return IST_TIME_OPTIONS.filter((t) => {
      const tMin = parseIstTimeToMinutes(t);
      return tMin !== null && tMin > sMin;
    });
  }, [startTime]);

  const handleSelectInterval = (mins: number) => {
    setErr(null);
    setSelectedInterval(mins);
    setIsCustomBreakMode(false);
    onChangeInterval?.(mins);
    const sMin = parseIstTimeToMinutes(startTime);
    if (sMin !== null) {
      setStopTime(formatMinutesToIst(Math.min(20 * 60, sMin + mins)));
    }
  };

  const handleSelectStartTime = (nextStart: string) => {
    setErr(null);
    setStartTime(nextStart);
    const sMin = parseIstTimeToMinutes(nextStart);
    if (sMin !== null) {
      const duration = isCustomBreakMode ? 15 : selectedInterval;
      setStopTime(formatMinutesToIst(Math.min(20 * 60, sMin + duration)));
    }
  };

  const handleSelectStopTime = (nextStop: string) => {
    setErr(null);
    setStopTime(nextStop);
    const sMin = parseIstTimeToMinutes(startTime);
    const eMin = parseIstTimeToMinutes(nextStop);
    if (sMin !== null && eMin !== null) {
      const diff = eMin - sMin;
      if (!INTERVAL_PRESETS.includes(diff as any)) {
        setIsCustomBreakMode(true);
      } else {
        setIsCustomBreakMode(false);
        setSelectedInterval(diff);
        onChangeInterval?.(diff);
      }
    }
  };

  const handleAddPeriod = () => {
    setErr(null);
    const cleanName = periodName.trim();
    if (!cleanName) {
      setErr('Period Name is required (e.g., Period 1, Short Break).');
      return;
    }
    const sMin = parseIstTimeToMinutes(startTime);
    const eMin = parseIstTimeToMinutes(stopTime);
    if (sMin === null || eMin === null) {
      setErr('Use valid 12-hour IST format (e.g., 09:00 AM and 09:45 AM).');
      return;
    }
    if (eMin <= sMin) {
      setErr('Stop / End Time (IST) must be strictly later than Start Time (IST).');
      return;
    }
    for (const p of activePeriods) {
      const existing = parseTimeRange(p.time);
      if (existing && Math.max(sMin, existing.start) < Math.min(eMin, existing.end)) {
        setErr(`Time overlaps with "${p.period || p.label || 'Period'}" (${p.time}).`);
        return;
      }
    }

    const formattedStart = formatMinutesToIst(sMin);
    const formattedStop = formatMinutesToIst(eMin);
    const formattedRange = `${formattedStart} - ${formattedStop}`;
    const newItem: BellPeriodItem = {
      id: `bp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      period: cleanName,
      label: cleanName,
      time: formattedRange,
    };

    const nextList = [...activePeriods, newItem].sort((a, b) => {
      const pa = parseTimeRange(a.time);
      const pb = parseTimeRange(b.time);
      return (pa?.start ?? 0) - (pb?.start ?? 0);
    });

    if (splitByGroup) {
      if (targetGroup === 'PRE_SCHOOL') {
        onChangePreSchool?.(nextList);
      } else {
        onChangeGrades?.(nextList);
      }
    } else {
      onChange(nextList);
    }
    setPeriodName('');
    setStartTime(formattedStop);
    const nextStopMin = Math.min(20 * 60, eMin + selectedInterval);
    setStopTime(formatMinutesToIst(nextStopMin));
    setIsCustomBreakMode(false);
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.headerBar}>
        <Text style={styles.subTitle}>Bell Schedule / Period Timings (12-Hour IST)</Text>
        {splitByGroup && (
          <View style={styles.groupToggle}>
            <Pressable
              onPress={() => handleSwitchTargetGroup('PRE_SCHOOL')}
              style={[styles.groupBtn, targetGroup === 'PRE_SCHOOL' && styles.groupBtnActive, webNoOutline]}
            >
              <Text style={[styles.groupBtnText, targetGroup === 'PRE_SCHOOL' && styles.groupBtnTextActive]}>
                Pre-School
              </Text>
            </Pressable>
            <Pressable
              onPress={() => handleSwitchTargetGroup('GRADES')}
              style={[styles.groupBtn, targetGroup === 'GRADES' && styles.groupBtnActive, webNoOutline]}
            >
              <Text style={[styles.groupBtnText, targetGroup === 'GRADES' && styles.groupBtnTextActive]}>
                Grades
              </Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Dedicated Add Period / Break Inline Form */}
      <View style={styles.addCard}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Text style={styles.addHeading}>Add Period / Break</Text>
          {splitByGroup && (
            <View style={styles.scopeBadge}>
              <Text style={styles.scopeBadgeText}>
                Applies to: {targetGroup === 'PRE_SCHOOL' ? 'Nursery, LKG, UKG' : gradeRangeLabel}
              </Text>
            </View>
          )}
        </View>

        {/* Bell Interval Selector */}
        <View style={styles.intervalBlock}>
          <Text style={styles.label}>
            Bell Interval (Minutes) <Text style={styles.req}>*</Text>
          </Text>
          <View style={styles.intervalRow}>
            {INTERVAL_PRESETS.map((mins) => {
              const active = !isCustomBreakMode && selectedInterval === mins;
              return (
                <Pressable
                  key={mins}
                  onPress={() => handleSelectInterval(mins)}
                  style={[styles.intervalPill, active && styles.intervalPillActive, webNoOutline]}
                >
                  <Text style={[styles.intervalPillText, active && styles.intervalPillTextActive]}>
                    {mins} mins
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setIsCustomBreakMode(true)}
              style={[styles.intervalPill, isCustomBreakMode && styles.intervalPillActive, webNoOutline]}
            >
              <Text style={[styles.intervalPillText, isCustomBreakMode && styles.intervalPillTextActive]}>
                Custom / Break
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.formRow}>
          <View style={[styles.col, { flex: 1.4, minWidth: 170 }]}>
            <Text style={styles.label}>
              Period Name <Text style={styles.req}>*</Text>
            </Text>
            <TextInput
              style={[styles.input, webNoOutline]}
              value={periodName}
              onChangeText={setPeriodName}
              placeholder="e.g., Period 1, Short Break"
              placeholderTextColor="#94A3B8"
            />
          </View>
          <View style={[styles.col, { flex: 1, minWidth: 140 }]}>
            <FloatingSelect
              label="Start Time (IST)"
              required
              value={startTime}
              options={IST_TIME_OPTIONS}
              onSelect={handleSelectStartTime}
              placeholder="09:00 AM"
            />
          </View>
          <View style={[styles.col, { flex: 1, minWidth: 140 }]}>
            <FloatingSelect
              label="Stop / End Time (IST)"
              required
              value={stopTime}
              options={stopOptions.length > 0 ? stopOptions : IST_TIME_OPTIONS}
              onSelect={handleSelectStopTime}
              placeholder="09:45 AM"
            />
          </View>
          <TouchableOpacity style={[styles.addBtn, webNoOutline]} onPress={handleAddPeriod}>
            <Text style={styles.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>
        {err ? <Text style={styles.errText}>⚠️ {err}</Text> : null}
      </View>

      {/* Added Periods List */}
      {splitByGroup ? (
        <View style={styles.splitGrid}>
          {/* Left Table — Pre-School (Nursery, LKG, UKG) */}
          <View style={styles.groupCard}>
            <View style={styles.groupCardHeader}>
              <Text style={styles.groupCardTitle}>Pre-School (Nursery, LKG, UKG)</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{preSchoolPeriods.length}</Text>
              </View>
            </View>
            {preSchoolPeriods.length === 0 ? (
              <Text style={styles.emptyText}>No Pre-School period timings added yet</Text>
            ) : (
              <View style={styles.list}>
                {preSchoolPeriods.map((b) => (
                  <View key={b.id} style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 1 }, webNoOutline]}
                      value={b.period ?? b.label ?? ''}
                      onChangeText={(v) =>
                        onChangePreSchool?.(preSchoolPeriods.map((p) => (p.id === b.id ? { ...p, period: v, label: v } : p)))
                      }
                      placeholder="Period Label"
                      placeholderTextColor="#94A3B8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1.3 }, webNoOutline]}
                      value={b.time}
                      onChangeText={(v) =>
                        onChangePreSchool?.(preSchoolPeriods.map((p) => (p.id === b.id ? { ...p, time: v } : p)))
                      }
                      placeholder="09:00 AM - 09:45 AM"
                      placeholderTextColor="#94A3B8"
                    />
                    <TouchableOpacity
                      style={[styles.removeBtn, webNoOutline]}
                      onPress={() => onChangePreSchool?.(preSchoolPeriods.filter((p) => p.id !== b.id))}
                      accessibilityLabel="Remove Pre-School period"
                    >
                      <Text style={styles.removeBtnText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Right Table — Grades */}
          <View style={styles.groupCard}>
            <View style={styles.groupCardHeader}>
              <Text style={styles.groupCardTitle}>{gradeRangeLabel || 'Grades 1–12'}</Text>
              <View style={styles.countBadge}>
                <Text style={styles.countBadgeText}>{gradePeriods.length}</Text>
              </View>
            </View>
            {gradePeriods.length === 0 ? (
              <Text style={styles.emptyText}>No Grade period timings added yet</Text>
            ) : (
              <View style={styles.list}>
                {gradePeriods.map((b) => (
                  <View key={b.id} style={styles.row}>
                    <TextInput
                      style={[styles.input, { flex: 1 }, webNoOutline]}
                      value={b.period ?? b.label ?? ''}
                      onChangeText={(v) =>
                        onChangeGrades?.(gradePeriods.map((p) => (p.id === b.id ? { ...p, period: v, label: v } : p)))
                      }
                      placeholder="Period Label"
                      placeholderTextColor="#94A3B8"
                    />
                    <TextInput
                      style={[styles.input, { flex: 1.3 }, webNoOutline]}
                      value={b.time}
                      onChangeText={(v) =>
                        onChangeGrades?.(gradePeriods.map((p) => (p.id === b.id ? { ...p, time: v } : p)))
                      }
                      placeholder="09:00 AM - 09:45 AM"
                      placeholderTextColor="#94A3B8"
                    />
                    <TouchableOpacity
                      style={[styles.removeBtn, webNoOutline]}
                      onPress={() => onChangeGrades?.(gradePeriods.filter((p) => p.id !== b.id))}
                      accessibilityLabel="Remove Grade period"
                    >
                      <Text style={styles.removeBtnText}>×</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      ) : periods.length === 0 ? (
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
  headerBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  subTitle: { fontSize: 13, fontWeight: '800', color: '#1E293B' },
  groupToggle: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: 8,
    padding: 3,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 4,
  },
  groupBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 6,
  },
  groupBtnActive: {
    backgroundColor: '#1D4ED8',
  },
  groupBtnText: { fontSize: 12, fontWeight: '700', color: '#1E3A8A' },
  groupBtnTextActive: { color: '#FFFFFF' },
  scopeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  scopeBadgeText: { fontSize: 11.5, fontWeight: '700', color: '#1D4ED8' },
  splitGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  groupCard: {
    flex: 1,
    minWidth: 280,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  groupCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  groupCardTitle: { fontSize: 12.5, fontWeight: '800', color: '#0F172A' },
  countBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  countBadgeText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  addCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  addHeading: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  intervalBlock: { gap: 6 },
  intervalRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  intervalPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  intervalPillActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  intervalPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  intervalPillTextActive: { color: '#FFFFFF' },
  formRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'flex-end' },
  col: { gap: 4 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 2 },
  req: { color: '#DC2626', fontWeight: '800' },
  input: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    minHeight: 38,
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
