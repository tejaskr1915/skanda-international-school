import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Platform, Alert } from 'react-native';
import api from '../services/api';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  fetchAuditAnalytics,
  fetchGlobalSettings,
  saveGlobalSettings
} from '../store/slices/superAdminSlice';
import { DateInput } from './DateInput';
import { printStructuredReport } from '../utils/printReport';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';

export const GlobalSettingsPanel: React.FC<{
  onNotify?: (msg: string) => void;
}> = ({ onNotify }) => {
  const dispatch = useAppDispatch();
  const branches = useAppSelector((s) => s.branch.branches);
  const activeBranchId = useAppSelector((s) => s.branch.activeSuperAdminBranchId) || 'ALL';
  const activeBranch =
    activeBranchId !== 'ALL' ? branches.find((b) => b.id === activeBranchId) || null : null;
  const storeSettings = useAppSelector((s) => s.superAdmin.settings);
  const loadingSettings = useAppSelector((s) => s.superAdmin.loadingFlags.settings);
  const savingSettings = useAppSelector((s) => s.superAdmin.loadingFlags.savingSettings);

  const isBranchScoped = Boolean(activeBranchId && activeBranchId !== 'ALL');
  const [selectedBranchId, setSelectedBranchId] = useState(
    isBranchScoped ? activeBranchId : (branches[0]?.id || '')
  );
  const [closedYear, setClosedYear] = useState('2025-2026');
  const [reopenReason, setReopenReason] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [savedSnapshot, setSavedSnapshot] = useState<any>(null);
  const [saveBanner, setSaveBanner] = useState<{ ok: boolean; text: string } | null>(null);

  const [settings, setSettings] = useState<any>({
    activeAcademicYear: '2026-2027',
    sessionStartMonth: 'June 2026',
    sessionEndMonth: 'March 2027',
    maxFailedAttempts: '5',
    lockoutMinutes: '15',
    inactivityTimeoutMinutes: '30',
    forcePasswordResetFirstLogin: true,
    collegeAttendanceThresholdPct: '75',
    teacherAttendanceEditHours: '24',
    defaultLateFeePerDay: '50',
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
  const hydratedScopeRef = React.useRef<string | null>(null);

  useEffect(() => {
    if (isBranchScoped) {
      setSelectedBranchId(activeBranchId);
    }
  }, [activeBranchId, isBranchScoped]);

  useEffect(() => {
    if (!storeSettings) return;
    const scopeKey = `${activeBranchId || 'ALL'}:${JSON.stringify(storeSettings)}`;
    if (hydratedScopeRef.current === scopeKey) return;
    hydratedScopeRef.current = scopeKey;
    const nextSettings = {
      ...storeSettings,
      maxFailedAttempts: String(storeSettings.maxFailedAttempts ?? 5),
      lockoutMinutes: String(storeSettings.lockoutMinutes ?? 15),
      inactivityTimeoutMinutes: String(storeSettings.inactivityTimeoutMinutes ?? 30),
      collegeAttendanceThresholdPct: String(storeSettings.collegeAttendanceThresholdPct ?? 75),
      teacherAttendanceEditHours: String(storeSettings.teacherAttendanceEditHours ?? 24),
      defaultLateFeePerDay: String(storeSettings.defaultLateFeePerDay ?? 50)
    };
    setSettings(nextSettings);
    setSavedSnapshot(nextSettings);
  }, [storeSettings, activeBranchId]);

  useEffect(() => {
    hydratedScopeRef.current = null;
    setSaveBanner(null);
    setIsEditing(false);
    void dispatch(fetchGlobalSettings(activeBranchId));
  }, [activeBranchId, dispatch]);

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
    if (savingSettings) return;
    setSaveBanner(null);
    const payload = {
      ...settings,
      maxFailedAttempts: Math.max(1, Number(settings.maxFailedAttempts) || 5),
      lockoutMinutes: Math.max(1, Number(settings.lockoutMinutes) || 15),
      inactivityTimeoutMinutes: Math.max(5, Number(settings.inactivityTimeoutMinutes) || 30),
      collegeAttendanceThresholdPct: Math.max(1, Math.min(100, Number(settings.collegeAttendanceThresholdPct) || 75)),
      teacherAttendanceEditHours: Math.max(1, Number(settings.teacherAttendanceEditHours) || 24),
      defaultLateFeePerDay: Math.max(0, Number(settings.defaultLateFeePerDay) || 0)
    };
    try {
      const res = await dispatch(saveGlobalSettings({ payload, branchId: activeBranchId })).unwrap();
      if (res?.settings) {
        const saved = {
          ...res.settings,
          maxFailedAttempts: String(res.settings.maxFailedAttempts ?? 5),
          lockoutMinutes: String(res.settings.lockoutMinutes ?? 15),
          inactivityTimeoutMinutes: String(res.settings.inactivityTimeoutMinutes ?? 30),
          collegeAttendanceThresholdPct: String(res.settings.collegeAttendanceThresholdPct ?? 75),
          teacherAttendanceEditHours: String(res.settings.teacherAttendanceEditHours ?? 24),
          defaultLateFeePerDay: String(res.settings.defaultLateFeePerDay ?? 50)
        };
        hydratedScopeRef.current = `${activeBranchId || 'ALL'}:${JSON.stringify(res.settings)}`;
        setSettings(saved);
        setSavedSnapshot(saved);
      }
      setIsEditing(false);
      const msg = res?.message || 'Settings saved successfully.';
      setSaveBanner({ ok: true, text: msg });
      onNotify?.(`✅ ${msg}`);
    } catch (e: any) {
      const errMsg = typeof e === 'string' ? e : e?.message || 'Failed to save settings.';
      setSaveBanner({ ok: false, text: errMsg });
      onNotify?.(`⚠️ ${errMsg}`);
    }
  };

  const handleReopenYear = async () => {
    if (!reopenReason.trim()) {
      onNotify?.('⚠️ Mandatory audit reason is required to reopen a closed academic year.');
      return;
    }
    try {
      const res = await api.reopenAcademicYear({
        branchId: selectedBranchId || branches[0]?.id,
        academicYearName: closedYear,
        reason: reopenReason.trim()
      });
      setReopenReason('');
      onNotify?.(`✅ ${res.message}`);
    } catch (e: any) {
      onNotify?.(`⚠️ ${e.message || 'Failed to reopen academic year.'}`);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      {/* Active Scope Banner */}
      <View
        style={{
          backgroundColor: isBranchScoped ? '#EFF6FF' : '#F8FAFC',
          borderWidth: 1,
          borderColor: isBranchScoped ? '#93C5FD' : '#CBD5E1',
          borderRadius: 10,
          paddingHorizontal: 14,
          paddingVertical: 10,
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: '800', color: isBranchScoped ? '#1D4ED8' : '#0F172A' }}>
          {isBranchScoped && activeBranch
            ? `Viewing Settings for: ${activeBranch.name} (${activeBranch.code})`
            : 'Viewing Global Settings (All Branches)'}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {loadingSettings ? <Text style={{ fontSize: 11.5, color: '#64748B', fontWeight: '700' }}>Loading...</Text> : null}
          {!isEditing ? (
            <TouchableOpacity
              style={s.secondaryBtn}
              onPress={() => {
                setSavedSnapshot(settings);
                setSaveBanner(null);
                setIsEditing(true);
              }}
            >
              <Text style={s.secondaryBtnText}>Edit</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      {saveBanner && (
        <View
          style={{
            backgroundColor: saveBanner.ok ? '#ECFDF5' : '#FEF2F2',
            borderWidth: 1,
            borderColor: saveBanner.ok ? '#86EFAC' : '#FECACA',
            borderRadius: 8,
            padding: 10
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: saveBanner.ok ? '#15803D' : '#DC2626' }}>
            {saveBanner.ok ? '✓ ' : '! '}
            {saveBanner.text}
          </Text>
        </View>
      )}

      {!isEditing ? (
        <View style={{ gap: 14 }}>
          <View style={s.card}>
            <Text style={s.cardTitle}>1. Academic Session &amp; Rollover Governance</Text>
            <View style={s.row3}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Active Academic Year</Text>
                <Text style={s.readOnlyVal}>{settings.activeAcademicYear || '2026-2027'}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Session Start Month</Text>
                <Text style={s.readOnlyVal}>{settings.sessionStartMonth || 'June 2026'}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Session End Month</Text>
                <Text style={s.readOnlyVal}>{settings.sessionEndMonth || 'March 2027'}</Text>
              </View>
            </View>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>2. Global Security &amp; Authentication Policy</Text>
            <View style={s.row3}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Max Failed Login Attempts</Text>
                <Text style={s.readOnlyVal}>{settings.maxFailedAttempts || '5'}</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Lockout Duration</Text>
                <Text style={s.readOnlyVal}>{settings.lockoutMinutes || '15'} mins</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Inactivity Timeout</Text>
                <Text style={s.readOnlyVal}>{settings.inactivityTimeoutMinutes || '30'} mins</Text>
              </View>
            </View>
            <Text style={s.sub}>
              Force Password Reset on First Login: {settings.forcePasswordResetFirstLogin ? 'Enabled' : 'Disabled'}
            </Text>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>3. Cross-Branch Attendance, Grading &amp; Fee Defaults</Text>
            <View style={s.row3}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>College Attendance Shortage %</Text>
                <Text style={s.readOnlyVal}>{settings.collegeAttendanceThresholdPct || '75'}%</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Teacher Edit Window</Text>
                <Text style={s.readOnlyVal}>{settings.teacherAttendanceEditHours || '24'} hours</Text>
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Default Late Fee / Day</Text>
                <Text style={s.readOnlyVal}>₹{settings.defaultLateFeePerDay || '50'}</Text>
              </View>
            </View>
            <Text style={s.label}>Partial Payment Priority Order</Text>
            <Text style={s.readOnlyVal}>{settings.paymentPriorityOrder || 'Fines -> Tuition -> Transport -> Hostel'}</Text>
          </View>

          <View style={s.card}>
            <Text style={s.cardTitle}>4. Global Communication, Localization &amp; Module Switches</Text>
            <Text style={s.label}>Enabled Regional Languages</Text>
            <Text style={s.readOnlyVal}>{(settings.enabledLanguages || []).join(', ') || 'English'}</Text>
            <View style={[s.row2, { marginTop: 8 }]}>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>DLT SMS Sender ID</Text>
                <Text style={s.readOnlyVal}>{settings.dltSenderId || 'SKANDA'}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.label}>WhatsApp Business Gateway</Text>
                <Text style={s.readOnlyVal}>{settings.whatsappGatewayEnabled ? 'Active' : 'Paused'}</Text>
              </View>
            </View>
            <Text style={[s.label, { marginTop: 8 }]}>Enabled Platform Modules</Text>
            <Text style={s.readOnlyVal}>
              {[
                ['library', 'Library'],
                ['transport', 'Transport'],
                ['hostel', 'Hostel'],
                ['ptm', 'PTM'],
                ['aiCopilot', 'AI Copilot'],
                ['placements', 'Placements']
              ]
                .filter(([k]) => settings.modules?.[k] !== false)
                .map(([, lbl]) => lbl)
                .join(', ') || 'None'}
            </Text>
          </View>
        </View>
      ) : (
        <>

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
        <View style={s.row3}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Active Academic Year</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. 2026-2027"
              placeholderTextColor="#94A3B8"
              value={String(settings.activeAcademicYear ?? '')}
              onChangeText={(v) => setSettings({ ...settings, activeAcademicYear: v })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Session Start Month</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. June 2026"
              placeholderTextColor="#94A3B8"
              value={String(settings.sessionStartMonth ?? '')}
              onChangeText={(v) => setSettings({ ...settings, sessionStartMonth: v })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Session End Month</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. March 2027"
              placeholderTextColor="#94A3B8"
              value={String(settings.sessionEndMonth ?? '')}
              onChangeText={(v) => setSettings({ ...settings, sessionEndMonth: v })}
            />
          </View>
        </View>
        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Closed Academic Year (to Reopen)</Text>
            <TextInput style={s.input} placeholder="e.g. 2025-2026" placeholderTextColor="#94A3B8" value={closedYear} onChangeText={setClosedYear} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>Mandatory Audit Reason *</Text>
            <TextInput
              style={s.input}
              value={reopenReason}
              onChangeText={setReopenReason}
              placeholder="e.g. Board mark revaluation correction approved..."
              placeholderTextColor="#94A3B8"
            />
          </View>
        </View>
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
              placeholder="e.g. 5"
              placeholderTextColor="#94A3B8"
              value={String(settings.maxFailedAttempts ?? '')}
              onChangeText={(v) => setSettings({ ...settings, maxFailedAttempts: v.replace(/\D/g, '') })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Lockout Duration (mins)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              placeholder="e.g. 15"
              placeholderTextColor="#94A3B8"
              value={String(settings.lockoutMinutes ?? '')}
              onChangeText={(v) => setSettings({ ...settings, lockoutMinutes: v.replace(/\D/g, '') })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Inactivity Timeout (mins)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              placeholder="e.g. 30"
              placeholderTextColor="#94A3B8"
              value={String(settings.inactivityTimeoutMinutes ?? '')}
              onChangeText={(v) => setSettings({ ...settings, inactivityTimeoutMinutes: v.replace(/\D/g, '') })}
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
              placeholder="e.g. 75"
              placeholderTextColor="#94A3B8"
              value={String(settings.collegeAttendanceThresholdPct ?? '')}
              onChangeText={(v) => setSettings({ ...settings, collegeAttendanceThresholdPct: v.replace(/\D/g, '') })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Teacher Edit Window (hours)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              placeholder="e.g. 24"
              placeholderTextColor="#94A3B8"
              value={String(settings.teacherAttendanceEditHours ?? '')}
              onChangeText={(v) => setSettings({ ...settings, teacherAttendanceEditHours: v.replace(/\D/g, '') })}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <Text style={s.label}>Default Late Fee / Day (₹)</Text>
            <TextInput
              style={s.input}
              keyboardType="numeric"
              placeholder="e.g. 50"
              placeholderTextColor="#94A3B8"
              value={String(settings.defaultLateFeePerDay ?? '')}
              onChangeText={(v) => setSettings({ ...settings, defaultLateFeePerDay: v.replace(/\D/g, '') })}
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

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <TouchableOpacity
            style={[s.primaryBtn, { opacity: savingSettings ? 0.7 : 1 }]}
            onPress={handleSaveSettings}
            disabled={savingSettings}
          >
            <Text style={s.primaryBtnText}>
              {savingSettings
                ? 'Saving...'
                : isBranchScoped
                ? 'Save Branch Settings'
                : 'Save Global Settings'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.secondaryBtn}
            disabled={savingSettings}
            onPress={() => {
              if (savedSnapshot) setSettings(savedSnapshot);
              setSaveBanner(null);
              setIsEditing(false);
            }}
          >
            <Text style={s.secondaryBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
      </>
      )}
    </View>
  );
};

export const AuditAnalyticsPanel: React.FC = () => {
  const dispatch = useAppDispatch();
  const branches = useAppSelector((s) => s.branch.branches);
  const activeBranchId = useAppSelector((s) => s.branch.activeSuperAdminBranchId) || 'ALL';
  const metrics = useAppSelector((s) => s.superAdmin.auditMetrics);
  const events = useAppSelector((s) => s.superAdmin.auditLogs);
  const loading = useAppSelector((s) => s.superAdmin.loadingFlags.audit);
  const storeError = useAppSelector((s) => s.superAdmin.error);

  const [branchId, setBranchId] = useState(activeBranchId || 'ALL');
  const [institutionType, setInstitutionType] = useState<'ALL' | 'SCHOOL' | 'COLLEGE'>('ALL');
  const [fromDate, setFromDate] = useState('2026-01-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [category, setCategory] = useState('All');
  const [hasApplied, setHasApplied] = useState(false);
  const [filterError, setFilterError] = useState('');

  useEffect(() => {
    setBranchId(activeBranchId || 'ALL');
  }, [activeBranchId]);

  useEffect(() => {
    if (storeError) setFilterError(storeError);
  }, [storeError]);

  const loadAnalytics = useCallback(
    (force = false) => {
      if (fromDate && toDate && fromDate > toDate) {
        setFilterError('From Date cannot be later than To Date.');
        return;
      }
      setFilterError('');
      setHasApplied(true);
      void dispatch(
        fetchAuditAnalytics({
          branchId,
          institutionType,
          fromDate,
          toDate,
          category,
          force
        })
      );
    },
    [dispatch, branchId, institutionType, fromDate, toDate, category]
  );

  const handleClearFilters = () => {
    setBranchId(activeBranchId || 'ALL');
    setInstitutionType('ALL');
    setFromDate('2026-01-01');
    setToDate('2026-12-31');
    setCategory('All');
    setFilterError('');
    setHasApplied(false);
  };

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
        <Text style={s.cardTitle}>Cross-Branch Analytics &amp; Audit Filters</Text>
        {!!filterError && (
          <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700', marginBottom: 8 }}>! {filterError}</Text>
        )}

        <View style={s.row2}>
          <View style={{ flex: 1 }}>
            <DateInput label="From Date" value={fromDate} onChangeText={setFromDate} />
          </View>
          <View style={{ flex: 1 }}>
            <DateInput label="To Date" value={toDate} onChangeText={setToDate} />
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
                  <Text style={[s.chipText, institutionType === t && s.chipTextActive]}>
                    {t === 'ALL' ? 'Both' : t === 'SCHOOL' ? 'School' : 'College'}
                  </Text>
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

        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: '#E2E8F0'
          }}
        >
          {hasApplied && (
            <TouchableOpacity style={s.secondaryBtn} onPress={handleClearFilters}>
              <Text style={s.secondaryBtnText}>Clear Filters</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={[s.secondaryBtn, !hasApplied && { opacity: 0.5 }]}
            onPress={handleExportCsv}
            disabled={!hasApplied}
          >
            <Text style={s.secondaryBtnText}>Export CSV</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.secondaryBtn, !hasApplied && { opacity: 0.5 }]}
            disabled={!hasApplied}
            onPress={() => {
              printStructuredReport({
                title: 'System Audit Logs Report',
                subtitle: `Events: ${(events || []).length}`,
                branchName: activeBranchId && activeBranchId !== 'ALL' ? activeBranchId : 'All Branches',
                landscape: true,
                columns: ['Timestamp', 'Actor', 'Module', 'Action', 'Status'],
                rows: (events || []).map((ev: any) => [
                  ev.createdAt ? new Date(ev.createdAt).toLocaleString('en-IN') : '—',
                  `${ev.actorName || 'System'} (${ev.actorRole || '—'})`,
                  ev.module || '—',
                  ev.action || '—',
                  ev.status || 'INFO'
                ])
              });
            }}
          >
            <Text style={s.secondaryBtnText}>🖨️ Print</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.primaryBtn, { minWidth: 128, minHeight: 38, justifyContent: 'center', alignItems: 'center' }, loading && { opacity: 0.75 }]}
            onPress={() => loadAnalytics(true)}
            disabled={loading}
          >
            <Text style={s.primaryBtnText}>{loading ? 'Applying...' : 'Apply Filters'}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {!hasApplied ? (
        <View style={[s.card, { paddingVertical: 40, alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: '#334155', textAlign: 'center' }}>
            Select your filters and click Apply Filters to view results
          </Text>
          <Text style={{ fontSize: 12.5, color: '#64748B', marginTop: 4, textAlign: 'center' }}>
            Choose a date range, campus branch, institution type, or action category above.
          </Text>
        </View>
      ) : (
        <>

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
      <View
        style={[
          s.card,
          {
            width: '100%',
            alignSelf: 'stretch',
            minHeight: Platform.OS === 'web' ? ('55vh' as any) : 480,
          }
        ]}
      >
        <View style={{ flexShrink: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <Text style={[s.cardTitle, { marginBottom: 0 }]}>📜 Timestamped Audit Trail ({events.length} Events)</Text>
          {loading ? <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>Updating...</Text> : null}
        </View>
        <View style={{ flex: 1, minHeight: 380, justifyContent: events.length === 0 ? 'center' : 'flex-start' }}>
          {events.length === 0 ? (
            <Text style={[s.sub, { textAlign: 'center' }]}>
              {loading ? 'Loading audit events...' : 'No audit events match the selected filters.'}
            </Text>
          ) : (
            <ScrollView nestedScrollEnabled style={{ maxHeight: 420, opacity: loading ? 0.65 : 1 }}>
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
      </>
      )}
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
  readOnlyVal: { fontSize: 13.5, fontWeight: '700', color: '#0F172A', backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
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
