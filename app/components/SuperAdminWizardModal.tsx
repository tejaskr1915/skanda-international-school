import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Modal, ScrollView, StyleSheet } from 'react-native';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';

interface SuperAdminWizardModalProps {
  visible: boolean;
  onClose: () => void;
  onCreated: (branch: any) => void;
}

const SCHOOL_BOARDS = ['CBSE', 'ICSE_ISC', 'STATE'];
const SCHOOL_CLASSES = ['Nursery', 'Grade 1', 'Grade 5', 'Grade 8', 'Grade 10', 'Grade 12'];
const COLLEGE_DEPTS = ['BCA', 'B.Tech CSE', 'B.Tech ECE', 'BBA', 'B.Com', 'B.Sc', 'BA', 'MCA', 'MBA'];

export const SuperAdminWizardModal: React.FC<SuperAdminWizardModalProps> = ({ visible, onClose, onCreated }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Step 1
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [academicSession, setAcademicSession] = useState('2026-2027');
  const [mode, setMode] = useState<'SCHOOL' | 'COLLEGE' | 'BOTH'>('BOTH');

  // Step 2
  const [selectedBoards, setSelectedBoards] = useState<string[]>(['CBSE']);
  const [selectedClasses, setSelectedClasses] = useState<string[]>(['Grade 10']);
  const [selectedDepts, setSelectedDepts] = useState<string[]>(['B.Tech CSE', 'BCA']);
  const [seatCap, setSeatCap] = useState('60');
  const [customSubject, setCustomSubject] = useState('Mathematics Standard');
  const [subjectsList, setSubjectsList] = useState<{ gradeOrCourse: string; name: string; isCompulsory: boolean }[]>([
    { gradeOrCourse: 'Grade 10', name: 'Mathematics Standard', isCompulsory: true },
    { gradeOrCourse: 'Grade 10', name: 'Science & Lab', isCompulsory: true }
  ]);

  // Step 3
  const [tuitionFee, setTuitionFee] = useState('85000');
  const [admissionFee, setAdmissionFee] = useState('15000');
  const [transportFee, setTransportFee] = useState('18000');
  const [hostelFee, setHostelFee] = useState('65000');
  const [installments, setInstallments] = useState('3');

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleNext1 = () => {
    setError('');
    if (!code.trim() || !name.trim() || !city.trim()) {
      setError('Branch Code, Branch Name, and City are required.');
      return;
    }
    setStep(2);
  };

  const handleSubmit = async () => {
    setError('');
    setSaving(true);
    try {
      const syllabi = [
        ...(mode !== 'COLLEGE' ? selectedBoards.map((b) => ({ name: b, institutionType: 'SCHOOL' })) : []),
        ...(mode !== 'SCHOOL' ? selectedDepts.map((d) => ({ name: d, institutionType: 'COLLEGE' })) : [])
      ];
      const gradesOrCourses = [
        ...(mode !== 'COLLEGE' ? selectedClasses.map((c) => ({ name: c, institutionType: 'SCHOOL', seatCapacity: Number(seatCap) || 60 })) : []),
        ...(mode !== 'SCHOOL' ? selectedDepts.map((d) => ({ name: d, institutionType: 'COLLEGE', seatCapacity: Number(seatCap) || 60 })) : [])
      ];
      const feeStructures = gradesOrCourses.map((g) => ({
        gradeOrCourse: g.name,
        tuitionFee: Number(tuitionFee) || 85000,
        transportFee: Number(transportFee) || 18000,
        hostelFee: Number(hostelFee) || 65000,
        libraryFee: 2500
      }));

      const res = await api.createCompleteBranch({
        code: code.trim(),
        name: name.trim(),
        city: city.trim(),
        state: stateName.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        academicSession: academicSession.trim(),
        institutionMode: mode,
        syllabi,
        gradesOrCourses,
        subjects: subjectsList,
        feeStructures
      });

      setStep(1);
      setCode('');
      setName('');
      setCity('');
      onCreated(res.branch);
    } catch (e: any) {
      setError(e.message || 'Failed to create campus branch.');
      if ((e.message || '').toLowerCase().includes('already exists')) setStep(1);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <View style={s.card}>
          <View style={s.header}>
            <View>
              <Text style={s.title}>🏫 Create New Campus Branch (Step {step} of 3)</Text>
              <Text style={s.sub}>
                {step === 1
                  ? 'Step 1 — Campus Identity, Contact & Institution Mode'
                  : step === 2
                    ? 'Step 2 — Boards, Departments, Classes & Initial Subjects'
                    : 'Step 3 — Branch Fee Structure & Final Review'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose}>
              <Text style={{ fontSize: 18, fontWeight: '800', color: colors.textSecondary }}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={s.body} contentContainerStyle={{ padding: 20 }}>
            {!!error && (
              <View style={s.errBox}>
                <Text style={s.errText}>⚠️ {error}</Text>
              </View>
            )}

            {step === 1 && (
              <View>
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Branch Code *</Text>
                    <TextInput style={s.input} value={code} onChangeText={(v) => { setCode(v); setError(''); }} placeholder="e.g. MYS-01" />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Text style={s.label}>Branch Name *</Text>
                    <TextInput style={s.input} value={name} onChangeText={(v) => { setName(v); setError(''); }} placeholder="e.g. Skanda Mysuru Campus" />
                  </View>
                </View>
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>City *</Text>
                    <TextInput style={s.input} value={city} onChangeText={setCity} placeholder="City" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>State</Text>
                    <TextInput style={s.input} value={stateName} onChangeText={setStateName} placeholder="State" />
                  </View>
                </View>
                <Text style={s.label}>Full Campus Address</Text>
                <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Street, Area, Pincode" />
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Contact Phone</Text>
                    <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="080-12345678" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Campus Email</Text>
                    <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="campus@skanda.edu.in" autoCapitalize="none" />
                  </View>
                </View>
                <Text style={s.label}>Active Academic Session</Text>
                <TextInput style={s.input} value={academicSession} onChangeText={setAcademicSession} />

                <Text style={s.label}>Institution Mode *</Text>
                <View style={s.chipRow}>
                  {(['SCHOOL', 'COLLEGE', 'BOTH'] as const).map((m) => (
                    <TouchableOpacity key={m} style={[s.chip, mode === m && s.chipActive]} onPress={() => setMode(m)}>
                      <Text style={[s.chipText, mode === m && s.chipTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {step === 2 && (
              <View>
                {mode !== 'COLLEGE' && (
                  <View style={{ marginBottom: 14 }}>
                    <Text style={s.label}>Enabled School Boards</Text>
                    <View style={s.chipRow}>
                      {SCHOOL_BOARDS.map((b) => (
                        <TouchableOpacity
                          key={b}
                          style={[s.chip, selectedBoards.includes(b) && s.chipActive]}
                          onPress={() => toggleItem(selectedBoards, setSelectedBoards, b)}
                        >
                          <Text style={[s.chipText, selectedBoards.includes(b) && s.chipTextActive]}>{b}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={[s.label, { marginTop: 10 }]}>Initial School Classes</Text>
                    <View style={s.chipRow}>
                      {SCHOOL_CLASSES.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[s.chip, selectedClasses.includes(c) && s.chipActive]}
                          onPress={() => toggleItem(selectedClasses, setSelectedClasses, c)}
                        >
                          <Text style={[s.chipText, selectedClasses.includes(c) && s.chipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                {mode !== 'SCHOOL' && (
                  <View style={{ marginBottom: 14 }}>
                    <Text style={s.label}>College Departments & Degree Courses</Text>
                    <View style={s.chipRow}>
                      {COLLEGE_DEPTS.map((d) => (
                        <TouchableOpacity
                          key={d}
                          style={[s.chip, selectedDepts.includes(d) && s.chipActive]}
                          onPress={() => toggleItem(selectedDepts, setSelectedDepts, d)}
                        >
                          <Text style={[s.chipText, selectedDepts.includes(d) && s.chipTextActive]}>{d}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <Text style={s.label}>Default Seat Capacity per Class/Course</Text>
                <TextInput style={s.input} value={seatCap} onChangeText={setSeatCap} keyboardType="numeric" />

                <Text style={s.label}>Add Initial Compulsory Subject</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} value={customSubject} onChangeText={setCustomSubject} />
                  <TouchableOpacity
                    style={s.primaryBtn}
                    onPress={() => {
                      if (!customSubject.trim()) return;
                      const targetGrade = selectedClasses[0] || selectedDepts[0] || 'Grade 10';
                      setSubjectsList((prev) => [...prev, { gradeOrCourse: targetGrade, name: customSubject.trim(), isCompulsory: true }]);
                      setCustomSubject('');
                    }}
                  >
                    <Text style={s.primaryBtnText}>+ Add</Text>
                  </TouchableOpacity>
                </View>
                {subjectsList.map((sub, i) => (
                  <Text key={i} style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 2 }}>
                    • {sub.gradeOrCourse}: {sub.name}
                  </Text>
                ))}
              </View>
            )}

            {step === 3 && (
              <View>
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Annual Tuition Fee (₹)</Text>
                    <TextInput style={s.input} value={tuitionFee} onChangeText={setTuitionFee} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Admission Fee (₹)</Text>
                    <TextInput style={s.input} value={admissionFee} onChangeText={setAdmissionFee} keyboardType="numeric" />
                  </View>
                </View>
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Transport Fee (₹)</Text>
                    <TextInput style={s.input} value={transportFee} onChangeText={setTransportFee} keyboardType="numeric" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Hostel Fee (₹)</Text>
                    <TextInput style={s.input} value={hostelFee} onChangeText={setHostelFee} keyboardType="numeric" />
                  </View>
                </View>
                <Text style={s.label}>Installment Count</Text>
                <TextInput style={s.input} value={installments} onChangeText={setInstallments} keyboardType="numeric" />

                <View style={s.reviewBox}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark, marginBottom: 6 }}>
                    Campus Blueprint Summary
                  </Text>
                  <Text style={s.reviewLine}>Branch: {name} ({code.toUpperCase()}) • {city}, {stateName}</Text>
                  <Text style={s.reviewLine}>Mode: {mode} • Session: {academicSession}</Text>
                  <Text style={s.reviewLine}>
                    Boards/Depts: {[...(mode !== 'COLLEGE' ? selectedBoards : []), ...(mode !== 'SCHOOL' ? selectedDepts : [])].join(', ')}
                  </Text>
                  <Text style={s.reviewLine}>
                    Tuition: ₹{tuitionFee} | Admission: ₹{admissionFee} | Installments: {installments}
                  </Text>
                </View>
              </View>
            )}
          </ScrollView>

          <View style={s.footer}>
            {step > 1 && (
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setStep((sVal) => (sVal - 1) as any)}>
                <Text style={s.secondaryBtnText}>← Back</Text>
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }} />
            {step === 1 && (
              <TouchableOpacity style={s.primaryBtn} onPress={handleNext1}>
                <Text style={s.primaryBtnText}>Next: Boards & Classes ➜</Text>
              </TouchableOpacity>
            )}
            {step === 2 && (
              <TouchableOpacity style={s.primaryBtn} onPress={() => setStep(3)}>
                <Text style={s.primaryBtnText}>Next: Fee Structure & Review ➜</Text>
              </TouchableOpacity>
            )}
            {step === 3 && (
              <TouchableOpacity style={s.primaryBtn} onPress={handleSubmit} disabled={saving}>
                <Text style={s.primaryBtnText}>{saving ? 'Creating...' : 'Create Complete Campus Branch'}</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
};

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.6)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  card: {
    width: '100%',
    maxWidth: 680,
    maxHeight: '88%',
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    overflow: 'hidden',
    ...shadows.modal
  },
  header: {
    padding: 18,
    backgroundColor: '#EFF6FF',
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center'
  },
  title: { fontSize: 16, fontWeight: '900', color: colors.brandDark },
  sub: { fontSize: 12, color: colors.brandPrimary, fontWeight: '600', marginTop: 2 },
  body: { flex: 1 },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: colors.borderDefault,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  row2: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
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
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: '#FFFFFF'
  },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  reviewBox: { backgroundColor: '#EFF6FF', padding: 14, borderRadius: borderRadius.md, borderWidth: 1, borderColor: '#BFDBFE', marginTop: 8 },
  reviewLine: { fontSize: 12, color: colors.brandDark, marginBottom: 4 },
  errBox: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', padding: 10, borderRadius: borderRadius.md, marginBottom: 12 },
  errText: { color: '#B91C1C', fontSize: 12, fontWeight: '700' },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  secondaryBtn: { borderWidth: 1, borderColor: colors.borderDefault, paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  secondaryBtnText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' }
});
