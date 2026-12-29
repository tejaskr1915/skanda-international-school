import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Platform
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { useAppSelector } from '../store/hooks';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { PasswordInput } from './PasswordInput';

export type PortalLoginTab = 'STUDENT_PARENT' | 'TEACHER' | 'ADMIN';

function resolveTabFromParam(raw?: string | null): PortalLoginTab | null {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'admin' || val === 'super_admin' || val === 'super-admin' || val === 'staff') return 'ADMIN';
  if (val === 'teacher' || val === 'faculty') return 'TEACHER';
  if (val === 'student' || val === 'parent' || val === 'student_parent') return 'STUDENT_PARENT';
  return null;
}

interface PortalLoginCardProps {
  initialTab?: PortalLoginTab;
  onClose?: () => void;
  showBackToWebsite?: boolean;
}

export const PortalLoginCard: React.FC<PortalLoginCardProps> = ({
  initialTab,
  onClose,
  showBackToWebsite = true
}) => {
  const hasSuperAdminInStore = useAppSelector((s) => s.auth.hasSuperAdmin);
  const { portalLogin, navigateTo, currentRoute } = useAuth();

  const detectInitialTab = (): PortalLoginTab => {
    if (initialTab) return initialTab;
    const queryStr =
      (currentRoute && currentRoute.includes('?') ? currentRoute.split('?')[1] : '') ||
      (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.search.replace(/^\?/, '') : '');
    if (queryStr) {
      const params = new URLSearchParams(queryStr);
      const fromUrl = resolveTabFromParam(params.get('tab') || params.get('role'));
      if (fromUrl) return fromUrl;
    }
    return 'ADMIN';
  };

  const [roleTab, setRoleTab] = useState<PortalLoginTab>(detectInitialTab);
  const [subRole, setSubRole] = useState<'STUDENT' | 'PARENT'>('STUDENT');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [isLockedOut, setIsLockedOut] = useState(false);

  useEffect(() => {
    if (initialTab) {
      setRoleTab(initialTab);
      return;
    }
    const queryStr =
      (currentRoute && currentRoute.includes('?') ? currentRoute.split('?')[1] : '') ||
      (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.search.replace(/^\?/, '') : '');
    if (queryStr) {
      const params = new URLSearchParams(queryStr);
      const fromUrl = resolveTabFromParam(params.get('tab') || params.get('role'));
      if (fromUrl) setRoleTab(fromUrl);
    }
  }, [initialTab, currentRoute]);

  useEffect(() => {
    if (hasSuperAdminInStore === true) return;
    api
      .getBootstrapStatus()
      .then((res) => {
        if (res && res.hasSuperAdmin === false) {
          onClose?.();
          navigateTo('/setup-super-admin', { replace: true });
        }
      })
      .catch(() => {});
  }, [hasSuperAdminInStore]);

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
      : 'Enter your Admin ID or official email';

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
      setFailedAttempts(0);
      setIsLockedOut(false);
      onClose?.();
    } catch (err: any) {
      const msg = String(err?.message || 'Login failed. Please verify your credentials.');
      const nextAttempts = failedAttempts + 1;
      setFailedAttempts(nextAttempts);
      if (msg.toLowerCase().includes('locked') || msg.includes('5 failed') || nextAttempts >= 5) {
        setIsLockedOut(true);
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.brandHeader}>
          <SchoolLogoBadge size={44} />
          <View style={{ flex: 1 }}>
            <Text style={styles.brandTitle}>Skanda International School</Text>
          </View>
        </View>
        {onClose && (
          <TouchableOpacity
            onPress={onClose}
            style={styles.closeBtn}
            accessibilityLabel="Close login modal"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Text style={styles.closeBtnText}>×</Text>
          </TouchableOpacity>
        )}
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
                setRoleTab(t.id as PortalLoginTab);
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
                onPress={() => setSubRole(sr.id as 'STUDENT' | 'PARENT')}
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
        style={[styles.input, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
        value={identifier}
        onChangeText={setIdentifier}
        placeholder={idPlaceholder}
        placeholderTextColor="#94A3B8"
        autoCapitalize="none"
      />

      <Text style={styles.label}>Password</Text>
      <PasswordInput
        containerStyle={{ marginBottom: isLockedOut ? 6 : 16 }}
        value={password}
        onChangeText={setPassword}
        placeholder="Enter your password"
        placeholderTextColor="#94A3B8"
      />

      {isLockedOut && (
        <Text style={styles.lockoutCaption}>5 failed attempts lock login for 5 min</Text>
      )}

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
        <TouchableOpacity
          onPress={() => {
            onClose?.();
            navigateTo('/forgot-password');
          }}
        >
          <Text style={styles.linkText}>Forgot password?</Text>
        </TouchableOpacity>
        {showBackToWebsite && !onClose && (
          <TouchableOpacity onPress={() => navigateTo('/')}>
            <Text style={styles.mutedLink}>← Back to website</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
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
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8, marginBottom: spacing.lg },
  brandHeader: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  brandTitle: { fontSize: 17, fontWeight: '900', color: colors.brandDark },
  brandSub: { fontSize: 12, color: colors.textSecondary },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeBtnText: { fontSize: 20, fontWeight: '700', color: '#475569', lineHeight: 22 },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    borderRadius: borderRadius.md,
    padding: 4,
    gap: 4,
    marginBottom: spacing.md
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: borderRadius.sm,
    alignItems: 'center',
    borderWidth: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  tabBtnActive: {
    backgroundColor: colors.brandPrimary,
    borderWidth: 0,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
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
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 12
  },
  lockoutCaption: { fontSize: 11, color: '#B91C1C', fontWeight: '600', marginBottom: 14 },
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
  errorText: { fontSize: 12, color: '#B91C1C', fontWeight: '600' }
});

export default PortalLoginCard;
