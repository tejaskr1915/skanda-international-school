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
  Modal,
  ActivityIndicator
} from 'react-native';
import api, { notifyBranchResourceChanged, subscribeBranchResourceChanged } from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { PasswordInput } from './PasswordInput';
import { GateWorkspace } from './GateWorkspace';
import { CatalogueOfferingsPanel } from './CatalogueOfferingsPanel';
import { DateInput } from './DateInput';
import { FloatingSelect } from './FloatingSelect';
import { PincodeInput } from './PincodeInput';
import { INDIA_STATES_AND_UTS, getCitiesForState, getDistrictsForState } from '../constants/indiaStatesCities';
import { getSectionsForClass, sortGradeNames, sortGradeRows } from '../constants/branchRules';
import {
  formatAadhaarSpaced,
  normalizeAadhaarDigits,
  validateIndianPhone,
  validateStrongPassword
} from '../utils/validators';
import { printStructuredReport } from '../utils/printReport';
import { usePageSearch } from '../context/PageSearchContext';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { setAcademicSetup, setStudentsList, setTeachersList, setTimetableSlots } from '../store/slices/branchAdminSlice';
import { useDebouncedValue } from '../hooks/useDebouncedValue';

interface BranchAdminModulesProps {
  tab: 'students' | 'teachers' | 'academic' | 'timetable' | 'gate' | 'reports' | 'users' | 'settings';
  autoOpenAdd?: boolean;
  onConsumeAutoOpenAdd?: () => void;
  branchInfo?: any;
  applications?: any[];
  kpis?: any;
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
  'ADMIN', 'PRINCIPAL', 'TEACHER', 'ACCOUNTANT', 'ADMISSION_OFFICER', 'EXAM_CONTROLLER', 'LIBRARIAN',
  'TRANSPORT_MANAGER', 'HOSTEL_WARDEN', 'LAB_ASSISTANT', 'RECEPTIONIST', 'CLEANING_STAFF', 'SECURITY_GUARD', 'DRIVER', 'PLACEMENT_OFFICER'
] as const;
const ROLE_DEFAULT_MODULES: Record<string, string[]> = {
  ADMIN: ['admissions', 'students', 'fees', 'exams', 'attendance', 'library', 'transport', 'hostel'],
  PRINCIPAL: ['admissions', 'students', 'exams', 'attendance', 'academic', 'reports'],
  TEACHER: ['attendance', 'exams', 'academic'],
  ACCOUNTANT: ['fees', 'reports'],
  ADMISSION_OFFICER: ['admissions', 'students'],
  EXAM_CONTROLLER: ['exams', 'reports'],
  LIBRARIAN: ['library'],
  TRANSPORT_MANAGER: ['transport'],
  HOSTEL_WARDEN: ['hostel'],
  LAB_ASSISTANT: ['academic'],
  RECEPTIONIST: ['admissions', 'students'],
  CLEANING_STAFF: [],
  SECURITY_GUARD: [],
  DRIVER: ['transport'],
  PLACEMENT_OFFICER: ['placement']
};
const MODULE_PERMISSION_OPTIONS = [
  'admissions', 'students', 'fees', 'exams', 'attendance', 'library', 'transport', 'hostel', 'academic', 'placement', 'reports'
];

