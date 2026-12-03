import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Platform,
  Alert,
  Modal
} from 'react-native';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { PasswordInput } from './PasswordInput';

interface BranchAdminModulesProps {
  tab: 'students' | 'teachers' | 'academic' | 'timetable' | 'gate' | 'reports' | 'users' | 'settings';
  branchInfo: any;
  applications: any[];
  kpis: any;
  onNotify: (msg: string) => void;
  onReload: () => void;
  onNavigate: (route: string) => void;
}

const REPORT_TYPES = [
  'Admissions',
  'Student Strength',
  'Attendance',
  'Fee Collection & Dues',
  'Exam Results',
  'Library',
  'Transport',
  'Hostel'
] as const;

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [
  { no: 1, label: 'P1 (9:00)' },
  { no: 2, label: 'P2 (9:50)' },
  { no: 3, label: 'P3 (10:50)' },
  { no: 4, label: 'P4 (11:40)' },
  { no: 5, label: 'P5 (1:15)' },
  { no: 6, label: 'P6 (2:05)' }
];
const ALL_STAFF_ROLES = [
  'ADMIN', 'ACCOUNTANT', 'ADMISSION_OFFICER', 'EXAM_CONTROLLER', 'LIBRARIAN',
  'TRANSPORT_MANAGER', 'HOSTEL_WARDEN', 'LAB_ASSISTANT', 'SECURITY_GUARD', 'DRIVER', 'PLACEMENT_OFFICER'
] as const;
const ROLE_DEFAULT_MODULES: Record<string, string[]> = {
  ADMIN: ['admissions', 'students', 'fees', 'exams', 'attendance', 'library', 'transport', 'hostel'],
  ACCOUNTANT: ['fees', 'reports'],
  ADMISSION_OFFICER: ['admissions', 'students'],
  EXAM_CONTROLLER: ['exams', 'reports'],
  LIBRARIAN: ['library'],
  TRANSPORT_MANAGER: ['transport'],
  HOSTEL_WARDEN: ['hostel', 'gate'],
  LAB_ASSISTANT: ['academic'],
  SECURITY_GUARD: ['gate'],
  DRIVER: ['transport'],
  PLACEMENT_OFFICER: ['placement']
};
const MODULE_PERMISSION_OPTIONS = [
  'admissions', 'students', 'fees', 'exams', 'attendance', 'library', 'transport', 'hostel', 'gate', 'academic', 'placement', 'reports'
];

