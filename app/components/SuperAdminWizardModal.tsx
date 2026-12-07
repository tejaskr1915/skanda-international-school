import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { api } from '../services/api';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';
type AdmissionStatusType = 'OPEN' | 'WAITLIST' | 'CLOSED';

interface Props {
  visible: boolean;
  onClose: () => void;
  onCreated: (branch: any) => void;
}

const INSTITUTION_TYPES: Array<{ value: InstitutionType; label: string; desc: string }> = [
  { value: 'SCHOOL', label: 'School (K-12)', desc: 'Nursery to Grade 12' },
  { value: 'PU_COLLEGE', label: 'PU College', desc: 'Pre-University 1st & 2nd Year' },
  { value: 'DEGREE_COLLEGE', label: 'Degree College', desc: 'UG / PG Programmes' },
  { value: 'MULTI_LEVEL', label: 'Multi-Level Campus', desc: 'School + PU / Degree' },
];

const ADMISSION_STATUSES: Array<{ value: AdmissionStatusType; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'WAITLIST', label: 'Waitlist' },
  { value: 'CLOSED', label: 'Closed' },
];

const TIME_PRESETS = [
  '07:30',
  '08:00',
  '08:30',
  '09:00',
  '09:30',
  '14:30',
  '15:00',
  '15:30',
  '16:00',
  '16:30',
  '17:00',
  '17:30',
];

const ACADEMIC_YEARS = ['2025-2026', '2026-2027', '2027-2028'];

const webInputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export function SuperAdminWizardModal({ visible, onClose, onCreated }: Props) {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');
  const [affiliationNo, setAffiliationNo] = useState('');

  // Optional Principal / Campus Head section
  const [showPrincipalSection, setShowPrincipalSection] = useState(false);
  const [principalName, setPrincipalName] = useState('');
  const [principalDesignation, setPrincipalDesignation] = useState('');
  const [principalEmail, setPrincipalEmail] = useState('');
  const [principalPhone, setPrincipalPhone] = useState('');

  // Location & Contact
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Timings & Academic Session
  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('15:30');
  const [activeAcademicYear, setActiveAcademicYear] = useState('2026-2027');
  const [admissionStatus, setAdmissionStatus] = useState<AdmissionStatusType>('OPEN');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetForm = () => {
    setName('');
    setCode('');
    setInstitutionType('SCHOOL');
    setAffiliationNo('');
    setShowPrincipalSection(false);
    setPrincipalName('');
    setPrincipalDesignation('');
    setPrincipalEmail('');
    setPrincipalPhone('');
    setCity('');
    setStateName('Karnataka');
    setPincode('');
    setAddress('');
    setPhone('');
    setEmail('');
    setStartTime('08:30');
    setEndTime('15:30');
    setActiveAcademicYear('2026-2027');
    setAdmissionStatus('OPEN');
    setErrorMsg(null);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleCodeChange = (val: string) => {
    const cleaned = val
      .toUpperCase()
      .replace(/\s+/g, '-')
      .replace(/[^A-Z0-9-]/g, '');
    setCode(cleaned);
  };

  const codeValid = useMemo(() => /^[A-Z0-9-]+$/.test(code.trim()) && code.trim().length >= 2, [code]);
  const emailValid = useMemo(() => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()), [email]);

  const isFormValid = useMemo(() => {
    return (
      name.trim().length >= 3 &&
      codeValid &&
      city.trim().length >= 2 &&
      stateName.trim().length >= 2 &&
      pincode.trim().length >= 4 &&
      address.trim().length >= 5 &&
      phone.trim().length >= 7 &&
      emailValid &&
      startTime.trim().length >= 4 &&
      endTime.trim().length >= 4
    );
  }, [name, codeValid, city, stateName, pincode, address, phone, emailValid, startTime, endTime]);

  const handleSubmit = async () => {
    if (!isFormValid || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const payload: Record<string, any> = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        institutionType,
        affiliationNo: affiliationNo.trim() || undefined,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        activeAcademicYear,
        admissionStatus,
      };

      if (principalName.trim()) payload.principalName = principalName.trim();
      if (principalDesignation.trim()) payload.principalDesignation = principalDesignation.trim();
      if (principalEmail.trim()) payload.principalEmail = principalEmail.trim();
      if (principalPhone.trim()) payload.principalPhone = principalPhone.trim();

      const res = await api.createBranch(payload);
      if (!res?.success || !res?.branch) {
        setErrorMsg(res?.message || 'Failed to create branch. Please verify details.');
        setSubmitting(false);
        return;
      }

      const createdBranch = res.branch;
      resetForm();
      setSubmitting(false);
      onCreated(createdBranch);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to create branch. Please check your connection.');
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.eyebrow}>STEP 1 OF 2 • CORE CAMPUS PROFILE</Text>
              <Text style={styles.title}>Create New Branch</Text>
              <Text style={styles.subtitle}>
                Enter core campus details to provision the branch, then configure boards, grades, fees & portal settings.
              </Text>
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close modal">
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator>
            {/* Section 1: Campus Identity */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Campus Identity & Classification</Text>

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    Branch Name <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="e.g., Skanda Whitefield Campus"
                    placeholderTextColor="#94A3B8"
                    value={name}
                    onChangeText={setName}
                    autoComplete="off"
                  />
                </View>

                <View style={styles.col}>
                  <Text style={styles.label}>
                    Branch Code <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset, code.length > 0 && !codeValid ? styles.inputError : null]}
                    placeholder="e.g., SKD-WFD-01"
                    placeholderTextColor="#94A3B8"
                    value={code}
                    onChangeText={handleCodeChange}
                    autoCapitalize="characters"
                    autoComplete="off"
                  />
                  <Text style={styles.helperText}>Uppercase letters, numbers & hyphens only (auto-formatted).</Text>
                </View>
              </View>

              <Text style={[styles.label, { marginTop: 10 }]}>
                Institution Type <Text style={styles.req}>*</Text>
              </Text>
              <View style={styles.pillGrid}>
                {INSTITUTION_TYPES.map((item) => {
                  const active = institutionType === item.value;
                  return (
                    <Pressable
                      key={item.value}
                      onPress={() => setInstitutionType(item.value)}
                      style={[styles.typeCard, active && styles.typeCardActive]}
                    >
                      <Text style={[styles.typeLabel, active && styles.typeLabelActive]}>{item.label}</Text>
                      <Text style={[styles.typeDesc, active && styles.typeDescActive]}>{item.desc}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ marginTop: 10 }}>
                <Text style={styles.label}>Affiliation / UDISE / AISHE / Board Code (Optional)</Text>
                <TextInput
                  style={[styles.input, webInputReset]}
                  placeholder="e.g., CBSE-830912 / UDISE-2920010"
                  placeholderTextColor="#94A3B8"
                  value={affiliationNo}
                  onChangeText={setAffiliationNo}
                  autoComplete="off"
                />
              </View>
            </View>

            {/* Section 2: Optional Principal / Campus Head */}
            <View style={styles.sectionBox}>
              <Pressable
                onPress={() => setShowPrincipalSection((v) => !v)}
                style={styles.collapsibleHeader}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.sectionTitle}>Campus Leadership / Principal (Optional)</Text>
                  <Text style={styles.helperText}>
                    Skip if Principal is not yet assigned — can be added later in Edit Branch.
                  </Text>
                </View>
                <View style={styles.toggleBadge}>
                  <Text style={styles.toggleBadgeText}>{showPrincipalSection ? 'Hide −' : 'Add Details +'}</Text>
                </View>
              </Pressable>

              {showPrincipalSection ? (
                <View style={{ marginTop: 12 }}>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Principal / Head Name</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., Dr. Ananya Rao"
                        placeholderTextColor="#94A3B8"
                        value={principalName}
                        onChangeText={setPrincipalName}
                        autoComplete="off"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Designation</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., Principal / Dean"
                        placeholderTextColor="#94A3B8"
                        value={principalDesignation}
                        onChangeText={setPrincipalDesignation}
                        autoComplete="off"
                      />
                    </View>
                  </View>

                  <View style={[styles.row2, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Principal Email</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="principal@skanda.edu.in"
                        placeholderTextColor="#94A3B8"
                        value={principalEmail}
                        onChangeText={setPrincipalEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoComplete="off"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Principal Phone</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., +91 98450 12345"
                        placeholderTextColor="#94A3B8"
                        value={principalPhone}
                        onChangeText={setPrincipalPhone}
                        keyboardType="phone-pad"
                        autoComplete="off"
                      />
                    </View>
                  </View>
                </View>
              ) : null}
            </View>

            {/* Section 3: Location & Contact */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Location & Contact Details</Text>

              <View style={styles.row3}>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    City <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="e.g., Bengaluru"
                    placeholderTextColor="#94A3B8"
                    value={city}
                    onChangeText={setCity}
                    autoComplete="off"
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    State <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="e.g., Karnataka"
                    placeholderTextColor="#94A3B8"
                    value={stateName}
                    onChangeText={setStateName}
                    autoComplete="off"
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    Pincode <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="e.g., 560066"
                    placeholderTextColor="#94A3B8"
                    value={pincode}
                    onChangeText={setPincode}
                    keyboardType="numeric"
                    autoComplete="off"
                  />
                </View>
              </View>

              <View style={{ marginTop: 10 }}>
                <Text style={styles.label}>
                  Full Campus Address <Text style={styles.req}>*</Text>
                </Text>
                <TextInput
                  style={[styles.input, styles.textArea, webInputReset]}
                  placeholder="Street, Landmark, Locality..."
                  placeholderTextColor="#94A3B8"
                  value={address}
                  onChangeText={setAddress}
                  multiline
                  numberOfLines={2}
                  autoComplete="off"
                />
              </View>

              <View style={[styles.row2, { marginTop: 10 }]}>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    Official Phone <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="e.g., +91 80 4123 4567"
                    placeholderTextColor="#94A3B8"
                    value={phone}
                    onChangeText={setPhone}
                    keyboardType="phone-pad"
                    autoComplete="off"
                  />
                </View>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    Admissions Email <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset, email.length > 0 && !emailValid ? styles.inputError : null]}
                    placeholder="admissions.wfd@skanda.edu.in"
                    placeholderTextColor="#94A3B8"
                    value={email}
                    onChangeText={setEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoComplete="off"
                  />
                </View>
              </View>
            </View>

            {/* Section 4: Timings & Academic Session */}
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Campus Timings & Academic Session</Text>

              <View style={styles.row2}>
                <View style={styles.col}>
                  <Text style={styles.label}>
                    Start Time (24h) <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="08:30"
                    placeholderTextColor="#94A3B8"
                    value={startTime}
                    onChangeText={setStartTime}
                    autoComplete="off"
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                    <View style={styles.chipRow}>
                      {TIME_PRESETS.slice(0, 5).map((t) => (
                        <Pressable
                          key={`s-${t}`}
                          onPress={() => setStartTime(t)}
                          style={[styles.miniChip, startTime === t && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, startTime === t && styles.miniChipTextActive]}>{t}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>

                <View style={styles.col}>
                  <Text style={styles.label}>
                    End Time (24h) <Text style={styles.req}>*</Text>
                  </Text>
                  <TextInput
                    style={[styles.input, webInputReset]}
                    placeholder="15:30"
                    placeholderTextColor="#94A3B8"
                    value={endTime}
                    onChangeText={setEndTime}
                    autoComplete="off"
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                    <View style={styles.chipRow}>
                      {TIME_PRESETS.slice(5).map((t) => (
                        <Pressable
                          key={`e-${t}`}
                          onPress={() => setEndTime(t)}
                          style={[styles.miniChip, endTime === t && styles.miniChipActive]}
                        >
                          <Text style={[styles.miniChipText, endTime === t && styles.miniChipTextActive]}>{t}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </ScrollView>
                </View>
              </View>

              <View style={[styles.row2, { marginTop: 12 }]}>
                <View style={styles.col}>
                  <Text style={styles.label}>Active Academic Year</Text>
                  <View style={styles.chipRow}>
                    {ACADEMIC_YEARS.map((yr) => {
                      const active = activeAcademicYear === yr;
                      return (
                        <Pressable
                          key={yr}
                          onPress={() => setActiveAcademicYear(yr)}
                          style={[styles.pillBtn, active && styles.pillBtnActive]}
                        >
                          <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>{yr}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={styles.col}>
                  <Text style={styles.label}>Admission Status</Text>
                  <View style={styles.chipRow}>
                    {ADMISSION_STATUSES.map((st) => {
                      const active = admissionStatus === st.value;
                      return (
                        <Pressable
                          key={st.value}
                          onPress={() => setAdmissionStatus(st.value)}
                          style={[styles.pillBtn, active && styles.pillBtnActive]}
                        >
                          <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>{st.label}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Footer */}
          <View style={styles.footer}>
            <Pressable onPress={handleClose} style={styles.cancelBtn} disabled={submitting}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleSubmit}
              disabled={!isFormValid || submitting}
              style={[styles.submitBtn, (!isFormValid || submitting) && styles.submitBtnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.submitBtnText}>Create Branch & Continue to Setup →</Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.58)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 880,
    maxHeight: '92%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.16,
    shadowRadius: 24,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 16,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1D4ED8',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
  },
  errorBanner: {
    marginHorizontal: 22,
    marginTop: 12,
    padding: 12,
    borderRadius: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
  body: {
    flex: 1,
  },
  bodyContent: {
    padding: 22,
    gap: 16,
  },
  sectionBox: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 10,
  },
  collapsibleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  toggleBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  toggleBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  row2: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  row3: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  col: {
    flex: 1,
    minWidth: 210,
  },
  label: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
  },
  req: {
    color: '#DC2626',
  },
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
  inputError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  textArea: {
    minHeight: 62,
    textAlignVertical: 'top',
  },
  helperText: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 4,
  },
  pillGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  typeCard: {
    flex: 1,
    minWidth: 160,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  typeCardActive: {
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  typeLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  typeLabelActive: {
    color: '#1D4ED8',
  },
  typeDesc: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  typeDescActive: {
    color: '#1E40AF',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  miniChipActive: {
    borderColor: '#1D4ED8',
    backgroundColor: '#1D4ED8',
  },
  miniChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  miniChipTextActive: {
    color: '#FFFFFF',
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  pillBtnActive: {
    borderColor: '#1D4ED8',
    backgroundColor: '#1D4ED8',
  },
  pillBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  pillBtnTextActive: {
    color: '#FFFFFF',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 12,
    paddingHorizontal: 22,
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  cancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  cancelBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#334155',
  },
  submitBtn: {
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 9,
    backgroundColor: '#1D4ED8',
    minWidth: 240,
    alignItems: 'center',
  },
  submitBtnDisabled: {
    backgroundColor: '#93C5FD',
  },
  submitBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default SuperAdminWizardModal;