export const BranchAdminModules: React.FC<BranchAdminModulesProps> = ({
  tab,
  autoOpenAdd,
  onConsumeAutoOpenAdd,
  branchInfo: propBranchInfo,
  applications: propApplications,
  kpis: propKpis,
  onNotify,
  onReload,
  onNavigate
}) => {
  const dispatch = useAppDispatch();
  const storeBranchInfo = useAppSelector((s) => s.branchAdmin.academicSetup);
  const storeApplications = useAppSelector((s) => s.branchAdmin.admissions.list);
  const storeKpis = useAppSelector((s) => s.branchAdmin.kpis);
  const branchInfo = propBranchInfo ?? storeBranchInfo;
  const applications = propApplications ?? storeApplications;
  const kpis = propKpis ?? storeKpis;

  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [classFilter, setClassFilter] = useState('ALL');
  const [staffList, setStaffList] = useState<any[]>([]);
  const [dbStudents, setDbStudents] = useState<any[]>([]);
  const { registerPageSearchItems, clearPageSearchItems } = usePageSearch();

  useEffect(() => {
    dispatch(setStudentsList(dbStudents));
  }, [dbStudents, dispatch]);

  useEffect(() => {
    dispatch(setTeachersList(staffList));
  }, [staffList, dispatch]);

  useEffect(() => {
    if (tab === 'students') {
      registerPageSearchItems(
        (dbStudents || []).map((st: any) => ({
          id: `stu-${st.id}`,
          title: st.fullName || `${st.firstName || ''} ${st.lastName || ''}`.trim(),
          subtitle: `${st.admissionNo || st.admissionNumber || '—'} • ${st.classOrCourse || ''} ${st.section ? `Sec ${st.section}` : ''}`,
          badge: 'STUDENT',
          category: 'Students',
          keywords: `${st.fullName || ''} ${st.admissionNo || ''} ${st.classOrCourse || ''}`,
          onSelect: () => {
            setSearch(st.fullName || st.admissionNo || '');
          }
        }))
      );
    } else if (tab === 'teachers' || tab === 'users') {
      registerPageSearchItems(
        (staffList || []).map((t: any) => ({
          id: `staff-${t.id}`,
          title: t.fullName || t.email,
          subtitle: `${t.email || ''} • ${Array.isArray(t.permissions?.subjects) ? t.permissions.subjects.join(', ') : t.role || ''}`,
          badge: t.role || 'STAFF',
          category: tab === 'teachers' ? 'Teachers' : 'Staff',
          keywords: `${t.fullName || ''} ${t.email || ''} ${t.role || ''}`,
          onSelect: () => {
            setSearch(t.fullName || t.email || '');
          }
        }))
      );
    }
    return () => {
      if (tab === 'students' || tab === 'teachers' || tab === 'users') clearPageSearchItems();
    };
  }, [tab, dbStudents, staffList]);
  const [branchCfg, setBranchCfg] = useState<any>(null);
  const [reportType, setReportType] = useState<string>('ATTENDANCE');
  const [reportClass, setReportClass] = useState<string>('ALL');
  const [reportSection, setReportSection] = useState<string>('ALL');
  const [reportFromDate, setReportFromDate] = useState<string>('');
  const [reportToDate, setReportToDate] = useState<string>('');
  const [reportData, setReportData] = useState<any>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState<any>(null);
  const [editStudent, setEditStudent] = useState<any>(null);
  const [editStudentForm, setEditStudentForm] = useState<any>({});
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffActive, setEditStaffActive] = useState<boolean>(true);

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
  const [nsMotherName, setNsMotherName] = useState('');
  const [nsAdmissionNo, setNsAdmissionNo] = useState(`SIS-2026-${Math.floor(1000 + Math.random() * 9000)}`);
  const [nsAcademicYear, setNsAcademicYear] = useState('2026-2027');
  const [nsRollNumber, setNsRollNumber] = useState('');
  const [nsStudentPassword, setNsStudentPassword] = useState('');
  const [nsParentPassword, setNsParentPassword] = useState('');
  const [studentErrors, setStudentErrors] = useState<Record<string, string>>({});
  const [nsPhone, setNsPhone] = useState('');
  const [nsParentEmail, setNsParentEmail] = useState('');
  const [nsAddress, setNsAddress] = useState('');
  const [nsState, setNsState] = useState('Karnataka');
  const [nsDistrict, setNsDistrict] = useState('');
  const [nsCity, setNsCity] = useState('');
  const [nsPincode, setNsPincode] = useState('');
  const [nsTransport, setNsTransport] = useState(false);
  const [nsTransportDest, setNsTransportDest] = useState('');
  const [nsHostel, setNsHostel] = useState(false);
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [tcModalError, setTcModalError] = useState('');
  const [tcModalSuccess, setTcModalSuccess] = useState('');
  const [tcIssuedData, setTcIssuedData] = useState<any>(null);
  const [tcClearingLabs, setTcClearingLabs] = useState(false);

  // Issue 4 & 10: Teachers / Users CRUD (strictly empty initial states, no dummy passwords)
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [teacherTab, setTeacherTab] = useState<'active' | 'archived'>('active');
  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stPassword, setStPassword] = useState('');
  const [stShowPwd, setStShowPwd] = useState(false);
  const [stDept, setStDept] = useState('');
  const [stBloodGroup, setStBloodGroup] = useState('');
  const [stExpYears, setStExpYears] = useState('');
  const [stQualification, setStQualification] = useState('');
  const [stSubjects, setStSubjects] = useState<string[]>([]);
  const [stDeptFilter, setStDeptFilter] = useState<string>('ALL');
  const [stCustomSubject, setStCustomSubject] = useState('');
  const [stJoiningDate, setStJoiningDate] = useState('');
  const [stSalary, setStSalary] = useState('');
  const [stIsClassTeacher, setStIsClassTeacher] = useState(false);
  const [stAssignedClass, setStAssignedClass] = useState('');
  const [stAssignedSection, setStAssignedSection] = useState('');
  const [teacherErrors, setTeacherErrors] = useState<Record<string, string>>({});
  const [stRole, setStRole] = useState(tab === 'teachers' ? 'TEACHER' : 'ADMISSION_OFFICER');
  const [stPerms, setStPerms] = useState<string[]>(['admissions', 'students']);

  useEffect(() => {
    if (!autoOpenAdd) return;
    if (tab === 'students') {
      setStudentErrors({});
      setAddStudentOpen(true);
      onConsumeAutoOpenAdd?.();
    } else if (tab === 'teachers') {
      setEditingStaffId(null);
      setStName('');
      setStEmail('');
      setStPhone('');
      setStPassword('');
      setStDept('');
      setStQualification('');
      setStJoiningDate('');
      setStSalary('');
      setStSubjects([]);
      setStIsClassTeacher(false);
      setStAssignedClass('');
      setStAssignedSection('');
      setStRole('TEACHER');
      setStPerms(ROLE_DEFAULT_MODULES.TEACHER || ['attendance', 'exams', 'academic']);
      setTeacherErrors({});
      setAddStaffOpen(true);
      onConsumeAutoOpenAdd?.();
    }
  }, [autoOpenAdd, tab]);

  // Academic Setup state
  const [isEditingAcademic, setIsEditingAcademic] = useState(false);
  const [mapClassInput, setMapClassInput] = useState('');
  const [mapSubjectInput, setMapSubjectInput] = useState('');
  const [mapCompulsory, setMapCompulsory] = useState(true);
  const [acSession, setAcSession] = useState('2026-2027');
  const [acStartDate, setAcStartDate] = useState('2026-06-01');
  const [acEndDate, setAcEndDate] = useState('2027-03-31');
  const [acGradingScale, setAcGradingScale] = useState('CBSE_CGPA');
  const [acPassingPct, setAcPassingPct] = useState('35');
  const [acMinPassingGrade, setAcMinPassingGrade] = useState('C');
  const [acWorkingDays, setAcWorkingDays] = useState<'MON_FRI' | 'MON_SAT'>('MON_SAT');
  const [acTerm1, setAcTerm1] = useState('2026-06-01 to 2026-10-15');
  const [acTerm2, setAcTerm2] = useState('2026-11-02 to 2027-03-25');
  const [acHolidays, setAcHolidays] = useState<Array<{ name: string; date: string }>>([
    { name: 'Independence Day', date: '2026-08-15' },
    { name: 'Gandhi Jayanti', date: '2026-10-02' },
    { name: 'Republic Day', date: '2027-01-26' }
  ]);
  const [newHolidayName, setNewHolidayName] = useState('');
  const [newHolidayDate, setNewHolidayDate] = useState('');

  // Issue 5: Timetable State with Available Teachers Picker
  const [ttClass, setTtClass] = useState('Grade 10');
  const [ttSection, setTtSection] = useState('A');
  const [ttGrid, setTtGrid] = useState<Record<string, { subject: string; teacherName: string; teacherUserId: string; room: string }>>({});
  const [editCell, setEditCell] = useState<{ day: string; periodNo: number; label: string } | null>(null);
  const [cellSubject, setCellSubject] = useState('');
  const [cellRoom, setCellRoom] = useState('Room 101');
  const [cellTeacher, setCellTeacher] = useState<any>(null);
  const [availTeachers, setAvailTeachers] = useState<any[]>([]);
  const [availTeachersLoading, setAvailTeachersLoading] = useState(false);
  const [availTeachersError, setAvailTeachersError] = useState('');
  const [assignSlotError, setAssignSlotError] = useState('');
  const [studentModalError, setStudentModalError] = useState('');
  const [staffModalError, setStaffModalError] = useState('');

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
  const orderedGradeRows = sortGradeRows<any>(branchCfg?.gradesOrCourses || []);

  useEffect(() => {
    if (orderedGradeRows.length === 0) return;
    const validNames = orderedGradeRows.map((g: any) => g.name).filter(Boolean);
    if (validNames.length > 0 && !validNames.includes(nsClass)) {
      const firstClass = validNames[0];
      setNsClass(firstClass);
      const firstSecs = getSectionsForClass(branchCfg || branchInfo, firstClass);
      if (!firstSecs.includes(nsSection)) setNsSection(firstSecs[0]);
    } else {
      const secs = getSectionsForClass(branchCfg || branchInfo, nsClass);
      if (!secs.includes(nsSection)) setNsSection(secs[0]);
    }
  }, [branchCfg, branchInfo]);

  useEffect(() => {
    if (!branchId) return;
    if (tab === 'teachers' || tab === 'users') {
      api
        .getBranchStaffUsers()
        .then((r) => setStaffList(r?.users || []))
        .catch((e: any) => onNotify(`⚠️ ${e?.message || 'Failed to load staff roster.'}`));
    }
    if (tab === 'academic' || tab === 'students' || tab === 'teachers' || tab === 'timetable') {
      api
        .getBranchAcademicConfig()
        .then((r) => {
          const cfg = r?.config || null;
          const configuredGrades = sortGradeRows<any>(cfg?.gradesOrCourses || []);
          setBranchCfg(cfg);
          const br = cfg?.branch;
          const ac = (br?.academicConfig && typeof br.academicConfig === 'object' ? br.academicConfig : {}) as any;
          if (br?.activeAcademicYear) setAcSession(br.activeAcademicYear);
          if (ac.gradingScale) setAcGradingScale(ac.gradingScale);
          if (ac.passingPercentage !== undefined || ac.minPassingPercent !== undefined) {
            setAcPassingPct(String(ac.passingPercentage ?? ac.minPassingPercent));
          }
          if (ac.workingDays === 'MON_FRI' || ac.workingDays === 'MON_SAT') {
            setAcWorkingDays(ac.workingDays);
          }
          if (ac.termDates?.term1) setAcTerm1(String(ac.termDates.term1));
          if (ac.termDates?.term2) setAcTerm2(String(ac.termDates.term2));
          if (Array.isArray(ac.holidays)) setAcHolidays(ac.holidays);
          if (configuredGrades.length > 0) {
            setNsClass(configuredGrades[0].name);
            setStAssignedClass(configuredGrades[0].name);
            setTtClass((prev) =>
              configuredGrades.some((g: any) => g.name === prev) ? prev : configuredGrades[0].name
            );
          }
        })
        .catch(() => {});
    }
    if (tab === 'students') {
      api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
    }
    if (tab === 'settings') {
      api
        .getBranchSettings()
        .then((r) => {
          if (r?.settings) setSettingsForm(r.settings);
        })
        .catch((e: any) => onNotify(`⚠️ ${e?.message || 'Failed to load branch settings.'}`));
    }
  }, [tab, branchId]);

  // Cross-tab BroadcastChannel + visibilitychange sync for active single resource
  useEffect(() => {
    if (!branchId) return;
    if (tab !== 'teachers' && tab !== 'users' && tab !== 'students') return;
    const refreshActiveResource = () => {
      if (tab === 'teachers' || tab === 'users') {
        api.getBranchStaffUsers().then((r) => setStaffList(r?.users || [])).catch(() => {});
      } else if (tab === 'students') {
        api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
      }
    };
    const unsubMain = subscribeBranchResourceChanged(tab, branchId, refreshActiveResource);
    const unsubAlt =
      tab === 'teachers'
        ? subscribeBranchResourceChanged('users', branchId, refreshActiveResource)
        : tab === 'users'
        ? subscribeBranchResourceChanged('teachers', branchId, refreshActiveResource)
        : () => {};

    const onVis = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshActiveResource();
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      unsubMain();
      unsubAlt();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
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
    const q = debouncedSearch.trim().toLowerCase();
    const filtered = enrolledStudents.filter((st) => {
      const name = String(st.studentDetails?.fullName || st.applicantUser?.fullName || '').toLowerCase();
      const matchSearch = !q || name.includes(q) || String(st.applicationNo).toLowerCase().includes(q);
      const matchClass = classFilter === 'ALL' || st.classOrCourse === classFilter;
      const matchSection = sectionFilter === 'ALL' || String(st.section || 'A').toUpperCase() === sectionFilter.toUpperCase();
      return matchSearch && matchClass && matchSection;
    });
    const classes = sortGradeNames(Array.from(new Set(enrolledStudents.map((s) => s.classOrCourse).filter(Boolean))));
    const sectionOpts = [
      'ALL',
      ...Array.from(
        new Set([
          ...(classFilter !== 'ALL'
            ? getSectionsForClass(branchCfg || branchInfo, classFilter)
            : (orderedGradeRows || []).flatMap((g: any) => getSectionsForClass(branchCfg || branchInfo, g.name))),
          ...enrolledStudents.map((s) => String(s.section || 'A').toUpperCase())
        ])
      )
    ];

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

        <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 12, alignItems: 'flex-end' }}>
          <View style={{ flex: 2, minWidth: 200 }}>
            <Text style={s.label}>Search Students</Text>
            <TextInput
              style={s.input}
              placeholder="e.g. Aarav or SIS-2026-0001"
              placeholderTextColor="#94A3B8"
              value={search}
              onChangeText={setSearch}
            />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <FloatingSelect
              label="Filter by Class / Grade"
              value={classFilter}
              options={[
                { label: 'All Classes', value: 'ALL' },
                ...classes.map((cls: string) => ({ label: cls, value: cls }))
              ]}
              onSelect={(v) => {
                setClassFilter(v);
                setSectionFilter('ALL');
              }}
            />
          </View>
          <View style={{ flex: 1, minWidth: 130 }}>
            <FloatingSelect
              label="Filter by Section"
              value={sectionFilter}
              options={sectionOpts.map((sec) => ({
                label: sec === 'ALL' ? 'All Sections' : `Section ${sec}`,
                value: sec
              }))}
              onSelect={setSectionFilter}
            />
          </View>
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
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={() => {
                    const rawDb = dbStudents.find((d) => d.id === st.id) || st;
                    setEditStudent(rawDb);
                    setEditStudentForm({
                      fullName: rawDb.user?.fullName || st.studentDetails?.fullName || '',
                      admissionNo: rawDb.admissionNo || st.applicationNo || '',
                      rollNumber: rawDb.rollNumber || st.rollNumber || '',
                      dob: rawDb.dob || st.studentDetails?.dob || '',
                      gender: rawDb.gender || st.studentDetails?.gender || 'Female',
                      aadhaarNumber: rawDb.aadhaarNumber || st.studentDetails?.aadhaarNumber || '',
                      bloodGroup: rawDb.bloodGroup || st.studentDetails?.bloodGroup || '',
                      address: rawDb.address || st.studentDetails?.address || '',
                      state: rawDb.state || rawDb.stateUt || 'Karnataka',
                      district: rawDb.district || '',
                      city: rawDb.city || '',
                      pincode: rawDb.pincode || '',
                      classOrCourse: rawDb.classOrCourse || st.classOrCourse || '',
                      section: rawDb.section || st.section || 'A',
                      fatherName: rawDb.fatherName || st.parentDetails?.fatherName || '',
                      motherName: rawDb.motherName || st.parentDetails?.motherName || '',
                      parentMobile: rawDb.parentLinks?.[0]?.parent?.user?.mobile || rawDb.user?.mobile || st.parentDetails?.mobile || '',
                      parentEmail: rawDb.parentLinks?.[0]?.parent?.user?.email || st.parentDetails?.email || '',
                      promotionStatus: rawDb.promotionStatus || 'ACTIVE',
                      hostelOpted: Boolean(rawDb.hostelOpted),
                      transportOpted: Boolean(rawDb.transportOpted),
                      transportDestination: rawDb.transportDestination || '',
                      studentPassword: '',
                      parentPassword: '',
                    });
                  }}
                >
                  <Text style={s.outlineBtnText}>✏️ Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={() => {
                    setTcModalError('');
                    setTcModalSuccess('');
                    setTcIssuedData(null);
                    setSelectedStudent(st);
                  }}
                >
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
                    Category: {selectedStudent?.studentDetails?.category || 'General'} • Aadhaar: {selectedStudent?.aadhaarMasked || selectedStudent?.studentDetails?.aadhaarNumber || 'N/A'}
                  </Text>
                  <Text style={s.rowMeta}>
                    Address:{' '}
                    {typeof selectedStudent?.studentDetails?.address === 'string'
                      ? selectedStudent.studentDetails.address || 'N/A'
                      : selectedStudent?.studentDetails?.address?.street ||
                        selectedStudent?.address ||
                        'N/A'}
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
                    Total Fee: ₹{Number(selectedStudent?.totalFee ?? 0).toLocaleString()} • Paid: ₹{Number(selectedStudent?.totalPaid ?? 0).toLocaleString()} • Pending Dues: ₹{Number(selectedStudent?.pendingDues ?? 0).toLocaleString()}
                  </Text>
                </View>

                <View style={s.subCard}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                    <Text style={s.subTitle}>5. Digital No-Dues Clearance Status</Text>
                    {selectedStudent?.noDues?.labs === false ? (
                      <TouchableOpacity
                        style={[s.outlineBtn, { paddingHorizontal: 10, paddingVertical: 5 }]}
                        disabled={tcClearingLabs}
                        onPress={async () => {
                          if (!selectedStudent?.id) return;
                          setTcClearingLabs(true);
                          setTcModalError('');
                          try {
                            await api.toggleLabClearance(selectedStudent.id, true);
                            setSelectedStudent((prev: any) =>
                              prev ? { ...prev, noDues: { ...(prev.noDues || {}), labs: true } } : prev
                            );
                            setDbStudents((prev) =>
                              prev.map((st) =>
                                st.id === selectedStudent.id
                                  ? { ...st, noDues: { ...(st.noDues || {}), labs: true } }
                                  : st
                              )
                            );
                            setTcModalSuccess('Labs No-Dues clearance marked as Cleared ✓');
                          } catch (err: any) {
                            setTcModalError(err?.message || 'Failed to update Labs clearance.');
                          } finally {
                            setTcClearingLabs(false);
                          }
                        }}
                      >
                        <Text style={s.outlineBtnText}>{tcClearingLabs ? 'Updating...' : '✓ Mark Labs Cleared'}</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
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

              {tcModalError ? (
                <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>⚠️ {tcModalError}</Text>
                </View>
              ) : null}
              {tcModalSuccess ? (
                <View style={{ backgroundColor: '#ECFDF5', borderColor: '#A7F3D0', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <Text style={{ color: '#047857', fontSize: 12, fontWeight: '700' }}>✅ {tcModalSuccess}</Text>
                </View>
              ) : null}

              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    if (!selectedStudent?.id) return;
                    setTcModalError('');
                    setTcModalSuccess('');
                    try {
                      const res = await api.generateTransferCertificate(selectedStudent.id);
                      setDbStudents((prev) =>
                        prev.map((st) =>
                          st.id === selectedStudent.id ? { ...st, promotionStatus: 'TC_ISSUED' } : st
                        )
                      );
                      setTcIssuedData(res);
                      setTcModalSuccess(`Issued TC ${res.tcNumber} for ${selectedStudent?.studentDetails?.fullName || selectedStudent?.applicantUser?.fullName || selectedStudent?.applicationNo}`);
                      onNotify(`✅ Issued TC ${res.tcNumber}`);
                    } catch (e: any) {
                      const msg = e?.blockedReasons?.length
                        ? `${e.message} (${e.blockedReasons.join(' | ')})`
                        : (e?.message || 'Transfer Certificate blocked by pending dues.');
                      setTcModalError(msg);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>Issue TC (No-Dues Check)</Text>
                </TouchableOpacity>
                {(tcIssuedData || selectedStudent?.promotionStatus === 'TC_ISSUED') ? (
                  <TouchableOpacity
                    style={s.outlineBtn}
                    onPress={() => {
                      const stuName = selectedStudent?.studentDetails?.fullName || selectedStudent?.applicantUser?.fullName || 'Student';
                      const tcNo = tcIssuedData?.tcNumber || `SKD-TC-${new Date().getFullYear()}-${selectedStudent?.applicationNo}`;
                      printStructuredReport({
                        title: 'Transfer Certificate (TC)',
                        subtitle: `Certificate No: ${tcNo} • Admission No: ${selectedStudent?.applicationNo || '—'}`,
                        branchName: branchInfo?.name || 'Skanda International School',
                        summaryCards: [
                          { label: 'Student Name', value: stuName },
                          { label: 'Class / Section', value: `${selectedStudent?.classOrCourse || '—'} (${selectedStudent?.section || 'A'})` },
                          { label: 'Academic Year', value: selectedStudent?.academicYear || '2026-2027' },
                          { label: 'Status', value: 'TC ISSUED' }
                        ],
                        columns: ['Particulars', 'Verified Record'],
                        rows: [
                          ['Student Full Name', stuName],
                          ['Father / Guardian Name', selectedStudent?.parentDetails?.fatherName || '—'],
                          ['Date of Birth', selectedStudent?.studentDetails?.dob || '—'],
                          ['Class / Course Completed', `${selectedStudent?.classOrCourse || '—'} (Section ${selectedStudent?.section || 'A'})`],
                          ['Board / Affiliation', selectedStudent?.boardOrDept || 'CBSE'],
                          ['No-Dues Clearance', 'Accounts ✓ | Library ✓ | Hostel ✓ | Labs ✓'],
                          ['Date of Issue', new Date().toLocaleDateString('en-IN')]
                        ]
                      });
                    }}
                  >
                    <Text style={s.outlineBtnText}>🖨️ Print TC</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity style={s.outlineBtn} onPress={() => setSelectedStudent(null)}>
                  <Text style={s.outlineBtnText}>Close</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Full-Parity Edit Student Modal */}
        <Modal visible={Boolean(editStudent)} transparent animationType="fade" onRequestClose={() => setEditStudent(null)}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 680, maxHeight: '88%' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={s.title}>✏️ Edit Student — {editStudentForm.fullName || 'Student'}</Text>
                <TouchableOpacity onPress={() => setEditStudent(null)} style={s.closeIconBtn}>
                  <Text style={s.closeIconText}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 10, paddingVertical: 6 }}>
                <Text style={s.subTitle}>1. Student Identity</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 2, minWidth: 180 }}>
                    <Text style={s.label}>Full Name *</Text>
                    <TextInput style={s.input} placeholder="e.g. Aarav Sharma" placeholderTextColor="#94A3B8" value={editStudentForm.fullName || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, fullName: v })} />
                  </View>
                  <View style={{ flex: 1, minWidth: 120 }}>
                    <Text style={s.label}>Admission No *</Text>
                    <TextInput style={s.input} placeholder="e.g. SIS-2026-0001" placeholderTextColor="#94A3B8" value={editStudentForm.admissionNo || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, admissionNo: v })} />
                  </View>
                  <View style={{ flex: 1, minWidth: 110 }}>
                    <Text style={s.label}>Roll Number *</Text>
                    <TextInput style={s.input} placeholder="e.g. 101" placeholderTextColor="#94A3B8" value={editStudentForm.rollNumber || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, rollNumber: v })} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <DateInput label="Date of Birth" required value={editStudentForm.dob || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, dob: v })} containerStyle={{ flex: 1, minWidth: 155 }} />
                  <View style={{ flex: 1, minWidth: 110 }}>
                    <Text style={s.label}>Gender *</Text>
                    <TextInput style={s.input} placeholder="Male / Female" placeholderTextColor="#94A3B8" value={editStudentForm.gender || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, gender: v })} />
                  </View>
                  <View style={{ flex: 1, minWidth: 165 }}>
                    <Text style={s.label}>12-Digit Aadhaar *</Text>
                    <TextInput
                      style={s.input}
                      placeholder="XXXX XXXX XXXX"
                      placeholderTextColor="#94A3B8"
                      maxLength={14}
                      keyboardType="numeric"
                      value={formatAadhaarSpaced(editStudentForm.aadhaarNumber || '')}
                      onChangeText={(v) => setEditStudentForm({ ...editStudentForm, aadhaarNumber: normalizeAadhaarDigits(v) })}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 135 }}>
                    <FloatingSelect
                      label="Blood Group"
                      value={editStudentForm.bloodGroup || ''}
                      placeholder="Select"
                      options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']}
                      onSelect={(v) => setEditStudentForm({ ...editStudentForm, bloodGroup: v })}
                    />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <FloatingSelect
                      label="State"
                      value={editStudentForm.state || 'Karnataka'}
                      options={INDIA_STATES_AND_UTS.map((st) => st.name)}
                      onSelect={(v) => setEditStudentForm({ ...editStudentForm, state: v, district: '', city: '' })}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <FloatingSelect
                      label="District"
                      value={editStudentForm.district || ''}
                      placeholder="Select District"
                      options={getDistrictsForState(editStudentForm.state || 'Karnataka')}
                      onSelect={(v) => setEditStudentForm({ ...editStudentForm, district: v })}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <FloatingSelect
                      label="City"
                      value={editStudentForm.city || ''}
                      placeholder="Select City"
                      options={getCitiesForState(editStudentForm.state || 'Karnataka')}
                      onSelect={(v) => setEditStudentForm({ ...editStudentForm, city: v })}
                    />
                  </View>
                  <View style={{ minWidth: 165, flex: 1 }}>
                    <PincodeInput
                      label="Pincode"
                      value={editStudentForm.pincode || ''}
                      onChangeText={(v) => setEditStudentForm({ ...editStudentForm, pincode: v })}
                      state={editStudentForm.state || 'Karnataka'}
                      district={editStudentForm.district || ''}
                      city={editStudentForm.city || ''}
                      placeholder="560001"
                    />
                  </View>
                </View>
                <View>
                  <Text style={s.label}>Street / House Address *</Text>
                  <TextInput style={s.input} placeholder="House no, street, locality" placeholderTextColor="#94A3B8" value={editStudentForm.address || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, address: v })} />
                </View>

                <Text style={s.subTitle}>2. Academic Enrollment & Status</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(orderedGradeRows.length > 0 ? orderedGradeRows.map((g: any) => g.name) : ['Nursery', 'Grade 1', 'Grade 6', 'Grade 10', 'B.Tech CSE']).map((c: string) => (
                    <TouchableOpacity
                      key={c}
                      style={[s.chip, editStudentForm.classOrCourse === c && s.chipActive]}
                      onPress={() => {
                        const nextSecs = getSectionsForClass(branchCfg || branchInfo, c);
                        const nextSec = nextSecs.includes(editStudentForm.section) ? editStudentForm.section : nextSecs[0];
                        setEditStudentForm({ ...editStudentForm, classOrCourse: c, section: nextSec });
                      }}
                    >
                      <Text style={[s.chipText, editStudentForm.classOrCourse === c && s.chipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  {getSectionsForClass(branchCfg || branchInfo, editStudentForm.classOrCourse).map((sec) => (
                    <TouchableOpacity key={sec} style={[s.chip, editStudentForm.section === sec && s.chipActive]} onPress={() => setEditStudentForm({ ...editStudentForm, section: sec })}>
                      <Text style={[s.chipText, editStudentForm.section === sec && s.chipTextActive]}>Sec {sec}</Text>
                    </TouchableOpacity>
                  ))}
                  {['ACTIVE', 'INACTIVE', 'ALUMNI', 'TC_ISSUED'].map((st) => (
                    <TouchableOpacity key={st} style={[s.chip, editStudentForm.promotionStatus === st && s.chipActive]} onPress={() => setEditStudentForm({ ...editStudentForm, promotionStatus: st })}>
                      <Text style={[s.chipText, editStudentForm.promotionStatus === st && s.chipTextActive]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={s.subTitle}>3. Parent / Guardian & Optional Password Reset</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={s.label}>Father's Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Rajesh Sharma" placeholderTextColor="#94A3B8" value={editStudentForm.fatherName || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, fatherName: v })} />
                  </View>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={s.label}>Mother's Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Priya Sharma" placeholderTextColor="#94A3B8" value={editStudentForm.motherName || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, motherName: v })} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <Text style={s.label}>Parent 10-Digit Mobile <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. 9845012345" placeholderTextColor="#94A3B8" maxLength={10} keyboardType="numeric" value={editStudentForm.parentMobile || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, parentMobile: v.replace(/\D/g, '') })} />
                  </View>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>Parent Email <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. parent@example.com" placeholderTextColor="#94A3B8" autoCapitalize="none" value={editStudentForm.parentEmail || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, parentEmail: v })} />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <PasswordInput label="Reset Student Password (Optional)" containerStyle={{ flex: 1, minWidth: 170, borderRadius: 8 }} inputStyle={{ paddingVertical: 8, fontSize: 13 }} placeholder="e.g. Min 8 characters" autoComplete="new-password" value={editStudentForm.studentPassword || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, studentPassword: v })} />
                  <PasswordInput label="Reset Parent Password (Optional)" containerStyle={{ flex: 1, minWidth: 170, borderRadius: 8 }} inputStyle={{ paddingVertical: 8, fontSize: 13 }} placeholder="e.g. Min 8 characters" autoComplete="new-password" value={editStudentForm.parentPassword || ''} onChangeText={(v) => setEditStudentForm({ ...editStudentForm, parentPassword: v })} />
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <TouchableOpacity style={[s.chip, editStudentForm.hostelOpted && s.chipActive]} onPress={() => setEditStudentForm({ ...editStudentForm, hostelOpted: !editStudentForm.hostelOpted })}>
                    <Text style={[s.chipText, editStudentForm.hostelOpted && s.chipTextActive]}>Hostel: {editStudentForm.hostelOpted ? 'Yes' : 'No'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.chip, editStudentForm.transportOpted && s.chipActive]} onPress={() => setEditStudentForm({ ...editStudentForm, transportOpted: !editStudentForm.transportOpted })}>
                    <Text style={[s.chipText, editStudentForm.transportOpted && s.chipTextActive]}>Transport: {editStudentForm.transportOpted ? 'Yes' : 'No'}</Text>
                  </TouchableOpacity>
                </View>
                {editStudentForm.transportOpted && (
                  <View>
                    <Text style={s.label}>Transport Pickup Stop / Destination</Text>
                    <TextInput
                      style={s.input}
                      placeholder="e.g. Route 3 - Indiranagar Metro Stop"
                      placeholderTextColor="#94A3B8"
                      value={editStudentForm.transportDestination || ''}
                      onChangeText={(v) => setEditStudentForm({ ...editStudentForm, transportDestination: v })}
                    />
                  </View>
                )}
              </ScrollView>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => setEditStudent(null)}>
                  <Text style={s.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    if (!editStudentForm.fullName?.trim() || !editStudentForm.classOrCourse?.trim()) {
                      onNotify('⚠️ Full Name and Class/Course are required.');
                      return;
                    }
                    if (editStudentForm.parentMobile?.trim()) {
                      const pmCheck = validateIndianPhone(editStudentForm.parentMobile);
                      if (!pmCheck.valid) {
                        onNotify(`⚠️ ${pmCheck.error}`);
                        return;
                      }
                    }
                    if (editStudentForm.studentPassword?.trim()) {
                      const spCheck = validateStrongPassword(editStudentForm.studentPassword);
                      if (!spCheck.valid) {
                        onNotify(`⚠️ Student Password: ${spCheck.error}`);
                        return;
                      }
                    }
                    if (editStudentForm.parentPassword?.trim()) {
                      const ppCheck = validateStrongPassword(editStudentForm.parentPassword);
                      if (!ppCheck.valid) {
                        onNotify(`⚠️ Parent Password: ${ppCheck.error}`);
                        return;
                      }
                    }
                    try {
                      await api.updateBranchStudent(editStudent.id, editStudentForm);
                      onNotify(`✅ Updated student ${editStudentForm.fullName.trim()}`);
                      setEditStudent(null);
                      api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
                      onReload();
                    } catch (e: any) {
                      onNotify(`⚠️ ${e.message || 'Failed to update student.'}`);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>Save Student Changes</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Modal visible={addStudentOpen} transparent animationType="fade" onRequestClose={() => { setStudentErrors({}); setAddStudentOpen(false); }}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 680, maxHeight: '90%' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={s.title}>🎓 + Enroll Student ({branchInfo?.name || 'Branch'})</Text>
                <TouchableOpacity onPress={() => { setStudentErrors({}); setAddStudentOpen(false); }} style={s.closeIconBtn}>
                  <Text style={s.closeIconText}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 500 }} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
                <Text style={s.subTitle}>1. Student Identity (* Mandatory)</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={s.label}>First Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Aarav" placeholderTextColor="#94A3B8" value={nsFirst} onChangeText={setNsFirst} />
                    {studentErrors.nsFirst ? <Text style={s.errText}>{studentErrors.nsFirst}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 120 }}>
                    <Text style={s.label}>Middle Name</Text>
                    <TextInput style={s.input} placeholder="e.g. Kumar" placeholderTextColor="#94A3B8" value={nsMiddle} onChangeText={setNsMiddle} />
                  </View>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={s.label}>Last Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Sharma" placeholderTextColor="#94A3B8" value={nsLast} onChangeText={setNsLast} />
                    {studentErrors.nsLast ? <Text style={s.errText}>{studentErrors.nsLast}</Text> : null}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <DateInput label="Date of Birth" required value={nsDob} onChangeText={setNsDob} error={studentErrors.nsDob} />
                  </View>
                  <View style={{ flex: 1, minWidth: 165 }}>
                    <Text style={s.label}>12-Digit Aadhaar *</Text>
                    <TextInput style={s.input} placeholder="XXXX XXXX XXXX" placeholderTextColor="#94A3B8" value={formatAadhaarSpaced(nsAadhaar)} onChangeText={(v) => setNsAadhaar(normalizeAadhaarDigits(v))} keyboardType="numeric" maxLength={14} />
                    {studentErrors.nsAadhaar ? <Text style={s.errText}>{studentErrors.nsAadhaar}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 135 }}>
                    <FloatingSelect
                      label="Blood Group"
                      value={nsBlood}
                      placeholder="Select"
                      options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']}
                      onSelect={setNsBlood}
                    />
                  </View>
                </View>

                <Text style={s.label}>Gender *</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {(['Male', 'Female', 'Other'] as const).map((g) => (
                    <TouchableOpacity key={g} style={[s.chip, nsGender === g && s.chipActive]} onPress={() => setNsGender(g)}>
                      <Text style={[s.chipText, nsGender === g && s.chipTextActive]}>{g}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {studentErrors.nsGender ? <Text style={s.errText}>{studentErrors.nsGender}</Text> : null}

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <FloatingSelect
                      label="State *"
                      value={nsState}
                      options={INDIA_STATES_AND_UTS.map((st) => st.name)}
                      onSelect={(v) => {
                        setNsState(v);
                        setNsDistrict('');
                        setNsCity('');
                      }}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <FloatingSelect
                      label="District"
                      value={nsDistrict}
                      placeholder="Select District"
                      options={getDistrictsForState(nsState || 'Karnataka')}
                      onSelect={setNsDistrict}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 150 }}>
                    <FloatingSelect
                      label="City"
                      value={nsCity}
                      placeholder="Select City"
                      options={getCitiesForState(nsState || 'Karnataka')}
                      onSelect={setNsCity}
                    />
                  </View>
                  <View style={{ minWidth: 165, flex: 1 }}>
                    <PincodeInput
                      label="Pincode"
                      value={nsPincode}
                      onChangeText={setNsPincode}
                      state={nsState}
                      district={nsDistrict}
                      city={nsCity}
                      placeholder="560001"
                    />
                  </View>
                </View>
                <View>
                  <Text style={s.label}>Street / House Address <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput style={s.input} placeholder="e.g. #42, 4th Main, Indiranagar" placeholderTextColor="#94A3B8" value={nsAddress} onChangeText={setNsAddress} />
                  {studentErrors.nsAddress ? <Text style={s.errText}>{studentErrors.nsAddress}</Text> : null}
                </View>

                <Text style={s.subTitle}>2. Academic Enrollment (* Mandatory)</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <Text style={s.label}>Admission Number <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. SIS-2026-0001" placeholderTextColor="#94A3B8" value={nsAdmissionNo} onChangeText={setNsAdmissionNo} />
                  </View>
                  <View style={{ flex: 1, minWidth: 140 }}>
                    <FloatingSelect
                      label="Academic Year *"
                      value={nsAcademicYear}
                      options={Array.from(
                        new Set([
                          ...(branchCfg?.academicYears || []).map((ay: any) => ay.name).filter(Boolean),
                          '2025-2026',
                          '2026-2027',
                          '2027-2028'
                        ])
                      )}
                      onSelect={setNsAcademicYear}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 120 }}>
                    <Text style={s.label}>Roll Number <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. 101" placeholderTextColor="#94A3B8" value={nsRollNumber} onChangeText={setNsRollNumber} />
                    {studentErrors.nsRollNumber ? <Text style={s.errText}>{studentErrors.nsRollNumber}</Text> : null}
                  </View>
                </View>

                <Text style={s.label}>Class / Grade / Course *</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {(orderedGradeRows.length > 0 ? orderedGradeRows.map((g: any) => g.name) : ['Nursery', 'Grade 1', 'Grade 6', 'Grade 10', 'B.Tech CSE']).map((c: string) => (
                    <TouchableOpacity
                      key={c}
                      style={[s.chip, nsClass === c && s.chipActive]}
                      onPress={() => {
                        setNsClass(c);
                        const nextSecs = getSectionsForClass(branchCfg || branchInfo, c);
                        if (!nextSecs.includes(nsSection)) {
                          setNsSection(nextSecs[0]);
                        }
                      }}
                    >
                      <Text style={[s.chipText, nsClass === c && s.chipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {studentErrors.nsClass ? <Text style={s.errText}>{studentErrors.nsClass}</Text> : null}

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>Section <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {getSectionsForClass(branchCfg || branchInfo, nsClass).map((sec) => (
                        <TouchableOpacity key={sec} style={[s.chip, nsSection === sec && s.chipActive]} onPress={() => setNsSection(sec)}>
                          <Text style={[s.chipText, nsSection === sec && s.chipTextActive]}>{sec}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <FloatingSelect
                      label="Board / Department"
                      value={nsBoard}
                      options={Array.from(
                        new Set([
                          ...(branchCfg?.syllabi || []).map((sy: any) => sy.name).filter(Boolean),
                          'CBSE',
                          'ICSE',
                          'State Board',
                          'PU Board'
                        ])
                      )}
                      onSelect={setNsBoard}
                    />
                  </View>
                </View>

                <Text style={s.subTitle}>3. Parent / Guardian & Portal Credentials (* Mandatory)</Text>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>Father's / Guardian's Full Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Rajesh Sharma" placeholderTextColor="#94A3B8" value={nsParentName} onChangeText={setNsParentName} />
                    {studentErrors.nsParentName ? <Text style={s.errText}>{studentErrors.nsParentName}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>Mother's Full Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Priya Sharma" placeholderTextColor="#94A3B8" value={nsMotherName} onChangeText={setNsMotherName} />
                    {studentErrors.nsMotherName ? <Text style={s.errText}>{studentErrors.nsMotherName}</Text> : null}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 160 }}>
                    <Text style={s.label}>Parent 10-Digit Mobile <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. 9845012345" placeholderTextColor="#94A3B8" value={nsPhone} onChangeText={(v) => setNsPhone(v.replace(/\D/g, ''))} keyboardType="numeric" maxLength={10} />
                    {studentErrors.nsPhone ? <Text style={s.errText}>{studentErrors.nsPhone}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>Parent Email <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. parent@example.com" placeholderTextColor="#94A3B8" value={nsParentEmail} onChangeText={setNsParentEmail} autoCapitalize="none" />
                    {studentErrors.nsParentEmail ? <Text style={s.errText}>{studentErrors.nsParentEmail}</Text> : null}
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <PasswordInput
                      label="Student Login Password"
                      required
                      containerStyle={{ borderRadius: 8 }}
                      inputStyle={{ paddingVertical: 8, fontSize: 13 }}
                      placeholder="e.g. Min 8 characters"
                      autoComplete="new-password"
                      value={nsStudentPassword}
                      onChangeText={setNsStudentPassword}
                      error={studentErrors.nsStudentPassword}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <PasswordInput
                      label="Parent Login Password"
                      required
                      containerStyle={{ borderRadius: 8 }}
                      inputStyle={{ paddingVertical: 8, fontSize: 13 }}
                      placeholder="e.g. Min 8 characters"
                      autoComplete="new-password"
                      value={nsParentPassword}
                      onChangeText={setNsParentPassword}
                      error={studentErrors.nsParentPassword}
                    />
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  <TouchableOpacity style={[s.chip, nsTransport && s.chipActive]} onPress={() => setNsTransport((v) => !v)}>
                    <Text style={[s.chipText, nsTransport && s.chipTextActive]}>{nsTransport ? '✓ ' : '+ '}Opt Transport</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.chip, nsHostel && s.chipActive]} onPress={() => setNsHostel((v) => !v)}>
                    <Text style={[s.chipText, nsHostel && s.chipTextActive]}>{nsHostel ? '✓ ' : '+ '}Opt Hostel</Text>
                  </TouchableOpacity>
                </View>
                {nsTransport && (
                  <View>
                    <Text style={s.label}>Transport Pickup Stop / Destination</Text>
                    <TextInput
                      style={s.input}
                      placeholder="e.g. Route 2 - Koramangala 4th Block"
                      placeholderTextColor="#94A3B8"
                      value={nsTransportDest}
                      onChangeText={setNsTransportDest}
                    />
                  </View>
                )}
              </ScrollView>
              {studentModalError ? (
                <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>⚠️ {studentModalError}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => { setStudentErrors({}); setStudentModalError(''); setAddStudentOpen(false); }}>
                  <Text style={s.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    setStudentModalError('');
                    const errs: Record<string, string> = {};
                    if (!nsFirst.trim()) errs.nsFirst = 'First Name is required.';
                    if (!nsLast.trim()) errs.nsLast = 'Last Name is required.';
                    if (!/^\d{4}-\d{2}-\d{2}$/.test(nsDob.trim())) errs.nsDob = 'Valid DOB (YYYY-MM-DD) required.';
                    if (!nsGender.trim()) errs.nsGender = 'Gender is required.';
                    if (!/^\d{12}$/.test(normalizeAadhaarDigits(nsAadhaar))) errs.nsAadhaar = 'Aadhaar must be exactly 12 digits.';
                    if (!nsAddress.trim()) errs.nsAddress = 'Residential Address is required.';
                    if (!nsClass.trim()) errs.nsClass = 'Class / Grade is required.';
                    if (!nsRollNumber.trim()) errs.nsRollNumber = 'Roll Number is required.';
                    if (!nsParentName.trim()) errs.nsParentName = "Father's / Guardian's Name is required.";
                    if (!nsMotherName.trim()) errs.nsMotherName = "Mother's Name is required.";
                    const nsPhCheck = validateIndianPhone(nsPhone);
                    if (!nsPhCheck.valid) errs.nsPhone = nsPhCheck.error;
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(nsParentEmail.trim())) errs.nsParentEmail = 'Valid Parent Email is required.';
                    const sPwdCheck = validateStrongPassword(nsStudentPassword);
                    if (!sPwdCheck.valid) errs.nsStudentPassword = sPwdCheck.error;
                    const pPwdCheck = validateStrongPassword(nsParentPassword);
                    if (!pPwdCheck.valid) errs.nsParentPassword = pPwdCheck.error;
                    setStudentErrors(errs);
                    if (Object.keys(errs).length > 0) {
                      setStudentModalError(Object.values(errs)[0]);
                      return;
                    }

                    try {
                      const res = await api.createBranchStudent({
                        firstName: nsFirst.trim(),
                        middleName: nsMiddle.trim(),
                        lastName: nsLast.trim(),
                        dob: nsDob.trim(),
                        gender: nsGender.trim(),
                        bloodGroup: nsBlood.trim(),
                        aadhaarNumber: normalizeAadhaarDigits(nsAadhaar),
                        address: nsAddress.trim(),
                        state: nsState.trim(),
                        district: nsDistrict.trim(),
                        city: nsCity.trim(),
                        pincode: nsPincode.trim(),
                        admissionNo: nsAdmissionNo.trim(),
                        academicYear: nsAcademicYear.trim(),
                        classOrCourse: nsClass,
                        section: nsSection || 'A',
                        rollNumber: nsRollNumber.trim(),
                        board: nsBoard || 'CBSE',
                        fatherName: nsParentName.trim(),
                        motherName: nsMotherName.trim(),
                        parentMobile: nsPhone.trim(),
                        parentEmail: nsParentEmail.trim(),
                        studentPassword: nsStudentPassword,
                        parentPassword: nsParentPassword,
                        transportOpted: nsTransport,
                        transportDestination: nsTransport ? nsTransportDest.trim() : '',
                        hostelOpted: nsHostel
                      });
                      onNotify(`✅ Enrolled ${nsFirst} ${nsLast} | Student: ${res.provisioned?.studentEmail} | Parent: ${res.provisioned?.parentEmail}`);
                      setNsFirst(''); setNsMiddle(''); setNsLast(''); setNsAadhaar(''); setNsAddress(''); setNsRollNumber('');
                      setNsParentName(''); setNsMotherName(''); setNsPhone(''); setNsParentEmail(''); setNsStudentPassword(''); setNsParentPassword('');
                      setStudentErrors({});
                      setStudentModalError('');
                      setAddStudentOpen(false);
                      notifyBranchResourceChanged('students', branchId);
                      api.getBranchStudents().then((r) => setDbStudents(r?.students || [])).catch(() => {});
                      onReload();
                    } catch (e: any) {
                      const msg = e?.message || 'Failed to enroll student.';
                      setStudentModalError(msg);
                      onNotify(`⚠️ ${msg}`);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>Enroll & Provision Portals</Text>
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
    const roleScopedUsers = staffList.filter((u) => (isTeachersOnly ? u.role === 'TEACHER' : u.role !== 'STUDENT' && u.role !== 'PARENT'));
    const activeTeachersCount = roleScopedUsers.filter((u) => !u.isArchived).length;
    const archivedTeachersCount = roleScopedUsers.filter((u) => Boolean(u.isArchived)).length;
    const filteredUsers = isTeachersOnly
      ? roleScopedUsers.filter((u) => (teacherTab === 'archived' ? Boolean(u.isArchived) : !u.isArchived))
      : roleScopedUsers;

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>{isTeachersOnly ? '👩‍🏫 Teachers & Faculty Roster' : '🛡️ Branch Users & Scoped Sub-Admins'}</Text>
            <Text style={s.sub}>
              Branch: {branchInfo?.name || 'Active Campus'} • {activeTeachersCount} Active{isTeachersOnly && archivedTeachersCount > 0 ? ` • ${archivedTeachersCount} Archived` : ''}
            </Text>
          </View>
          <TouchableOpacity
            style={s.primaryBtn}
            onPress={() => {
              setEditingStaffId(null);
              setEditStaffActive(true);
              setStName(''); setStEmail(''); setStPhone(''); setStPassword('');
              setStBloodGroup(''); setStExpYears('');
              setStQualification(''); setStJoiningDate(''); setStSalary(''); setStSubjects([]);
              setStIsClassTeacher(false); setStAssignedClass(''); setStAssignedSection('');
              setStRole(isTeachersOnly ? 'TEACHER' : 'ADMISSION_OFFICER');
              setStPerms(ROLE_DEFAULT_MODULES[isTeachersOnly ? 'TEACHER' : 'ADMISSION_OFFICER'] || ['admissions']);
              setTeacherErrors({});
              setAddStaffOpen(true);
            }}
          >
            <Text style={s.primaryBtnText}>{isTeachersOnly ? '+ Add Teacher' : '+ Create Sub-Admin'}</Text>
          </TouchableOpacity>
        </View>

        {isTeachersOnly && (
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            <TouchableOpacity
              style={[s.chip, teacherTab === 'active' && s.chipActive]}
              onPress={() => setTeacherTab('active')}
            >
              <Text style={[s.chipText, teacherTab === 'active' && s.chipTextActive]}>Active Staff ({activeTeachersCount})</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.chip, teacherTab === 'archived' && s.chipActive]}
              onPress={() => setTeacherTab('archived')}
            >
              <Text style={[s.chipText, teacherTab === 'archived' && s.chipTextActive]}>Archived ({archivedTeachersCount})</Text>
            </TouchableOpacity>
          </View>
        )}

        {filteredUsers.length === 0 ? (
          <View style={s.emptyBox}>
            <Text style={s.emptyTitle}>
              {isTeachersOnly && teacherTab === 'archived'
                ? 'No archived teachers'
                : `No ${isTeachersOnly ? 'teachers' : 'staff accounts'} provisioned for this branch yet`}
            </Text>
            <Text style={s.emptySub}>
              {isTeachersOnly && teacherTab === 'archived'
                ? 'Archived teachers will appear here and can be restored anytime.'
                : 'Click the button above to create and assign branch staff.'}
            </Text>
          </View>
        ) : (
          filteredUsers.map((u) => (
            <View key={u.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={s.rowTitle}>{u.fullName}</Text>
                  {u.staffId ? (
                    <View style={s.badge}>
                      <Text style={s.badgeText}>{u.staffId}</Text>
                    </View>
                  ) : null}
                  {u.isArchived ? (
                    <View style={[s.badge, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
                      <Text style={[s.badgeText, { color: '#DC2626' }]}>ARCHIVED</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={s.rowMeta}>
                  {u.email} • Role: <Text style={{ fontWeight: '700', color: '#1D4ED8' }}>{u.role}</Text>
                  {u.bloodGroup ? ` • Blood: ${u.bloodGroup}` : ''}
                  {u.experienceYears !== null && u.experienceYears !== undefined ? ` • Exp: ${u.experienceYears} yrs` : ''}
                  {' • '}Status: {u.isActive ? 'ACTIVE' : 'DISABLED'}
                </Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={s.outlineBtn}
                  onPress={() => {
                    const p = u.permissions && typeof u.permissions === 'object' ? u.permissions : {};
                    setEditingStaffId(u.id);
                    setEditStaffActive(u.isActive !== false);
                    setStName(u.fullName || '');
                    setStEmail(u.email || '');
                    setStPhone(u.mobile || '');
                    setStPassword('');
                    setStRole(u.role || (isTeachersOnly ? 'TEACHER' : 'ADMIN'));
                    setStDept(u.department || '');
                    setStBloodGroup(u.bloodGroup || '');
                    setStExpYears(u.experienceYears !== null && u.experienceYears !== undefined ? String(u.experienceYears) : '');
                    setStQualification(p.qualification || '');
                    setStJoiningDate(p.joiningDate || '');
                    setStSalary(p.salary ? String(p.salary) : '');
                    setStSubjects(Array.isArray(p.subjects) ? p.subjects : (u.department ? String(u.department).split(',').map((x: string) => x.trim()).filter(Boolean) : []));
                    setStIsClassTeacher(Boolean(p.isClassTeacher));
                    setStAssignedClass(p.assignedClass || '');
                    setStAssignedSection(p.assignedSection || '');
                    setStPerms(Array.isArray(p) ? p : Object.keys(p).filter((k) => p[k] && !['isClassTeacher', 'assignedClass', 'assignedSection', 'subjects', 'qualification', 'joiningDate', 'salary'].includes(k)));
                    setTeacherErrors({});
                    setAddStaffOpen(true);
                  }}
                >
                  <Text style={s.outlineBtnText}>✏️ Edit</Text>
                </TouchableOpacity>
                {isTeachersOnly ? (
                  u.isArchived ? (
                    <TouchableOpacity
                      style={[s.outlineBtn, { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' }]}
                      onPress={async () => {
                        try {
                          const res = await api.restoreTeacher(u.id);
                          setStaffList((prev) => prev.map((x) => (x.id === u.id ? (res?.teacher || { ...x, isArchived: false, isActive: true }) : x)));
                          onNotify(`✅ Restored ${u.fullName} to Active Staff.`);
                        } catch (e: any) {
                          onNotify(`⚠️ ${e?.message || 'Failed to restore teacher.'}`);
                        }
                      }}
                    >
                      <Text style={[s.outlineBtnText, { color: '#15803D' }]}>Restore</Text>
                    </TouchableOpacity>
                  ) : (
                    <TouchableOpacity
                      style={[s.outlineBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                      onPress={async () => {
                        try {
                          const res = await api.archiveTeacher(u.id);
                          setStaffList((prev) => prev.map((x) => (x.id === u.id ? (res?.teacher || { ...x, isArchived: true, isActive: false }) : x)));
                          onNotify(`✅ Archived ${u.fullName}.`);
                        } catch (e: any) {
                          onNotify(`⚠️ ${e?.message || 'Failed to archive teacher.'}`);
                        }
                      }}
                    >
                      <Text style={[s.outlineBtnText, { color: '#DC2626' }]}>Archive</Text>
                    </TouchableOpacity>
                  )
                ) : (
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
                )}
              </View>
            </View>
          ))
        )}

        <Modal visible={addStaffOpen} transparent animationType="fade" onRequestClose={() => { setTeacherErrors({}); setAddStaffOpen(false); }}>
          <View style={s.modalOverlay}>
            <View style={[s.modalCard, { maxWidth: 660, maxHeight: '90%' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <Text style={s.title}>
                  {editingStaffId
                    ? (isTeachersOnly ? '✏️ Edit Branch Teacher' : '✏️ Edit Staff / Sub-Admin')
                    : (isTeachersOnly ? '👩‍🏫 + Add Branch Teacher' : '🛡️ + Provision Scoped Sub-Admin')}
                </Text>
                <TouchableOpacity onPress={() => { setEditingStaffId(null); setTeacherErrors({}); setAddStaffOpen(false); }} style={s.closeIconBtn}>
                  <Text style={s.closeIconText}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 500 }} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={s.label}>Full Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. Dr. Kavitha Rao" placeholderTextColor="#94A3B8" value={stName} onChangeText={setStName} />
                    {teacherErrors.stName ? <Text style={s.errText}>{teacherErrors.stName}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <Text style={s.label}>Official Email <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. kavitha@skanda.edu.in" placeholderTextColor="#94A3B8" value={stEmail} onChangeText={setStEmail} autoCapitalize="none" />
                    {teacherErrors.stEmail ? <Text style={s.errText}>{teacherErrors.stEmail}</Text> : null}
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <View style={{ flex: 1, minWidth: 180 }}>
                    <Text style={s.label}>10-Digit Phone <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} placeholder="e.g. 9845012345" placeholderTextColor="#94A3B8" value={stPhone} onChangeText={(v) => setStPhone(v.replace(/\D/g, ''))} keyboardType="numeric" maxLength={10} />
                    {teacherErrors.stPhone ? <Text style={s.errText}>{teacherErrors.stPhone}</Text> : null}
                  </View>
                  <View style={{ flex: 1, minWidth: 200 }}>
                    <PasswordInput
                      label={editingStaffId ? 'New Password (Optional)' : 'Password'}
                      required={!editingStaffId}
                      containerStyle={{ borderRadius: 8 }}
                      inputStyle={{ paddingVertical: 8, fontSize: 13 }}
                      placeholder="e.g. Min 8 characters"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      value={stPassword}
                      onChangeText={setStPassword}
                      error={teacherErrors.stPassword}
                    />
                  </View>
                </View>

                {isTeachersOnly ? (
                  <>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ flex: 1, minWidth: 160 }}>
                        <Text style={s.label}>Qualification *</Text>
                        <TextInput style={s.input} placeholder="e.g. M.Sc, B.Ed" placeholderTextColor="#94A3B8" value={stQualification} onChangeText={setStQualification} />
                        {teacherErrors.stQualification ? <Text style={s.errText}>{teacherErrors.stQualification}</Text> : null}
                      </View>
                      <View style={{ flex: 1, minWidth: 160 }}>
                        <DateInput label="Joining Date" required value={stJoiningDate} onChangeText={setStJoiningDate} error={teacherErrors.stJoiningDate} />
                      </View>
                      <View style={{ flex: 1, minWidth: 140 }}>
                        <Text style={s.label}>Monthly Salary (₹) *</Text>
                        <TextInput style={s.input} placeholder="e.g. 45000" placeholderTextColor="#94A3B8" value={stSalary} onChangeText={(v) => setStSalary(v.replace(/[^\d]/g, ''))} keyboardType="numeric" />
                        {teacherErrors.stSalary ? <Text style={s.errText}>{teacherErrors.stSalary}</Text> : null}
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <View style={{ flex: 1, minWidth: 140 }}>
                        <FloatingSelect
                          label="Blood Group"
                          value={stBloodGroup}
                          placeholder="Select"
                          options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']}
                          onSelect={setStBloodGroup}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 150 }}>
                        <Text style={s.label}>Experience (Years)</Text>
                        <TextInput
                          style={s.input}
                          placeholder="e.g. 5 (Optional)"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          maxLength={2}
                          value={stExpYears}
                          onChangeText={(v) => setStExpYears(v.replace(/\D/g, '').slice(0, 2))}
                        />
                        {teacherErrors.stExpYears ? <Text style={s.errText}>{teacherErrors.stExpYears}</Text> : null}
                      </View>
                    </View>
                    <FloatingSelect
                      label="Department / Programme"
                      value={stDeptFilter}
                      options={[
                        { label: 'All Branch Subjects', value: 'ALL' },
                        ...sortGradeNames(Array.from(new Set([
                          ...orderedGradeRows.map((g: any) => g.name),
                          ...(branchCfg?.subjects?.map((sub: any) => sub.gradeOrCourse).filter(Boolean) || [])
                        ]))).map((dept) => ({ label: dept, value: dept }))
                      ]}
                      onSelect={setStDeptFilter}
                    />

                    <Text style={s.label}>Subjects Taught * (Select at least 1)</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      {(() => {
                        const configuredSubs = (branchCfg?.subjects || [])
                          .filter((sub: any) => stDeptFilter === 'ALL' || sub.gradeOrCourse === stDeptFilter)
                          .map((sub: any) => sub.name);
                        const merged = Array.from(new Set([...configuredSubs, ...stSubjects]));
                        if (merged.length === 0) {
                          return (
                            <Text style={{ fontSize: 12, color: '#64748B' }}>
                              No subjects configured for this branch/department yet. Add a custom subject below.
                            </Text>
                          );
                        }
                        return merged.map((sub) => {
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
                        });
                      })()}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={s.label}>Add Custom Subject</Text>
                        <TextInput
                          style={s.input}
                          placeholder="e.g. Robotics"
                          placeholderTextColor="#94A3B8"
                          value={stCustomSubject}
                          onChangeText={setStCustomSubject}
                        />
                      </View>
                      <TouchableOpacity
                        style={s.outlineBtn}
                        onPress={() => {
                          const val = stCustomSubject.trim();
                          if (val && !stSubjects.includes(val)) setStSubjects((prev) => [...prev, val]);
                          setStCustomSubject('');
                        }}
                      >
                        <Text style={s.outlineBtnText}>+ Add</Text>
                      </TouchableOpacity>
                    </View>
                    {teacherErrors.stSubjects ? <Text style={s.errText}>{teacherErrors.stSubjects}</Text> : null}

                    <TouchableOpacity
                      style={[s.chip, { alignSelf: 'flex-start', marginTop: 4 }, stIsClassTeacher && s.chipActive]}
                      onPress={() => setStIsClassTeacher((v) => !v)}
                    >
                      <Text style={[s.chipText, stIsClassTeacher && s.chipTextActive]}>
                        {stIsClassTeacher ? '✓ Designate as Class Teacher' : '+ Designate as Class Teacher'}
                      </Text>
                    </TouchableOpacity>
                    {stIsClassTeacher && (
                      <View style={{ gap: 8, padding: 10, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' }}>
                        <Text style={s.label}>Assigned Class / Grade *</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {(orderedGradeRows.length > 0
                            ? orderedGradeRows.map((g: any) => g.name)
                            : ['Nursery', 'Grade 1', 'Grade 6', 'Grade 10', 'B.Tech CSE']
                          ).map((cls: string) => (
                            <TouchableOpacity
                              key={cls}
                              style={[s.chip, stAssignedClass === cls && s.chipActive]}
                              onPress={() => {
                                setStAssignedClass(cls);
                                if (!stAssignedSection) setStAssignedSection('A');
                              }}
                            >
                              <Text style={[s.chipText, stAssignedClass === cls && s.chipTextActive]}>{cls}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        {teacherErrors.stAssignedClass ? <Text style={s.errText}>{teacherErrors.stAssignedClass}</Text> : null}

                        <Text style={s.label}>Assigned Section *</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                          {(() => {
                            const secs = getSectionsForClass(branchCfg || branchInfo, stAssignedClass);
                            return secs.map((sec: string) => (
                              <TouchableOpacity
                                key={sec}
                                style={[s.chip, stAssignedSection === sec && s.chipActive]}
                                onPress={() => setStAssignedSection(sec)}
                              >
                                <Text style={[s.chipText, stAssignedSection === sec && s.chipTextActive]}>Sec {sec}</Text>
                              </TouchableOpacity>
                            ));
                          })()}
                        </View>
                        {teacherErrors.stAssignedSection ? <Text style={s.errText}>{teacherErrors.stAssignedSection}</Text> : null}
                      </View>
                    )}
                  </>
                ) : (
                  <>
                    <View>
                      <Text style={s.label}>Department / Designation</Text>
                      <TextInput style={s.input} placeholder="e.g. Chief Accountant" placeholderTextColor="#94A3B8" value={stDept} onChangeText={setStDept} />
                    </View>
                    <Text style={s.label}>Role *</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 6 }}>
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
                    </ScrollView>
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
                {editingStaffId ? (
                  <TouchableOpacity
                    style={[s.chip, { alignSelf: 'flex-start' }, editStaffActive && s.chipActive]}
                    onPress={() => setEditStaffActive((v) => !v)}
                  >
                    <Text style={[s.chipText, editStaffActive && s.chipTextActive]}>
                      Account Status: {editStaffActive ? 'ACTIVE ✓' : 'INACTIVE'}
                    </Text>
                  </TouchableOpacity>
                ) : null}
              </ScrollView>
              {staffModalError ? (
                <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>⚠️ {staffModalError}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, justifyContent: 'flex-end' }}>
                <TouchableOpacity style={s.outlineBtn} onPress={() => { setEditingStaffId(null); setTeacherErrors({}); setStaffModalError(''); setAddStaffOpen(false); }}>
                  <Text style={s.outlineBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.primaryBtn}
                  onPress={async () => {
                    setStaffModalError('');
                    const errs: Record<string, string> = {};
                    if (!stName.trim()) errs.stName = 'Full Name is required.';
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stEmail.trim())) errs.stEmail = 'Valid Official Email is required.';
                    const stPhCheck = validateIndianPhone(stPhone);
                    if (!stPhCheck.valid) errs.stPhone = stPhCheck.error;
                    if (!editingStaffId) {
                      const stPwdCheck = validateStrongPassword(stPassword);
                      if (!stPwdCheck.valid) errs.stPassword = stPwdCheck.error;
                    } else if (stPassword.length > 0) {
                      const stPwdCheck = validateStrongPassword(stPassword);
                      if (!stPwdCheck.valid) errs.stPassword = stPwdCheck.error;
                    }
                    if (isTeachersOnly && stExpYears.trim()) {
                      const expNum = Number(stExpYears);
                      if (!Number.isFinite(expNum) || expNum < 0 || expNum > 60) {
                        errs.stExpYears = 'Experience (Years) must be between 0 and 60.';
                      }
                    }
                    if (isTeachersOnly) {
                      if (!stQualification.trim()) errs.stQualification = 'Qualification is required.';
                      if (!/^\d{4}-\d{2}-\d{2}$/.test(stJoiningDate.trim())) errs.stJoiningDate = 'Joining Date (YYYY-MM-DD) is required.';
                      if (!stSalary.trim() || Number(stSalary) <= 0) errs.stSalary = 'Monthly Salary (> 0) is required.';
                      if (stSubjects.length === 0) errs.stSubjects = 'Select at least 1 subject taught.';
                      if (stIsClassTeacher) {
                        if (!stAssignedClass.trim()) errs.stAssignedClass = 'Assigned Class / Grade is required.';
                        if (!stAssignedSection.trim()) errs.stAssignedSection = 'Assigned Section is required.';
                      }
                    }
                    setTeacherErrors(errs);
                    if (Object.keys(errs).length > 0) {
                      setStaffModalError(Object.values(errs)[0]);
                      return;
                    }

                    const permsPayload = isTeachersOnly
                      ? {
                          isClassTeacher: stIsClassTeacher,
                          assignedClass: stAssignedClass,
                          assignedSection: stAssignedSection,
                          subjects: stSubjects,
                          qualification: stQualification.trim(),
                          joiningDate: stJoiningDate.trim(),
                          salary: Number(stSalary)
                        }
                      : Object.fromEntries(stPerms.map((p) => [p, ['read', 'create', 'update', 'delete']]));

                    try {
                      if (editingStaffId) {
                        const updatePayload: any = {
                          fullName: stName.trim(),
                          email: stEmail.trim(),
                          mobile: stPhone.trim(),
                          department: isTeachersOnly ? stSubjects.join(', ') : stDept.trim(),
                          bloodGroup: stBloodGroup || null,
                          experienceYears: stExpYears.trim() ? Number(stExpYears) : null,
                          role: stRole,
                          permissions: permsPayload,
                          isActive: editStaffActive,
                          ...(stPassword ? { password: stPassword } : {})
                        };
                        const res = isTeachersOnly
                          ? await api.updateBranchTeacher(editingStaffId, updatePayload)
                          : await api.updateBranchUser(editingStaffId, updatePayload);
                        if (res?.user) {
                          setStaffList((prev) => prev.map((u) => (u.id === editingStaffId ? res.user : u)));
                        }
                        onNotify(`✅ Updated ${stName.trim()} (${stRole}).`);
                      } else {
                        const res = await api.provisionStaff({
                          branchId,
                          fullName: stName.trim(),
                          email: stEmail.trim(),
                          mobile: stPhone.trim(),
                          password: stPassword,
                          department: isTeachersOnly ? stSubjects.join(', ') : stDept.trim(),
                          bloodGroup: stBloodGroup || null,
                          experienceYears: stExpYears.trim() ? Number(stExpYears) : null,
                          qualification: stQualification.trim(),
                          joiningDate: stJoiningDate.trim(),
                          monthlySalary: Number(stSalary) || 0,
                          subjects: stSubjects,
                          isClassTeacher: stIsClassTeacher,
                          assignedClass: stAssignedClass,
                          assignedSection: stAssignedSection,
                          role: stRole,
                          permissions: permsPayload
                        });
                        if (res?.user) {
                          setStaffList((prev) => [res.user, ...prev]);
                        }
                        onNotify(`✅ Provisioned ${stName.trim()} (${stRole})${stIsClassTeacher ? ` as Class Teacher of ${stAssignedClass}-${stAssignedSection}` : ''}.`);
                      }
                      setEditingStaffId(null);
                      setStName(''); setStEmail(''); setStPhone(''); setStPassword('');
                      setStQualification(''); setStJoiningDate(''); setStSalary(''); setStSubjects([]);
                      setStIsClassTeacher(false); setStAssignedClass(''); setStAssignedSection('');
                      setTeacherErrors({});
                      setStaffModalError('');
                      setAddStaffOpen(false);
                      notifyBranchResourceChanged(isTeachersOnly ? 'teachers' : 'users', branchId);
                    } catch (e: any) {
                      const msg = e?.message || 'Failed to save staff account.';
                      setStaffModalError(msg);
                      onNotify(`⚠️ ${msg}`);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>{editingStaffId ? 'Save Changes' : 'Create Account'}</Text>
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
    const classes = orderedGradeRows;
    const subjects = branchCfg?.subjects || [];
    const academicYears = branchCfg?.academicYears || [];
    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={s.title}>📚 Branch Academic Setup</Text>
            <Text style={s.sub}>
              Active Session: {branchCfg?.branch?.activeAcademicYear || acSession} • Mode: {branchCfg?.branch?.institutionMode || 'SCHOOL'}
            </Text>
          </View>
          <TouchableOpacity
            style={isEditingAcademic ? s.primaryBtn : s.outlineBtn}
            onPress={() => setIsEditingAcademic((v) => !v)}
          >
            <Text style={isEditingAcademic ? s.primaryBtnText : s.outlineBtnText}>
              {isEditingAcademic ? '✓ Done Editing' : '✏️ Edit Academic Setup'}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ marginTop: 12, gap: 12 }}>
          {/* 1. Academic Sessions */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>1. Academic Sessions</Text>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end', marginBottom: 8 }}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <FloatingSelect
                  label="Academic Year *"
                  value={acSession}
                  options={Array.from(
                    new Set([
                      ...academicYears.map((ay: any) => ay.name).filter(Boolean),
                      '2025-2026',
                      '2026-2027',
                      '2027-2028',
                      '2028-2029'
                    ])
                  )}
                  onSelect={setAcSession}
                />
              </View>
              <DateInput label="Session Start Date" value={acStartDate} onChangeText={setAcStartDate} containerStyle={{ flex: 1, minWidth: 155 }} />
              <DateInput label="Session End Date" value={acEndDate} onChangeText={setAcEndDate} containerStyle={{ flex: 1, minWidth: 155 }} />
              <TouchableOpacity
                style={s.primaryBtn}
                onPress={async () => {
                  try {
                    await api.saveAcademicSetup({
                      activeAcademicYear: acSession.trim(),
                      sessionStartDate: acStartDate.trim(),
                      sessionEndDate: acEndDate.trim()
                    });
                    onNotify(`✅ Activated Academic Session ${acSession.trim()}`);
                    if (branchId) api.getBranchConfig(branchId).then((r) => setBranchCfg(r?.config || null));
                  } catch (e: any) {
                    onNotify(`⚠️ ${e.message || 'Failed to activate session.'}`);
                  }
                }}
              >
                <Text style={s.primaryBtnText}>Activate Session</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {academicYears.map((ay: any) => (
                <View key={ay.id} style={[s.badge, ay.isCurrent && { backgroundColor: '#1D4ED8' }]}>
                  <Text style={[s.badgeText, ay.isCurrent && { color: '#FFFFFF' }]}>
                    {ay.name} {ay.isCurrent ? '(ACTIVE)' : '(ARCHIVED)'}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* 2. Boards / Curricula / Departments */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>2. Enabled Boards / Curricula / Departments ({syllabi.length})</Text>
            {isEditingAcademic && (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {['CBSE', 'ICSE', 'State Board', 'PU Board', 'VTU', 'Autonomous'].map((b) => {
                  const already = syllabi.some((sy: any) => sy.name === b);
                  return (
                    <TouchableOpacity
                      key={b}
                      style={[s.chip, already && s.chipActive]}
                      onPress={async () => {
                        if (!branchId || already) return;
                        await api.addBranchSyllabus(branchId, { name: b });
                        onNotify(`✅ Added ${b}`);
                        api.getBranchConfig(branchId).then((r) => setBranchCfg(r?.config || null));
                      }}
                    >
                      <Text style={[s.chipText, already && s.chipTextActive]}>{already ? `✓ ${b}` : `+ ${b}`}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {syllabi.length === 0 ? (
                <Text style={s.rowMeta}>No boards or departments selected yet. Click Edit Academic Setup to add.</Text>
              ) : (
                syllabi.map((sy: any) => (
                  <View key={sy.id} style={[s.badge, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                    <Text style={s.badgeText}>{sy.name} ({sy.institutionType})</Text>
                    {isEditingAcademic && (
                      <TouchableOpacity
                        onPress={async () => {
                          await api.deleteSyllabus(sy.id);
                          if (branchId) api.getBranchConfig(branchId).then((r) => setBranchCfg(r?.config || null));
                        }}
                      >
                        <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 11 }}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ))
              )}
            </View>
          </View>

          {/* 3. Classes / Grades & Sections */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>3. Classes / Grades & Sections ({classes.length})</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
              {classes.length === 0 ? (
                <Text style={s.rowMeta}>No classes configured yet. Use Super Admin → Branches or add below.</Text>
              ) : (
                classes.map((c: any) => (
                  <View key={c.id} style={s.badge}>
                    <Text style={s.badgeText}>
                      {c.name} • {c.seatCapacity} seats • Sec {(Array.isArray(c.sections) ? c.sections : ['A']).join(',')}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </View>

          {/* 4. Class-Subject Mapping */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>4. Class-Subject Mapping ({subjects.length})</Text>
            {isEditingAcademic && (
              <View style={{ gap: 8, marginBottom: 10, padding: 10, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0' }}>
                <Text style={s.label}>Map Subject to Class / Grade</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {classes.map((c: any) => (
                    <TouchableOpacity
                      key={c.id}
                      style={[s.chip, (mapClassInput || classes[0]?.name) === c.name && s.chipActive]}
                      onPress={() => setMapClassInput(c.name)}
                    >
                      <Text style={[s.chipText, (mapClassInput || classes[0]?.name) === c.name && s.chipTextActive]}>{c.name}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <TextInput
                    style={[s.input, { flex: 1, minWidth: 180, marginBottom: 0 }]}
                    placeholder="Subject name (e.g. Mathematics)"
                    placeholderTextColor="#94A3B8"
                    value={mapSubjectInput}
                    onChangeText={setMapSubjectInput}
                  />
                  <TouchableOpacity style={[s.chip, mapCompulsory && s.chipActive]} onPress={() => setMapCompulsory((v) => !v)}>
                    <Text style={[s.chipText, mapCompulsory && s.chipTextActive]}>{mapCompulsory ? 'Compulsory' : 'Elective'}</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={s.primaryBtn}
                    onPress={async () => {
                      const targetCls = (mapClassInput || classes[0]?.name || '').trim();
                      const subName = mapSubjectInput.trim();
                      if (!branchId || !targetCls || !subName) {
                        onNotify('⚠️ Select a class and enter a subject name.');
                        return;
                      }
                      try {
                        await api.addBranchSubject(branchId, {
                          name: subName,
                          gradeOrCourse: targetCls,
                          isCompulsory: mapCompulsory,
                          category: mapCompulsory ? 'Compulsory' : 'Elective'
                        });
                        setMapSubjectInput('');
                        onNotify(`✅ Mapped ${subName} to ${targetCls}.`);
                        api.getBranchConfig(branchId).then((r) => setBranchCfg(r?.config || null));
                      } catch (e: any) {
                        onNotify(`⚠️ ${e?.message || 'Failed to map subject.'}`);
                      }
                    }}
                  >
                    <Text style={s.primaryBtnText}>+ Map Subject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
            {subjects.length === 0 ? (
              <Text style={s.rowMeta}>No subjects mapped yet.</Text>
            ) : (
              sortGradeNames(Array.from(new Set(subjects.map((sb: any) => sb.gradeOrCourse || 'General')))).map((clsName: string) => {
                const clsSubs = subjects.filter((sb: any) => (sb.gradeOrCourse || 'General') === clsName);
                return (
                  <View key={clsName} style={{ marginBottom: 6 }}>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#1E293B' }}>{clsName}</Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                      {clsSubs.map((sb: any) => (
                        <View key={sb.id} style={[s.badge, { flexDirection: 'row', alignItems: 'center', gap: 6 }]}>
                          <Text style={s.badgeText}>{sb.name} ({sb.category || (sb.isCompulsory ? 'Compulsory' : 'Elective')})</Text>
                          {isEditingAcademic && (
                            <TouchableOpacity
                              onPress={async () => {
                                await api.deleteSubject(sb.id);
                                if (branchId) api.getBranchConfig(branchId).then((r) => setBranchCfg(r?.config || null));
                              }}
                            >
                              <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 11 }}>✕</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ))}
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* 5. Grading Scale & Passing Rules */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>5. Grading Scale & Passing Rules</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              {(isEditingAcademic ? ['A+ to F', 'CBSE_CGPA', 'GPA_10', 'PERCENTAGE'] : [acGradingScale]).map((gs) => (
                <TouchableOpacity
                  key={gs}
                  disabled={!isEditingAcademic}
                  style={[s.chip, acGradingScale === gs && s.chipActive]}
                  onPress={() => setAcGradingScale(gs)}
                >
                  <Text style={[s.chipText, acGradingScale === gs && s.chipTextActive]}>{gs}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {acGradingScale === 'CBSE_CGPA' && (
              <View style={{ backgroundColor: '#EFF6FF', borderRadius: 8, padding: 10, borderWidth: 1, borderColor: '#BFDBFE', marginBottom: 10 }}>
                <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1E3A8A' }}>
                  CBSE 9-Point Scale: A1 91–100 (10) • A2 81–90 (9) • B1 71–80 (8) • B2 61–70 (7) • C1 51–60 (6) • C2 41–50 (5) • D 33–40 (4) • E {'<'}33 (Needs Improvement)
                </Text>
              </View>
            )}
            {acGradingScale === 'A+ to F' ? (
              <View style={{ width: 220 }}>
                <FloatingSelect
                  label="Minimum Passing Grade"
                  value={acMinPassingGrade}
                  options={['A+', 'A', 'B+', 'B', 'C+', 'C', 'D', 'E']}
                  onSelect={setAcMinPassingGrade}
                />
              </View>
            ) : acGradingScale === 'GPA_10' ? (
              <View style={{ width: 200 }}>
                <Text style={s.label}>Minimum Passing GPA (0–10)</Text>
                <TextInput
                  style={s.input}
                  placeholder="e.g. 4.0"
                  placeholderTextColor="#94A3B8"
                  value={acPassingPct}
                  onChangeText={setAcPassingPct}
                  keyboardType="numeric"
                />
              </View>
            ) : (
              <View style={{ width: 200 }}>
                <Text style={s.label}>Minimum Passing Percentage (%)</Text>
                <TextInput
                  style={s.input}
                  placeholder="e.g. 35"
                  placeholderTextColor="#94A3B8"
                  value={acPassingPct}
                  onChangeText={setAcPassingPct}
                  keyboardType="numeric"
                />
              </View>
            )}
          </View>

          {/* 6. Academic Calendar & Holidays */}
          <View style={s.subCard}>
            <Text style={s.subTitle}>6. Academic Calendar, Working Days & Holidays</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
              {(['MON_FRI', 'MON_SAT'] as const).map((wd) => (
                <TouchableOpacity key={wd} style={[s.chip, acWorkingDays === wd && s.chipActive]} onPress={() => setAcWorkingDays(wd)}>
                  <Text style={[s.chipText, acWorkingDays === wd && s.chipTextActive]}>{wd === 'MON_FRI' ? 'Mon – Fri' : 'Mon – Sat'}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 8 }}>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Term 1 Dates</Text>
                <TextInput style={s.input} placeholder="e.g. Jun 2026 - Oct 2026" placeholderTextColor="#94A3B8" value={acTerm1} onChangeText={setAcTerm1} />
              </View>
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Term 2 Dates</Text>
                <TextInput style={s.input} placeholder="e.g. Nov 2026 - Mar 2027" placeholderTextColor="#94A3B8" value={acTerm2} onChangeText={setAcTerm2} />
              </View>
            </View>
            {acHolidays.map((h, idx) => (
              <View key={`${h.name}-${idx}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 }}>
                <Text style={s.rowMeta}>🗓️ {h.date} — {h.name}</Text>
                <TouchableOpacity onPress={() => setAcHolidays((prev) => prev.filter((_, i) => i !== idx))}>
                  <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 12 }}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 6, alignItems: 'flex-end' }}>
              <View style={{ flex: 2, minWidth: 200 }}>
                <Text style={s.label}>Holiday Name</Text>
                <TextInput style={s.input} placeholder="e.g. Republic Day" placeholderTextColor="#94A3B8" value={newHolidayName} onChangeText={setNewHolidayName} />
              </View>
              <DateInput label="Holiday Date" value={newHolidayDate} onChangeText={setNewHolidayDate} containerStyle={{ flex: 1, minWidth: 180 }} />
              <TouchableOpacity
                style={[s.outlineBtn, { minHeight: 42, justifyContent: 'center' }]}
                onPress={() => {
                  const hName = newHolidayName.trim();
                  const hDate = newHolidayDate.trim();
                  if (!hName) {
                    onNotify('⚠️ Please enter a Holiday Name.');
                    return;
                  }
                  if (!/^\d{4}-\d{2}-\d{2}$/.test(hDate)) {
                    onNotify('⚠️ Please select or enter a valid Holiday Date (YYYY-MM-DD).');
                    return;
                  }
                  setAcHolidays((prev) => [...prev, { name: hName, date: hDate }]);
                  setNewHolidayName('');
                  setNewHolidayDate('');
                }}
              >
                <Text style={s.outlineBtnText}>+ Add Holiday</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]}
              onPress={async () => {
                try {
                  const res = await api.saveAcademicSetup({
                    activeAcademicYear: acSession.trim(),
                    sessionStartDate: acStartDate.trim(),
                    sessionEndDate: acEndDate.trim(),
                    workingDays: acWorkingDays,
                    termDates: { term1: acTerm1.trim(), term2: acTerm2.trim() },
                    holidays: acHolidays,
                    gradingScale: acGradingScale,
                    minPassingGrade: acGradingScale === 'A+ to F' ? acMinPassingGrade : null,
                    minPassingValue: Number(acPassingPct) || 35,
                    passingPercentage: Number(acPassingPct) || 35,
                    minPassingPercent: Number(acPassingPct) || 35
                  });
                  if (res?.branch) {
                    dispatch(setAcademicSetup(res.branch));
                  }
                  onNotify('✅ Academic Setup & Calendar saved to MySQL.');
                  if (branchId) api.getBranchAcademicConfig().then((r) => setBranchCfg(r?.config || null));
                } catch (e: any) {
                  onNotify(`⚠️ ${e.message || 'Failed to save academic setup.'}`);
                }
              }}
            >
              <Text style={s.primaryBtnText}>Save Academic Setup & Calendar</Text>
            </TouchableOpacity>
          </View>
          <CatalogueOfferingsPanel branchId={branchId} />
        </View>
      </View>
    );
  }

  if (tab === 'timetable') {
    const branchClasses = orderedGradeRows.length > 0
      ? orderedGradeRows.map((g: any) => g.name)
      : ['Grade 10', 'Grade 12', 'B.Tech CSE'];
    const classSubjects = (branchCfg?.subjects || [])
      .filter((sub: any) => sub.gradeOrCourse === ttClass)
      .map((sub: any) => sub.name);
    const teacherAdoptedSubjects = availTeachers.flatMap((t: any) => (Array.isArray(t.subjects) ? t.subjects : []));
    const allBranchSubjects = (branchCfg?.subjects || []).map((sub: any) => sub.name);
    const subjectChoices = Array.from(
      new Set([
        ...classSubjects,
        ...(classSubjects.length === 0 ? allBranchSubjects : []),
        ...teacherAdoptedSubjects
      ])
    );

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
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <TouchableOpacity
              style={s.outlineBtn}
              onPress={() => {
                const visibleDays = DAYS.filter((d) => (branchCfg?.branch?.academicConfig?.workingDays || branchInfo?.academicConfig?.workingDays) !== 'MON_FRI' || d !== 'Saturday');
                printStructuredReport({
                  title: `Class Timetable — ${ttClass} (Sec ${ttSection})`,
                  subtitle: `Working Days: ${visibleDays.length === 5 ? 'Mon - Fri' : 'Mon - Sat'}`,
                  branchName: branchInfo?.name || 'Skanda International School',
                  landscape: true,
                  columns: ['Day', ...PERIODS.map((p) => p.label)],
                  rows: visibleDays.map((day) => [
                    day,
                    ...PERIODS.map((p) => {
                      const v = ttGrid[`${day}-${p.no}`];
                      return v ? `${v.subject}\n${v.teacherName}${v.room ? ` (${v.room})` : ''}` : '—';
                    })
                  ])
                });
              }}
            >
              <Text style={s.outlineBtnText}>🖨️ Print Timetable</Text>
            </TouchableOpacity>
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
          {getSectionsForClass(branchCfg || branchInfo, ttClass).map((sec) => (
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
            {DAYS.filter((d) => (branchCfg?.branch?.academicConfig?.workingDays || branchInfo?.academicConfig?.workingDays) !== 'MON_FRI' || d !== 'Saturday').map((day) => (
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
                        setAssignSlotError('');
                        setCellSubject(val?.subject || subjectChoices[0] || '');
                        setCellRoom(val?.room || 'Room 101');
                        setCellTeacher(val ? { id: val.teacherUserId, fullName: val.teacherName } : null);
                        setAvailTeachersError('');
                        setAvailTeachersLoading(true);
                        try {
                          const r = await api.getAvailableTeachers(day, p.no);
                          const list = r?.teachers || [];
                          setAvailTeachers(list);
                          if (!val) {
                            const firstAvail = list.find((t: any) => t.isAvailable);
                            if (firstAvail) setCellTeacher(firstAvail);
                          }
                        } catch (e: any) {
                          setAvailTeachers([]);
                          setAvailTeachersError(e?.message || 'Failed to load available teachers.');
                        } finally {
                          setAvailTeachersLoading(false);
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
            <View style={[s.modalCard, { maxWidth: 540, maxHeight: '85%' }]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                <Text style={s.title}>🕒 Assign Period — {editCell?.day} {editCell?.label}</Text>
                <TouchableOpacity
                  onPress={() => setEditCell(null)}
                  style={[{ width: 30, height: 30, borderRadius: 15, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                  accessibilityLabel="Close assign period modal"
                >
                  <Text style={{ fontSize: 16, fontWeight: '800', color: '#475569' }}>✕</Text>
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 8, paddingVertical: 8 }}>
                <Text style={s.label}>Subject</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {subjectChoices.map((sub: string) => (
                    <TouchableOpacity
                      key={sub}
                      style={[s.chip, cellSubject === sub && s.chipActive, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                      onPress={() => setCellSubject(sub)}
                    >
                      <Text style={[s.chipText, cellSubject === sub && s.chipTextActive]}>{sub}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={{ marginTop: 4 }}>
                  <Text style={s.label}>Custom Subject</Text>
                  <TextInput
                    style={[s.input, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                    value={cellSubject}
                    onChangeText={setCellSubject}
                    placeholder="e.g. Mathematics"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <Text style={s.label}>Room / Lab</Text>
                <TextInput
                  style={[s.input, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                  value={cellRoom}
                  onChangeText={setCellRoom}
                  placeholder="Room 101 / Physics Lab"
                  placeholderTextColor="#94A3B8"
                />
                <Text style={s.label}>Available Teachers for {editCell?.day} {editCell?.label}</Text>
                {availTeachersError ? (
                  <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '700', flex: 1 }}>⚠️ {availTeachersError}</Text>
                    <TouchableOpacity
                      style={[s.outlineBtn, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                      onPress={async () => {
                        if (!editCell) return;
                        setAvailTeachersError('');
                        setAvailTeachersLoading(true);
                        try {
                          const r = await api.getAvailableTeachers(editCell.day, editCell.periodNo);
                          setAvailTeachers(r?.teachers || []);
                        } catch (e: any) {
                          setAvailTeachersError(e?.message || 'Failed to load available teachers.');
                        } finally {
                          setAvailTeachersLoading(false);
                        }
                      }}
                    >
                      <Text style={s.outlineBtnText}>Retry</Text>
                    </TouchableOpacity>
                  </View>
                ) : availTeachersLoading ? (
                  <ActivityIndicator size="small" color="#1D4ED8" style={{ marginVertical: 12 }} />
                ) : availTeachers.length === 0 ? (
                  <Text style={s.rowMeta}>No teachers provisioned in this branch yet.</Text>
                ) : (
                  [...availTeachers]
                    .sort((a, b) => {
                      const subjLower = cellSubject.trim().toLowerCase();
                      const aMatch = subjLower && Array.isArray(a.subjects) && a.subjects.some((x: string) => x.toLowerCase() === subjLower) ? 1 : 0;
                      const bMatch = subjLower && Array.isArray(b.subjects) && b.subjects.some((x: string) => x.toLowerCase() === subjLower) ? 1 : 0;
                      if (bMatch !== aMatch) return bMatch - aMatch;
                      return Number(b.isAvailable) - Number(a.isAvailable);
                    })
                    .map((t) => {
                      const selected = cellTeacher?.id === t.id;
                      const subjLower = cellSubject.trim().toLowerCase();
                      const isSubjectMatch = Boolean(
                        subjLower && Array.isArray(t.subjects) && t.subjects.some((x: string) => x.toLowerCase() === subjLower)
                      );
                      const subjectsLabel = Array.isArray(t.subjects) && t.subjects.length > 0
                        ? t.subjects.join(', ')
                        : (t.department || 'No subjects listed');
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
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <Text style={s.rowTitle}>{t.fullName}</Text>
                              {t.staffId ? (
                                <View style={s.badge}>
                                  <Text style={s.badgeText}>{t.staffId}</Text>
                                </View>
                              ) : null}
                              {isSubjectMatch && (
                                <View style={{ backgroundColor: '#DBEAFE', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                                  <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>Subject Match</Text>
                                </View>
                              )}
                            </View>
                            <Text style={s.rowMeta}>
                              Subjects: {subjectsLabel} • {t.isAvailable ? '● Available' : `● Busy (${t.conflictClass})`}
                            </Text>
                          </View>
                          {selected && <Text style={{ color: '#1D4ED8', fontWeight: '800', fontSize: 12 }}>✓ Selected</Text>}
                        </TouchableOpacity>
                      );
                    })
                )}
              </ScrollView>
              {assignSlotError ? (
                <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                  <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>⚠️ {assignSlotError}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 12 }}>
                <TouchableOpacity
                  style={[s.outlineBtn, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                  onPress={() => setEditCell(null)}
                >
                  <Text style={s.outlineBtnText}>← Back</Text>
                </TouchableOpacity>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={[s.outlineBtn, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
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
                  <TouchableOpacity
                    style={[s.primaryBtn, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                    onPress={() => {
                      setAssignSlotError('');
                      if (!cellSubject.trim() || !cellTeacher?.id) {
                        setAssignSlotError('Please enter/select a subject and choose an available teacher.');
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
                </View>
              </View>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  if (tab === 'gate') {
    return (
      <GateWorkspace
        branchId={branchId}
        branchName={branchInfo?.name}
        onNavigate={onNavigate}
        onNotify={onNotify}
      />
    );
  }

  useEffect(() => {
    if (!branchId || tab !== 'reports') return;
    let active = true;
    setReportLoading(true);
    api
      .getBranchReports({
        type: reportType,
        classOrCourse: reportClass,
        section: reportSection,
        fromDate: reportFromDate || undefined,
        toDate: reportToDate || undefined
      })
      .then((res) => {
        if (active) setReportData(res || null);
      })
      .catch(() => {
        if (active) setReportData(null);
      })
      .finally(() => {
        if (active) setReportLoading(false);
      });
    return () => {
      active = false;
    };
  }, [tab, branchId, reportType, reportClass, reportSection, reportFromDate, reportToDate]);

  if (tab === 'reports') {
    const REPORT_OPTIONS: Array<{ key: string; label: string }> = [
      { key: 'ATTENDANCE', label: 'Attendance Summary' },
      { key: 'FEES', label: 'Fee Collection & Dues' },
      { key: 'EXAMS', label: 'Exam Results & Pass/Fail' },
      { key: 'ADMISSIONS', label: 'Admissions Conversion' },
      { key: 'STAFF', label: 'Staff & Payroll' },
      { key: 'OPERATIONS', label: 'Library / Transport / Hostel' }
    ];
    const cols: string[] = Array.isArray(reportData?.columns) ? reportData.columns : [];
    const rows: any[][] = Array.isArray(reportData?.rows) ? reportData.rows : [];
    const kpiCards: Array<{ label: string; value: any }> = Array.isArray(reportData?.kpis) ? reportData.kpis : [];
    const branchClasses = orderedGradeRows.length > 0
      ? orderedGradeRows.map((g: any) => g.name)
      : ['Grade 1', 'Grade 6', 'Grade 10'];

    const downloadExcel = () => {
      if (Platform.OS !== 'web' || typeof window === 'undefined') return;
      const headerHtml = `<tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr>`;
      const bodyHtml = rows.map((r) => `<tr>${r.map((cell) => `<td>${String(cell ?? '')}</td>`).join('')}</tr>`).join('');
      const html = `<html><head><meta charset="utf-8"/></head><body><table border="1">${headerHtml}${bodyHtml}</table></body></html>`;
      const blob = new Blob([html], { type: 'application/vnd.ms-excel' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportType.toLowerCase()}_report.xls`;
      a.click();
    };

    return (
      <View style={s.card}>
        <View style={s.headerRow}>
          <View>
            <Text style={s.title}>📈 Branch Analytics & Reports</Text>
            <Text style={s.sub}>Live MySQL analytics for {branchInfo?.name || 'Campus'}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <TouchableOpacity
              style={s.primaryBtn}
              onPress={() =>
                exportCsv(
                  `${reportType.toLowerCase()}_report.csv`,
                  [cols.join(',')].concat(rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')))
                )
              }
            >
              <Text style={s.primaryBtnText}>📥 Download CSV</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.outlineBtn} onPress={downloadExcel}>
              <Text style={s.outlineBtnText}>📊 Download Excel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={s.outlineBtn}
              onPress={() => {
                printStructuredReport({
                  title: `${reportType} Analytics Report`,
                  subtitle: `Class: ${reportClass} • Section: ${reportSection} • Period: ${reportFromDate || 'Start'} to ${reportToDate || 'Today'}`,
                  branchName: branchInfo?.name || 'Skanda International School',
                  columns: cols.map((c: string) => String(c)),
                  rows: rows.map((r: any[]) => r.map((c) => (c ?? '—')))
                });
              }}
            >
              <Text style={s.outlineBtnText}>🖨️ Print Report</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
          {REPORT_OPTIONS.map((rt) => (
            <TouchableOpacity key={rt.key} style={[s.chip, reportType === rt.key && s.chipActive]} onPress={() => setReportType(rt.key)}>
              <Text style={[s.chipText, reportType === rt.key && s.chipTextActive]}>{rt.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Filter Bar */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12, alignItems: 'center' }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }}>
            <Text style={s.label}>Class:</Text>
            {['ALL', ...branchClasses].map((c) => (
              <TouchableOpacity key={c} style={[s.chip, reportClass === c && s.chipActive]} onPress={() => setReportClass(c)}>
                <Text style={[s.chipText, reportClass === c && s.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <Text style={s.label}>Sec:</Text>
            {['ALL', 'A', 'B', 'C'].map((sec) => (
              <TouchableOpacity key={sec} style={[s.chip, reportSection === sec && s.chipActive]} onPress={() => setReportSection(sec)}>
                <Text style={[s.chipText, reportSection === sec && s.chipTextActive]}>{sec}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <DateInput label="From Date" value={reportFromDate} onChangeText={setReportFromDate} containerStyle={{ width: 165 }} />
          <DateInput label="To Date" value={reportToDate} onChangeText={setReportToDate} containerStyle={{ width: 165 }} />
        </View>

        {/* Live KPI Strip */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
          {kpiCards.map((k, idx) => (
            <View key={idx} style={[s.subCard, { flex: 1, minWidth: 140 }]}>
              <Text style={s.label}>{k.label}</Text>
              <Text style={{ fontSize: 20, fontWeight: '800', color: '#1D4ED8' }}>{k.value}</Text>
            </View>
          ))}
        </View>

        {/* Data Rows */}
        {reportLoading ? (
          <Text style={s.rowMeta}>Loading live MySQL report...</Text>
        ) : rows.length === 0 ? (
          <View style={s.emptyBox}>
            <Text style={s.emptyTitle}>No records match the selected filters</Text>
            <Text style={s.emptySub}>Try changing Class, Section, or Date Range to view records.</Text>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={{ borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, overflow: 'hidden' }}>
              <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 10, gap: 10 }}>
                {cols.map((c, idx) => (
                  <Text key={idx} style={{ width: 130, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>{c}</Text>
                ))}
              </View>
              {rows.slice(0, 100).map((r, rIdx) => (
                <View key={rIdx} style={{ flexDirection: 'row', padding: 9, gap: 10, borderTopWidth: 1, borderTopColor: '#F1F5F9' }}>
                  {r.map((cell, cIdx) => (
                    <Text key={cIdx} style={{ width: 130, fontSize: 12, color: '#334155' }}>{String(cell ?? '-')}</Text>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        )}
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
          <TouchableOpacity
            style={s.primaryBtn}
            onPress={async () => {
              const att = Number(settingsForm.attendanceThreshold);
              const win = Number(settingsForm.editWindowHours);
              const fine = Number(settingsForm.lateFinePerDay);
              if (!Number.isFinite(att) || att < 1 || att > 100) {
                onNotify('⚠️ Attendance shortage threshold must be between 1 and 100%.');
                return;
              }
              if (!Number.isFinite(win) || win < 0 || win > 720) {
                onNotify('⚠️ Teacher edit window must be between 0 and 720 hours.');
                return;
              }
              if (!Number.isFinite(fine) || fine < 0) {
                onNotify('⚠️ Late fine per day cannot be negative.');
                return;
              }
              try {
                const res = await api.updateBranchSettings(settingsForm);
                if (res?.settings) setSettingsForm(res.settings);
                onNotify(`✅ Saved branch governance settings for ${branchInfo?.code || 'branch'}.`);
              } catch (e: any) {
                onNotify(`⚠️ ${e?.message || 'Failed to save branch settings.'}`);
              }
            }}
          >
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
  label: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  errText: { color: '#DC2626', fontSize: 11, fontWeight: '700', marginTop: 3 },
  closeIconBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  closeIconText: { fontSize: 13, fontWeight: '800', color: '#334155' },
  primaryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  outlineBtn: { borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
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
