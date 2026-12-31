import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  StyleSheet
} from 'react-native';
import api from '../services/api';
import { useAppDispatch } from '../store/hooks';
import { fetchBranches } from '../store/slices/branchSlice';
import { fetchStaffUsers } from '../store/slices/superAdminSlice';
import { colors } from '../theme/theme';

export interface SeedableTableItem {
  key: string;
  label: string;
  category: string;
  currentCount: number;
  defaultCount: number;
  dependencies: string[];
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export const DummyDataSeederModal: React.FC<Props> = ({ visible, onClose, onNotify }) => {
  const dispatch = useAppDispatch();
  const [tables, setTables] = useState<SeedableTableItem[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [countMap, setCountMap] = useState<Record<string, string>>({});
  const [bulkCount, setBulkCount] = useState('10');
  const [loadingTables, setLoadingTables] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [error, setError] = useState('');
  const [summary, setSummary] = useState<Array<{ tableKey: string; label: string; insertedCount: number; totalNow: number }> | null>(null);

  const loadTables = async (preserveSelections = false) => {
    setLoadingTables(true);
    setError('');
    try {
      const res = await api.getSeedableTables();
      const list: SeedableTableItem[] = res?.tables || [];
      setTables(list);
      if (!preserveSelections) {
        const nextSel: Record<string, boolean> = {};
        const nextCnt: Record<string, string> = {};
        list.forEach((t) => {
          nextSel[t.key] = false;
          nextCnt[t.key] = String(t.defaultCount || 5);
        });
        setSelectedMap(nextSel);
        setCountMap(nextCnt);
      }
    } catch (e: any) {
      setError(e.message || 'Failed to load seedable database tables.');
    } finally {
      setLoadingTables(false);
    }
  };

  useEffect(() => {
    if (visible) {
      setSummary(null);
      loadTables(false);
    }
  }, [visible]);

  const toggleTable = (key: string) => {
    setSelectedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {};
    tables.forEach((t) => {
      next[t.key] = true;
    });
    setSelectedMap(next);
  };

  const handleDeselectAll = () => {
    const next: Record<string, boolean> = {};
    tables.forEach((t) => {
      next[t.key] = false;
    });
    setSelectedMap(next);
  };

  const handleApplyBulkCount = () => {
    const parsed = Math.max(1, Math.min(500, parseInt(bulkCount, 10) || 10));
    setBulkCount(String(parsed));
    setCountMap((prev) => {
      const next = { ...prev };
      tables.forEach((t) => {
        if (selectedMap[t.key]) {
          next[t.key] = String(parsed);
        }
      });
      return next;
    });
  };

  const selectedList = tables.filter((t) => selectedMap[t.key]);

  const handleSeed = async () => {
    if (selectedList.length === 0) {
      setError('Select at least one table to seed.');
      return;
    }
    const selections = selectedList.map((t) => ({
      tableKey: t.key,
      count: Math.max(1, Math.min(500, parseInt(countMap[t.key] || String(t.defaultCount || 5), 10) || 5))
    }));

    setSeeding(true);
    setError('');
    setSummary(null);
    try {
      const res = await api.seedDummyData(selections);
      const sum = res?.summary || [];
      setSummary(sum);
      await loadTables(true);
      dispatch(fetchBranches(undefined) as any);
      dispatch(fetchStaffUsers(undefined) as any);
      const totalInserted = sum.reduce((acc: number, s: any) => acc + (s.insertedCount || 0), 0);
      onNotify?.(`✅ Seeded ${totalInserted} dummy records across ${sum.length} tables.`);
    } catch (e: any) {
      setError(e.message || 'Failed to seed dummy data.');
    } finally {
      setSeeding(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>🧪 Dummy Data Seeder (Testing & Demo)</Text>
              <Text style={styles.subtitle}>
                Select tables and row counts to populate realistic Indian school/college records in dependency-safe order.
              </Text>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* Quick Controls */}
          <View style={styles.controlsBar}>
            <View style={styles.quickBtnRow}>
              <TouchableOpacity style={styles.outlineBtn} onPress={handleSelectAll}>
                <Text style={styles.outlineBtnText}>Select All</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.outlineBtn} onPress={handleDeselectAll}>
                <Text style={styles.outlineBtnText}>Deselect All</Text>
              </TouchableOpacity>
            </View>
            <View style={[styles.bulkCountRow, { alignItems: 'flex-end' }]}>
              <View>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Count for Selected</Text>
                <TextInput
                  style={styles.bulkInput}
                  keyboardType="numeric"
                  value={bulkCount}
                  onChangeText={setBulkCount}
                  placeholder="e.g. 10"
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <TouchableOpacity style={styles.applyBtn} onPress={handleApplyBulkCount}>
                <Text style={styles.applyBtnText}>Apply to All</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Seeding Summary Banner */}
          {summary && summary.length > 0 && (
            <View style={styles.summaryBanner}>
              <Text style={styles.summaryTitle}>
                ✅ Seeding Complete — {summary.reduce((a, b) => a + b.insertedCount, 0)} rows inserted across {summary.length} tables:
              </Text>
              <ScrollView style={{ maxHeight: 84 }} nestedScrollEnabled>
                <View style={styles.summaryChips}>
                  {summary.map((item) => (
                    <View key={item.tableKey} style={styles.summaryChip}>
                      <Text style={styles.summaryChipText}>
                        {item.label}: +{item.insertedCount} (Now: {item.totalNow})
                      </Text>
                    </View>
                  ))}
                </View>
              </ScrollView>
            </View>
          )}

          {!!error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>⚠️ {error}</Text>
            </View>
          )}

          {/* Scrollable Table Checklist */}
          {loadingTables && tables.length === 0 ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator color={colors.brandPrimary || '#1D4ED8'} />
              <Text style={styles.loadingText}>Inspecting Prisma database tables...</Text>
            </View>
          ) : (
            <ScrollView style={styles.checklistScroll} contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
              {tables.map((t) => {
                const checked = !!selectedMap[t.key];
                return (
                  <View key={t.key} style={[styles.tableRow, checked && styles.tableRowActive]}>
                    <TouchableOpacity
                      style={styles.rowLeft}
                      onPress={() => toggleTable(t.key)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.checkbox, checked && styles.checkboxChecked]}>
                        {checked && <Text style={styles.checkmark}>✓</Text>}
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={styles.labelRow}>
                          <Text style={styles.tableLabel}>{t.label}</Text>
                          <View style={styles.categoryBadge}>
                            <Text style={styles.categoryText}>{t.category}</Text>
                          </View>
                          <View style={styles.countBadge}>
                            <Text style={styles.countBadgeText}>Current: {t.currentCount}</Text>
                          </View>
                        </View>
                        {t.dependencies.length > 0 && (
                          <Text style={styles.depText}>Depends on: {t.dependencies.join(', ')}</Text>
                        )}
                      </View>
                    </TouchableOpacity>
                    <View style={[styles.rowRight, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
                      <Text style={{ fontSize: 12, fontWeight: '600', color: '#334155' }}>Rows</Text>
                      <TextInput
                        style={[styles.rowCountInput, !checked && styles.rowCountInputDisabled]}
                        editable={checked && !seeding}
                        keyboardType="numeric"
                        value={countMap[t.key] ?? String(t.defaultCount || 5)}
                        onChangeText={(val) => setCountMap((prev) => ({ ...prev, [t.key]: val }))}
                        placeholder="e.g. 5"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          {/* Footer Submit */}
          <View style={styles.footerRow}>
            <Text style={styles.selectedInfo}>{selectedList.length} table(s) selected</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose} disabled={seeding}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.seedBtn, (seeding || selectedList.length === 0) && { opacity: 0.65 }]}
                onPress={handleSeed}
                disabled={seeding || selectedList.length === 0}
              >
                {seeding ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.seedBtnText}>Seeding selected tables...</Text>
                  </View>
                ) : (
                  <Text style={styles.seedBtnText}>Insert Dummy Data into DB</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 780,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 12
  },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  title: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  subtitle: { fontSize: 12, color: '#475569', marginTop: 2, lineHeight: 17 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeBtnText: { fontSize: 15, fontWeight: '800', color: '#475569' },
  controlsBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  quickBtnRow: { flexDirection: 'row', gap: 8 },
  outlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    backgroundColor: '#FFFFFF'
  },
  outlineBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  bulkCountRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bulkLabel: { fontSize: 12, fontWeight: '700', color: '#334155' },
  bulkInput: {
    width: 60,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    textAlign: 'center'
  },
  applyBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8
  },
  applyBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  summaryBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 10,
    gap: 6
  },
  summaryTitle: { fontSize: 12, fontWeight: '800', color: '#065F46' },
  summaryChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  summaryChip: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3
  },
  summaryChipText: { fontSize: 11, fontWeight: '700', color: '#047857' },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    padding: 10
  },
  errorText: { fontSize: 12, fontWeight: '700', color: '#DC2626' },
  loadingBox: { paddingVertical: 32, alignItems: 'center', gap: 8 },
  loadingText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  checklistScroll: {
    maxHeight: 380,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    backgroundColor: '#F8FAFC'
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 10,
    gap: 10
  },
  tableRowActive: {
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF'
  },
  rowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxChecked: { borderColor: '#1D4ED8', backgroundColor: '#1D4ED8' },
  checkmark: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  labelRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  tableLabel: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  categoryBadge: {
    backgroundColor: '#EFF6FF',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: '#DBEAFE'
  },
  categoryText: { fontSize: 10, fontWeight: '700', color: '#1D4ED8' },
  countBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2
  },
  countBadgeText: { fontSize: 10, fontWeight: '700', color: '#334155' },
  depText: { fontSize: 11, color: '#64748B', marginTop: 2 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowsLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  rowCountInput: {
    width: 62,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    textAlign: 'center'
  },
  rowCountInputDisabled: {
    borderColor: '#CBD5E1',
    backgroundColor: '#F1F5F9',
    color: '#94A3B8'
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4
  },
  selectedInfo: { fontSize: 12, fontWeight: '700', color: '#475569' },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF'
  },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  seedBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10
  },
  seedBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' }
});

export default DummyDataSeederModal;
