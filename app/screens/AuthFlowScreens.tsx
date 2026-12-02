import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';

export const UnifiedLoginScreen: React.FC = () => {
  const { portalLogin, navigateTo } = useAuth();
  const [roleTab, setRoleTab] = useState<'STUDENT_PARENT' | 'TEACHER' | 'ADMIN'>('STUDENT_PARENT');
  const [subRole, setSubRole] = useState<'STUDENT' | 'PARENT'>('STUDENT');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBootstrapStatus()
      .then((res) => {
        if (res && res.hasSuperAdmin === false) {
          navigateTo('/setup-super-admin', { replace: true });
        }
      })
      .catch(() => {});
  }, []);

  const idLabel =
    roleTab === 'STUDENT_PARENT'
      ? 'Admission No. / Mobile / Email'
      : roleTab === 'TEACHER'
      ? 'Employee ID / Mobile / Email'
      : 'Admin ID / Email';

  const idPlaceholder =
    roleTab === 'STUDENT_PARENT'
      ? subRole === 'STUDENT'
        ? 'e.g. SKD-ADM-2026-001 or student1.blr@skanda.edu.in'
        : 'e.g. 9876543210 or parent.blr@skanda.edu.in'
      : roleTab === 'TEACHER'
      ? 'e.g. teacher.blr@skanda.edu.in'
      : 'e.g. principal.blr@skanda.edu.in or superadmin@skanda.edu.in';

  const handleLogin = async () => {
    setError('');
    if (!identifier.trim() || !password) {
      setError('Please enter your ID / Email and password.');
      return;
    }
    setLoading(true);
    try {
      const effectiveTab = roleTab === 'STUDENT_PARENT' ? subRole : roleTab;
      await portalLogin(identifier.trim(), password, effectiveTab);
    } catch (err: any) {
      setError(err.message || 'Login failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.centerWrap}>
      <View style={styles.card}>
        <View style={styles.brandHeader}>
          <SchoolLogoBadge size={44} />
          <View>
            <Text style={styles.brandTitle}>Skanda International School</Text>
            <Text style={styles.brandSub}>Unified Portal Sign-In</Text>
          </View>
        </View>

        {/* 3 Role Tabs */}
        <View style={styles.tabRow}>
          {[
            { id: 'STUDENT_PARENT', label: 'Student / Parent' },
            { id: 'TEACHER', label: 'Teacher' },
            { id: 'ADMIN', label: 'Admin' }
          ].map((t) => {
            const active = roleTab === t.id;
            return (
              <TouchableOpacity
                key={t.id}
                testID={`login-tab-${t.id.toLowerCase()}`}
                style={[styles.tabBtn, active && styles.tabBtnActive]}
                onPress={() => {
                  setRoleTab(t.id as any);
                  setError('');
                }}
              >
                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Student vs Parent Toggle */}
        {roleTab === 'STUDENT_PARENT' && (
          <View style={styles.subToggleRow}>
            {[
              { id: 'STUDENT', label: '🎓 I am a Student' },
              { id: 'PARENT', label: '👨‍👩‍👦 I am a Parent' }
            ].map((sr) => {
              const active = subRole === sr.id;
              return (
                <TouchableOpacity
                  key={sr.id}
                  style={[styles.subToggleBtn, active && styles.subToggleBtnActive]}
                  onPress={() => setSubRole(sr.id as any)}
                >
                  <Text style={[styles.subToggleText, active && styles.subToggleTextActive]}>{sr.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {Boolean(error) && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}

        <Text style={styles.label}>{idLabel}</Text>
        <TextInput
          style={styles.input}
          value={identifier}
          onChangeText={setIdentifier}
          placeholder={idPlaceholder}
          autoCapitalize="none"
        />

        <Text style={styles.label}>Password</Text>
        <View style={styles.passwordWrap}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
            value={password}
            onChangeText={setPassword}
            placeholder="Enter your password"
            secureTextEntry={!showPassword}
          />
          <TouchableOpacity
            style={styles.eyeBtn}
            onPress={() => setShowPassword((v) => !v)}
            accessibilityLabel="Toggle Password Visibility"
          >
            <Text style={{ fontSize: 16 }}>{showPassword ? '🙈' : '👁️'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.helperCaption}>
          Show/hide password · 5 failed attempts lock login for 15 min
        </Text>

        <TouchableOpacity
          testID="unified-login-submit"
          style={styles.primaryBtn}
          onPress={handleLogin}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Login ➜</Text>
          )}
        </TouchableOpacity>

        <View style={styles.footerLinks}>
          <TouchableOpacity onPress={() => navigateTo('/forgot-password')}>
            <Text style={styles.linkText}>Forgot password?</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigateTo('/')}>
            <Text style={styles.mutedLink}>← Back to website</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

export const ForgotPasswordScreen: React.FC = () => {
  const { navigateTo } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBootstrapStatus()
      .then((res) => {
        if (res && res.hasSuperAdmin === false) {
          navigateTo('/setup-super-admin', { replace: true });
        }
      })
      .catch(() => {});
  }, []);

  const handleSendOtp = async () => {
    setError('');
    if (!identifier.trim()) {
      setError('Please enter your Admission No, Employee ID, Mobile, or Email.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.forgotPortalPassword(identifier.trim());
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem('skanda_reset_id', identifier.trim());
        if (res.otpPreview) window.sessionStorage.setItem('skanda_reset_otp_preview', res.otpPreview);
      }
      navigateTo('/verify-otp-reset');
    } catch (err: any) {
      setError(err.message || 'Account not found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.centerWrap}>
      <View style={styles.card}>
        <Text style={styles.title}>Forgot Password</Text>
        <Text style={styles.sub}>Enter your registered ID, email, or mobile number to receive a 6-digit OTP.</Text>

        {Boolean(error) && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}

        <Text style={styles.label}>Registered ID / Email / Mobile</Text>
        <TextInput
          style={styles.input}
          value={identifier}
          onChangeText={setIdentifier}
          placeholder="e.g. student1.blr@skanda.edu.in"
          autoCapitalize="none"
        />

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSendOtp} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Send OTP ➜</Text>}
        </TouchableOpacity>

        <View style={styles.footerLinks}>
          <TouchableOpacity onPress={() => navigateTo('/login')}>
            <Text style={styles.mutedLink}>← Back to Login</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

export const VerifyOtpResetScreen: React.FC = () => {
  const { navigateTo } = useAuth();
  const [identifier, setIdentifier] = useState(
    typeof window !== 'undefined' ? window.sessionStorage.getItem('skanda_reset_id') || '' : ''
  );
  const [otp, setOtp] = useState(
    typeof window !== 'undefined' ? window.sessionStorage.getItem('skanda_reset_otp_preview') || '' : ''
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [timer, setTimer] = useState(30);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBootstrapStatus()
      .then((res) => {
        if (res && res.hasSuperAdmin === false) {
          navigateTo('/setup-super-admin', { replace: true });
        }
      })
      .catch(() => {});
  }, []);
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (timer <= 0) return;
    const t = setTimeout(() => setTimer((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [timer]);

  const handleResend = async () => {
    if (timer > 0 || !identifier.trim()) return;
    try {
      const res = await api.forgotPortalPassword(identifier.trim());
      if (res.otpPreview) setOtp(res.otpPreview);
      setTimer(30);
    } catch (err: any) {
      setError(err.message || 'Failed to resend OTP.');
    }
  };

  const handleReset = async () => {
    setError('');
    if (!otp.trim() || newPassword.length < 8) {
      setError('Enter the 6-digit OTP and a new password (minimum 8 characters).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.verifyOtpResetPassword(identifier.trim(), otp.trim(), newPassword);
      setSuccess('Password reset successfully! Redirecting to login...');
      setTimeout(() => navigateTo('/login'), 1200);
    } catch (err: any) {
      setError(err.message || 'OTP verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.centerWrap}>
      <View style={styles.card}>
        <Text style={styles.title}>Verify OTP & Set New Password</Text>
        <Text style={styles.sub}>Account: {identifier || 'Registered User'}</Text>

        {Boolean(error) && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}
        {Boolean(success) && (
          <View style={styles.successBox}>
            <Text style={styles.successText}>✅ {success}</Text>
          </View>
        )}

        <Text style={styles.label}>6-Digit OTP</Text>
        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 12 }}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
            value={otp}
            onChangeText={setOtp}
            placeholder="Enter 6-digit OTP"
            keyboardType="number-pad"
          />
          <TouchableOpacity
            style={[styles.resendBtn, timer > 0 && { opacity: 0.5 }]}
            disabled={timer > 0}
            onPress={handleResend}
          >
            <Text style={styles.resendText}>{timer > 0 ? `Resend (${timer}s)` : 'Resend OTP'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.label}>New Password</Text>
        <View style={styles.passwordWrap}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
            value={newPassword}
            onChangeText={setNewPassword}
            placeholder="Minimum 8 characters"
            secureTextEntry={!showNew}
          />
          <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowNew((v) => !v)}>
            <Text>{showNew ? '🙈' : '👁️'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.label, { marginTop: 10 }]}>Confirm Password</Text>
        <View style={styles.passwordWrap}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0, borderWidth: 0 }]}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            placeholder="Re-enter new password"
            secureTextEntry={!showConfirm}
          />
          <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowConfirm((v) => !v)}>
            <Text>{showConfirm ? '🙈' : '👁️'}</Text>
          </TouchableOpacity>
        </View>

        <TouchableOpacity style={[styles.primaryBtn, { marginTop: 18 }]} onPress={handleReset} disabled={loading}>
          {loading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryBtnText}>Reset Password ➜</Text>}
        </TouchableOpacity>

        <View style={styles.footerLinks}>
          <TouchableOpacity onPress={() => navigateTo('/login')}>
            <Text style={styles.mutedLink}>← Back to Login</Text>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );
};

export const FirstLoginResetScreen: React.FC = () => {
  const { portalUser, navigateTo } = useAuth();
  const [tempPassword, setTempPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .getBootstrapStatus()
      .then((res) => {
        if (res && res.hasSuperAdmin === false) {
          navigateTo('/setup-super-admin', { replace: true });
        }
      })
      .catch(() => {});
  }, []);

  const handleSave = async () => {
    setError('');
    if (!tempPassword || newPassword.length < 8) {
      setError('Enter your temporary password and a new password (min 8 chars).');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.firstLoginResetPassword(tempPassword, newPassword);
      if (portalUser?.role === 'SUPER_ADMIN') navigateTo('/super-admin');
      else if (portalUser?.role === 'SECURITY_GUARD') navigateTo('/kiosk/gate');
      else if (portalUser?.role === 'STUDENT') navigateTo('/student/dashboard');
      else if (['TEACHER', 'PARENT'].includes(portalUser?.role || '')) navigateTo('/portal');
      else navigateTo('/branch-admin');
    } catch (err: any) {
      setError(err.message || 'Failed to update password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView style={styles.page} contentContainerStyle={styles.centerWrap}>
      <View style={styles.card}>
        <Text style={styles.title}>First Login: Change Password</Text>
        <Text style={styles.sub}>For account security, please replace your temporary password before continuing.</Text>

        {Boolean(error) && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
          </View>
        )}

        <Text style={styles.label}>Temporary Password</Text>
        <TextInput
          style={styles.input}
          value={tempPassword}
          onChangeText={setTempPassword}
          placeholder="Enter temporary password"
          secureTextEntry
        />

        <Text style={styles.label}>New Password</Text>
        <TextInput
          style={styles.input}
          value={newPassword}
          onChangeText={setNewPassword}
          placeholder="Minimum 8 characters"
          secureTextEntry
        />

        <Text style={styles.label}>Confirm Password</Text>
        <TextInput
          style={styles.input}
          value={confirmPassword}
          onChangeText={setConfirmPassword}
          placeholder="Re-enter new password"
          secureTextEntry
        />

        <TouchableOpacity style={styles.primaryBtn} onPress={handleSave} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Save & Continue ➜ Dashboard</Text>
          )}
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#F1F5F9' },
  centerWrap: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: spacing.lg },
  card: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.modal
  },
  brandHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: spacing.lg },
  brandTitle: { fontSize: 17, fontWeight: '900', color: colors.brandDark },
  brandSub: { fontSize: 12, color: colors.textSecondary },
  title: { fontSize: 20, fontWeight: '900', color: colors.brandDark, marginBottom: 4 },
  sub: { fontSize: 13, color: colors.textSecondary, marginBottom: spacing.md },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: borderRadius.md,
    padding: 4,
    gap: 4,
    marginBottom: spacing.md
  },
  tabBtn: { flex: 1, paddingVertical: 9, borderRadius: borderRadius.sm, alignItems: 'center' },
  tabBtnActive: { backgroundColor: colors.brandPrimary },
  tabText: { fontSize: 12, fontWeight: '700', color: colors.brandDark },
  tabTextActive: { color: '#FFFFFF' },
  subToggleRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  subToggleBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    alignItems: 'center',
    backgroundColor: '#FFFFFF'
  },
  subToggleBtnActive: { borderColor: colors.brandPrimary, backgroundColor: '#EFF6FF' },
  subToggleText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  subToggleTextActive: { color: colors.brandPrimary },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 12
  },
  passwordWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    backgroundColor: '#FFFFFF'
  },
  eyeBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  helperCaption: { fontSize: 11, color: colors.textSecondary, marginTop: 6, marginBottom: 16 },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    paddingVertical: 12,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    ...shadows.hover
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  footerLinks: { flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.lg },
  linkText: { fontSize: 12, fontWeight: '700', color: colors.brandPrimary },
  mutedLink: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
  errorBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: borderRadius.md,
    padding: 10,
    marginBottom: 12
  },
  errorText: { fontSize: 12, color: '#B91C1C', fontWeight: '600' },
  successBox: {
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: borderRadius.md,
    padding: 10,
    marginBottom: 12
  },
  successText: { fontSize: 12, color: '#166534', fontWeight: '700' },
  resendBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: borderRadius.md
  },
  resendText: { fontSize: 12, fontWeight: '700', color: colors.brandPrimary }
});
