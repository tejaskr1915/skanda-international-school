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
const ALL_STANDARDS = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
  'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
];
const COLLEGE_DEPTS = ['BCA', 'B.Tech CSE', 'B.Tech ECE', 'BBA', 'B.Com', 'B.Sc', 'BA', 'MCA', 'MBA'];
const FACILITY_OPTIONS = [
  'Transport / Bus Fleet',
  'Hostel Accommodation',
  'Library',
  'Science & Computer Labs',
  'Sports & Extracurriculars',
  'Smart Classrooms'
];
const ADMISSION_STATUSES = ['Open', 'Limited Seats', 'Waitlist'] as const;
const MEDIUM_OPTIONS = ['English', 'English / Kannada', 'English / Hindi'] as const;

export const SuperAdminWizardModal: React.FC<SuperAdminWizardModalProps> = ({ visible, onClose, onCreated }) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  // Step 1 — Identity, Leadership & Timings
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [affiliationNo, setAffiliationNo] = useState('');
  const [principalName, setPrincipalName] = useState('');
  const [campusTimings, setCampusTimings] = useState('8:30 AM - 3:30 PM');
  const [academicSession, setAcademicSession] = useState('2026-2027');
  const [admissionStatus, setAdmissionStatus] = useState<'Open' | 'Limited Seats' | 'Waitlist'>('Open');
  const [mode, setMode] = useState<'SCHOOL' | 'COLLEGE' | 'BOTH'>('BOTH');

  // Step 2 — Grade Range, Departments, Sections & Medium
  const [selectedBoards, setSelectedBoards] = useState<string[]>(['CBSE']);
  const [fromStd, setFromStd] = useState<string>('Nursery');
  const [toStd, setToStd] = useState<string>('Grade 10');
  const [selectedClasses, setSelectedClasses] = useState<string[]>(['Nursery', 'Grade 1', 'Grade 10']);
  const [sectionsText, setSectionsText] = useState('A, B, C');
  const [mediumOfInstruction, setMediumOfInstruction] = useState<string>('English');
  const [selectedDepts, setSelectedDepts] = useState<string[]>(['B.Tech CSE', 'BCA']);
  const [collegeDuration, setCollegeDuration] = useState('3-4 Years / 6-8 Semesters');
  const [seatCap, setSeatCap] = useState('60');

  // Step 3 — Subjects, Facilities & Fee Structure
  const [customSubject, setCustomSubject] = useState('');
  const [subjectCategory, setSubjectCategory] = useState<'Compulsory' | 'Language' | 'Elective'>('Compulsory');
  const [subjectsList, setSubjectsList] = useState<{ gradeOrCourse: string; name: string; category: string; isCompulsory: boolean }[]>([
    { gradeOrCourse: 'Grade 10', name: 'Mathematics Standard', category: 'Compulsory', isCompulsory: true },
    { gradeOrCourse: 'Grade 10', name: 'Science & Lab', category: 'Compulsory', isCompulsory: true }
  ]);
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>([
    'Transport / Bus Fleet',
    'Library',
    'Science & Computer Labs',
    'Smart Classrooms'
  ]);
  const [tuitionFee, setTuitionFee] = useState('85000');
  const [admissionFee, setAdmissionFee] = useState('15000');
  const [transportFee, setTransportFee] = useState('18000');
  const [hostelFee, setHostelFee] = useState('65000');
  const [libraryFee, setLibraryFee] = useState('2500');
  const [installments, setInstallments] = useState('3');

  const toggleItem = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const applyStandardRange = (fromVal: string, toVal: string) => {
    setFromStd(fromVal);
    setToStd(toVal);
    const i1 = ALL_STANDARDS.indexOf(fromVal);
    const i2 = ALL_STANDARDS.indexOf(toVal);
    if (i1 !== -1 && i2 !== -1 && i1 <= i2) {
      setSelectedClasses(ALL_STANDARDS.slice(i1, i2 + 1));
    }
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
      const parsedSections = sectionsText.split(',').map((s) => s.trim()).filter(Boolean);
      const syllabi = [
        ...(mode !== 'COLLEGE' ? selectedBoards.map((b) => ({ name: b, institutionType: 'SCHOOL' })) : []),
        ...(mode !== 'SCHOOL' ? selectedDepts.map((d) => ({ name: d, institutionType: 'COLLEGE' })) : [])
      ];
      const gradesOrCourses = [
        ...(mode !== 'COLLEGE' ? selectedClasses.map((c) => ({
          name: c,
          institutionType: 'SCHOOL',
          seatCapacity: Number(seatCap) || 60,
          sections: parsedSections.length > 0 ? parsedSections : ['A', 'B']
        })) : []),
        ...(mode !== 'SCHOOL' ? selectedDepts.map((d) => ({
          name: d,
          institutionType: 'COLLEGE',
          seatCapacity: Number(seatCap) || 60,
          sections: ['Sem 1']
        })) : [])
      ];
      const feeStructures = gradesOrCourses.map((g) => ({
        gradeOrCourse: g.name,
        tuitionFee: Number(tuitionFee) || 85000,
        admissionFee: Number(admissionFee) || 15000,
        installmentCount: Number(installments) || 3,
        transportFee: Number(transportFee) || 18000,
        hostelFee: Number(hostelFee) || 65000,
        libraryFee: Number(libraryFee) || 2500
      }));

      const res = await api.createCompleteBranch({
        code: code.trim(),
        name: name.trim(),
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        address: address.trim(),
        phone: phone.trim(),
        email: email.trim(),
        affiliationNo: affiliationNo.trim(),
        principalName: principalName.trim(),
        campusTimings: campusTimings.trim(),
        academicSession: academicSession.trim(),
        admissionStatus,
        mediumOfInstruction,
        facilities: selectedFacilities,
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
                    <Text style={s.label}>Principal / Campus Head</Text>
                    <TextInput style={s.input} value={principalName} onChangeText={setPrincipalName} placeholder="Dr. A. Sharma" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Affiliation / UDISE / AISHE No.</Text>
                    <TextInput style={s.input} value={affiliationNo} onChangeText={setAffiliationNo} placeholder="e.g. CBSE-830142" />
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
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Pincode</Text>
                    <TextInput style={s.input} value={pincode} onChangeText={setPincode} placeholder="560062" keyboardType="numeric" />
                  </View>
                </View>
                <Text style={s.label}>Full Campus Address</Text>
                <TextInput style={s.input} value={address} onChangeText={setAddress} placeholder="Street, Area, Landmark" />
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Official Phone</Text>
                    <TextInput style={s.input} value={phone} onChangeText={setPhone} placeholder="080-12345678" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Admissions Email</Text>
                    <TextInput style={s.input} value={email} onChangeText={setEmail} placeholder="admissions@skanda.edu.in" autoCapitalize="none" />
                  </View>
                </View>
                <View style={s.row2}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Campus Timings</Text>
                    <TextInput style={s.input} value={campusTimings} onChangeText={setCampusTimings} placeholder="8:30 AM - 3:30 PM" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Active Academic Year</Text>
                    <TextInput style={s.input} value={academicSession} onChangeText={setAcademicSession} />
                  </View>
                </View>

                <Text style={s.label}>Admission Status</Text>
                <View style={s.chipRow}>
                  {ADMISSION_STATUSES.map((st) => (
                    <TouchableOpacity key={st} style={[s.chip, admissionStatus === st && s.chipActive]} onPress={() => setAdmissionStatus(st)}>
                      <Text style={[s.chipText, admissionStatus === st && s.chipTextActive]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[s.label, { marginTop: 10 }]}>Institution Mode *</Text>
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
                    <Text style={[s.label, { marginTop: 10 }]}>Medium of Instruction</Text>
                    <View style={s.chipRow}>
                      {MEDIUM_OPTIONS.map((med) => (
                        <TouchableOpacity
                          key={med}
                          style={[s.chip, mediumOfInstruction === med && s.chipActive]}
                          onPress={() => setMediumOfInstruction(med)}
                        >
                          <Text style={[s.chipText, mediumOfInstruction === med && s.chipTextActive]}>{med}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={[s.label, { marginTop: 10 }]}>Standard / Grade Range (Auto-Generate)</Text>
                    <View style={s.row2}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 4 }}>From Standard</Text>
                        <View style={s.chipRow}>
                          {['Nursery', 'LKG', 'Grade 1', 'Grade 6'].map((std) => (
                            <TouchableOpacity key={std} style={[s.chip, fromStd === std && s.chipActive]} onPress={() => applyStandardRange(std, toStd)}>
                              <Text style={[s.chipText, fromStd === std && s.chipTextActive]}>{std}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, color: colors.textSecondary, marginBottom: 4 }}>To Standard</Text>
                        <View style={s.chipRow}>
                          {['Grade 5', 'Grade 10', 'Grade 12'].map((std) => (
                            <TouchableOpacity key={std} style={[s.chip, toStd === std && s.chipActive]} onPress={() => applyStandardRange(fromStd, std)}>
                              <Text style={[s.chipText, toStd === std && s.chipTextActive]}>{std}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    </View>

                    <Text style={[s.label, { marginTop: 10 }]}>Selected Classes ({selectedClasses.length})</Text>
                    <View style={s.chipRow}>
                      {ALL_STANDARDS.map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[s.chip, selectedClasses.includes(c) && s.chipActive]}
                          onPress={() => toggleItem(selectedClasses, setSelectedClasses, c)}
                        >
                          <Text style={[s.chipText, selectedClasses.includes(c) && s.chipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={[s.label, { marginTop: 10 }]}>Sections per Class (comma-separated)</Text>
                    <TextInput style={s.input} value={sectionsText} onChangeText={setSectionsText} placeholder="A, B, C" />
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
                    <Text style={[s.label, { marginTop: 10 }]}>Duration (Years / Semesters)</Text>
                    <TextInput style={s.input} value={collegeDuration} onChangeText={setCollegeDuration} />
                  </View>
                )}

                <Text style={s.label}>Default Seat Capacity per Class / Course</Text>
                <TextInput style={s.input} value={seatCap} onChangeText={setSeatCap} keyboardType="numeric" />
              </View>
            )}

            {step === 3 && (
              <View>
                <Text style={s.label}>Initial Subjects (Compulsory, Language & Elective)</Text>
                <View style={s.chipRow}>
                  {(['Compulsory', 'Language', 'Elective'] as const).map((cat) => (
                    <TouchableOpacity key={cat} style={[s.chip, subjectCategory === cat && s.chipActive]} onPress={() => setSubjectCategory(cat)}>
                      <Text style={[s.chipText, subjectCategory === cat && s.chipTextActive]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} value={customSubject} onChangeText={setCustomSubject} placeholder="e.g. Physics, Sanskrit, AI" />
                  <TouchableOpacity
                    style={s.primaryBtn}
                    onPress={() => {
                      if (!customSubject.trim()) return;
                      const targetGrade = selectedClasses[0] || selectedDepts[0] || 'Grade 10';
                      setSubjectsList((prev) => [
                        ...prev,
                        { gradeOrCourse: targetGrade, name: customSubject.trim(), category: subjectCategory, isCompulsory: subjectCategory === 'Compulsory' }
                      ]);
                      setCustomSubject('');
                    }}
                  >
                    <Text style={s.primaryBtnText}>+ Add</Text>
                  </TouchableOpacity>
                </View>
                <View style={{ marginBottom: 10 }}>
                  {subjectsList.map((sub, i) => (
                    <View key={i} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 3 }}>
                      <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                        • {sub.gradeOrCourse}: {sub.name} ({sub.category})
                      </Text>
                      <TouchableOpacity onPress={() => setSubjectsList((prev) => prev.filter((_, idx) => idx !== i))}>
                        <Text style={{ fontSize: 11, color: '#DC2626', fontWeight: '700' }}>Remove</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>

                <Text style={s.label}>Available Campus Facilities</Text>
                <View style={[s.chipRow, { marginBottom: 12 }]}>
                  {FACILITY_OPTIONS.map((fac) => (
                    <TouchableOpacity
                      key={fac}
                      style={[s.chip, selectedFacilities.includes(fac) && s.chipActive]}
                      onPress={() => toggleItem(selectedFacilities, setSelectedFacilities, fac)}
                    >
                      <Text style={[s.chipText, selectedFacilities.includes(fac) && s.chipTextActive]}>{fac}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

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
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Library Fee (₹)</Text>
                    <TextInput style={s.input} value={libraryFee} onChangeText={setLibraryFee} keyboardType="numeric" />
                  </View>
                </View>
                <Text style={s.label}>Installment Count</Text>
                <TextInput style={s.input} value={installments} onChangeText={setInstallments} keyboardType="numeric" />

                <View style={s.reviewBox}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark, marginBottom: 6 }}>
                    Campus Blueprint Summary
                  </Text>
                  <Text style={s.reviewLine}>Branch: {name} ({code.toUpperCase()}) • {city}, {stateName} {pincode}</Text>
                  <Text style={s.reviewLine}>Principal: {principalName || 'TBD'} • Timings: {campusTimings}</Text>
                  <Text style={s.reviewLine}>Mode: {mode} • Status: {admissionStatus} • Medium: {mediumOfInstruction}</Text>
                  <Text style={s.reviewLine}>
                    Facilities ({selectedFacilities.length}): {selectedFacilities.join(', ')}
                  </Text>
                  <Text style={s.reviewLine}>
                    Tuition: ₹{tuitionFee} | Admission: ₹{admissionFee} | Library: ₹{libraryFee} | Installments: {installments}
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
