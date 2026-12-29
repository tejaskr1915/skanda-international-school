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
import api, { setActiveBranchId as persistBranchId } from '../services/api';
import { useAppDispatch } from '../store/hooks';
import { logoutUser, setHasSuperAdmin as setReduxHasSuperAdmin } from '../store/slices/authSlice';
import { clearToken, getSetupToken, setActiveBranchId, setSetupToken } from '../services/tokenManager';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';
import { PasswordInput } from '../components/PasswordInput';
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
  const dispatch = useAppDispatch();
  const { navigateTo, portalLogout } = useAuth();

  // System Console Authentication Gate
  const [hydratingSetup, setHydratingSetup] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [setupToken, setSetupTokenState] = useState('');
  const [setupUser, setSetupUser] = useState('');
  const [setupPass, setSetupPass] = useState('');
  const [unlockLoading, setUnlockLoading] = useState(false);
  const [unlockError, setUnlockError] = useState('');
  const [unlockNotice, setUnlockNotice] = useState('');

  // Global Console Toast
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Panel 1: Super Admin Account (Create / Edit)
  const [hasSuperAdmin, setHasSuperAdmin] = useState(false);
  const [isEditingSuperAdmin, setIsEditingSuperAdmin] = useState(false);
  const [savedProfile, setSavedProfile] = useState<{ fullName: string; email: string; phone: string }>({
    fullName: '',
    email: '',
    phone: ''
  });
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [savingAdmin, setSavingAdmin] = useState(false);

  // Panel 2 & 3 visibility toggle (Reset Box)
  const [showResetTools, setShowResetTools] = useState(false);

  // Panel 2: One-Click Dummy Data Seeder
  const [seederModalOpen, setSeederModalOpen] = useState(false);
  const [tables, setTables] = useState<SeedableTable[]>([]);
  const [selectedMap, setSelectedMap] = useState<Record<string, boolean>>({});
  const [countMap, setCountMap] = useState<Record<string, string>>({});
  const [bulkCount, setBulkCount] = useState('10');
  const [loadingTables, setLoadingTables] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedSummary, setSeedSummary] = useState<Array<{ tableKey: string; label: string; insertedCount: number; totalNow: number }> | null>(null);

  // Panel 3: One-Click Database Reset (Danger Zone)
  const [resetModalOpen, setResetModalOpen] = useState(false);
  const [resetUsername, setResetUsername] = useState('');
  const [resetPassword, setResetPassword] = useState('');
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
    let mounted = true;
    (async () => {
      try {
        const storedTok = await getSetupToken();
        if (!storedTok) return;
        const res = await api.verifySession(storedTok);
        if (!mounted) return;
        if (res?.verified === true) {
          setSetupTokenState(storedTok);
          const exists = Boolean(res.hasSuperAdmin);
          setHasSuperAdmin(exists);
          if (res.superAdmin) {
            const prof = {
              fullName: res.superAdmin.fullName || '',
              email: res.superAdmin.email || '',
              phone: res.superAdmin.phone || ''
            };
            setSavedProfile(prof);
            setFullName(prof.fullName);
            setEmail(prof.email);
            setPhone(prof.phone);
          }
          setIsEditingSuperAdmin(false);
          setUnlocked(true);
        } else {
          await setSetupToken(null);
          setUnlocked(false);
        }
      } catch {
        await setSetupToken(null);
        if (mounted) {
          setSetupTokenState('');
          setUnlocked(false);
        }
      } finally {
        if (mounted) setHydratingSetup(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (unlocked && setupToken) {
      fetchTables(setupToken, false);
    }
  }, [unlocked, setupToken]);

  const handleUnlock = async () => {
    setUnlockError('');
    setUnlockNotice('');
    if (!setupUser.trim() || !setupPass) {
      setUnlockError('Username and Password are required.');
      return;
    }
    setUnlockLoading(true);
    try {
      const res = await api.verifySetupKey(setupUser.trim(), setupPass);
      if (res?.verified === true && Boolean(res?.setupToken)) {
        await setSetupToken(res.setupToken);
        setSetupTokenState(res.setupToken);
        setHasSuperAdmin(Boolean(res.hasSuperAdmin));
        if (res.superAdmin) {
          const prof = {
            fullName: res.superAdmin.fullName || '',
            email: res.superAdmin.email || '',
            phone: res.superAdmin.phone || ''
          };
          setSavedProfile(prof);
          setFullName(prof.fullName);
          setEmail(prof.email);
          setPhone(prof.phone);
        } else {
          setSavedProfile({ fullName: '', email: '', phone: '' });
          setFullName('');
          setEmail('');
          setPhone('');
        }
        setIsEditingSuperAdmin(false);
        setPassword('');
        setConfirmPassword('');
        setSeedSummary(null);
        setToast(null);
        setUnlocked(true);
      } else {
        await setSetupToken(null);
        setUnlocked(false);
        setUnlockError(res?.message || 'Invalid Username or Password.');
      }
    } catch (e: any) {
      await setSetupToken(null);
      setUnlocked(false);
      setUnlockError(e?.message || 'Invalid Username or Password.');
    } finally {
      setUnlockLoading(false);
    }
  };

  const handleLockAndExit = () => {
    void setSetupToken(null);
    setUnlocked(false);
    setSetupTokenState('');
    setSetupPass('');
    setToast(null);
    setSeedSummary(null);
  };

  const handleSaveSuperAdmin = async () => {
    setToast(null);
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.replace(/\D/g, '').trim();
    const errs: Record<string, string> = {};

    if (cleanName.length < 2) {
      errs.fullName = 'Full Name must be at least 2 characters.';
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errs.email = 'Please enter a valid Official Email address.';
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      errs.phone = '10-Digit Phone must be exactly 10 digits.';
    }

    if (!hasSuperAdmin) {
      if (!password || password.length < 8) {
        errs.password = 'Password must be at least 8 characters long.';
      }
      if (!confirmPassword || password !== confirmPassword) {
        errs.confirmPassword = 'Password and Confirm Password do not match.';
      }
    } else if (password.length > 0) {
      if (password.length < 8) {
        errs.password = 'Password must be at least 8 characters long.';
      }
      if (password !== confirmPassword) {
        errs.confirmPassword = 'New Password and Confirm New Password do not match.';
      }
    } else if (confirmPassword.length > 0) {
      errs.password = 'Please enter the new password above.';
    }

    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setToast({ type: 'err', text: Object.values(errs)[0] });
      return;
    }

    setSavingAdmin(true);
    try {
      if (!hasSuperAdmin) {
        const res = await api.createSuperAdmin(setupToken, {
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone,
          password
        });
        dispatch(setReduxHasSuperAdmin(true));
        setHasSuperAdmin(true);
        onSetupComplete?.();
        await clearToken();
        await persistBranchId(null);
        dispatch(logoutUser());
        setPassword('');
        setConfirmPassword('');
        setToast({ type: 'ok', text: '✅ Super Admin account created! Redirecting to Admin Login...' });
        navigateTo('/login?tab=admin', { replace: true });
        return;
      } else {
        const payload: any = {
          fullName: cleanName,
          email: cleanEmail,
          phone: cleanPhone
        };
        if (password.trim()) payload.password = password;
        const res = await api.updateSuperAdmin(setupToken, payload);
        const prof = {
          fullName: res?.user?.fullName || cleanName,
          email: res?.user?.email || cleanEmail,
          phone: res?.user?.phone || cleanPhone
        };
        setSavedProfile(prof);
        setFullName(prof.fullName);
        setEmail(prof.email);
        setPhone(prof.phone);
        setIsEditingSuperAdmin(false);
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
    const cleanUser = resetUsername.trim();
    if (!cleanUser || !resetPassword) {
      setResetError('User ID / Username and Password are required to confirm Factory Reset.');
      return;
    }
    setResetting(true);
    setResetError('');
    try {
      await api.resetDatabase(setupToken, { username: cleanUser, password: resetPassword });
      await setSetupToken(null);
      await setActiveBranchId(null);
      await clearToken();
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.localStorage) {
        [
          'skanda_setup_token',
          'skanda_jwt_token',
          'skanda_jwt_updated_at',
          'skanda_active_branch_id',
          'skanda_token',
          'skanda_portal_token',
          'skanda_preselected_branch_id',
          'skanda_user',
          'skanda_portal_user',
          'skanda_auth_user'
        ].forEach((k) => window.localStorage.removeItem(k));
      }
      dispatch(setReduxHasSuperAdmin(false));
      dispatch(logoutUser());
      portalLogout();
      setResetModalOpen(false);
      setResetUsername('');
      setResetPassword('');
      setUnlocked(false);
      setSetupTokenState('');
      setSetupUser('');
      setSetupPass('');
      setHasSuperAdmin(false);
      setSavedProfile({ fullName: '', email: '', phone: '' });
      setFullName('');
      setEmail('');
      setPhone('');
      setPassword('');
      setConfirmPassword('');
      setTables([]);
      setSeedSummary(null);
      setToast(null);
      setUnlockError('');
      setUnlockNotice(
        'Database reset complete. All data and setup credentials were deleted. Run npm run setup:credentials in server/ to initialize new credentials.'
      );
    } catch (e: any) {
      setResetError(e.message || 'Failed to reset database.');
    } finally {
      setResetting(false);
    }
  };

  if (hydratingSetup) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F4F7FB' }}>
        <ActivityIndicator size="large" color="#1D4ED8" />
      </View>
    );
  }

  // System Console Login Card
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

          {!!unlockNotice && (
            <View style={s.okBox}>
              <Text style={s.okText}>{unlockNotice}</Text>
            </View>
          )}

          {!!unlockError && (
            <View style={s.errBox}>
              <Text style={s.errText}>⚠️ {unlockError}</Text>
            </View>
          )}

          <View style={{ gap: 10 }}>
            <Text style={s.label}>Username *</Text>
            <TextInput
              style={s.input}
              value={setupUser}
              onChangeText={setSetupUser}
              placeholder="Enter username"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              autoComplete="off"
            />

            <Text style={s.label}>Password *</Text>
            <PasswordInput
              value={setupPass}
              onChangeText={setSetupPass}
              placeholder="Enter password"
              placeholderTextColor="#94A3B8"
              autoComplete="off"
            />

            <TouchableOpacity style={s.primaryBtn} onPress={handleUnlock} disabled={unlockLoading}>
              <Text style={s.primaryBtnText}>
                {unlockLoading ? 'Verifying...' : 'Unlock System Console ➜'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={s.linkBtn} onPress={() => navigateTo('/login?tab=admin', { replace: true })}>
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
            <TouchableOpacity style={s.outlineBtn} onPress={() => navigateTo('/login?tab=admin', { replace: true })}>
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

        {/* PANEL 1: Super Admin Account (Create / Read-Only / Edit) */}
        <View style={s.panelCard}>
          <View style={s.panelHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.panelTitle}>
                {hasSuperAdmin ? '1. Super Admin Account' : '1. Create Super Admin Account'}
              </Text>
              <Text style={s.panelSub}>
                {hasSuperAdmin
                  ? isEditingSuperAdmin
                    ? 'Update the active Super Admin profile. Leave password blank to keep current password.'
                    : 'Primary Super Admin account is active. Click Edit to update profile details or reset password.'
                  : 'No Super Admin exists yet. Create the primary Super Admin account to unlock portal logins.'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={[s.statusPill, hasSuperAdmin ? s.statusPillActive : s.statusPillWarn]}>
                <Text
                  style={[
                    s.statusPillText,
                    hasSuperAdmin ? s.statusPillTextActive : s.statusPillTextWarn,
                    Platform.OS === 'web' ? ({ userSelect: 'none' } as any) : null
                  ]}
                >
                  {hasSuperAdmin ? 'Active' : 'Setup Required'}
                </Text>
              </View>
              {hasSuperAdmin && !isEditingSuperAdmin && (
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={() => {
                    setFullName(savedProfile.fullName);
                    setEmail(savedProfile.email);
                    setPhone(savedProfile.phone);
                    setPassword('');
                    setConfirmPassword('');
                    setFieldErrors({});
                    setToast(null);
                    setIsEditingSuperAdmin(true);
                  }}
                >
                  <Text style={s.outlineBtnText}>Edit</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {hasSuperAdmin && !isEditingSuperAdmin ? (
            <View style={s.formGrid}>
              <View style={[s.formField, s.readOnlyBox]}>
                <Text style={s.readOnlyLabel}>Full Name</Text>
                <Text style={s.readOnlyValue}>{savedProfile.fullName || fullName || '—'}</Text>
              </View>
              <View style={[s.formField, s.readOnlyBox]}>
                <Text style={s.readOnlyLabel}>Official Email</Text>
                <Text style={s.readOnlyValue}>{savedProfile.email || email || '—'}</Text>
              </View>
              <View style={[s.formField, s.readOnlyBox]}>
                <Text style={s.readOnlyLabel}>10-Digit Phone</Text>
                <Text style={s.readOnlyValue}>{savedProfile.phone || phone || '—'}</Text>
              </View>
            </View>
          ) : (
            <>
              {/* Row 1: 3 equal columns on desktop, stacked on mobile */}
              <View style={s.formGrid}>
                <View style={[s.formField, { minWidth: 220 }]}>
                  <Text style={s.label}>Full Name *</Text>
                  <TextInput
                    style={[s.input, fieldErrors.fullName ? s.inputError : null]}
                    value={fullName}
                    onChangeText={(v) => {
                      setFullName(v);
                      if (fieldErrors.fullName) setFieldErrors((p) => ({ ...p, fullName: '' }));
                    }}
                    placeholder="e.g. Dr. Ramesh Rao"
                    placeholderTextColor="#94A3B8"
                  />
                  {!!fieldErrors.fullName && <Text style={s.inlineErr}>{fieldErrors.fullName}</Text>}
                </View>
                <View style={[s.formField, { minWidth: 220 }]}>
                  <Text style={s.label}>Official Email *</Text>
                  <TextInput
                    style={[s.input, fieldErrors.email ? s.inputError : null]}
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                    }}
                    placeholder="superadmin@skanda.edu.in"
                    placeholderTextColor="#94A3B8"
                    autoCapitalize="none"
                    keyboardType="email-address"
                  />
                  {!!fieldErrors.email && <Text style={s.inlineErr}>{fieldErrors.email}</Text>}
                </View>
                <View style={[s.formField, { minWidth: 220 }]}>
                  <Text style={s.label}>10-Digit Phone *</Text>
                  <TextInput
                    style={[s.input, fieldErrors.phone ? s.inputError : null]}
                    value={phone}
                    onChangeText={(v) => {
                      setPhone(v.replace(/\D/g, '').slice(0, 10));
                      if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                    }}
                    placeholder="10-digit mobile number"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    maxLength={10}
                  />
                  {!!fieldErrors.phone && <Text style={s.inlineErr}>{fieldErrors.phone}</Text>}
                </View>
              </View>

              {/* Row 2: 2 equal columns on desktop, stacked on mobile */}
              <View style={s.formGrid}>
                <View style={[s.formField, { minWidth: 260 }]}>
                  <Text style={s.label} numberOfLines={1}>
                    {hasSuperAdmin ? 'New Password' : 'Password *'}
                  </Text>
                  <PasswordInput
                    value={password}
                    onChangeText={(v) => {
                      setPassword(v);
                      if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: '' }));
                    }}
                    placeholder={hasSuperAdmin ? 'Optional new password (min 6 characters)' : 'Min 6 characters'}
                    placeholderTextColor="#94A3B8"
                    autoComplete="new-password"
                    containerStyle={fieldErrors.password ? { borderColor: '#DC2626' } : undefined}
                  />
                  {hasSuperAdmin && !fieldErrors.password && (
                    <Text style={s.helperNote}>Leave blank to keep current password</Text>
                  )}
                  {!!fieldErrors.password && <Text style={s.inlineErr}>{fieldErrors.password}</Text>}
                </View>

                <View style={[s.formField, { minWidth: 260 }]}>
                  <Text style={s.label} numberOfLines={1}>
                    {hasSuperAdmin ? 'Confirm New Password' : 'Confirm Password *'}
                  </Text>
                  <PasswordInput
                    value={confirmPassword}
                    onChangeText={(v) => {
                      setConfirmPassword(v);
                      if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                    }}
                    placeholder={hasSuperAdmin ? 'Re-enter new password' : 'Re-enter password'}
                    placeholderTextColor="#94A3B8"
                    autoComplete="new-password"
                    containerStyle={fieldErrors.confirmPassword ? { borderColor: '#DC2626' } : undefined}
                  />
                  {!!fieldErrors.confirmPassword && <Text style={s.inlineErr}>{fieldErrors.confirmPassword}</Text>}
                </View>
              </View>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
                {hasSuperAdmin && (
                  <TouchableOpacity
                    style={s.lockExitBtn}
                    onPress={() => {
                      setFullName(savedProfile.fullName);
                      setEmail(savedProfile.email);
                      setPhone(savedProfile.phone);
                      setPassword('');
                      setConfirmPassword('');
                      setFieldErrors({});
                      setToast(null);
                      setIsEditingSuperAdmin(false);
                    }}
                  >
                    <Text style={s.lockExitBtnText}>Cancel</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={[s.primaryBtn, { alignSelf: 'flex-start', paddingHorizontal: 20, marginTop: 0 }]}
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
            </>
          )}
        </View>

        {/* Reset Box Toggle: Hides Dummy Data Seeder & Factory Reset until checked */}
        <TouchableOpacity
          style={[s.panelCard, { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }]}
          onPress={() => setShowResetTools((v) => !v)}
          activeOpacity={0.8}
        >
          <View style={[s.checkbox, showResetTools && s.checkboxChecked]}>
            {showResetTools && <Text style={s.checkmark}>✓</Text>}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>
              Enable Reset &amp; Dummy Data Tools
            </Text>
            <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
              Check this box to show Dummy Data Seeder and Factory Reset Database options.
            </Text>
          </View>
        </TouchableOpacity>

        {showResetTools && (
          <>
            {/* PANEL 2: One-Click Dummy Data Seeder (Compact Card -> Opens Large Modal) */}
            <View style={s.panelCard}>
              <View style={s.panelHeaderRow}>
                <View style={{ flex: 1 }}>
                  <Text style={s.panelTitle}>2. One-Click Dummy Data Seeder</Text>
                  <Text style={s.panelSub}>
                    Populate realistic Indian school &amp; college dummy data across {tables.length || 0} database tables in dependency-safe order.
                  </Text>
                </View>
                <TouchableOpacity
                  style={[s.primaryBtn, { marginTop: 0, paddingHorizontal: 18 }]}
                  onPress={() => {
                    setSeederModalOpen(true);
                    if (tables.length === 0) void fetchTables(setupToken, false);
                  }}
                >
                  <Text style={s.primaryBtnText}>🌱 One-Click Dummy Data Seeder</Text>
                </TouchableOpacity>
              </View>
              {seedSummary && seedSummary.length > 0 && (
                <View style={s.summaryBanner}>
                  <Text style={s.summaryTitle}>
                    ✅ Last Seeding Summary — {seedSummary.reduce((a, b) => a + b.insertedCount, 0)} rows inserted
                  </Text>
                </View>
              )}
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
                  setResetUsername('');
                  setResetPassword('');
                  setResetError('');
                  setResetModalOpen(true);
                }}
              >
                <Text style={s.dangerBtnText}>🗑️ Clear All Database Data</Text>
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>

      {/* Large One-Click Dummy Data Seeder Modal */}
      <Modal visible={seederModalOpen} transparent animationType="fade" onRequestClose={() => setSeederModalOpen(false)}>
        <View style={s.modalBackdrop}>
          <View
            style={[
              s.modalCard,
              {
                width: '92%',
                maxWidth: 960,
                maxHeight: Platform.OS === 'web' ? ('88vh' as any) : '90%',
                padding: 20,
                gap: 12
              }
            ]}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text style={s.panelTitle}>🌱 One-Click Dummy Data Seeder</Text>
                <Text style={s.panelSub}>
                  Select tables and row counts to insert realistic Indian school/college dummy data in dependency-safe order.
                </Text>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => fetchTables(setupToken, true)}>
                  <Text style={s.outlineBtnText}>↻ Refresh Counts</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setSeederModalOpen(false)}
                  style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }}
                  accessibilityLabel="Close seeder modal"
                >
                  <Text style={{ fontSize: 18, fontWeight: '800', color: '#475569' }}>×</Text>
                </TouchableOpacity>
              </View>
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
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8 }}>
                <View>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Count for All Selected</Text>
                  <TextInput
                    style={s.bulkInput}
                    keyboardType="numeric"
                    value={bulkCount}
                    onChangeText={setBulkCount}
                    placeholder="e.g. 10"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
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
              <ScrollView style={{ flex: 1, maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingBottom: 6 }} nestedScrollEnabled>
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
                      <View style={[s.rowRight, { flexDirection: 'column', alignItems: 'flex-start', gap: 4 }]}>
                        <Text style={{ fontSize: 12, fontWeight: '600', color: '#334155' }}>Rows</Text>
                        <TextInput
                          style={[s.rowCountInput, !checked && s.rowCountInputDisabled]}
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

            <View style={[s.seederFooter, { borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12 }]}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#475569' }}>
                {selectedTables.length} table(s) selected
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setSeederModalOpen(false)}>
                  <Text style={s.outlineBtnText}>Close</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[s.primaryBtn, { marginTop: 0, paddingHorizontal: 18 }, (seeding || selectedTables.length === 0) && { opacity: 0.65 }]}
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
          </View>
        </View>
      </Modal>

      {/* RESET Confirmation Modal (Requires Master Console Credentials) */}
      <Modal visible={resetModalOpen} transparent animationType="fade" onRequestClose={() => setResetModalOpen(false)}>
        <View style={s.modalBackdrop}>
          <View style={s.modalCard}>
            <Text style={{ fontSize: 17, fontWeight: '900', color: '#991B1B', marginBottom: 6 }}>
              ⚠️ Confirm Factory Reset
            </Text>
            <Text style={{ fontSize: 13, color: '#475569', lineHeight: 19, marginBottom: 12 }}>
              This will truncate every table in MySQL. Enter your Master Console credentials below to authorize factory reset.
            </Text>
            {!!resetError && (
              <View style={[s.errBox, { marginBottom: 10 }]}>
                <Text style={s.errText}>⚠️ {resetError}</Text>
              </View>
            )}
            <View style={{ gap: 10, marginBottom: 14 }}>
              <View>
                <Text style={[s.label, { marginBottom: 6 }]}>
                  User ID / Username <Text style={{ color: '#DC2626' }}>*</Text>
                </Text>
                <TextInput
                  style={[s.input, { borderColor: '#FCA5A5' }]}
                  value={resetUsername}
                  onChangeText={setResetUsername}
                  placeholder="Enter user ID / username"
                  placeholderTextColor="#94A3B8"
                  autoCapitalize="none"
                  autoComplete="off"
                />
              </View>
              <View>
                <Text style={[s.label, { marginBottom: 6 }]}>
                  Password <Text style={{ color: '#DC2626' }}>*</Text>
                </Text>
                <PasswordInput
                  value={resetPassword}
                  onChangeText={setResetPassword}
                  placeholder="Enter password"
                  placeholderTextColor="#94A3B8"
                  autoComplete="off"
                />
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                disabled={resetting || !resetUsername.trim() || !resetPassword}
                style={[
                  s.dangerBtn,
                  { marginTop: 0, opacity: resetting || !resetUsername.trim() || !resetPassword ? 0.55 : 1 }
                ]}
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
  consoleWrap: { width: '100%', maxWidth: 1360, gap: 16 },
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
  statusPillActive: { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
  statusPillWarn: { backgroundColor: '#FEF3C7', borderColor: '#FDE68A' },
  statusPillText: { fontSize: 11, fontWeight: '700' },
  statusPillTextActive: { color: '#15803D', fontWeight: '700' },
  statusPillTextWarn: { color: '#B45309' },
  readOnlyBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 2
  },
  readOnlyLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  readOnlyValue: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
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
  inputError: { borderColor: '#DC2626' },
  inlineErr: { fontSize: 11, fontWeight: '700', color: '#DC2626', marginTop: 2 },
  helperNote: { fontSize: 11, color: '#64748B', marginTop: 2 },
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
