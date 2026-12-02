import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Modal,
  Platform
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';
import { borderRadius, shadows } from '../theme/theme';

interface SeedableTable {
  key: string;
  label: string;
  category: string;
  currentCount: number;
  defaultCount: number;
  dependencies: string[];
}

export const SetupSuperAdminScreen: React.FC<{ onSetupComplete?: () => void }> = ({ onSetupComplete }) => {
  const { navigateTo, portalLogout } = useAuth();

  // Step 1: Master Credentials Gate
  const [unlocked, setUnlocked] = useState(false);
  const [setupToken, setSetupToken] = useState('');
  const [setupUser, setSetupUser] = useState('');
  const [setupPass, setSetupPass] = useState('');
  const [showSetupPass, setShowSetupPass] = useState(false);
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [unlockError, setUnlockError] = useState('');

  // Global Console Toast
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Panel 1: Super Admin Account (Create / Edit)
  const [hasSuperAdmin, setHasSuperAdmin] = useState(false);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Panel 2: One-Click Dummy Data Seeder
  const [tables, setTables] = useState<SeedableTable[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [countMap, setCountMap] = useState<Record<string, string>>({});
  const [bulkCount, setBulkCount] = useState('10');
  const [loadingTables, setLoadingTables] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedSummary, setSeedSummary] = useState<Array<{ tableKey: string; label: string; insertedCount: number; totalNow: number }> | null>(null);

  // Panel 3: One-Click Database Reset (Danger Zone)
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');

  const fetchTables = async (token: string, preserveSelections = false) => {
    setLoadingTables(true);
    try {
      const res = await api.getSeedableTables(token);
      const list: SeedableTable[] = res?.tables || [];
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
      setToast({ type: 'err', text: e.message || 'Failed to load database tables.' });
    } finally {
      setLoadingTables(false);
    }
  };

  useEffect(() => {
    if (unlocked && setupToken) {
      fetchTables(setupToken, false);
    }
  }, [unlocked, setupToken]);

  const handleUnlock = async () => {
    setUnlockError('');
    if (!setupUser.trim() || !setupPass) {
      setUnlockError('Setup Username and Setup Password are required.');
      return;
    }
    setUnlockLoading(true);
    try {
      const res = await api.verifySetupKey(setupUser.trim(), setupPass);
      if (res?.unlocked && res?.setupToken) {
        setSetupToken(res.setupToken);
        setHasSuperAdmin(Boolean(res.hasSuperAdmin));
        if (res.superAdmin) {
          setFullName(res.superAdmin.fullName || '');
          setEmail(res.superAdmin.email || '');
          setPhone(res.superAdmin.phone || '');
        } else {
          setFullName('');
          setEmail('');
          setPhone('');
        }
        setPassword('');
        setConfirmPassword('');
        setSeedSummary(null);
        setToast(null);
        setUnlocked(true);
      }
    } catch (e: any) {
      setUnlockError(e.message || 'Invalid setup credentials');
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleLockAndExit = () => {
    setUnlocked(false);
    setSetupToken('');
    setSetupPass('');
    setToast(null);
    setSeedSummary(null);
  };

  const handleSaveSuperAdmin = async () => {
    setToast(null);
    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setToast({ type: 'err', text: 'Full Name, Official Email, and 10-Digit Phone Number are required.' });
      return;
    }
    if (!hasSuperAdmin) {
      if (!password || password.length < 6) {
        setToast({ type: 'err', text: 'Password must be at least 6 characters.' });
        return;
      }
      if (password !== confirmPassword) {
        setToast({ type: 'err', text: 'Passwords do not match.' });
        return;
      }
    } else if (password && password.length < 6) {
      setToast({ type: 'err', text: 'New password must be at least 6 characters.' });
      return;
    }

    setSavingAdmin(true);
    try {
      if (!hasSuperAdmin) {
        const res = await api.createSuperAdmin(setupToken, {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim(),
          password
        });
        setHasSuperAdmin(true);
        if (res?.user) {
          setFullName(res.user.fullName || fullName.trim());
          setEmail(res.user.email || email.trim());
          setPhone(res.user.phone || phone.trim());
        }
        setPassword('');
        setConfirmPassword('');
        onSetupComplete?.();
        setToast({ type: 'ok', text: '✅ Super Admin account created successfully!' });
        await fetchTables(setupToken, true);
      } else {
        const payload: any = {
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim()
        };
        if (password.trim()) payload.password = password;
        const res = await api.updateSuperAdmin(setupToken, payload);
        if (res?.user) {
          setFullName(res.user.fullName || fullName.trim());
          setEmail(res.user.email || email.trim());
          setPhone(res.user.phone || phone.trim());
        }
        setPassword('');
        setConfirmPassword('');
        setToast({ type: 'ok', text: '✅ Super Admin account updated successfully!' });
      }
    } catch (e: any) {
      setToast({ type: 'err', text: e.message || 'Failed to save Super Admin account.' });
    } finally {
      setSavingAdmin(false);
    }
  };

  const selectedTables = tables.filter((t) => selectedMap[t.key]);

  const handleSelectAll = () => {
    const next: Record<string, boolean> = {};
    tables.forEach((t) => { next[t.key] = true; });
    setSelectedMap(next);
  };

  const handleDeselectAll = () => {
    const next: Record<string, boolean> = {};
    tables.forEach((t) => { next[t.key] = false; });
    setSelectedMap(next);
  };

  const handleApplyBulkCount = () => {
    const parsed = Math.max(1, Math.min(500, parseInt(bulkCount, 10) || 10));
    setBulkCount(String(parsed));
    setCountMap((prev) => {
      const next = { ...prev };
      tables.forEach((t) => {
        if (selectedMap[t.key]) next[t.key] = String(parsed);
      });
      return next;
    });
  };

  const handleSeedDummyData = async () => {
    if (selectedTables.length === 0) {
      setToast({ type: 'err', text: 'Please select at least one table to seed.' });
      return;
    }
    const selections = selectedTables.map((t) => ({
      tableKey: t.key,
      count: Math.max(1, Math.min(500, parseInt(countMap[t.key] || String(t.defaultCount || 5), 10) || 5))
    }));
    setSeeding(true);
    setToast(null);
    setSeedSummary(null);
    try {
      const res = await api.seedDummyData(selections, setupToken);
      const sum = res?.summary || [];
      setSeedSummary(sum);
      await fetchTables(setupToken, true);
      const totalInserted = sum.reduce((a: number, b: any) => a + (b.insertedCount || 0), 0);
      setToast({ type: 'ok', text: `✅ Inserted ${totalInserted} dummy records across ${sum.length} tables.` });
    } catch (e: any) {
      setToast({ type: 'err', text: e.message || 'Failed to seed dummy data.' });
    } finally {
      setSeeding(false);
    }
  };

  const handleResetDatabase = async () => {
    if (resetConfirmText.trim() !== 'RESET') {
      setResetError('Please type RESET exactly to confirm.');
      return;
    }
    setResetting(true);
    setResetError('');
    try {
      await api.resetDatabase(setupToken);
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem('skanda_token');
        window.localStorage.removeItem('skanda_portal_token');
        window.localStorage.removeItem('skanda_active_branch_id');
        window.localStorage.removeItem('skanda_preselected_branch_id');
      }
      portalLogout();
      setResetModalOpen(false);
      setHasSuperAdmin(false);
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setConfirmPassword('');
      setSeedSummary(null);
      setToast({ type: 'ok', text: '✅ All database tables wiped. You can now create a fresh Super Admin account.' });
      await fetchTables(setupToken, true);
    } catch (e: any) {
      setResetError(e.message || 'Failed to reset database.');
    } finally {
      setResetting(false);
    }
  };

  // STEP 1 — Master Credentials Login Card
  if (!unlocked) {
    return (
      <ScrollView contentContainerStyle={s.gatePage}>
        <View style={s.gateCard}>
          <View style={s.brandRow}>
            <SchoolLogoBadge size={44} />
            <View style={{ flex: 1 }}>
              <Text style={s.brandTitle}>Skanda International School</Text>
              <Text style={s.brandSub}>SYSTEM CONSOLE • MASTER BOOTSTRAP GATE</Text>
            </View>
          </View>

          <View style={s.stepBadge}>
            <Text style={s.stepBadgeText}>Step 1 — Master Credentials Authentication</Text>
          </View>

          {!!unlockError && (
            <View style={s.errBox}>
              <Text style={s.errText}>⚠️ {unlockError}</Text>
            </View>
          )}

          <View style={{ gap: 10 }}>
            <Text style={s.label}>Setup Username *</Text>
            <TextInput
              style={s.input}
              value={setupUser}
              onChangeText={setSetupUser}
              placeholder="Enter master setup username"
              autoCapitalize="none"
              autoComplete="off"
            />

            <Text style={s.label}>Setup Password *</Text>
            <View style={s.pwdRow}>
              <TextInput
                style={s.pwdInput}
                value={setupPass}
                onChangeText={setSetupPass}
                placeholder="Enter master setup password"
                secureTextEntry={!showSetupPass}
                autoComplete="off"
              />
              <TouchableOpacity onPress={() => setShowSetupPass((v) => !v)}>
                <Text style={s.eyeText}>{showSetupPass ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={s.primaryBtn} onPress={handleUnlock} disabled={unlockLoading}>
              <Text style={s.primaryBtnText}>
                {unlockLoading ? 'Verifying...' : 'Unlock System Console ➜'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.linkBtn} onPress={() => navigateTo('/login', { replace: true })}>
              <Text style={s.linkBtnText}>Go to Portal Login ➜</Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>
    );
  }

  // STEP 2 — Unlocked System Console (3 Clean Panels)
  return (
    <ScrollView contentContainerStyle={s.consolePage}>
      <View style={s.consoleWrap}>
        {/* Top Console Header */}
        <View style={s.consoleHeader}>
          <View style={s.brandRowNoMb}>
            <SchoolLogoBadge size={40} />
            <View>
              <Text style={s.brandTitle}>Skanda System Console</Text>
              <Text style={s.brandSub}>SUPER ADMIN SETUP • DUMMY SEEDER • FACTORY RESET</Text>
            </View>
          </View>
          <View style={s.headerActions}>
            <TouchableOpacity style={s.outlineBtn} onPress={() => navigateTo('/login', { replace: true })}>
              <Text style={s.outlineBtnText}>Go to Portal Login ➜</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.lockExitBtn} onPress={handleLockAndExit}>
              <Text style={s.lockExitBtnText}>🔒 Lock & Exit</Text>
            </TouchableOpacity>
          </View>
        </View>

        {!!toast && (
          <View style={toast.type === 'ok' ? s.okBox : s.errBox}>
            <Text style={toast.type === 'ok' ? s.okText : s.errText}>{toast.text}</Text>
          </View>
        )}

        {/* PANEL 1: Super Admin Account (Create / Edit) */}
        <View style={s.panelCard}>
          <View style={s.panelHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.panelTitle}>
                {hasSuperAdmin ? '1. Edit Super Admin Account' : '1. Create Super Admin Account'}
              </Text>
              <Text style={s.panelSub}>
                {hasSuperAdmin
                  ? 'Update the active Super Admin profile. Leave password blank to keep current password.'
                  : 'No Super Admin exists yet. Create the primary Super Admin account to unlock portal logins.'}
              </Text>
            </View>
            <View style={[s.statusPill, hasSuperAdmin ? s.statusPillActive : s.statusPillWarn]}>
              <Text style={[s.statusPillText, hasSuperAdmin ? s.statusPillTextActive : s.statusPillTextWarn]}>
                {hasSuperAdmin ? 'Initialized' : 'Setup Required'}
              </Text>
            </View>
          </View>

          <View style={s.formGrid}>
            <View style={s.formField}>
              <Text style={s.label}>Full Name *</Text>
              <TextInput
                style={s.input}
                value={fullName}
                onChangeText={setFullName}
                placeholder="e.g. Dr. Ramesh Rao"
              />
            </View>
            <View style={s.formField}>
              <Text style={s.label}>Official Email *</Text>
              <TextInput
                style={s.input}
                value={email}
                onChangeText={setEmail}
                placeholder="superadmin@skanda.edu.in"
                autoCapitalize="none"
                keyboardType="email-address"
              />
            </View>
            <View style={s.formField}>
              <Text style={s.label}>10-Digit Phone *</Text>
              <TextInput
                style={s.input}
                value={phone}
                onChangeText={setPhone}
                placeholder="10-digit mobile number"
                keyboardType="numeric"
                maxLength={10}
              />
            </View>
            <View style={s.formField}>
              <Text style={s.label}>
                {hasSuperAdmin ? 'New Password (leave blank to keep current)' : 'Password *'}
              </Text>
              <View style={s.pwdRow}>
                <TextInput
                  style={s.pwdInput}
                  value={password}
                  onChangeText={setPassword}
                  placeholder={hasSuperAdmin ? 'Optional new password' : 'Min 6 characters'}
                  secureTextEntry={!showPwd}
                  autoComplete="new-password"
                />
                <TouchableOpacity onPress={() => setShowPwd((v) => !v)}>
                  <Text style={s.eyeText}>{showPwd ? 'Hide' : 'Show'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {!hasSuperAdmin && (
              <View style={s.formField}>
                <Text style={s.label}>Confirm Password *</Text>
                <TextInput
                  style={s.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="Re-enter password"
                  secureTextEntry={!showPwd}
                  autoComplete="new-password"
                />
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[s.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 20 }]}
            onPress={handleSaveSuperAdmin}
            disabled={savingAdmin}
          >
            <Text style={s.primaryBtnText}>
              {savingAdmin
                ? 'Saving...'
                : hasSuperAdmin
                ? 'Update Super Admin Account'
                : 'Create Super Admin Account'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* PANEL 2: One-Click Dummy Data Seeder */}
        <View style={s.panelCard}>
          <View style={s.panelHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.panelTitle}>2. One-Click Dummy Data Seeder</Text>
              <Text style={s.panelSub}>
                Select tables and row counts to insert realistic Indian school/college dummy data in dependency-safe order.
              </Text>
            </View>
            <TouchableOpacity style={s.outlineBtn} onPress={() => fetchTables(setupToken, true)}>
              <Text style={s.outlineBtnText}>↻ Refresh Counts</Text>
            </TouchableOpacity>
          </View>

          <View style={s.controlsBar}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity style={s.outlineBtn} onPress={handleSelectAll}>
                <Text style={s.outlineBtnText}>Select All</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.outlineBtn} onPress={handleDeselectAll}>
                <Text style={s.outlineBtnText}>Deselect All</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={s.bulkLabel}>Set Count for All Selected:</Text>
              <TextInput
                style={s.bulkInput}
                keyboardType="numeric"
                value={bulkCount}
                onChangeText={setBulkCount}
                placeholder="10"
              />
              <TouchableOpacity style={s.applyBtn} onPress={handleApplyBulkCount}>
                <Text style={s.applyBtnText}>Apply to All</Text>
              </TouchableOpacity>
            </View>
          </View>

          {seedSummary && seedSummary.length > 0 && (
            <View style={s.summaryBanner}>
              <Text style={s.summaryTitle}>
                ✅ Seeding Summary — {seedSummary.reduce((a, b) => a + b.insertedCount, 0)} rows inserted:
              </Text>
              <View style={s.summaryChips}>
                {seedSummary.map((item) => (
                  <View key={item.tableKey} style={s.summaryChip}>
                    <Text style={s.summaryChipText}>
                      {item.label}: +{item.insertedCount} (Now: {item.totalNow})
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          )}

          {loadingTables && tables.length === 0 ? (
            <View style={{ paddingVertical: 28, alignItems: 'center', gap: 8 }}>
              <ActivityIndicator color="#1D4ED8" />
              <Text style={{ fontSize: 13, color: '#64748B' }}>Loading database tables...</Text>
            </View>
          ) : (
            <ScrollView style={s.checklistScroll} contentContainerStyle={{ gap: 8, paddingBottom: 6 }} nestedScrollEnabled>
              {tables.map((t) => {
                const checked = !!selectedMap[t.key];
                return (
                  <View key={t.key} style={[s.tableRow, checked && s.tableRowActive]}>
                    <TouchableOpacity
                      style={s.rowLeft}
                      onPress={() => setSelectedMap((prev) => ({ ...prev, [t.key]: !prev[t.key] }))}
                      activeOpacity={0.75}
                    >
                      <View style={[s.checkbox, checked && s.checkboxChecked]}>
                        {checked && <Text style={s.checkmark}>✓</Text>}
                      </View>
                      <View style={{ flex: 1 }}>
                        <View style={s.labelRow}>
                          <Text style={s.tableLabel}>{t.label}</Text>
                          <View style={s.categoryBadge}>
                            <Text style={s.categoryText}>{t.category}</Text>
                          </View>
                          <View style={s.countBadge}>
                            <Text style={s.countBadgeText}>Current: {t.currentCount}</Text>
                          </View>
                        </View>
                      </View>
                    </TouchableOpacity>
                    <View style={s.rowRight}>
                      <Text style={s.rowsLabel}>Rows</Text>
                      <TextInput
                        style={[s.rowCountInput, !checked && s.rowCountInputDisabled]}
                        editable={checked && !seeding}
                        keyboardType="numeric"
                        value={countMap[t.key] ?? String(t.defaultCount || 5)}
                        onChangeText={(val) => setCountMap((prev) => ({ ...prev, [t.key]: val }))}
                      />
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          )}

          <View style={s.seederFooter}>
            <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
              {selectedTables.length} table(s) selected
            </Text>
            <TouchableOpacity
              style={[s.primaryBtn, { paddingHorizontal: 18 }, (seeding || selectedTables.length === 0) && { opacity: 0.65 }]}
              onPress={handleSeedDummyData}
              disabled={seeding || selectedTables.length === 0}
            >
              {seeding ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={s.primaryBtnText}>Seeding selected tables...</Text>
                </View>
              ) : (
                <Text style={s.primaryBtnText}>Insert Dummy Data into DB</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* PANEL 3: One-Click Database Reset (Danger Zone) */}
        <View style={[s.panelCard, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}>
          <Text style={[s.panelTitle, { color: '#991B1B' }]}>3. Danger Zone: Factory Reset Database</Text>
          <Text style={[s.panelSub, { color: '#B91C1C' }]}>
            Truncate every table in MySQL, clear local auth tokens, reset Super Admin status, and refresh all table counts to 0.
          </Text>
          <TouchableOpacity
            style={s.dangerBtn}
            onPress={() => {
              setResetConfirmText('');
              setResetError('');
              setResetModalOpen(true);
            }}
          >
            <Text style={s.dangerBtnText}>🗑️ Clear All Database Data</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* RESET Confirmation Modal */}
      <Modal visible={resetModalOpen} transparent animationType="fade" onRequestClose={() => setResetModalOpen(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={{ fontSize: 17, fontWeight: '900', color: '#991B1B', marginBottom: 6 }}>
              ⚠️ Confirm Factory Reset
            </Text>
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
                style={[s.dangerBtn, { marginTop: 0, opacity: resetting ? 0.65 : 1 }]}
                onPress={handleResetDatabase}
              >
                <Text style={s.dangerBtnText}>{resetting ? 'Resetting...' : 'Confirm Factory Reset'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.outlineBtn} onPress={() => setResetModalOpen(false)}>
                <Text style={s.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const s = StyleSheet.create({
  gatePage: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 20, backgroundColor: '#F4F7FB' },
  gateCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: 28,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    ...shadows.modal
  },
  consolePage: { flexGrow: 1, alignItems: 'center', padding: 20, backgroundColor: '#F4F7FB' },
  consoleWrap: { width: '100%', maxWidth: 960, gap: 16 },
  consoleHeader: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: 18,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12
  },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  brandRowNoMb: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandTitle: { fontSize: 18, fontWeight: '900', color: '#0F172A' },
  brandSub: { fontSize: 11, fontWeight: '800', color: '#1D4ED8', letterSpacing: 0.6 },
  stepBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 16
  },
  stepBadgeText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
  panelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    gap: 12
  },
  panelHeaderRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
  panelTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A' },
  panelSub: { fontSize: 12, color: '#475569', marginTop: 2, lineHeight: 17 },
  statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1 },
  statusPillActive: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  statusPillWarn: { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  statusPillText: { fontSize: 11, fontWeight: '800' },
  statusPillTextActive: { color: '#047857' },
  statusPillTextWarn: { color: '#B45309' },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  formField: { flex: 1, minWidth: 230, gap: 6 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF'
  },
  pwdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    backgroundColor: '#FFFFFF'
  },
  pwdInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: '#0F172A' },
  eyeText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8', paddingLeft: 8 },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    marginTop: 4
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  linkBtn: { alignItems: 'center', paddingVertical: 8 },
  linkBtnText: { fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
  outlineBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    backgroundColor: '#FFFFFF',
    justifyContent: 'center'
  },
  outlineBtnText: { fontSize: 12, fontWeight: '800', color: '#1D4ED8' },
  lockExitBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC'
  },
  lockExitBtnText: { fontSize: 12, fontWeight: '800', color: '#334155' },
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
  applyBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8 },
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
  checklistScroll: {
    maxHeight: 360,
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
  tableRowActive: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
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
  countBadge: { backgroundColor: '#F1F5F9', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 2 },
  countBadgeText: { fontSize: 10, fontWeight: '700', color: '#334155' },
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
  rowCountInputDisabled: { borderColor: '#CBD5E1', backgroundColor: '#F1F5F9', color: '#94A3B8' },
  seederFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 4
  },
  dangerBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
    alignSelf: 'flex-start',
    marginTop: 4
  },
  dangerBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  errBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 10, borderRadius: 10 },
  errText: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
  okBox: { backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', padding: 10, borderRadius: 10 },
  okText: { color: '#047857', fontSize: 12, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 22,
    borderWidth: 1,
    borderColor: '#FECACA'
  }
});

export default SetupSuperAdminScreen;
