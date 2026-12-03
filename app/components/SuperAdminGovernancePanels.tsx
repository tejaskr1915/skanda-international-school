import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Platform, Alert, Modal } from 'react-native';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { DummyDataSeederModal } from './DummyDataSeederModal';

export const GlobalSettingsPanel: React.FC<{ branches: any[]; onNotify: (msg: string) => void }> = ({
  branches,
  onNotify
}) => {
  const { portalLogout, navigateTo } = useAuth();
  const [selectedBranchId, setSelectedBranchId] = useState(branches[0]?.id || '');
  const [closedYear, setClosedYear] = useState('2025-2026');
  const [reopenReason, setReopenReason] = useState('');
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [seederModalOpen, setSeederModalOpen] = useState(false);

  const [settings, setSettings] = useState<any>({
    sessionStartMonth: 'June 2026',
    sessionEndMonth: 'March 2027',
    maxFailedAttempts: 5,
    lockoutMinutes: 15,
    inactivityTimeoutMinutes: 30,
    forcePasswordResetFirstLogin: true,
    collegeAttendanceThresholdPct: 75,
    teacherAttendanceEditHours: 24,
    defaultLateFeePerDay: 50,
    paymentPriorityOrder: 'Fines -> Tuition -> Transport -> Hostel',
    enabledLanguages: ['English', 'Hindi', 'Kannada'],
    dltSenderId: 'SKANDA',
    whatsappGatewayEnabled: true,
    modules: {
      library: true,
      transport: true,
      hostel: true,
      gateKiosk: true,
      ptm: true,
      aiCopilot: true,
      placements: true
    }
  });

  useEffect(() => {
    api
      .getGlobalSettings()
      .then((res) => {
        if (res?.settings) setSettings(res.settings);
      })
      .catch(() => {});
  }, []);

  const toggleLanguage = (lang: string) => {
    const cur: string[] = settings.enabledLanguages || [];
    setSettings({
      ...settings,
      enabledLanguages: cur.includes(lang) ? cur.filter((l) => l !== lang) : [...cur, lang]
    });
  };

  const toggleModule = (key: string) => {
    setSettings({
      ...settings,
      modules: { ...(settings.modules || {}), [key]: !settings.modules?.[key] }
    });
  };

  const handleSaveSettings = async () => {
    try {
      const res = await api.saveGlobalSettings(settings);
      onNotify(`✅ ${res.message || 'Global governance settings saved.'}`);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to save global settings.'}`);
    }
  };

  const handleReopenYear = async () => {
    if (!reopenReason.trim()) {
      onNotify('⚠️ Mandatory audit reason is required to reopen a closed academic year.');
      return;
    }
    try {
      const res = await api.reopenAcademicYear({
        branchId: selectedBranchId || branches[0]?.id,
        academicYearName: closedYear,
        reason: reopenReason.trim()
      });
      setReopenReason('');
      onNotify(`✅ ${res.message}`);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to reopen academic year.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Card 1: Academic Session & Rollover Governance */}
      <View style={s.card}>
        <Text style={s.cardTitle}>1. Academic Session & Rollover Governance</Text>
        <Text style={s.sub}>Select a branch & closed academic year to reopen with a mandatory logged audit reason.</Text>
        <View style={s.chipRow}>
          {branches.map((b) => (
            <TouchableOpacity
              key={b.id}
              style={[s.chip, (selectedBranchId || branches[0]?.id) === b.id && s.chipActive]}
              onPress={() => setSelectedBranchId(b.id)}
            >
              <Text style={[s.chipText, (selectedBranchId || branches[0]?.id) === b.id && s.chipTextActive]}>{b.code}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Closed Academic Year</Text>
            <TextInput style={s.input} value={closedYear} onChangeText={setClosedYear} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Global Session Window</Text>
            <TextInput
              style={s.input}
              value={`${settings.sessionStartMonth} - ${settings.sessionEndMonth}`}
              onChangeText={(v) => setSettings({ ...settings, sessionStartMonth: v })}
            />
          </View>
        </View>
        <Text style={s.label}>Mandatory Audit Reason *</Text>
        <TextInput
          style={s.input}
          value={reopenReason}
          onChangeText={setReopenReason}
          placeholder="e.g. Board mark revaluation correction approved by Principal..."
        />
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleReopenYear}>
          <Text style={s.primaryBtnText}>Reopen Closed Academic Year</Text>
        </TouchableOpacity>
      </View>

      {/* Card 2: Global Security & Authentication Policy */}
      <View style={s.card}>
        <Text style={s.cardTitle}>2. Global Security & Authentication Policy</Text>
        <View style={s.row3}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Max Failed Login Attempts</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.maxFailedAttempts)}
              onChangeText={(v) => setSettings({ ...settings, maxFailedAttempts: Number(v) || 5 })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Lockout Duration (mins)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.lockoutMinutes)}
              onChangeText={(v) => setSettings({ ...settings, lockoutMinutes: Number(v) || 15 })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Inactivity Timeout (mins)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.inactivityTimeoutMinutes)}
              onChangeText={(v) => setSettings({ ...settings, inactivityTimeoutMinutes: Number(v) || 30 })}
            />
          </View>
        </View>
        <TouchableOpacity
          style={[s.chip, { alignSelf: 'flex-start' }, settings.forcePasswordResetFirstLogin && s.chipActive]}
          onPress={() => setSettings({ ...settings, forcePasswordResetFirstLogin: !settings.forcePasswordResetFirstLogin })}
        >
          <Text style={[s.chipText, settings.forcePasswordResetFirstLogin && s.chipTextActive]}>
            {settings.forcePasswordResetFirstLogin ? '✓ ' : ''}Force Password Reset on First Login
          </Text>
        </TouchableOpacity>
      </View>

      {/* Card 3: Cross-Branch Attendance, Grading & Fee Defaults */}
      <View style={s.card}>
        <Text style={s.cardTitle}>3. Cross-Branch Attendance, Grading & Fee Defaults</Text>
        <View style={s.row3}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>College Attendance Shortage %</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.collegeAttendanceThresholdPct)}
              onChangeText={(v) => setSettings({ ...settings, collegeAttendanceThresholdPct: Number(v) || 75 })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Teacher Edit Window (hours)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.teacherAttendanceEditHours)}
              onChangeText={(v) => setSettings({ ...settings, teacherAttendanceEditHours: Number(v) || 24 })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Default Late Fee / Day (₹)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              value={String(settings.defaultLateFeePerDay)}
              onChangeText={(v) => setSettings({ ...settings, defaultLateFeePerDay: Number(v) || 50 })}
            />
          </View>
        </View>
        <Text style={s.label}>Partial Payment Priority Order</Text>
        <TextInput
          style={s.input}
          value={settings.paymentPriorityOrder}
          onChangeText={(v) => setSettings({ ...settings, paymentPriorityOrder: v })}
        />
      </View>

      {/* Card 4: Global Communication, Localization & Module Switches */}
      <View style={s.card}>
        <Text style={s.cardTitle}>4. Global Communication, Localization & Module Switches</Text>
        <Text style={s.label}>Enabled Regional Languages</Text>
        <View style={s.chipRow}>
          {['English', 'Hindi', 'Kannada', 'Tamil', 'Telugu'].map((lang) => {
            const active = (settings.enabledLanguages || []).includes(lang);
            return (
              <TouchableOpacity key={lang} style={[s.chip, active && s.chipActive]} onPress={() => toggleLanguage(lang)}>
                <Text style={[s.chipText, active && s.chipTextActive]}>{active ? '✓ ' : ''}{lang}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>DLT SMS Sender ID</Text>
            <TextInput
              style={s.input}
              value={settings.dltSenderId}
              onChangeText={(v) => setSettings({ ...settings, dltSenderId: v })}
            />
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <TouchableOpacity
              style={[s.chip, { alignSelf: 'flex-start' }, settings.whatsappGatewayEnabled && s.chipActive]}
              onPress={() => setSettings({ ...settings, whatsappGatewayEnabled: !settings.whatsappGatewayEnabled })}
            >
              <Text style={[s.chipText, settings.whatsappGatewayEnabled && s.chipTextActive]}>
                {settings.whatsappGatewayEnabled ? '✓ WhatsApp Business Gateway Active' : 'WhatsApp Gateway Paused'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={s.label}>Platform-Wide Module Switches</Text>
        <View style={s.chipRow}>
          {[
            ['library', 'Library'],
            ['transport', 'Transport'],
            ['hostel', 'Hostel'],
            ['gateKiosk', 'Gate Kiosk'],
            ['ptm', 'PTM'],
            ['aiCopilot', 'AI Copilot'],
            ['placements', 'Placements']
          ].map(([key, label]) => {
            const on = settings.modules?.[key] !== false;
            return (
              <TouchableOpacity key={key} style={[s.chip, on && s.chipActive]} onPress={() => toggleModule(key)}>
                <Text style={[s.chipText, on && s.chipTextActive]}>{on ? '✓ ' : ''}{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 8 }]} onPress={handleSaveSettings}>
          <Text style={s.primaryBtnText}>Save Global Settings</Text>
        </TouchableOpacity>
      </View>

      {/* Dummy Data Seeder (Testing & Demo) */}
      <View style={[s.card, { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' }]}>
        <Text style={[s.cardTitle, { color: '#1E3A8A' }]}>🧪 Dummy Data Seeder (Testing & Demo)</Text>
        <Text style={[s.sub, { color: '#1D4ED8' }]}>
          Populate realistic Indian school & college dummy records across any selected database tables in dependency-safe order with live row count inspection.
        </Text>
        <TouchableOpacity
          style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 6, backgroundColor: '#1D4ED8' }]}
          onPress={() => setSeederModalOpen(true)}
        >
          <Text style={s.primaryBtnText}>+ Generate Dummy Data</Text>
        </TouchableOpacity>
      </View>

      <DummyDataSeederModal
        visible={seederModalOpen}
        onClose={() => setSeederModalOpen(false)}
        onNotify={onNotify}
      />

      {/* Danger Zone: Factory Reset Database */}
      <View style={[s.card, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}>
        <Text style={[s.cardTitle, { color: '#991B1B' }]}>⚠️ Danger Zone: Factory Reset Database</Text>
        <Text style={[s.sub, { color: '#B91C1C' }]}>
          Permanently wipe all records across all tables (users, branches, students, applications, fees, attendance, exams, library, transport, hostel, notices, and logs) and return the platform to initial Super Admin setup.
        </Text>
        <TouchableOpacity
          style={{
            backgroundColor: '#DC2626',
            paddingHorizontal: 16,
            paddingVertical: 11,
            borderRadius: 10,
            alignSelf: 'flex-start',
            marginTop: 6
          }}
          onPress={() => {
            setResetConfirmText('');
            setResetError('');
            setResetModalOpen(true);
          }}
        >
          <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>🗑️ Clear All Database Data</Text>
        </TouchableOpacity>
      </View>

      <Modal visible={resetModalOpen} transparent animationType="fade" onRequestClose={() => setResetModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 440, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 22, borderWidth: 1, borderColor: '#FECACA' }}>
            <Text style={{ fontSize: 17, fontWeight: '900', color: '#991B1B', marginBottom: 6 }}>⚠️ Confirm Factory Reset</Text>
            <Text style={{ fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 12 }}>
              This will truncate every table in MySQL. Type <Text style={{ fontWeight: '900', color: '#DC2626' }}>RESET</Text> below to confirm.
            </Text>
            {!!resetError && (
              <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700', marginBottom: 8 }}>⚠️ {resetError}</Text>
            )}
            <TextInput
              style={[s.input, { marginBottom: 14, borderColor: '#FCA5A5' }]}
              value={resetConfirmText}
              onChangeText={setResetConfirmText}
              placeholder="Type RESET to confirm"
              autoCapitalize="characters"
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                disabled={resetting}
                style={{ backgroundColor: '#DC2626', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 10, opacity: resetting ? 0.6 : 1 }}
                onPress={async () => {
                  if (resetConfirmText.trim() !== 'RESET') {
                    setResetError('Please type RESET exactly to confirm.');
                    return;
                  }
                  setResetting(true);
                  setResetError('');
                  try {
                    await api.resetDatabase();
                    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
                      window.localStorage.removeItem('skanda_token');
                      window.localStorage.removeItem('skanda_portal_token');
                      window.localStorage.removeItem('skanda_active_branch_id');
                      window.localStorage.removeItem('skanda_preselected_branch_id');
                    }
                    setResetModalOpen(false);
                    portalLogout();
                    navigateTo('/setup-super-admin', { replace: true });
                  } catch (e: any) {
                    setResetError(e.message || 'Database reset failed.');
                  } finally {
                    setResetting(false);
                  }
                }}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>
                  {resetting ? 'Resetting...' : 'Confirm Factory Reset'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setResetModalOpen(false)}>
                <Text style={s.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

export const AuditAnalyticsPanel: React.FC<{ branches: any[] }> = ({ branches }) => {
  const [branchId, setBranchId] = useState('ALL');
  const [institutionType, setInstitutionType] = useState<'ALL' | 'SCHOOL' | 'COLLEGE'>('ALL');
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [category, setCategory] = useState('All');
  const [metrics, setMetrics] = useState<any>({
    totalStudents: 0,
    schoolStudents: 0,
    collegeStudents: 0,
    feesCollected: 0,
    feeDues: 0,
    applicationsCount: 0,
    enrolledCount: 0,
    attendancePct: 96
  });
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filterError, setFilterError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setFilterError('');
    try {
      const res = await api.getAuditAnalytics({
        branchId,
        institutionType,
        fromDate,
        toDate,
        category,
        actionCategory: category
      });
      if (res?.metrics) setMetrics(res.metrics);
      const list = Array.isArray(res?.logs) ? res.logs : Array.isArray(res?.events) ? res.events : [];
      setEvents(list);
    } catch (e: any) {
      setFilterError(e?.message || 'Failed to load audit analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [branchId, institutionType, category]);

  const handleExportCsv = () => {
    const csv = ['Timestamp,Actor,Role,Branch,Module,Action,Status']
      .concat(events.map((e) => `${e.timestamp},"${e.actor}",${e.role},${e.branch},${e.module},"${e.action}",${e.status}`))
      .join('\n');
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'skanda_audit_logs.csv';
      a.click();
      return;
    }
    Alert.alert('Export CSV', `${events.length} audit events exported.`);
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Filter Toolbar */}
      <View style={s.card}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
          <Text style={s.cardTitle}>📊 Cross-Branch Analytics & Audit Filters</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity style={s.secondaryBtn} onPress={handleExportCsv}>
              <Text style={s.secondaryBtnText}>📥 Export CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.primaryBtn, loading && { opacity: 0.7 }]} onPress={loadAnalytics} disabled={loading}>
              <Text style={s.primaryBtnText}>{loading ? 'Loading...' : 'Apply Filters'}</Text>
            </TouchableOpacity>
          </View>
        </View>
        {!!filterError && (
          <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700', marginBottom: 8 }}>⚠️ {filterError}</Text>
        )}

        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>From Date</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                value={fromDate}
                onChange={(e: any) => setFromDate(e.target.value)}
                style={{
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: '#CBD5E1',
                  borderRadius: 10,
                  padding: '9px 12px',
                  fontSize: 13,
                  color: '#0F172A',
                  backgroundColor: '#FFFFFF',
                  width: '100%',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            ) : (
              <TextInput style={s.input} value={fromDate} onChangeText={setFromDate} placeholder="YYYY-MM-DD" />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>To Date</Text>
            {Platform.OS === 'web' ? (
              <input
                type="date"
                value={toDate}
                onChange={(e: any) => setToDate(e.target.value)}
                style={{
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: '#CBD5E1',
                  borderRadius: 10,
                  padding: '9px 12px',
                  fontSize: 13,
                  color: '#0F172A',
                  backgroundColor: '#FFFFFF',
                  width: '100%',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            ) : (
              <TextInput style={s.input} value={toDate} onChangeText={setToDate} placeholder="YYYY-MM-DD" />
            )}
          </View>
        </View>

        <Text style={s.label}>Campus Branch</Text>
        <View style={s.chipRow}>
          <TouchableOpacity style={[s.chip, branchId === 'ALL' && s.chipActive]} onPress={() => setBranchId('ALL')}>
            <Text style={[s.chipText, branchId === 'ALL' && s.chipTextActive]}>All Branches</Text>
          </TouchableOpacity>
          {branches.map((b) => (
            <TouchableOpacity key={b.id} style={[s.chip, branchId === b.id && s.chipActive]} onPress={() => setBranchId(b.id)}>
              <Text style={[s.chipText, branchId === b.id && s.chipTextActive]}>{b.code}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Institution Type</Text>
            <View style={s.chipRow}>
              {(['ALL', 'SCHOOL', 'COLLEGE'] as const).map((t) => (
                <TouchableOpacity key={t} style={[s.chip, institutionType === t && s.chipActive]} onPress={() => setInstitutionType(t)}>
                  <Text style={[s.chipText, institutionType === t && s.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={{ flex: 2 }}>
            <Text style={s.label}>Action Category</Text>
            <View style={s.chipRow}>
              {['All', 'Admissions', 'Fees & Payments', 'RBAC & Logins', 'Branch Config'].map((cat) => (
                <TouchableOpacity key={cat} style={[s.chip, category === cat && s.chipActive]} onPress={() => setCategory(cat)}>
                  <Text style={[s.chipText, category === cat && s.chipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* Live Filtered Campus Metrics Strip */}
      <View style={s.row2}>
        <View style={[s.kpiCard, { flex: 1, minWidth: 180 }]}>
          <Text style={s.kpiLabel}>Total Students Enrolled</Text>
          <Text style={s.kpiVal}>{metrics.totalStudents}</Text>
          <Text style={s.kpiSub}>School: {metrics.schoolStudents} • College: {metrics.collegeStudents}</Text>
        </View>
        <View style={[s.kpiCard, { flex: 1, minWidth: 180 }]}>
          <Text style={s.kpiLabel}>Fees Collected vs Dues</Text>
          <Text style={[s.kpiVal, { color: '#15803D' }]}>₹{(metrics.feesCollected || 0).toLocaleString('en-IN')}</Text>
          <Text style={s.kpiSub}>Pending Dues: ₹{(metrics.feeDues || 0).toLocaleString('en-IN')}</Text>
        </View>
        <View style={[s.kpiCard, { flex: 1, minWidth: 180 }]}>
          <Text style={s.kpiLabel}>Applications & Conversions</Text>
          <Text style={s.kpiVal}>{metrics.applicationsCount}</Text>
          <Text style={s.kpiSub}>Enrolled: {metrics.enrolledCount}</Text>
        </View>
        <View style={[s.kpiCard, { flex: 1, minWidth: 180 }]}>
          <Text style={s.kpiLabel}>Average Attendance %</Text>
          <Text style={s.kpiVal}>{metrics.attendancePct}%</Text>
          <Text style={s.kpiSub}>Filtered Campus Scope</Text>
        </View>
      </View>

      {/* Detailed Audit Trail Table */}
      <View style={s.card}>
        <Text style={s.cardTitle}>📜 Timestamped Audit Trail ({events.length} Events)</Text>
        {events.length === 0 ? (
          <Text style={s.sub}>No audit events match the selected filters.</Text>
        ) : (
          <ScrollView nestedScrollEnabled style={{ maxHeight: 320 }}>
            {events.map((ev) => (
              <View key={ev.id} style={s.auditRow}>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{ev.action}</Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                    {new Date(ev.timestamp).toLocaleString()} • {ev.actor} ({ev.role}) • Branch: {ev.branch} • Module: {ev.module}
                  </Text>
                </View>
                <View style={s.badge}>
                  <Text style={s.badgeText}>{ev.status}</Text>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    ...shadows.card
  },
  cardTitle: { fontSize: 16, fontWeight: '900', color: colors.brandDark, marginBottom: 6 },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10
  },
  row2: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  row3: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  secondaryBtnText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },
  kpiCard: { backgroundColor: '#FFFFFF', borderRadius: borderRadius.lg, padding: 14, borderWidth: 1, borderColor: colors.borderDefault, ...shadows.card },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  kpiVal: { fontSize: 22, fontWeight: '900', color: colors.brandDark, marginVertical: 4 },
  kpiSub: { fontSize: 11, color: colors.brandPrimary, fontWeight: '600' },
  auditRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.borderDefault, gap: 10 },
  badge: { backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  badgeText: { fontSize: 10, fontWeight: '800', color: '#15803D' }
});
