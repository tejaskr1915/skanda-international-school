import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { PublicHeader } from '../components/PublicHeader';
import { PublicFooter } from '../components/PublicFooter';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const ApplicantVerifyScreen: React.FC = () => {
  const { navigateTo, setAuthSession } = useAuth();

  const [branchId, setBranchId] = useState<string>('');
  const [academicYear, setAcademicYear] = useState<string>('2026-2027');

  const [phase, setPhase] = useState<'MOBILE' | 'OTP' | 'SUBMITTED'>('MOBILE');
  const [mobile, setMobile] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [generatedOtp, setGeneratedOtp] = useState('');
  const [resendSecs, setResendSecs] = useState(0);

  const [hasExistingDraft, setHasExistingDraft] = useState(false);
  const [existingStep, setExistingStep] = useState<number | undefined>(undefined);
  const [submittedApp, setSubmittedApp] = useState<any>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const submittingRef = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      const b = qs.get('branchId');
      const ay = qs.get('academicYear');
      if (b) setBranchId(b);
      if (ay) setAcademicYear(ay);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, []);

  useEffect(() => {
    if (resendSecs <= 0) return;
    const t = setTimeout(() => setResendSecs((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendSecs]);

  const cleanMobile = mobile.replace(/\D/g, '');
  const mobileValid = /^[6-9]\d{9}$/.test(cleanMobile);

  const handleSendOtp = async () => {
    setErrorMsg('');
    submittingRef.current = false;
    if (!mobileValid) {
      setErrorMsg('Please enter a valid 10-digit Indian mobile number starting with 6–9.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.sendAdmissionVerifyOtp({
        mobileNumber: cleanMobile,
        branchId: branchId || undefined,
        academicYear,
        fullName: fullName.trim() || undefined,
        email: email.trim() || undefined,
      });
      setGeneratedOtp(String(res?.otp || res?.demoOtp || ''));
      setHasExistingDraft(Boolean(res?.hasExistingDraft));
      setExistingStep(res?.existingStep);
      setOtp('');
      setPhase('OTP');
      setResendSecs(30);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to send verification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmOtp = async (forceNew = false, otpOverride?: string) => {
    if (submittingRef.current || loading) return;
    const cleanPhone = mobile.replace(/\D/g, '').slice(-10);
    const cleanOtp = (otpOverride !== undefined ? otpOverride : otp).replace(/\D/g, '').trim();
    setErrorMsg('');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter all 6 digits of the OTP.');
      return;
    }
    submittingRef.current = true;
    setLoading(true);
    try {
      const res = await api.confirmAdmissionVerifyOtp({
        mobileNumber: cleanPhone,
        phone: cleanPhone,
        otp: cleanOtp,
        code: cleanOtp,
        branchId: branchId || undefined,
        academicYear,
        fullName: fullName.trim() || undefined,
        email: email.trim() || undefined,
        forceNew,
      });

      if (res?.alreadySubmitted && !forceNew) {
        setSubmittedApp(res.application);
        setPhase('SUBMITTED');
        submittingRef.current = false;
        setLoading(false);
        return;
      }

      if (res?.verified && res?.token && res?.application) {
        setAuthSession(res.token, res.user, res.application);
        const step = res.redirectStep || res.application.currentStep || 1;
        const resumeFlag = res.resumed ? '?resumed=1' : '';
        navigateTo(`/apply/step/${step}${resumeFlag}`, { replace: true });
      } else {
        submittingRef.current = false;
        setErrorMsg('Unable to verify OTP. Please try again.');
      }
    } catch (e: any) {
      submittingRef.current = false;
      setErrorMsg(e?.message || 'Invalid or expired OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.rootScroll}
      contentContainerStyle={styles.rootScrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <PublicHeader activeNav="apply" />

      <View style={styles.middleWrap}>
        <View style={styles.container}>
          <TouchableOpacity style={[styles.backBtn, webNoOutline]} onPress={() => navigateTo('/apply')}>
            <Text style={styles.backBtnText}>← Back to Admissions Overview</Text>
          </TouchableOpacity>

          <View style={styles.card}>
            <Text style={styles.title}>Applicant Mobile Verification</Text>
            <Text style={styles.subtitle}>
              Verify your 10-digit mobile number to start a new application or automatically resume a saved draft.
            </Text>

            {errorMsg ? (
              <View style={styles.errBanner}>
                <Text style={styles.errText}>⚠️ {errorMsg}</Text>
              </View>
            ) : null}

            {phase === 'MOBILE' && (
              <View style={{ gap: 12 }}>
                <View>
                  <Text style={styles.label}>
                    10-Digit Mobile Number <Text style={styles.req}>*</Text>
                  </Text>
                  <View style={styles.phoneRow}>
                    <View style={styles.prefixBox}>
                      <Text style={styles.prefixText}>+91</Text>
                    </View>
                    <TextInput
                      style={[styles.input, webNoOutline, { flex: 1 }]}
                      placeholder="Enter 10-digit mobile number"
                      keyboardType="numeric"
                      maxLength={10}
                      value={mobile}
                      onChangeText={(v) => setMobile(v.replace(/\D/g, ''))}
                    />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Applicant / Parent Name (Optional)</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="e.g., Aarav Sharma"
                      value={fullName}
                      onChangeText={setFullName}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Email Address (Optional)</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="name@example.com"
                      keyboardType="email-address"
                      autoCapitalize="none"
                      value={email}
                      onChangeText={setEmail}
                    />
                  </View>
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, (!mobileValid || loading) && styles.primaryBtnDisabled, webNoOutline]}
                  onPress={handleSendOtp}
                  disabled={!mobileValid || loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Send Verification OTP →</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {phase === 'OTP' && (
              <View style={{ gap: 12 }}>
                {hasExistingDraft ? (
                  <View style={styles.infoBanner}>
                    <Text style={styles.infoText}>
                      ✓ Saved application draft found for +91 {cleanMobile} (stopped at Step {existingStep || 1}). Verify OTP to resume right where you left off.
                    </Text>
                  </View>
                ) : null}

                <Text style={styles.otpHeader}>Enter 6-Digit OTP sent to +91 {cleanMobile}</Text>

                {generatedOtp ? (
                  <View style={styles.otpPill}>
                    <Text style={styles.otpPillText}>OTP Generated: {generatedOtp}</Text>
                  </View>
                ) : null}

                <View>
                  <Text style={styles.label}>
                    6-Digit OTP <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, styles.otpInput, webNoOutline]}
                    placeholder="e.g. 482910"
                    placeholderTextColor="#94A3B8"
                    keyboardType="numeric"
                    maxLength={6}
                    value={otp}
                    onChangeText={(v) => {
                      const cleaned = v.replace(/\D/g, '');
                      setErrorMsg('');
                      setOtp(cleaned);
                      if (cleaned.length === 6 && !submittingRef.current && !loading) {
                        handleConfirmOtp(false, cleaned);
                      }
                    }}
                  />
                </View>

                <View style={styles.resendRow}>
                  <TouchableOpacity onPress={() => setPhase('MOBILE')}>
                    <Text style={styles.linkText}>Change Mobile Number</Text>
                  </TouchableOpacity>
                  {resendSecs > 0 ? (
                    <Text style={styles.mutedText}>Resend OTP in {resendSecs}s</Text>
                  ) : (
                    <TouchableOpacity onPress={handleSendOtp}>
                      <Text style={styles.linkText}>Resend OTP</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, (otp.length < 4 || loading) && styles.primaryBtnDisabled, webNoOutline]}
                  onPress={() => handleConfirmOtp(false)}
                  disabled={otp.length < 4 || loading}
                >
                  {loading ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Verify & Continue →</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}

            {phase === 'SUBMITTED' && submittedApp && (
              <View style={styles.submittedBox}>
                <Text style={styles.submittedTitle}>✅ Application Already Submitted</Text>
                <Text style={styles.submittedMeta}>
                  Application ID: <Text style={{ fontWeight: '800', color: '#0F172A' }}>{submittedApp.applicationNo}</Text>
                </Text>
                <Text style={styles.submittedMeta}>
                  Status: <Text style={{ fontWeight: '800', color: '#15803D' }}>{submittedApp.status}</Text> • Class/Course:{' '}
                  {submittedApp.classOrCourse || 'N/A'}
                </Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { marginTop: 0 }, webNoOutline]}
                    onPress={() => navigateTo('/student/dashboard')}
                  >
                    <Text style={styles.primaryBtnText}>View Dashboard & Receipt →</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.secondaryBtn, webNoOutline]}
                    onPress={() => handleConfirmOtp(true)}
                  >
                    <Text style={styles.secondaryBtnText}>+ Start Separate Sibling Application</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        </View>
      </View>

      <PublicFooter />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  rootScroll: { flex: 1, backgroundColor: '#F8FAFC' },
  rootScrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingBottom: 48,
  },
  middleWrap: {
    paddingHorizontal: 16,
    paddingTop: 28,
    paddingBottom: 40,
  },
  container: {
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
    gap: 14,
  },
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  backBtnText: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  card: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 28,
    marginVertical: 8,
  },
  title: { fontSize: 22, fontWeight: '800', color: '#1D4ED8' },
  subtitle: { fontSize: 13.5, color: '#475569', marginTop: 4, marginBottom: 18 },
  errBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errText: { color: '#B91C1C', fontSize: 13, fontWeight: '700' },
  infoBanner: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 12,
  },
  infoText: { color: '#047857', fontSize: 13, fontWeight: '700' },
  otpPill: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignSelf: 'flex-start',
  },
  otpPillText: {
    color: '#1D4ED8',
    fontSize: 13.5,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 6 },
  req: { color: '#DC2626' },
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  prefixBox: {
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  prefixText: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  col: { flex: 1, minWidth: 200 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
  },
  otpHeader: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  otpInput: { fontSize: 18, fontWeight: '800', letterSpacing: 6, textAlign: 'center' },
  resendRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  linkText: { fontSize: 12.5, fontWeight: '700', color: '#1D4ED8' },
  mutedText: { fontSize: 12.5, color: '#64748B' },
  primaryBtn: {
    marginTop: 16,
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 13,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  primaryBtnDisabled: { backgroundColor: '#93C5FD' },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#1D4ED8', fontSize: 13, fontWeight: '800' },
  submittedBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
    gap: 6,
  },
  submittedTitle: { fontSize: 16, fontWeight: '800', color: '#15803D', marginBottom: 4 },
  submittedMeta: { fontSize: 13.5, color: '#334155' },
});

export default ApplicantVerifyScreen;