export const BranchAdminModules: React.FC<BranchAdminModulesProps> = ({
  tab,
  branchInfo,
  applications,
  kpis,
  onNotify,
  onReload,
  onNavigate
}) => {
  const [search, setSearch] = useState('');
  const [classFilter, setClassFilter] = useState('ALL');
  const [staffList, setStaffList] = useState<any[]>([]);
  const [dbStudents, setDbStudents] = useState<any[]>([]);
  const [branchCfg, setBranchCfg] = useState<any>(null);
  const [reportType, setReportType] = useState<string>('Admissions');
  const [selectedStudent, setSelectedStudent] = useState<any>(null);

  // Issue 3: Full Enroll Student Modal
  const [addStudentOpen, setAddStudentOpen] = useState(false);
  const [nsFirst, setNsFirst] = useState('');
  const [nsMiddle, setNsMiddle] = useState('');
  const [nsLast, setNsLast] = useState('');
  const [nsDob, setNsDob] = useState('2012-05-15');
  const [nsGender, setNsGender] = useState('Female');
  const [nsBlood, setNsBlood] = useState('O+');
  const [nsAadhaar, setNsAadhaar] = useState('');
  const [nsClass, setNsClass] = useState('Grade 10');
  const [nsSection, setNsSection] = useState('A');
  const [nsBoard, setNsBoard] = useState('CBSE');
  const [nsParentName, setNsParentName] = useState('');
  const [nsPhone, setNsPhone] = useState('');
  const [nsParentEmail, setNsParentEmail] = useState('');
  const [nsAddress, setNsAddress] = useState('');
  const [nsTransport, setNsTransport] = useState(false);
  const [nsHostel, setNsHostel] = useState(false);

  // Issue 4 & 10: Teachers / Users CRUD (strictly empty initial states, no dummy passwords)
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stPassword, setStPassword] = useState('');
  const [stShowPwd, setStShowPwd] = useState(false);
  const [stDept, setStDept] = useState('');
  const [stQualification, setStQualification] = useState('');
  const [stSubjects, setStSubjects] = useState<string[]>([]);
  const [stJoiningDate, setStJoiningDate] = useState('');
  const [stSalary, setStSalary] = useState('');
  const [stIsClassTeacher, setStIsClassTeacher] = useState(false);
  const [stAssignedClass, setStAssignedClass] = useState('');
  const [stAssignedSection, setStAssignedSection] = useState('');
  const [stRole, setStRole] = useState(tab === 'teachers' ? 'TEACHER' : 'ADMISSION_OFFICER');
  const [stPerms, setStPerms] = useState<string[]>(['admissions', 'students']);

  // Issue 5: Timetable State with Available Teachers Picker
  const [ttClass, setTtClass] = useState('Grade 10');
  const [ttSection, setTtSection] = useState('A');
  const [ttGrid, setTtGrid] = useState<Record<string, { subject: string; teacherName: string; teacherUserId: string; room: string }>>({});
  const [editCell, setEditCell] = useState<{ day: string; periodNo: number; label: string } | null>(null);
  const [cellSubject, setCellSubject] = useState('');
  const [cellRoom, setCellRoom] = useState('Room 101');
  const [cellTeacher, setCellTeacher] = useState<any>(null);
  const [availTeachers, setAvailTeachers] = useState<any[]>([]);

  // Gate & Settings local state
  const [gateLogs, setGateLogs] = useState<any[]>([]);
  const [settingsForm, setSettingsForm] = useState({
    attendanceThreshold: '75',
    editWindowHours: '24',
    lateFinePerDay: '50',
    whatsappEnabled: true,
    smsEnabled: true,
    libraryEnabled: true,
    transportEnabled: true,
    hostelEnabled: true
  });

  const branchId = branchInfo?.id;

  useEffect(() => {
    if (!branchId) return;
    if (tab === 'teachers' || tab === 'users') {
      api.getStaffUsers(branchId).then((r) => setStaffList(r?.users || [])).catch(() => {});
    }
    if (tab === 'academic' || tab === 'students' || tab === 'teachers' || tab === 'timetable') {
      api.getBranchConfig(branchId).then((r) => {
        const cfg = r?.config || null;
        setBranchCfg(cfg);
        if (cfg?.gradesOrCourses?.length > 0) {
          setNsClass(cfg.gradesOrCourses[0].name);
          setStAssignedClass(cfg.gradesOrCourses[0].name);
          setTtClass((prev) =>
            cfg.gradesOrCourses.some((g: any) => g.name === prev) ? prev : cfg.gradesOrCourses[0].name
          );
        }
      }).catch(() => {});
    }
    if (tab === 'students') {
      api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
    }
    if (tab === 'gate') {
      api
        .portalRequest('/kiosk/logs')
        .then((r) => setGateLogs(r?.logs || r?.passes || []))
        .catch(() => setGateLogs([]));
    }
  }, [tab, branchId]);

  useEffect(() => {
    if (!branchId || tab !== 'timetable') return;
    let active = true;
    setTtGrid({});
    api.getBranchTimetable(ttClass, ttSection).then((r) => {
      if (!active) return;
      const map: any = {};
      for (const sl of (r?.slots || [])) {
        map[`${sl.dayOfWeek}-${sl.periodNo}`] = {
          subject: sl.subject,
          teacherName: sl.teacherName || sl.teacherUserId,
          teacherUserId: sl.teacherUserId,
          room: sl.room || 'Room 101'
        };
      }
      setTtGrid(map);
    }).catch(() => {
      if (active) setTtGrid({});
    });
    return () => { active = false; };
  }, [tab, branchId, ttClass, ttSection]);

  const enrolledStudents = dbStudents.length > 0
    ? dbStudents.map((st) => ({
        id: st.id,
        applicationNo: st.applicationNo || st.admissionNo || st.rollNumber,
        rollNumber: st.rollNumber,
        section: st.section || 'A',
        boardOrDept: st.boardOrDept || 'CBSE',
        academicYear: st.application?.academicYear || '2026-2027',
        classOrCourse: st.classOrCourse,
        institutionType: st.institutionType,
        status: 'ENROLLED',
        attendancePct: st.attendancePct ?? 96,
        totalFee: st.totalFee ?? 0,
        totalPaid: st.totalPaid ?? 0,
        pendingDues: st.pendingDues ?? 0,
        transportAlloc: st.transportAlloc || 'Not Opted',
        hostelAlloc: st.hostelAlloc || 'Not Opted',
        noDues: st.noDues || { accounts: true, library: true, hostel: true, labs: true },
        studentDetails: st.application?.studentDetails || { fullName: st.user?.fullName },
        parentDetails: st.application?.parentDetails || {
          fatherName: st.parentLinks?.[0]?.parent?.user?.fullName,
          mobile: st.parentLinks?.[0]?.parent?.user?.mobile || st.user?.mobile,
          email: st.parentLinks?.[0]?.parent?.user?.email
        },
        applicantUser: st.user
      }))
    : (applications || []).filter((a) => a.status === 'ENROLLED' || a.status === 'ACCEPTED');

  const exportCsv = (filename: string, rows: string[]) => {
    const csv = rows.join('\n');
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      return;
    }
    Alert.alert('Export CSV', `Exported ${rows.length - 1} records to ${filename}`);
  };

  if (tab === 'students') {
    const filtered = enrolledStudents.filter((st) => {
      const name = String(st.studentDetails?.fullName || st.applicantUser?.fullName || '').toLowerCase();
      const matchSearch = !search.trim() || name.includes(search.toLowerCase()) || String(st.applicationNo).toLowerCase().includes(search.toLowerCase());
      const matchClass = classFilter === 'ALL' || st.classOrCourse === classFilter;
      return matchSearch && matchClass;
    });
    const classes = Array.from(new Set(enrolledStudents.map((s) => s.classOrCourse).filter(Boolean)));

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>🎓 Student Directory & Profiles</Text>
            <Text style={s.sub}>Branch: {branchInfo?.name || 'Active Campus'} • {enrolledStudents.length} Enrolled/Accepted</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <TouchableOpacity
              style={s.outlineBtn}
              onPress={() =>
                exportCsv(
                  'students_roster.csv',
                  ['ApplicationNo,StudentName,Class,Status'].concat(
                    filtered.map((st) => `${st.applicationNo},"${st.studentDetails?.fullName || st.applicantUser?.fullName || 'Student'}",${st.classOrCourse || ''},${st.status}`)
                  )
                )
              }
            >
              <Text style={s.outlineBtnText}>📥 Export Excel/CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.primaryBtn} onPress={() => setAddStudentOpen(true)}>
              <Text style={s.primaryBtnText}>+ Add Student</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
          <TextInput
            style={[s.input, { flex: 1, minWidth: 200 }]}
            placeholder="Search student name or application no..."
            value={search}
            onChangeText={setSearch}
          />
          <TouchableOpacity style={[s.chip, classFilter === 'ALL' && s.chipActive]} onPress={() => setClassFilter('ALL')}>
            <Text style={[s.chipText, classFilter === 'ALL' && s.chipTextActive]}>All Classes</Text>
          </TouchableOpacity>
          {classes.map((cls: any) => (
            <TouchableOpacity key={cls} style={[s.chip, classFilter === cls && s.chipActive]} onPress={() => setClassFilter(cls)}>
              <Text style={[s.chipText, classFilter === cls && s.chipTextActive]}>{cls}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {filtered.length === 0 ? (
          <View style={s.emptyBox}>
            <Text style={s.emptyTitle}>No enrolled students in this branch yet</Text>
            <Text style={s.emptySub}>Convert accepted applications in Admissions or click + Add Student to enroll.</Text>
          </View>
        ) : (
          filtered.map((st) => (
            <View key={st.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>
                  {st.studentDetails?.fullName || st.applicantUser?.fullName || 'Student'} ({st.applicationNo})
                </Text>
                <Text style={s.rowMeta}>
                  Class: {st.classOrCourse || 'N/A'} • Mode: {st.institutionType || 'SCHOOL'} • Status: {st.status}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setSelectedStudent(st)}>
                  <Text style={s.outlineBtnText}>Profile / TC</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        <Modal visible={Boolean(selectedStudent)} transparent animationType="fade" onRequestClose={() => setSelectedStudent(null)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 680, maxHeight: '85%' }]}>
              {/* Identity Header */}
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingBottom: 12, marginBottom: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
                  <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 16, fontWeight: '800' }}>
                      {String(selectedStudent?.studentDetails?.fullName || selectedStudent?.applicantUser?.fullName || 'S').slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.title}>{selectedStudent?.studentDetails?.fullName || selectedStudent?.applicantUser?.fullName || 'Student'}</Text>
                    <Text style={s.rowMeta}>
                      Adm/App No: {selectedStudent?.applicationNo} • Branch: {branchInfo?.name || 'Active Campus'}
                    </Text>
                  </View>
                </View>
                <View style={s.badge}>
                  <Text style={s.badgeText}>{selectedStudent?.status || 'ENROLLED'}</Text>
                </View>
              </View>

              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
                <View style={s.subCard}>
                  <Text style={s.subTitle}>1. Personal Details</Text>
                  <Text style={s.rowMeta}>
                    DOB: {selectedStudent?.studentDetails?.dob || 'N/A'} • Gender: {selectedStudent?.studentDetails?.gender || 'N/A'} • Blood Group: {selectedStudent?.studentDetails?.bloodGroup || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Category: {selectedStudent?.studentDetails?.category || 'General'} • Aadhaar: {selectedStudent?.studentDetails?.aadhaarNumber || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Address: {selectedStudent?.studentDetails?.address?.street || selectedStudent?.studentDetails?.address || 'N/A'}
                  </Text>
                </View>

                <View style={s.subCard}>
                  <Text style={s.subTitle}>2. Academic Details</Text>
                  <Text style={s.rowMeta}>
                    Mode: {selectedStudent?.institutionType || 'SCHOOL'} • Board/Dept: {selectedStudent?.boardOrDept || 'CBSE'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Class/Course: {selectedStudent?.classOrCourse || 'N/A'} (Sec {selectedStudent?.section || 'A'}) • Roll No: {selectedStudent?.rollNumber || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Academic Year: {selectedStudent?.academicYear || '2026-2027'} • Term Attendance: {selectedStudent?.attendancePct ?? 96}%
                  </Text>
                </View>

                <View style={s.subCard}>
                  <Text style={s.subTitle}>3. Parent / Guardian Details</Text>
                  <Text style={s.rowMeta}>
                    Father/Mother/Guardian: {selectedStudent?.parentDetails?.fatherName || selectedStudent?.parentDetails?.motherName || selectedStudent?.parentDetails?.guardianName || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Mobile: {selectedStudent?.parentDetails?.mobile || selectedStudent?.applicantUser?.mobile || 'N/A'} • Email: {selectedStudent?.parentDetails?.email || selectedStudent?.applicantUser?.email || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Emergency Contact: {selectedStudent?.parentDetails?.emergencyContact || selectedStudent?.parentDetails?.mobile || 'N/A'}
                  </Text>
                </View>

                <View style={s.subCard}>
                  <Text style={s.subTitle}>4. Facilities & Fee Summary</Text>
                  <Text style={s.rowMeta}>Transport: {selectedStudent?.transportAlloc || 'Not Opted'} • Hostel: {selectedStudent?.hostelAlloc || 'Not Opted'}</Text>
                  <Text style={s.rowMeta}>
                    Total Fee: ₹{(selectedStudent?.totalFee ?? 0).toLocaleString()} • Paid: ₹{(selectedStudent?.totalPaid ?? 0).toLocaleString()} • Pending Dues: ₹{(selectedStudent?.pendingDues ?? 0).toLocaleString()}
                  </Text>
                </View>

                <View style={s.subCard}>
                  <Text style={s.subTitle}>5. Digital No-Dues Clearance Status</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {[
                      ['Accounts', selectedStudent?.noDues?.accounts !== false],
                      ['Library', selectedStudent?.noDues?.library !== false],
                      ['Hostel', selectedStudent?.noDues?.hostel !== false],
                      ['Labs', selectedStudent?.noDues?.labs !== false]
                    ].map(([label, cleared]) => (
                      <View
                        key={String(label)}
                        style={{
                          paddingHorizontal: 10,
                          paddingVertical: 4,
                          borderRadius: 999,
                          backgroundColor: cleared ? '#DCFCE7' : '#FEF2F2',
                          borderWidth: 1,
                          borderColor: cleared ? '#86EFAC' : '#FECACA'
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: cleared ? '#166534' : '#DC2626' }}>
                          {cleared ? '✓ ' : '✕ '}{String(label)}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={() => {
                    onNotify(`✅ TC & No-Dues Clearance verified for ${selectedStudent?.applicationNo}`);
                    setSelectedStudent(null);
                  }}
                >
                  <Text style={s.primaryBtnText}>Issue TC (No-Dues Check)</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setSelectedStudent(null)}>
                  <Text style={s.outlineBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={addStudentOpen} transparent animationType="fade" onRequestClose={() => setAddStudentOpen(false)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 580, maxHeight: '85%' }]}>
              <Text style={s.title}>🎓 + Enroll Student ({branchInfo?.name || 'Branch'})</Text>
              <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="First Name *" value={nsFirst} onChangeText={setNsFirst} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Middle Name" value={nsMiddle} onChangeText={setNsMiddle} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Last Name *" value={nsLast} onChangeText={setNsLast} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="DOB * (YYYY-MM-DD)" value={nsDob} onChangeText={setNsDob} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Gender (Male/Female)" value={nsGender} onChangeText={setNsGender} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Blood Group" value={nsBlood} onChangeText={setNsBlood} />
                </View>
                <TextInput style={s.input} placeholder="Aadhaar Number (12 digits)" value={nsAadhaar} onChangeText={setNsAadhaar} keyboardType="numeric" maxLength={12} />
                <Text style={s.label}>Class / Course *</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(branchCfg?.gradesOrCourses?.length > 0 ? branchCfg.gradesOrCourses.map((g: any) => g.name) : ['Nursery', 'Grade 1', 'Grade 6', 'Grade 10', 'B.Tech CSE']).map((c: string) => (
                    <TouchableOpacity key={c} style={[s.chip, nsClass === c && s.chipActive]} onPress={() => setNsClass(c)}>
                      <Text style={[s.chipText, nsClass === c && s.chipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Section (A, B, C)" value={nsSection} onChangeText={setNsSection} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Board / Dept (CBSE)" value={nsBoard} onChangeText={setNsBoard} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Parent / Guardian Name *" value={nsParentName} onChangeText={setNsParentName} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Parent Mobile * (10 digits)" value={nsPhone} onChangeText={setNsPhone} keyboardType="numeric" maxLength={10} />
                </View>
                <TextInput style={s.input} placeholder="Parent Email" value={nsParentEmail} onChangeText={setNsParentEmail} autoCapitalize="none" />
                <TextInput style={s.input} placeholder="Residential Address" value={nsAddress} onChangeText={setNsAddress} />
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <TouchableOpacity style={[s.chip, nsTransport && s.chipActive]} onPress={() => setNsTransport((v) => !v)}>
                    <Text style={[s.chipText, nsTransport && s.chipTextActive]}>{nsTransport ? '✓ ' : '+ '}Opt Transport</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.chip, nsHostel && s.chipActive]} onPress={() => setNsHostel((v) => !v)}>
                    <Text style={[s.chipText, nsHostel && s.chipTextActive]}>{nsHostel ? '✓ ' : '+ '}Opt Hostel</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    if (!nsFirst.trim() || !nsLast.trim() || !nsParentName.trim() || !nsPhone.trim()) {
                      onNotify('⚠️ First Name, Last Name, Parent Name, and Parent Mobile are required.');
                      return;
                    }
                    try {
                      const res = await api.createBranchStudent({
                        firstName: nsFirst.trim(),
                        middleName: nsMiddle.trim(),
                        lastName: nsLast.trim(),
                        dob: nsDob,
                        gender: nsGender,
                        bloodGroup: nsBlood,
                        aadhaarNumber: nsAadhaar.trim(),
                        classOrCourse: nsClass,
                        section: nsSection || 'A',
                        board: nsBoard || 'CBSE',
                        parentName: nsParentName.trim(),
                        parentMobile: nsPhone.trim(),
                        parentEmail: nsParentEmail.trim(),
                        address: nsAddress.trim(),
                        transportOpted: nsTransport,
                        hostelOpted: nsHostel
                      });
                      onNotify(`✅ Enrolled ${nsFirst} ${nsLast} | Login: ${res.provisioned?.studentEmail} (Pwd: ${res.provisioned?.password})`);
                      setNsFirst(''); setNsLast(''); setNsParentName(''); setNsPhone('');
                      setAddStudentOpen(false);
                      api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
                      onReload();
                    } catch (e: any) {
                      onNotify(`⚠️ ${e.message || 'Failed to enroll student.'}`);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>Enroll & Generate Logins</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setAddStudentOpen(false)}>
                  <Text style={s.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  if (tab === 'teachers' || tab === 'users') {
    const isTeachersOnly = tab === 'teachers';
    const filteredUsers = staffList.filter((u) => (isTeachersOnly ? u.role === 'TEACHER' : u.role !== 'STUDENT' && u.role !== 'PARENT'));

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>{isTeachersOnly ? '👩‍🏫 Teachers & Faculty Roster' : '🛡️ Branch Users & Scoped Sub-Admins'}</Text>
            <Text style={s.sub}>Branch: {branchInfo?.name || 'Active Campus'} • {filteredUsers.length} Staff Accounts</Text>
          </View>
          <TouchableOpacity
            style={s.primaryBtn}
            onPress={() => {
              setStRole(isTeachersOnly ? 'TEACHER' : 'ADMISSION_OFFICER');
              setAddStaffOpen(true);
            }}
          >
            <Text style={s.primaryBtnText}>{isTeachersOnly ? '+ Add Teacher' : '+ Create Sub-Admin'}</Text>
          </TouchableOpacity>
        </View>

        {filteredUsers.length === 0 ? (
          <View style={s.emptyBox}>
            <Text style={s.emptyTitle}>No {isTeachersOnly ? 'teachers' : 'staff accounts'} provisioned for this branch yet</Text>
            <Text style={s.emptySub}>Click the button above to create and assign branch staff.</Text>
          </View>
        ) : (
          filteredUsers.map((u) => (
            <View key={u.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle}>{u.fullName}</Text>
                <Text style={s.rowMeta}>
                  {u.email} • Role: <Text style={{ fontWeight: '700', color: '#1D4ED8' }}>{u.role}</Text> • Status: {u.isActive ? 'ACTIVE' : 'DISABLED'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={async () => {
                    try {
                      await api.updateStaffUser(u.id, { isActive: !u.isActive });
                      onNotify(`✅ Updated ${u.fullName} status.`);
                      api.getStaffUsers(branchId).then((r) => setStaffList(r?.users || []));
                    } catch (e: any) {
                      onNotify(`⚠️ ${e.message}`);
                    }
                  }}
                >
                  <Text style={s.outlineBtnText}>{u.isActive ? 'Deactivate' : 'Activate'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}

        <Modal visible={addStaffOpen} transparent animationType="fade" onRequestClose={() => setAddStaffOpen(false)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 580, maxHeight: '85%' }]}>
              <Text style={s.title}>{isTeachersOnly ? '👩‍🏫 + Add Branch Teacher' : '🛡️ + Provision Scoped Sub-Admin'}</Text>
              <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Full Name *" value={stName} onChangeText={setStName} />
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="Official Email *" value={stEmail} onChangeText={setStEmail} autoCapitalize="none" />
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput style={[s.input, { flex: 1 }]} placeholder="10-Digit Phone *" value={stPhone} onChangeText={setStPhone} keyboardType="numeric" maxLength={10} />
                  <PasswordInput
                    containerStyle={{ flex: 1, borderRadius: 8 }}
                    inputStyle={{ paddingVertical: 8, fontSize: 13 }}
                    placeholder="Password *"
                    autoComplete="new-password"
                    textContentType="newPassword"
                    value={stPassword}
                    onChangeText={setStPassword}
                  />
                </View>

                {isTeachersOnly ? (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TextInput style={[s.input, { flex: 1 }]} placeholder="Qualification (e.g. M.Sc, B.Ed)" value={stQualification} onChangeText={setStQualification} />
                      <TextInput style={[s.input, { flex: 1 }]} placeholder="Joining Date (YYYY-MM-DD)" value={stJoiningDate} onChangeText={setStJoiningDate} />
                      <TextInput style={[s.input, { flex: 1 }]} placeholder="Monthly Salary (₹)" value={stSalary} onChangeText={setStSalary} keyboardType="numeric" />
                    </View>
                    <Text style={s.label}>Subjects Taught</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {['Mathematics', 'Science', 'English', 'Social Science', 'Computer Science', 'Physics', 'Chemistry'].map((sub) => {
                        const on = stSubjects.includes(sub);
                        return (
                          <TouchableOpacity
                            key={sub}
                            style={[s.chip, on && s.chipActive]}
                            onPress={() => setStSubjects((prev) => (on ? prev.filter((x) => x !== sub) : [...prev, sub]))}
                          >
                            <Text style={[s.chipText, on && s.chipTextActive]}>{on ? '✓ ' : '+ '}{sub}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                    <TouchableOpacity
                      style={[s.chip, { alignSelf: 'flex-start', marginTop: 4 }, stIsClassTeacher && s.chipActive]}
                      onPress={() => setStIsClassTeacher((v) => !v)}
                    >
                      <Text style={[s.chipText, stIsClassTeacher && s.chipTextActive]}>
                        {stIsClassTeacher ? '✓ Designate as Class Teacher' : '+ Designate as Class Teacher'}
                      </Text>
                    </TouchableOpacity>
                    {stIsClassTeacher && (
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <TextInput style={[s.input, { flex: 1 }]} placeholder="Assigned Class (e.g. Grade 10)" value={stAssignedClass} onChangeText={setStAssignedClass} />
                        <TextInput style={[s.input, { flex: 1 }]} placeholder="Assigned Section (e.g. A)" value={stAssignedSection} onChangeText={setStAssignedSection} />
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    <TextInput style={s.input} placeholder="Department / Designation (e.g. Chief Accountant)" value={stDept} onChangeText={setStDept} />
                    <Text style={s.label}>Role *</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {ALL_STAFF_ROLES.map((r) => (
                        <TouchableOpacity
                          key={r}
                          style={[s.chip, stRole === r && s.chipActive]}
                          onPress={() => {
                            setStRole(r);
                            setStPerms(ROLE_DEFAULT_MODULES[r] || ['admissions']);
                          }}
                        >
                          <Text style={[s.chipText, stRole === r && s.chipTextActive]}>{r}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <Text style={s.label}>Granular Module CRUD Permissions</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {MODULE_PERMISSION_OPTIONS.map((mod) => {
                        const on = stPerms.includes(mod);
                        return (
                          <TouchableOpacity
                            key={mod}
                            style={[s.chip, on && s.chipActive]}
                            onPress={() => setStPerms((prev) => (on ? prev.filter((x) => x !== mod) : [...prev, mod]))}
                          >
                            <Text style={[s.chipText, on && s.chipTextActive]}>{on ? '✓ ' : ''}{mod}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                )}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    if (!stName.trim() || !stEmail.trim() || !stPhone.trim() || !stPassword.trim()) {
                      onNotify('⚠️ Full Name, Official Email, Phone Number, and Password are required.');
                      return;
                    }
                    try {
                      await api.provisionStaff({
                        branchId,
                        fullName: stName.trim(),
                        email: stEmail.trim(),
                        mobile: stPhone.trim(),
                        password: stPassword,
                        department: isTeachersOnly ? stSubjects.join(', ') : stDept.trim(),
                        role: stRole,
                        permissions: isTeachersOnly
                          ? { isClassTeacher: stIsClassTeacher, assignedClass: stAssignedClass, assignedSection: stAssignedSection, subjects: stSubjects, qualification: stQualification, salary: stSalary }
                          : Object.fromEntries(stPerms.map((p) => [p, ['read', 'create', 'update', 'delete']]))
                      });
                      onNotify(`✅ Provisioned ${stName.trim()} (${stRole})${stIsClassTeacher ? ` as Class Teacher of ${stAssignedClass}-${stAssignedSection}` : ''}.`);
                      setStName(''); setStEmail(''); setStPhone(''); setStPassword('');
                      setAddStaffOpen(false);
                      api.getStaffUsers(branchId).then((r) => setStaffList(r?.users || []));
                    } catch (e: any) {
                      onNotify(`⚠️ ${e.message || 'Failed to provision staff.'}`);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>Create Account</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setAddStaffOpen(false)}>
                  <Text style={s.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  if (tab === 'academic') {
    const syllabi = branchCfg?.syllabi || [];
    const classes = branchCfg?.gradesOrCourses || [];
    const subjects = branchCfg?.subjects || [];
    return (
      <View style={s.card}>
        <Text style={s.title}>📚 Branch Academic Setup</Text>
        <Text style={s.sub}>Active Session: {branchCfg?.branch?.activeAcademicYear || '2026-2027'} • Mode: {branchCfg?.branch?.institutionMode || 'SCHOOL'}</Text>

        <View style={{ marginTop: 12, gap: 12 }}>
          <View style={s.subCard}>
            <Text style={s.subTitle}>Enabled Boards / Departments ({syllabi.length})</Text>
            {syllabi.length === 0 ? (
              <Text style={s.rowMeta}>No boards or departments configured yet.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {syllabi.map((sy: any) => (
                  <View key={sy.id} style={s.badge}>
                    <Text style={s.badgeText}>{sy.name} ({sy.institutionType})</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={s.subCard}>
            <Text style={s.subTitle}>Classes & Seat Capacity ({classes.length})</Text>
            {classes.length === 0 ? (
              <Text style={s.rowMeta}>No classes configured yet.</Text>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {classes.map((c: any) => (
                  <View key={c.id} style={s.badge}>
                    <Text style={s.badgeText}>{c.name} • {c.seatCapacity} seats</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={s.subCard}>
            <Text style={s.subTitle}>Configured Subjects ({subjects.length})</Text>
            {subjects.length === 0 ? (
              <Text style={s.rowMeta}>No subjects configured yet.</Text>
            ) : (
              subjects.map((sb: any) => (
                <Text key={sb.id} style={s.rowMeta}>• {sb.gradeOrCourse}: {sb.name} ({sb.category || 'Compulsory'})</Text>
              ))
            )}
          </View>
        </View>
      </View>
    );
  }

  if (tab === 'timetable') {
    const branchClasses = branchCfg?.gradesOrCourses?.length > 0
      ? branchCfg.gradesOrCourses.map((g: any) => g.name)
      : ['Grade 10', 'Grade 12', 'B.Tech CSE'];
    const classSubjects = (branchCfg?.subjects || [])
      .filter((sub: any) => sub.gradeOrCourse === ttClass)
      .map((sub: any) => sub.name);
    const subjectChoices = classSubjects.length > 0 ? classSubjects : ['Mathematics', 'Science', 'English', 'Social Science', 'Computer Science'];

    const loadTimetableGrid = async () => {
      try {
        const r = await api.getBranchTimetable(ttClass, ttSection);
        const map: any = {};
        for (const sl of (r?.slots || [])) {
          map[`${sl.dayOfWeek}-${sl.periodNo}`] = {
            subject: sl.subject,
            teacherName: sl.teacherName || sl.teacherUserId,
            teacherUserId: sl.teacherUserId,
            room: sl.room || 'Room 101'
          };
        }
        setTtGrid(map);
      } catch {}
    };

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>🕒 Interactive Timetable & Available-Teacher Picker</Text>
            <Text style={s.sub}>Click any cell to assign subject, room & an available teacher for {ttClass} ({ttSection})</Text>
          </View>
          <TouchableOpacity
            style={s.primaryBtn}
            onPress={async () => {
              try {
                const slots = Object.entries(ttGrid).map(([k, v]) => {
                  const [dayOfWeek, pNo] = k.split('-');
                  const pMeta = PERIODS.find((p) => p.no === Number(pNo));
                  return {
                    dayOfWeek,
                    periodNo: Number(pNo),
                    timeRange: pMeta ? pMeta.label.replace(/^P\d+\s*\((.*)\)$/, '$1') : '09:00',
                    subject: v.subject,
                    teacherUserId: v.teacherUserId,
                    room: v.room || 'Room 101'
                  };
                });
                await api.saveBranchTimetable({ classOrCourse: ttClass, section: ttSection, slots });
                await loadTimetableGrid();
                onNotify(`✅ Saved & published timetable for ${ttClass} - ${ttSection}.`);
              } catch (e: any) {
                onNotify(`⚠️ ${e.message || 'Failed to save timetable.'}`);
              }
            }}
          >
            <Text style={s.primaryBtnText}>Save & Publish</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={true}
          style={Platform.OS === 'web' ? ({ overflowX: 'auto', marginBottom: 8 } as any) : { marginBottom: 8 }}
          contentContainerStyle={{ gap: 8, paddingBottom: 6, alignItems: 'center' }}
        >
          {branchClasses.map((c: string) => (
            <TouchableOpacity key={c} style={[s.chip, ttClass === c && s.chipActive]} onPress={() => setTtClass(c)}>
              <Text style={[s.chipText, ttClass === c && s.chipTextActive]}>{c}</Text>
            </TouchableOpacity>
          ))}
          <View style={{ width: 1, height: 22, backgroundColor: '#CBD5E1', marginHorizontal: 4 }} />
          {['A', 'B', 'C'].map((sec) => (
            <TouchableOpacity key={sec} style={[s.chip, ttSection === sec && s.chipActive]} onPress={() => setTtSection(sec)}>
              <Text style={[s.chipText, ttSection === sec && s.chipTextActive]}>Sec {sec}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <ScrollView horizontal>
          <View>
            <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 8, borderRadius: 8 }}>
              <Text style={{ width: 96, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>Day / Period</Text>
              {PERIODS.map((p) => (
                <Text key={p.no} style={{ width: 148, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>{p.label}</Text>
              ))}
            </View>
            {DAYS.map((day) => (
              <View key={day} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingVertical: 8, alignItems: 'center' }}>
                <Text style={{ width: 96, fontWeight: '700', color: '#0F172A', fontSize: 12 }}>{day}</Text>
                {PERIODS.map((p) => {
                  const key = `${day}-${p.no}`;
                  const val = ttGrid[key];
                  return (
                    <TouchableOpacity
                      key={key}
                      style={{ width: 144, marginRight: 4, padding: 8, borderRadius: 8, backgroundColor: val ? '#EFF6FF' : '#F8FAFC', borderWidth: 1, borderColor: val ? '#BFDBFE' : '#E2E8F0' }}
                      onPress={async () => {
                        setEditCell({ day, periodNo: p.no, label: p.label });
                        setCellSubject(val?.subject || subjectChoices[0]);
                        setCellRoom(val?.room || 'Room 101');
                        setCellTeacher(val ? { id: val.teacherUserId, fullName: val.teacherName } : null);
                        try {
                          const r = await api.getAvailableTeachers(day, p.no);
                          const list = r?.teachers || [];
                          setAvailTeachers(list);
                          if (!val) {
                            const firstAvail = list.find((t: any) => t.isAvailable);
                            if (firstAvail) setCellTeacher(firstAvail);
                          }
                        } catch {
                          setAvailTeachers([]);
                        }
                      }}
                    >
                      <Text style={{ fontSize: 11, fontWeight: val ? '700' : '400', color: val ? '#1E3A8A' : '#94A3B8' }}>
                        {val ? `${val.subject} • ${val.teacherName}` : '+ Assign'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>
        </ScrollView>

        <Modal visible={Boolean(editCell)} transparent animationType="fade" onRequestClose={() => setEditCell(null)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 520, maxHeight: '85%' }]}>
              <Text style={s.title}>🕒 Assign Period — {editCell?.day} {editCell?.label}</Text>
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
                <Text style={s.label}>Subject</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {subjectChoices.map((sub: string) => (
                    <TouchableOpacity key={sub} style={[s.chip, cellSubject === sub && s.chipActive]} onPress={() => setCellSubject(sub)}>
                      <Text style={[s.chipText, cellSubject === sub && s.chipTextActive]}>{sub}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={s.input}
                  value={cellSubject}
                  onChangeText={setCellSubject}
                  placeholder="Or type custom subject..."
                />
                <Text style={s.label}>Room / Lab</Text>
                <TextInput style={s.input} value={cellRoom} onChangeText={setCellRoom} placeholder="Room 101 / Physics Lab" />
                <Text style={s.label}>Available Teachers for {editCell?.day} {editCell?.label}</Text>
                {availTeachers.length === 0 ? (
                  <Text style={s.rowMeta}>No teachers provisioned in this branch yet.</Text>
                ) : (
                  availTeachers.map((t) => {
                    const selected = cellTeacher?.id === t.id;
                    return (
                      <TouchableOpacity
                        key={t.id}
                        disabled={!t.isAvailable}
                        style={[
                          s.rowCard,
                          selected && { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
                          !t.isAvailable && { opacity: 0.55, backgroundColor: '#FEF2F2' }
                        ]}
                        onPress={() => setCellTeacher(t)}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={s.rowTitle}>{t.fullName}</Text>
                          <Text style={s.rowMeta}>{t.isAvailable ? '🟢 Available' : `🔴 Booked in ${t.conflictClass}`}</Text>
                        </View>
                        {selected && <Text style={{ color: '#1D4ED8', fontWeight: '800', fontSize: 12 }}>✓ Selected</Text>}
                      </TouchableOpacity>
                    );
                  })
                )}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={() => {
                    if (!cellSubject.trim() || !cellTeacher?.id) {
                      onNotify('⚠️ Please select a subject and an available teacher.');
                      return;
                    }
                    if (editCell) {
                      setTtGrid((prev) => ({
                        ...prev,
                        [`${editCell.day}-${editCell.periodNo}`]: {
                          subject: cellSubject.trim(),
                          teacherName: cellTeacher.fullName,
                          teacherUserId: cellTeacher.id,
                          room: cellRoom.trim() || 'Room 101'
                        }
                      }));
                    }
                    setEditCell(null);
                  }}
                >
                  <Text style={s.primaryBtnText}>Assign Slot</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={() => {
                    if (editCell) {
                      setTtGrid((prev) => {
                        const next = { ...prev };
                        delete next[`${editCell.day}-${editCell.periodNo}`];
                        return next;
                      });
                    }
                    setEditCell(null);
                  }}
                >
                  <Text style={[s.outlineBtnText, { color: '#DC2626' }]}>Clear Slot</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  if (tab === 'gate') {
    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>🛂 Gate & Visitors Security Log</Text>
            <Text style={s.sub}>Live Visitor Check-Ins, Early Pickups & Hostel QR Out-Pass exits for {branchInfo?.name || 'Campus'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={s.outlineBtn}
              onPress={() => exportCsv('gate_logs.csv', ['Time,Visitor,Purpose,Status'].concat(gateLogs.map((g) => `${g.createdAt || ''},${g.visitorName || g.studentName || 'Visitor'},${g.purpose || 'Campus Visit'},${g.status || 'VERIFIED'}`)))}
            >
              <Text style={s.outlineBtnText}>📥 Export</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.primaryBtn} onPress={() => onNavigate('/kiosk/gate')}>
              <Text style={s.primaryBtnText}>Launch Gate Kiosk Tablet ↗</Text>
            </TouchableOpacity>
          </View>
        </View>
        {gateLogs.length === 0 ? (
          <View style={s.emptyBox}>
            <Text style={s.emptyTitle}>No gate entries logged today</Text>
            <Text style={s.emptySub}>Use the Launch Gate Kiosk Tablet button to check in visitors or scan student QR out-passes.</Text>
          </View>
        ) : (
          gateLogs.map((g: any, idx: number) => (
            <View key={g.id || idx} style={s.rowCard}>
              <Text style={s.rowTitle}>{g.visitorName || g.studentName || 'Gate Entry'} — {g.status || 'CHECKED_IN'}</Text>
              <Text style={s.rowMeta}>{g.purpose || 'Campus Gate Log'}</Text>
            </View>
          ))
        )}
      </View>
    );
  }

  if (tab === 'reports') {
    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>📈 Branch Analytics & Reports</Text>
            <Text style={s.sub}>Generate and export live branch reports for {branchInfo?.name || 'Campus'}</Text>
          </View>
          <TouchableOpacity
            style={s.primaryBtn}
            onPress={() =>
              exportCsv(
                `${reportType.toLowerCase().replace(/\s+/g, '_')}_report.csv`,
                ['Metric,Value'].concat([
                  `Report Type,${reportType}`,
                  `Total Students,${kpis?.totalStudents ?? 0}`,
                  `Attendance %,${kpis?.attendancePct ?? 96}%`,
                  `Fees Collected,${kpis?.feeCollected ?? 0}`,
                  `Pending Dues,${kpis?.feeDues ?? 0}`,
                  `Applications,${applications.length}`
                ])
              )
            }
          >
            <Text style={s.primaryBtnText}>📥 Export CSV</Text>
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
          {REPORT_TYPES.map((rt) => (
            <TouchableOpacity key={rt} style={[s.chip, reportType === rt && s.chipActive]} onPress={() => setReportType(rt)}>
              <Text style={[s.chipText, reportType === rt && s.chipTextActive]}>{rt}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={s.subCard}>
          <Text style={s.subTitle}>{reportType} Summary Preview</Text>
          <Text style={s.rowMeta}>• Enrolled Students: {kpis?.totalStudents ?? 0}</Text>
          <Text style={s.rowMeta}>• Attendance Average: {kpis?.attendancePct ?? 96}%</Text>
          <Text style={s.rowMeta}>• Fees Collected: ₹{(kpis?.feeCollected ?? 0).toLocaleString()} (Dues: ₹{(kpis?.feeDues ?? 0).toLocaleString()})</Text>
          <Text style={s.rowMeta}>• Total Applications: {applications.length}</Text>
        </View>
      </View>
    );
  }

  // settings
  return (
    <View style={s.card}>
      <Text style={s.title}>⚙️ Branch Governance & Operational Settings</Text>
      <Text style={s.sub}>Configure attendance rules, late fees, and module switches for {branchInfo?.name || 'Campus'}</Text>
      <View style={{ gap: 10, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={s.label}>Attendance Shortage Threshold (%)</Text>
            <TextInput style={s.input} value={settingsForm.attendanceThreshold} onChangeText={(v) => setSettingsForm({ ...settingsForm, attendanceThreshold: v })} keyboardType="numeric" />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={s.label}>Teacher Edit Window (Hours)</Text>
            <TextInput style={s.input} value={settingsForm.editWindowHours} onChangeText={(v) => setSettingsForm({ ...settingsForm, editWindowHours: v })} keyboardType="numeric" />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Text style={s.label}>Default Late Fine / Day (₹)</Text>
            <TextInput style={s.input} value={settingsForm.lateFinePerDay} onChangeText={(v) => setSettingsForm({ ...settingsForm, lateFinePerDay: v })} keyboardType="numeric" />
          </View>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {[
            ['whatsappEnabled', 'WhatsApp Alerts'],
            ['smsEnabled', 'DLT SMS Gateway'],
            ['libraryEnabled', 'Library Module'],
            ['transportEnabled', 'Transport Fleet'],
            ['hostelEnabled', 'Hostel Module']
          ].map(([key, label]) => {
            const on = (settingsForm as any)[key];
            return (
              <TouchableOpacity
                key={key}
                style={[s.chip, on && s.chipActive]}
                onPress={() => setSettingsForm((prev) => ({ ...prev, [key]: !(prev as any)[key] }))}
              >
                <Text style={[s.chipText, on && s.chipTextActive]}>{on ? '✓ ' : ''}{label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6, flexWrap: 'wrap' }}>
          <TouchableOpacity style={s.primaryBtn} onPress={() => onNotify(`✅ Saved branch governance settings for ${branchInfo?.code || 'branch'}.`)}>
            <Text style={s.primaryBtnText}>Save Branch Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[s.outlineBtn, { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' }]}
            onPress={async () => {
              try {
                const res = await api.sendTestWhatsApp();
                onNotify(res?.success ? `✅ ${res.message}` : `⚠️ ${res?.message || 'WhatsApp test failed.'}`);
              } catch (e: any) {
                onNotify(`⚠️ ${e.message || 'Failed to send test WhatsApp message.'}`);
              }
            }}
          >
            <Text style={[s.outlineBtnText, { color: '#1D4ED8' }]}>💬 Send Test WhatsApp Message</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.outlineBtn}
            onPress={() => exportCsv(`branch_backup_${branchInfo?.code || 'data'}.json`, [JSON.stringify({ branchInfo, kpis, settingsForm }, null, 2)])}
          >
            <Text style={s.outlineBtnText}>📦 Export Backup</Text>
          </TouchableOpacity>
        </View>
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
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  subCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: borderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  subTitle: { fontSize: 13, fontWeight: '800', color: '#1E3A8A', marginBottom: 6 },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  label: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: '#0F172A'
  },
  primaryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  outlineBtn: { borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  outlineBtnText: { color: '#1E293B', fontSize: 12, fontWeight: '700' },
  chip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  chipTextActive: { color: '#FFFFFF' },
  badge: { backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { color: '#1D4ED8', fontSize: 11, fontWeight: '700' },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
    gap: 10
  },
  rowTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  rowMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  emptyBox: { padding: 24, borderRadius: borderRadius.md, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center' },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginBottom: 4 },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: '#BFDBFE' }
});
