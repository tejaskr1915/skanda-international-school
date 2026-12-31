import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { api } from '../services/api';
import { validateIndianPhone, validateStrongPassword } from '../utils/validators';
import { PasswordInput } from './PasswordInput';
import { PincodeInput } from './PincodeInput';
import { KarnatakaCityPicker } from './KarnatakaCityPicker';
import { createPeriodRowId, getNextBellPeriod } from '../utils/bellSchedule';
import { DateInput } from './DateInput';
import { BellScheduleEditor } from './BellScheduleEditor';
import { FloatingSelect } from './FloatingSelect';
import { INDIA_STATES_AND_UTS, getCitiesForState } from '../constants/indiaStatesCities';
import {
  BOARD_DEFINITIONS,
  getBoardsForInstitutionType,
  getEligibleGradesForBoardConfigs,
  getGradesForBoardCode,
  normalizeBoardCode,
  sortGradeNames,
  sortGradeRows,
  validateAcademicTerms,
  validateConsecutiveAcademicYear,
  AcademicTermInput
} from '../constants/branchRules';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';
type AdmissionStatusType = 'OPEN' | 'CLOSED';
type TabKey = 'IDENTITY' | 'ACADEMICS' | 'OPERATIONS';

interface GradeConfigRow {
  gradeName: string;
  category: 'SCHOOL' | 'COLLEGE';
  sectionsText: string;
  maxIntake: string;
  medium: string;
  tuitionFee: string;
  admissionFee: string;
  transportFee: string;
  libraryFee: string;
}

interface BellPeriod {
  id: string;
  label: string;
  time: string;
}

interface Props {
  visible: boolean;
  branch: any | null;
  initialTab?: TabKey;
  onTabChange?: (tab: TabKey) => void;
  onClose: () => void;
  onSaved: (updatedBranch: any) => void;
}

const INSTITUTION_TYPES: Array<{ value: InstitutionType; label: string }> = [
  { value: 'SCHOOL', label: 'School (K-12)' },
  { value: 'PU_COLLEGE', label: 'PU College' },
  { value: 'DEGREE_COLLEGE', label: 'Degree College' },
  { value: 'MULTI_LEVEL', label: 'Multi-Level' },
];

const ADMISSION_STATUSES: Array<{ value: AdmissionStatusType; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' },
];

const PREDEFINED_BOARDS: Array<{ code: string; name: string }> = [
  { code: 'CBSE', name: 'CBSE' },
  { code: 'KSE', name: 'KSE (Karnataka State Board / KSEAB)' },
  { code: 'ICSE', name: 'ICSE' },
  { code: 'IB', name: 'IB' },
  { code: 'IGCSE', name: 'IGCSE' },
  { code: 'PU_BOARD', name: 'PU Board (DPUE)' },
  { code: 'VTU', name: 'VTU' },
  { code: 'AUTONOMOUS', name: 'Autonomous' },
  { code: 'UGC', name: 'UGC / University' },
];

const START_TIME_IST_PRESETS = ['07:30 AM', '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM'];
const END_TIME_IST_PRESETS = ['02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM'];

function to12HourIst(raw: string, fallback: string): string {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  if (/\b(AM|PM)\b/i.test(s)) return s.toUpperCase();
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (!m24) return s;
  const h24 = Number(m24[1]);
  const ampm = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${m24[2]} ${ampm}`;
}

function parseIstToMinutes(raw: string): number | null {
  const s = String(raw || '').trim();
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m12) return null;
  let h = Number(m12[1]);
  const m = Number(m12[2]);
  const ampm = m12[3].toUpperCase();
  if (h < 1 || h > 12 || m < 0 || m > 59) return null;
  if (ampm === 'AM' && h === 12) h = 0;
  if (ampm === 'PM' && h !== 12) h += 12;
  return h * 60 + m;
}

const SCHOOL_GRADES = [
  'Nursery',
  'LKG',
  'UKG',
  'Grade 1',
  'Grade 2',
  'Grade 3',
  'Grade 4',
  'Grade 5',
  'Grade 6',
  'Grade 7',
  'Grade 8',
  'Grade 9',
  'Grade 10',
  'Grade 11',
  'Grade 12',
];

const PU_PROGRAMS = [
  '1st PUC Science',
  '1st PUC Commerce',
  '1st PUC Arts',
  '2nd PUC Science',
  '2nd PUC Commerce',
  '2nd PUC Arts',
];

const DEGREE_PROGRAMS = [
  'B.Tech CSE',
  'B.E.',
  'BCA',
  'B.Com',
  'BBA',
  'B.Sc',
  'BA',
  'MCA',
  'MBA',
  'M.Sc',
];

function isGradeAllowedForType(grade: string, instType: InstitutionType): boolean {
  if (instType === 'MULTI_LEVEL') return true;
  if (instType === 'SCHOOL') return SCHOOL_GRADES.includes(grade);
  if (instType === 'PU_COLLEGE') return PU_PROGRAMS.includes(grade) || /\bpuc\b/i.test(grade);
  if (instType === 'DEGREE_COLLEGE') {
    return !SCHOOL_GRADES.includes(grade) && !PU_PROGRAMS.includes(grade) && !/\bpuc\b/i.test(grade);
  }
  return true;
}

const FACILITY_OPTIONS = [
  'Smart Classrooms',
  'Science & AI Labs',
  'Digital Library',
  'GPS Transport',
  'Sports Complex',
  'Cafeteria',
  'Hostel',
  'Medical Bay',
  'CCTV Campus',
];

const INSTALLMENT_OPTIONS = ['ANNUAL', 'TERM_WISE', 'QUARTERLY', 'MONTHLY'] as const;
const ATTENDANCE_MODES = ['DAILY', 'PERIOD_WISE'] as const;
const GRADING_SCALES = ['PERCENTAGE', 'CBSE_CGPA', 'GPA_10', 'LETTER'] as const;

const webInputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export function EditBranchWorkspaceModal({ visible, branch, initialTab, onTabChange, onClose, onSaved }: Props) {
  const wizardScrollRef = useRef<ScrollView>(null);
  const [activeTab, setActiveTab] = useState<TabKey>(initialTab || 'IDENTITY');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && initialTab) {
      setActiveTab(initialTab);
    }
  }, [visible, initialTab]);

  useEffect(() => {
    if (visible) {
      onTabChange?.(activeTab);
    }
  }, [visible, activeTab]);

  useEffect(() => {
    if (!visible) return;
    requestAnimationFrame(() => {
      wizardScrollRef.current?.scrollTo({ y: 0, animated: false });
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const node = wizardScrollRef.current as any;
        if (node && typeof node.scrollTop === 'number') node.scrollTop = 0;
      }
    });
  }, [activeTab, visible]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tab 1: Identity, Leadership & Contact
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');
  const [affiliationNo, setAffiliationNo] = useState('');
  const [isActive, setIsActive] = useState(true);

  const [principalName, setPrincipalName] = useState('');
  const [principalDesignation, setPrincipalDesignation] = useState('');
  const [principalEmail, setPrincipalEmail] = useState('');
  const [principalPhone, setPrincipalPhone] = useState('');

  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [stateSearch, setStateSearch] = useState('');
  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [pincode, setPincode] = useState('');
  const [pincodeValid, setPincodeValid] = useState(true);
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  const [startTime, setStartTime] = useState('08:30');
  const [endTime, setEndTime] = useState('15:30');
  const [activeAcademicYear, setActiveAcademicYear] = useState('2026-2027');
  const [admissionStatus, setAdmissionStatus] = useState<AdmissionStatusType>('OPEN');

  // Tab 2: Boards, Courses & Grade-by-Grade Academic Structure
  const [boards, setBoards] = useState<string[]>(['CBSE']);
  const [boardLicences, setBoardLicences] = useState<Record<string, string>>({});
  const [boardRanges, setBoardRanges] = useState<Record<string, { fromGrade: string; toGrade: string }>>({
    CBSE: { fromGrade: 'Nursery', toGrade: 'Grade 12' }
  });
  const [customGrade, setCustomGrade] = useState('');
  const [customGradeHint, setCustomGradeHint] = useState('');
  const [gradeRows, setGradeRows] = useState<GradeConfigRow[]>([]);

  // Defaults bar for Grade Table (blank by default)
  const [defSections, setDefSections] = useState('');
  const [defIntake, setDefIntake] = useState('');
  const [defMedium, setDefMedium] = useState('');
  const [defTuition, setDefTuition] = useState('');
  const [defAdmission, setDefAdmission] = useState('');
  const [defTransport, setDefTransport] = useState('');
  const [defLibrary, setDefLibrary] = useState('');
  const [hydratingBranch, setHydratingBranch] = useState(false);

  // Calendar & Bell Schedule
  const [workingDays, setWorkingDays] = useState<'MON_FRI' | 'MON_SAT'>('MON_SAT');
  const [termStructure, setTermStructure] = useState<'2_TERMS' | '3_TERMS'>('2_TERMS');
  const [terms, setTerms] = useState<AcademicTermInput[]>([
    { label: 'Term 1', startDate: '2026-06-01', endDate: '2026-10-15' },
    { label: 'Term 2', startDate: '2026-11-01', endDate: '2027-03-31' },
    { label: 'Term 3', startDate: '', endDate: '' }
  ]);
  const [preSchoolPeriods, setPreSchoolPeriods] = useState<BellPeriod[]>([]);
  const [gradePeriods, setGradePeriods] = useState<BellPeriod[]>([
    { id: 'eb_p1', label: 'Period 1', time: '09:00 AM - 09:45 AM' },
    { id: 'eb_p2', label: 'Period 2', time: '09:45 AM - 10:30 AM' },
    { id: 'eb_b1', label: 'Short Break', time: '10:30 AM - 10:45 AM' },
    { id: 'eb_p3', label: 'Period 3', time: '10:45 AM - 11:30 AM' },
  ]);
  const [bellIntervalMinutes, setBellIntervalMinutes] = useState<number>(45);

  // Tab 3: Operational, Fee & Portal Setup
  const [receiptPrefix, setReceiptPrefix] = useState('SKD-2026-');
  const [installmentSchedule, setInstallmentSchedule] = useState<string>('TERM_WISE');
  const [lateFeeRule, setLateFeeRule] = useState('₹100/day after 10th of due month');
  const [attendanceMode, setAttendanceMode] = useState<string>('DAILY');
  const [gradingScale, setGradingScale] = useState<string>('CBSE_CGPA');
  const [examHallTicketRules, setExamHallTicketRules] = useState('Minimum 75% attendance & zero pending fee dues');
  const [whatsappBranchTag, setWhatsappBranchTag] = useState('');
  const [emailTemplateDefaults, setEmailTemplateDefaults] = useState('Warm regards, Admissions & Registrar Office');
  const [facilities, setFacilities] = useState<string[]>(['Smart Classrooms', 'Science & AI Labs', 'Digital Library']);

  // Branch Admin(s) Hydrated + Quick-Provision inside Tab 3
  const [branchAdmins, setBranchAdmins] = useState<Array<{ id: string; fullName: string; email: string; phone: string; isActive?: boolean }>>([]);
  const [editingAdminId, setEditingAdminId] = useState<string | null>(null);
  const [editAdminForm, setEditAdminForm] = useState<{ fullName: string; email: string; phone: string; newPassword: string; confirmPassword: string }>({
    fullName: '',
    email: '',
    phone: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [savingAdminEdit, setSavingAdminEdit] = useState(false);
  const [showAddAnotherAdmin, setShowAddAnotherAdmin] = useState(false);
  const [checkedGradeNames, setCheckedGradeNames] = useState<string[]>([]);
  const [openGradeDropdown, setOpenGradeDropdown] = useState<string | null>(null);
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [provisioningAdmin, setProvisioningAdmin] = useState(false);
  const [adminNotice, setAdminNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const hydrateFromBranchRecord = (bRec: any) => {
    setName(bRec.name || '');
    setCode(bRec.code || '');
    const instType: InstitutionType =
      bRec.institutionType ||
      (bRec.institutionMode === 'COLLEGE'
        ? 'DEGREE_COLLEGE'
        : bRec.institutionMode === 'BOTH'
          ? 'MULTI_LEVEL'
          : 'SCHOOL');
    setInstitutionType(instType);
    setAffiliationNo(bRec.affiliationNo || '');
    setIsActive(bRec.isActive !== false);

    setPrincipalName(bRec.principalName || '');
    setPrincipalDesignation(bRec.principalDesignation || '');
    setPrincipalEmail(bRec.principalEmail || '');
    setPrincipalPhone(bRec.principalPhone || '');

    setCity(bRec.city || '');
    setStateName(bRec.state || 'Karnataka');
    setPincode(bRec.pincode || '');
    setAddress(bRec.address || '');
    setPhone(bRec.phone || '');
    setEmail(bRec.email || '');

    setStartTime(to12HourIst(bRec.startTime || '08:30 AM', '08:30 AM'));
    setEndTime(to12HourIst(bRec.endTime || '03:30 PM', '03:30 PM'));
    setActiveAcademicYear(bRec.activeAcademicYear || '2026-2027');
    const rawAdm = String(bRec.admissionStatus || 'OPEN').toUpperCase();
    setAdmissionStatus(rawAdm === 'CLOSED' ? 'CLOSED' : 'OPEN');

    const ac = (bRec.academicConfig && typeof bRec.academicConfig === 'object' ? bRec.academicConfig : {}) as any;
    const rawBoards =
      Array.isArray(bRec.boardsJson) && bRec.boardsJson.length > 0
        ? bRec.boardsJson
        : Array.isArray(ac.boards) && ac.boards.length > 0
          ? ac.boards
          : ['CBSE'];
    const nextBoardCodes: string[] = [];
    const nextLicences: Record<string, string> = {};
    const nextRanges: Record<string, { fromGrade: string; toGrade: string }> = {};
    rawBoards.forEach((b: any) => {
      if (typeof b === 'string') {
        const key = normalizeBoardCode(b);
        if (!nextBoardCodes.includes(key)) nextBoardCodes.push(key);
        const maxG = getGradesForBoardCode(key);
        if (maxG.length > 0) nextRanges[key] = { fromGrade: maxG[0], toGrade: maxG[maxG.length - 1] };
      } else if (b && typeof b === 'object') {
        const rawCode = String(b.code || b.name || '').trim();
        const key = normalizeBoardCode(rawCode);
        if (key && !nextBoardCodes.includes(key)) nextBoardCodes.push(key);
        if (key && b.licenceNumber) nextLicences[key] = String(b.licenceNumber);
        const maxG = getGradesForBoardCode(key);
        if (key && maxG.length > 0) {
          nextRanges[key] = {
            fromGrade: b.fromGrade && maxG.includes(b.fromGrade) ? b.fromGrade : maxG[0],
            toGrade: b.toGrade && maxG.includes(b.toGrade) ? b.toGrade : maxG[maxG.length - 1]
          };
        }
      }
    });
    if (Array.isArray(bRec.syllabi)) {
      bRec.syllabi.forEach((s: any) => {
        const key = normalizeBoardCode(String(s.code || s.name || ''));
        if (key && s.licenceNumber && !nextLicences[key]) nextLicences[key] = String(s.licenceNumber);
      });
    }
    setBoards(nextBoardCodes.length > 0 ? nextBoardCodes : ['CBSE']);
    setBoardLicences(nextLicences);
    setBoardRanges(nextRanges);
    setWorkingDays(ac.workingDays === 'MON_FRI' ? 'MON_FRI' : 'MON_SAT');
    const resolvedTermStruct = bRec.termStructure === '3_TERMS' || ac.termStructure === '3_TERMS' ? '3_TERMS' : '2_TERMS';
    setTermStructure(resolvedTermStruct);
    const rawTerms = Array.isArray(bRec.termsJson) && bRec.termsJson.length > 0 ? bRec.termsJson : ac.terms;
    if (Array.isArray(rawTerms) && rawTerms.length > 0) {
      setTerms([
        { label: 'Term 1', startDate: rawTerms[0]?.startDate || '', endDate: rawTerms[0]?.endDate || '' },
        { label: 'Term 2', startDate: rawTerms[1]?.startDate || '', endDate: rawTerms[1]?.endDate || '' },
        { label: 'Term 3', startDate: rawTerms[2]?.startDate || '', endDate: rawTerms[2]?.endDate || '' },
      ]);
    } else {
      setTerms([
        { label: 'Term 1', startDate: ac.termDates?.term1Start || '2026-06-01', endDate: ac.termDates?.term1End || '2026-10-15' },
        { label: 'Term 2', startDate: ac.termDates?.term2Start || '2026-11-01', endDate: ac.termDates?.term2End || '2027-03-31' },
        { label: 'Term 3', startDate: '', endDate: '' },
      ]);
    }
    if (typeof ac.bellIntervalMinutes === 'number' && ac.bellIntervalMinutes > 0) {
      setBellIntervalMinutes(ac.bellIntervalMinutes);
    } else {
      setBellIntervalMinutes(45);
    }
    const rawBell = Array.isArray(bRec.bellScheduleJson) && bRec.bellScheduleJson.length > 0 ? bRec.bellScheduleJson : ac.bellSchedule;
    const mapPeriodList = (list: any[], prefix: string): BellPeriod[] =>
      list.map((p: any, idx: number) => ({
        id: p.id || `${prefix}_${idx}_${createPeriodRowId()}`,
        label: p.label ?? p.period ?? `Period ${idx + 1}`,
        time: p.time || '09:00 AM - 09:45 AM',
      }));

    if (Array.isArray(ac.preSchoolPeriods)) {
      setPreSchoolPeriods(mapPeriodList(ac.preSchoolPeriods, 'eb_pre'));
    } else {
      setPreSchoolPeriods([]);
    }

    if (Array.isArray(ac.gradePeriods)) {
      setGradePeriods(mapPeriodList(ac.gradePeriods, 'eb_grd'));
    } else if (Array.isArray(rawBell) && rawBell.length > 0) {
      setGradePeriods(mapPeriodList(rawBell, 'eb_hyd'));
    } else {
      setGradePeriods([]);
    }

    if (Array.isArray(ac.gradeConfigs) && ac.gradeConfigs.length > 0) {
      setGradeRows(
        sortGradeRows(ac.gradeConfigs.map((g: any) => ({
          gradeName: String(g.gradeName || g.name || ''),
          category: g.category === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
          sectionsText: Array.isArray(g.sections) ? g.sections.join(', ') : String(g.sectionsText || 'A, B'),
          maxIntake: String(g.maxIntake ?? 40),
          medium: String(g.medium || bRec.mediumOfInstruction || 'English'),
          tuitionFee: g.tuitionFee === '' || g.tuitionFee === undefined || g.tuitionFee === null ? '' : String(g.tuitionFee),
          admissionFee: g.admissionFee === '' || g.admissionFee === undefined || g.admissionFee === null ? '' : String(g.admissionFee),
          transportFee: g.transportFee === '' || g.transportFee === undefined || g.transportFee === null ? '' : String(g.transportFee),
          libraryFee: g.libraryFee === '' || g.libraryFee === undefined || g.libraryFee === null ? '' : String(g.libraryFee),
        })))
      );
    } else if (Array.isArray(bRec.gradesOrCourses) && bRec.gradesOrCourses.length > 0) {
      const feeByGrade = new Map((bRec.feeStructures || []).map((f: any) => [f.gradeOrCourse, f]));
      setGradeRows(
        sortGradeRows(bRec.gradesOrCourses.map((g: any) => {
          const fee: any = feeByGrade.get(g.name) || {};
          return {
            gradeName: String(g.name || ''),
            category: g.institutionType === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
            sectionsText: Array.isArray(g.sections) ? g.sections.join(', ') : 'A, B',
            maxIntake: String(g.seatCapacity ?? 40),
            medium: String(bRec.mediumOfInstruction || 'English'),
            tuitionFee: fee.tuitionFee !== undefined ? String(fee.tuitionFee) : '',
            admissionFee: fee.admissionFee !== undefined ? String(fee.admissionFee) : '',
            transportFee: fee.transportFee !== undefined ? String(fee.transportFee) : '',
            libraryFee: fee.libraryFee !== undefined ? String(fee.libraryFee) : '',
          };
        }))
      );
    } else {
      setGradeRows([]);
    }

    const oc = (bRec.operationalConfig && typeof bRec.operationalConfig === 'object'
      ? bRec.operationalConfig
      : {}) as any;
    setReceiptPrefix(oc.receiptPrefix || `${bRec.code || 'SKD'}-2026-`);
    setInstallmentSchedule(oc.installmentSchedule || 'TERM_WISE');
    setLateFeeRule(oc.lateFeeRule || '₹100/day after 10th of due month');
    setAttendanceMode(oc.attendanceMode || 'DAILY');
    setGradingScale(oc.gradingScale || 'CBSE_CGPA');
    setExamHallTicketRules(bRec.examHallTicketRules || oc.examHallTicketRules || 'Minimum 75% attendance & zero pending fee dues');
    setWhatsappBranchTag(bRec.whatsappBranchTag || oc.whatsappBranchTag || bRec.code || '');
    setEmailTemplateDefaults(bRec.defaultEmailSignature || oc.emailTemplateDefaults || 'Warm regards, Admissions & Registrar Office');
    setFacilities(
      Array.isArray(bRec.facilities) && bRec.facilities.length > 0
        ? bRec.facilities
        : ['Smart Classrooms', 'Science & AI Labs', 'Digital Library']
    );
    if (Array.isArray(bRec.branchAdmins)) {
      setBranchAdmins(
        bRec.branchAdmins.map((u: any) => ({
          id: u.id,
          fullName: u.fullName || '',
          email: u.email || '',
          phone: u.phone || u.mobile || '',
          isActive: u.isActive !== false
        }))
      );
      setShowAddAnotherAdmin(bRec.branchAdmins.length === 0);
    }
    const gNames = Array.isArray(ac.gradeConfigs)
      ? ac.gradeConfigs.map((g: any) => String(g.gradeName || g.name || '')).filter(Boolean)
      : Array.isArray(bRec.gradesOrCourses)
        ? bRec.gradesOrCourses.map((g: any) => String(g.name || '')).filter(Boolean)
        : [];
    setCheckedGradeNames(sortGradeNames(gNames));
  };

  useEffect(() => {
    if (!visible || !branch?.id) return;
    let active = true;
    setActiveTab('IDENTITY');
    setErrorMsg(null);
    setSuccessMsg(null);
    setAdminNotice(null);
    setHydratingBranch(true);
    hydrateFromBranchRecord(branch);

    api
      .getBranchById(branch.id)
      .then((res) => {
        if (!active) return;
        if (res?.branch) {
          hydrateFromBranchRecord(res.branch);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydratingBranch(false);
      });
    return () => {
      active = false;
    };
  }, [visible, branch?.id]);

  const codeValid = useMemo(() => /^[A-Z0-9-]+$/.test(code.trim()) && code.trim().length >= 2, [code]);

  const toggleBoard = (b: string) => {
    setBoards((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const toggleGrade = (gradeName: string, category: 'SCHOOL' | 'COLLEGE') => {
    setGradeRows((prev) => {
      const exists = prev.some((r) => r.gradeName === gradeName);
      if (exists) return sortGradeRows(prev.filter((r) => r.gradeName !== gradeName));
      return sortGradeRows([
        ...prev,
        {
          gradeName,
          category,
          sectionsText: defSections,
          maxIntake: defIntake,
          medium: defMedium,
          tuitionFee: defTuition,
          admissionFee: defAdmission,
          transportFee: defTransport,
          libraryFee: defLibrary,
        },
      ]);
    });
  };

  const selectGradeRange = (gradesList: string[]) => {
    setGradeRows((prev) => {
      const existingMap = new Map(prev.map((r) => [r.gradeName, r]));
      const next: GradeConfigRow[] = gradesList.map((g) => {
        const found = existingMap.get(g);
        if (found) return found;
        return {
          gradeName: g,
          category: 'SCHOOL',
          sectionsText: defSections,
          maxIntake: defIntake,
          medium: defMedium,
          tuitionFee: defTuition,
          admissionFee: defAdmission,
          transportFee: defTransport,
          libraryFee: defLibrary,
        };
      });
      // Keep any college programs already selected
      const collegeRows = prev.filter((r) => r.category === 'COLLEGE');
      return sortGradeRows([...next, ...collegeRows]);
    });
  };

  const addCustomGrade = () => {
    const val = customGrade.trim();
    if (!val) return;
    if (gradeRows.some((r) => r.gradeName.toLowerCase() === val.toLowerCase())) {
      setCustomGradeHint(`"${val}" is already added.`);
      return;
    }
    setCustomGradeHint('');
    const cat = institutionType === 'PU_COLLEGE' || institutionType === 'DEGREE_COLLEGE' ? 'COLLEGE' : 'SCHOOL';
    setGradeRows((prev) => sortGradeRows([
      ...prev,
      {
        gradeName: val,
        category: cat,
        sectionsText: defSections,
        maxIntake: defIntake,
        medium: defMedium,
        tuitionFee: defTuition,
        admissionFee: defAdmission,
        transportFee: defTransport,
        libraryFee: defLibrary,
      },
    ]));
    setCustomGrade('');
  };

  const applyDefaultsToAllGrades = () => {
    if (checkedGradeNames.length === 0) {
      setErrorMsg('Tick one or more grades below to apply these defaults.');
      return;
    }
    const secs = defSections.split(',').map((s) => s.trim()).filter(Boolean);
    const intakeNum = Number(defIntake);
    const tFee = defTuition.trim() === '' ? 0 : Number(defTuition);
    const aFee = defAdmission.trim() === '' ? 0 : Number(defAdmission);
    const trFee = defTransport.trim() === '' ? 0 : Number(defTransport);
    const lFee = defLibrary.trim() === '' ? 0 : Number(defLibrary);
    if (secs.length === 0) {
      setErrorMsg('Bulk Defaults: Sections cannot be empty.');
      return;
    }
    if (!Number.isInteger(intakeNum) || intakeNum < 1 || intakeNum > 500) {
      setErrorMsg('Bulk Defaults: Max Intake must be a whole number between 1 and 500.');
      return;
    }
    if (!defMedium.trim()) {
      setErrorMsg('Bulk Defaults: Medium of instruction is required.');
      return;
    }
    if (Number.isNaN(tFee) || tFee < 0) {
      setErrorMsg('Bulk Defaults: Tuition Fee (₹) must be 0 or greater (optional).');
      return;
    }
    if (Number.isNaN(aFee) || aFee < 0 || Number.isNaN(trFee) || trFee < 0 || Number.isNaN(lFee) || lFee < 0) {
      setErrorMsg('Bulk Defaults: Admission, Transport, and Library fees must be non-negative numbers.');
      return;
    }
    setErrorMsg(null);
    const checkedSet = new Set(checkedGradeNames);
    setGradeRows((prev) =>
      prev.map((r) =>
        checkedSet.has(r.gradeName)
          ? {
              ...r,
              sectionsText: defSections,
              maxIntake: defIntake,
              medium: defMedium,
              tuitionFee: defTuition,
              admissionFee: defAdmission,
              transportFee: defTransport,
              libraryFee: defLibrary,
            }
          : r
      )
    );
    setSuccessMsg(`Applied defaults to ${checkedGradeNames.length} checked grade(s).`);
  };

  const updateGradeRow = (index: number, field: keyof GradeConfigRow, value: string) => {
    setGradeRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  };

  const toggleFacility = (fac: string) => {
    setFacilities((prev) => (prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]));
  };

  const handleProvisionAdmin = async () => {
    if (!branch?.id) return;
    if (adminFullName.trim().length < 2) {
      setAdminNotice({ ok: false, text: 'Admin Full Name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
      setAdminNotice({ ok: false, text: 'Please enter a valid Official Email address.' });
      return;
    }
    const phCheck = validateIndianPhone(adminPhone);
    if (!phCheck.valid) {
      setAdminNotice({ ok: false, text: phCheck.error });
      return;
    }
    const digits = phCheck.digits;
    const pwdCheck = validateStrongPassword(adminPassword);
    if (!pwdCheck.valid) {
      setAdminNotice({ ok: false, text: pwdCheck.error });
      return;
    }
    if (adminPassword !== adminConfirmPassword) {
      setAdminNotice({ ok: false, text: 'Temporary Password and Confirm Password do not match.' });
      return;
    }
    setProvisioningAdmin(true);
    setAdminNotice(null);
    try {
      const res = await api.provisionStaffUser({
        branchId: branch.id,
        role: 'ADMIN',
        fullName: adminFullName.trim(),
        email: adminEmail.trim().toLowerCase(),
        phone: digits,
        password: adminPassword,
      });
      if (res?.success) {
        const createdU = res.user || {
          id: `adm-${Date.now()}`,
          fullName: adminFullName.trim(),
          email: adminEmail.trim().toLowerCase(),
          phone: digits,
          isActive: true
        };
        setBranchAdmins((prev) => [...prev, { id: createdU.id, fullName: createdU.fullName, email: createdU.email, phone: createdU.phone || createdU.mobile || digits, isActive: true }]);
        setAdminNotice({ ok: true, text: `Branch Admin ${adminFullName.trim()} provisioned successfully.` });
        setAdminFullName('');
        setAdminEmail('');
        setAdminPhone('');
        setAdminPassword('');
        setAdminConfirmPassword('');
        setShowAddAnotherAdmin(false);
      } else {
        setAdminNotice({ ok: false, text: res?.message || 'Failed to provision Branch Admin.' });
      }
    } catch (err: any) {
      setAdminNotice({ ok: false, text: err?.message || 'Error provisioning Branch Admin.' });
    } finally {
      setProvisioningAdmin(false);
    }
  };

  const handleUpdateExistingAdmin = async () => {
    if (!branch?.id || !editingAdminId) return;
    if (editAdminForm.fullName.trim().length < 2) {
      setAdminNotice({ ok: false, text: 'Admin Full Name must be at least 2 characters.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editAdminForm.email.trim())) {
      setAdminNotice({ ok: false, text: 'Please enter a valid Official Email address.' });
      return;
    }
    const editPhCheck = validateIndianPhone(editAdminForm.phone);
    if (!editPhCheck.valid) {
      setAdminNotice({ ok: false, text: editPhCheck.error });
      return;
    }
    const digits = editPhCheck.digits;
    if (editAdminForm.newPassword.trim().length > 0) {
      const editPwdCheck = validateStrongPassword(editAdminForm.newPassword);
      if (!editPwdCheck.valid) {
        setAdminNotice({ ok: false, text: editPwdCheck.error });
        return;
      }
      if (editAdminForm.newPassword !== editAdminForm.confirmPassword) {
        setAdminNotice({ ok: false, text: 'New Password and Confirm New Password do not match.' });
        return;
      }
    }
    setSavingAdminEdit(true);
    setAdminNotice(null);
    try {
      const res = await api.updateBranchAdmin(branch.id, editingAdminId, {
        fullName: editAdminForm.fullName.trim(),
        email: editAdminForm.email.trim().toLowerCase(),
        phone: digits,
        ...(editAdminForm.newPassword.trim().length > 0
          ? { newPassword: editAdminForm.newPassword, confirmPassword: editAdminForm.confirmPassword }
          : {})
      });
      if (!res?.success || !res?.user) {
        setAdminNotice({ ok: false, text: res?.message || 'Failed to update Branch Admin.' });
        return;
      }
      setBranchAdmins((prev) =>
        prev.map((a) =>
          a.id === editingAdminId
            ? {
                id: res.user.id,
                fullName: res.user.fullName,
                email: res.user.email,
                phone: res.user.phone || res.user.mobile || digits,
                isActive: res.user.isActive !== false
              }
            : a
        )
      );
      setEditingAdminId(null);
      setAdminNotice({ ok: true, text: `Updated Branch Admin ${res.user.fullName} successfully.` });
    } catch (err: any) {
      setAdminNotice({ ok: false, text: err?.message || 'Failed to update Branch Admin.' });
    } finally {
      setSavingAdminEdit(false);
    }
  };

  const handleSaveAll = async () => {
    if (!branch?.id || saving) return;
    if (name.trim().length < 2 || !codeValid || !stateName.trim() || !city.trim()) {
      setErrorMsg('Branch Name, valid uppercase Branch Code, State, and City are required.');
      setActiveTab('IDENTITY');
      return;
    }
    const yearErr = validateConsecutiveAcademicYear(activeAcademicYear);
    if (yearErr) {
      setErrorMsg(yearErr);
      setActiveTab('IDENTITY');
      return;
    }
    if (address.trim().length > 500) {
      setErrorMsg('Full Campus Address must be 500 characters or fewer.');
      setActiveTab('IDENTITY');
      return;
    }
    if (address.trim() && !pincode.trim()) {
      setErrorMsg('6-digit Pincode is required when campus address is entered.');
      setActiveTab('IDENTITY');
      return;
    }
    if (pincode.trim() && !/^[1-9]\d{5}$/.test(pincode.trim())) {
      setErrorMsg('Pincode must be a valid 6-digit Indian postal code.');
      setActiveTab('IDENTITY');
      return;
    }
    if (pincode.trim() && !pincodeValid) {
      setErrorMsg(`Pincode ${pincode.trim()} does not match ${city || stateName}.`);
      setActiveTab('IDENTITY');
      return;
    }
    if (phone.trim()) {
      const phCheck = validateIndianPhone(phone);
      if (!phCheck.valid) {
        setErrorMsg(phCheck.error);
        setActiveTab('IDENTITY');
        return;
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Please enter a valid Branch Email address.');
      setActiveTab('IDENTITY');
      return;
    }
    const sMins = parseIstToMinutes(startTime);
    const eMins = parseIstToMinutes(endTime);
    if (sMins === null || eMins === null || eMins <= sMins) {
      setErrorMsg('End Time (IST) must be strictly later than Start Time (IST).');
      setActiveTab('IDENTITY');
      return;
    }
    if (boards.length === 0) {
      setErrorMsg('Select at least one Board / Affiliation.');
      setActiveTab('ACADEMICS');
      return;
    }
    for (const bCode of boards) {
      if (!String(boardLicences[bCode] || '').trim()) {
        const meta = BOARD_DEFINITIONS.find((pb) => pb.code === bCode);
        setErrorMsg(`Licence / Affiliation Number is required for ${meta?.name || bCode}.`);
        setActiveTab('ACADEMICS');
        return;
      }
    }
    if (gradeRows.length === 0) {
      setErrorMsg('Select at least one Class, Grade, or College Programme.');
      setActiveTab('ACADEMICS');
      return;
    }
    const termErr = validateAcademicTerms(termStructure, terms);
    if (termErr) {
      setErrorMsg(termErr);
      setActiveTab('ACADEMICS');
      return;
    }

    const structuredBoards = boards.map((bCode) => {
      const meta = BOARD_DEFINITIONS.find((pb) => pb.code === bCode);
      const maxG = getGradesForBoardCode(bCode);
      const rng = boardRanges[bCode];
      return {
        code: bCode,
        name: meta?.name || bCode,
        licenceNumber: String(boardLicences[bCode] || '').trim(),
        fromGrade: rng?.fromGrade || maxG[0] || '',
        toGrade: rng?.toGrade || maxG[maxG.length - 1] || ''
      };
    });

    setErrorMsg(null);
    setSuccessMsg(null);
    setSaving(true);
    try {
      const checkRes = await api.checkBranchCode(code.trim().toUpperCase(), branch.id);
      if (checkRes && checkRes.available === false) {
        setErrorMsg(checkRes.message || 'Branch Code is already in use.');
        setActiveTab('IDENTITY');
        setSaving(false);
        return;
      }

      const normalizedGradeConfigs = gradeRows.map((r) => ({
        gradeName: r.gradeName,
        category: r.category,
        sections: r.sectionsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        maxIntake: Number(r.maxIntake) || 40,
        medium: r.medium.trim() || 'English',
        tuitionFee: Number(r.tuitionFee) || 0,
        admissionFee: Number(r.admissionFee) || 0,
        transportFee: Number(r.transportFee) || 0,
        libraryFee: Number(r.libraryFee) || 0,
      }));

      const payload = {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        institutionType,
        affiliationNo: affiliationNo.trim() || structuredBoards[0]?.licenceNumber || null,
        isActive,
        campusActive: isActive,
        setupCompleted: true,
        city: city.trim(),
        state: stateName.trim() || null,
        pincode: pincode.trim() || null,
        address: address.trim() || null,
        phone: phone.replace(/\D/g, '') || null,
        branchEmail: email.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        startTime: startTime.trim() || '08:30 AM',
        endTime: endTime.trim() || '03:30 PM',
        campusTimings: `${startTime.trim() || '08:30 AM'} - ${endTime.trim() || '03:30 PM'} IST`,
        activeAcademicYear: activeAcademicYear.trim() || '2026-2027',
        admissionStatus,
        mediumOfInstruction: defMedium.trim() || 'English',
        facilities,
        examHallTicketRules: examHallTicketRules.trim(),
        defaultEmailSignature: emailTemplateDefaults.trim(),
        whatsappBranchTag: whatsappBranchTag.trim(),
        academicConfig: {
          boards: structuredBoards,
          selectedGrades: normalizedGradeConfigs.map((g) => g.gradeName),
          workingDays,
          termStructure,
          terms: terms.slice(0, termStructure === '3_TERMS' ? 3 : 2),
          bellSchedule: gradePeriods.length > 0 ? gradePeriods : preSchoolPeriods,
          preSchoolPeriods,
          gradePeriods,
          gradeRange: (() => {
            const nums = gradeRows
              .map((g) => {
                const m = String(g.gradeName || '').match(/^Grade\s+(\d+)$/i);
                return m ? Number(m[1]) : null;
              })
              .filter((n): n is number => n !== null)
              .sort((a, b) => a - b);
            return nums.length > 0 ? `Grades ${nums[0]}–${nums[nums.length - 1]}` : 'Grades 1–12';
          })(),
          bellIntervalMinutes,
          gradeConfigs: normalizedGradeConfigs,
        },
        operationalConfig: {
          receiptPrefix: receiptPrefix.trim(),
          installmentSchedule,
          lateFeeRule: lateFeeRule.trim(),
          attendanceMode,
          gradingScale,
          examHallTicketRules: examHallTicketRules.trim(),
          whatsappBranchTag: whatsappBranchTag.trim(),
          emailTemplateDefaults: emailTemplateDefaults.trim(),
        },
      };

      const res = await api.updateBranch(branch.id, payload);
      if (!res?.success || !res?.branch) {
        setErrorMsg(res?.message || 'Failed to save branch configuration.');
        setSaving(false);
        return;
      }

      setSaving(false);
      onSaved(res.branch);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to save changes.');
      setSaving(false);
    }
  };

  if (!branch) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.workspaceCard}>
          {/* Top Header */}
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={styles.badgeRow}>
                <View style={styles.codeBadge}>
                  <Text style={styles.codeBadgeText}>{code || branch.code}</Text>
                </View>
                <View style={styles.typeBadge}>
                  <Text style={styles.typeBadgeText}>{institutionType}</Text>
                </View>
                <View style={[styles.statusBadge, !isActive && styles.statusBadgeInactive]}>
                  <Text style={[styles.statusBadgeText, !isActive && styles.statusBadgeTextInactive]}>
                    {isActive ? 'ACTIVE CAMPUS' : 'INACTIVE'}
                  </Text>
                </View>
              </View>
              <Text style={styles.title}>Edit Branch & Configuration Workspace</Text>
              <Text style={styles.subtitle}>{name || branch.name}</Text>
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn} accessibilityLabel="Close workspace">
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Tab Navigation Bar */}
          <View style={styles.tabBar}>
            {[
              { key: 'IDENTITY' as TabKey, label: '1. Identity & Contact' },
              { key: 'ACADEMICS' as TabKey, label: '2. Boards, Courses & Grade Structure' },
              { key: 'OPERATIONS' as TabKey, label: '3. Operational, Fee & Portal Setup' },
            ].map((t) => {
              const active = activeTab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <Text style={[styles.tabBtnText, active && styles.tabBtnTextActive]}>{t.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          ) : null}

          {successMsg ? (
            <View style={styles.successBanner}>
              <Text style={styles.successText}>{successMsg}</Text>
            </View>
          ) : null}

          {/* Scrollable Tab Body */}
          <ScrollView ref={wizardScrollRef} style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator>
            {activeTab === 'IDENTITY' && (
              <>
                <View style={styles.sectionBox}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={styles.sectionTitle}>Campus Identity & Status</Text>
                    <View style={styles.switchRow}>
                      <Text style={styles.switchLabel}>Campus Active</Text>
                      <Switch
                        value={isActive}
                        onValueChange={setIsActive}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={isActive ? '#1D4ED8' : '#64748B'}
                      />
                    </View>
                  </View>

                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Name *</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={name}
                        onChangeText={setName}
                        placeholder="Branch Name"
                        autoComplete="off"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Code *</Text>
                      <TextInput
                        style={[styles.input, webInputReset, !codeValid && styles.inputError]}
                        value={code}
                        onChangeText={(v) => setCode(v.toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, ''))}
                        placeholder="SKD-WFD-01"
                        autoCapitalize="characters"
                        autoComplete="off"
                      />
                    </View>
                  </View>

                  <Text style={[styles.label, { marginTop: 10 }]}>Institution Type</Text>
                  <View style={styles.chipRow}>
                    {INSTITUTION_TYPES.map((t) => (
                      <Pressable
                        key={t.value}
                        onPress={() => {
                          setInstitutionType(t.value);
                          setGradeRows((prev) => prev.filter((r) => isGradeAllowedForType(r.gradeName, t.value)));
                        }}
                        style={[styles.pillBtn, institutionType === t.value && styles.pillBtnActive]}
                      >
                        <Text style={[styles.pillBtnText, institutionType === t.value && styles.pillBtnTextActive]}>
                          {t.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={[styles.row2, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Active Academic Year</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={activeAcademicYear}
                        onChangeText={setActiveAcademicYear}
                        placeholder="2026-2027"
                        placeholderTextColor="#94A3B8"
                        autoComplete="off"
                      />
                    </View>
                  </View>
                </View>

                <View style={[styles.sectionBox, (showStateDropdown || showCityDropdown) ? { zIndex: 9999, overflow: 'visible' } : { overflow: 'visible' }]}>
                  <Text style={styles.sectionTitle}>Location, Contact & Timings (IST)</Text>
                  <View style={[styles.row3, { overflow: 'visible', zIndex: 9999 }]}>
                    <View style={[styles.col, { position: 'relative', zIndex: showStateDropdown ? 9999 : 20 }]}>
                      <Text style={styles.label}>State / UT *</Text>
                      <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 }]}>
                        <TextInput
                          style={[{ flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 9 }, webInputReset]}
                          placeholder="e.g. Karnataka (type to search)"
                          placeholderTextColor="#94A3B8"
                          value={stateName}
                          onFocus={() => {
                            setShowStateDropdown(true);
                            setShowCityDropdown(false);
                          }}
                          onChangeText={(t) => {
                            setStateName(t);
                            setCity('');
                            setShowStateDropdown(true);
                          }}
                        />
                        {stateName ? (
                          <Pressable onPress={() => { setStateName(''); setCity(''); setShowStateDropdown(true); }} style={{ paddingHorizontal: 4 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B' }}>✕</Text>
                          </Pressable>
                        ) : null}
                        <Pressable onPress={() => { setShowStateDropdown((v) => !v); setShowCityDropdown(false); }} style={{ paddingLeft: 4 }}>
                          <Text style={{ fontSize: 11, color: '#64748B' }}>▼</Text>
                        </Pressable>
                      </View>
                      {showStateDropdown && (
                        <View style={styles.floatingDropdown}>
                          <ScrollView style={{ maxHeight: 210 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                            {INDIA_STATES_AND_UTS.filter((s) =>
                              s.name.toLowerCase().includes(stateName.trim().toLowerCase())
                            ).map((st) => (
                              <Pressable
                                key={st.name}
                                style={{ paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}
                                onPress={() => {
                                  setStateName(st.name);
                                  setCity('');
                                  setShowStateDropdown(false);
                                }}
                              >
                                <Text style={{ fontSize: 13, color: '#0F172A', fontWeight: '600' }}>
                                  {st.name} {st.type === 'UT' ? '(UT)' : ''}
                                </Text>
                              </Pressable>
                            ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                    <View style={[styles.col, { position: 'relative', zIndex: showCityDropdown ? 9999 : 19 }]}>
                      <Text style={styles.label}>City *</Text>
                      <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 0, opacity: stateName ? 1 : 0.6 }]}>
                        <TextInput
                          editable={Boolean(stateName)}
                          style={[{ flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 9 }, webInputReset]}
                          placeholder={!stateName ? 'Select a state first' : 'e.g. Bengaluru (type to search)'}
                          placeholderTextColor="#94A3B8"
                          value={city}
                          onFocus={() => {
                            if (!stateName) return;
                            setShowCityDropdown(true);
                            setShowStateDropdown(false);
                          }}
                          onChangeText={(t) => {
                            setCity(t);
                            setShowCityDropdown(true);
                          }}
                        />
                        {city ? (
                          <Pressable onPress={() => { setCity(''); setShowCityDropdown(true); }} style={{ paddingHorizontal: 4 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B' }}>✕</Text>
                          </Pressable>
                        ) : null}
                        <Pressable
                          disabled={!stateName}
                          onPress={() => {
                            if (!stateName) return;
                            setShowCityDropdown((v) => !v);
                            setShowStateDropdown(false);
                          }}
                          style={{ paddingLeft: 4 }}
                        >
                          <Text style={{ fontSize: 11, color: '#64748B' }}>▼</Text>
                        </Pressable>
                      </View>
                      {showCityDropdown && stateName && (
                        <View style={styles.floatingDropdown}>
                          <ScrollView style={{ maxHeight: 210 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                            {getCitiesForState(stateName)
                              .filter((c) => c.toLowerCase().includes(city.trim().toLowerCase()))
                              .map((cName) => (
                                <Pressable
                                  key={cName}
                                  style={{ paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}
                                  onPress={() => {
                                    setCity(cName === 'Other' ? '' : cName);
                                    setShowCityDropdown(false);
                                  }}
                                >
                                  <Text style={{ fontSize: 13, color: '#0F172A', fontWeight: '600' }}>{cName}</Text>
                                </Pressable>
                              ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>
                    <View style={styles.col}>
                      <PincodeInput
                        label="Pincode"
                        required={Boolean(address.trim())}
                        value={pincode}
                        onChangeText={setPincode}
                        state={stateName}
                        city={city}
                        onVerified={(res) => setPincodeValid(res.valid)}
                        placeholder="e.g. 560066"
                      />
                    </View>
                  </View>

                  <View style={{ marginTop: 10 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.label}>Full Campus Address</Text>
                      <Text style={{ fontSize: 11, color: '#64748B' }}>{address.length}/500</Text>
                    </View>
                    <TextInput
                      style={[styles.input, styles.textArea, webInputReset]}
                      value={address}
                      onChangeText={(v) => setAddress(v.slice(0, 500))}
                      maxLength={500}
                      placeholder="e.g. Street, Landmark, Locality"
                      placeholderTextColor="#94A3B8"
                      multiline
                    />
                  </View>

                  <View style={[styles.row2, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Phone</Text>
                      <TextInput style={[styles.input, webInputReset]} value={phone} onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))} placeholder="9845012345" placeholderTextColor="#94A3B8" keyboardType="phone-pad" maxLength={10} />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Email *</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={email}
                        onChangeText={setEmail}
                        placeholder="branch.campus@skanda.edu.in"
                        placeholderTextColor="#94A3B8"
                        autoCapitalize="none"
                      />
                    </View>
                  </View>

                  <View style={[styles.row3, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Start Time (IST) *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={startTime} onChangeText={setStartTime} placeholder="08:30 AM" placeholderTextColor="#94A3B8" />
                      <View style={[styles.chipRow, { marginTop: 4 }]}>
                        {START_TIME_IST_PRESETS.map((t) => (
                          <Pressable key={t} onPress={() => setStartTime(t)} style={[styles.miniChip, startTime === t && styles.miniChipActive]}>
                            <Text style={[styles.miniChipText, startTime === t && styles.miniChipTextActive]}>{t}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>End Time (IST) *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={endTime} onChangeText={setEndTime} placeholder="03:30 PM" placeholderTextColor="#94A3B8" />
                      <View style={[styles.chipRow, { marginTop: 4 }]}>
                        {END_TIME_IST_PRESETS.map((t) => (
                          <Pressable key={t} onPress={() => setEndTime(t)} style={[styles.miniChip, endTime === t && styles.miniChipActive]}>
                            <Text style={[styles.miniChipText, endTime === t && styles.miniChipTextActive]}>{t}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admission Status</Text>
                      <View style={styles.chipRow}>
                        {ADMISSION_STATUSES.map((st) => (
                          <Pressable
                            key={st.value}
                            onPress={() => setAdmissionStatus(st.value)}
                            style={[styles.miniChip, admissionStatus === st.value && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, admissionStatus === st.value && styles.miniChipTextActive]}>
                              {st.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                </View>
              </>
            )}

            {activeTab === 'ACADEMICS' && (
              <>
                {/* Boards / Affiliations */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Boards, Licence Numbers & Approved Grade Ranges *</Text>
                  <View style={styles.chipRow}>
                    {getBoardsForInstitutionType(institutionType).map((b) => {
                      const active = boards.includes(b.code);
                      return (
                        <Pressable
                          key={b.code}
                          onPress={() => {
                            const isRemoving = boards.includes(b.code);
                            const nextBoards = isRemoving ? boards.filter((x) => x !== b.code) : [...boards, b.code];
                            const nextRanges = { ...boardRanges };
                            if (!isRemoving && !nextRanges[b.code]) {
                              const maxG = getGradesForBoardCode(b.code);
                              if (maxG.length > 0) nextRanges[b.code] = { fromGrade: maxG[0], toGrade: maxG[maxG.length - 1] };
                            }
                            setBoards(nextBoards);
                            setBoardRanges(nextRanges);
                            const elig = getEligibleGradesForBoardConfigs(
                              nextBoards.map((code) => ({ code, fromGrade: nextRanges[code]?.fromGrade, toGrade: nextRanges[code]?.toGrade })),
                              institutionType
                            );
                            const allowedSet = new Set([...elig.schoolGrades, ...elig.puProgrammes, ...elig.degreeProgrammes]);
                            setGradeRows((prev) => prev.filter((r) => allowedSet.has(r.gradeName) || (!SCHOOL_GRADES.includes(r.gradeName) && !PU_PROGRAMS.includes(r.gradeName))));
                          }}
                          style={[styles.pillBtn, active && styles.pillBtnActive]}
                        >
                          <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>
                            {active ? `✓ ${b.name}` : b.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {boards.length > 0 && (
                    <View style={{ gap: 8, marginTop: 10 }}>
                      {boards.map((bCode) => {
                        const meta = BOARD_DEFINITIONS.find((pb) => pb.code === bCode);
                        const maxG = meta?.maxGrades || [];
                        const rng = boardRanges[bCode] || { fromGrade: maxG[0] || '', toGrade: maxG[maxG.length - 1] || '' };
                        const fIdx = maxG.indexOf(rng.fromGrade);
                        const tIdx = maxG.indexOf(rng.toGrade);
                        const toOptions = fIdx !== -1 ? maxG.slice(fIdx) : maxG;
                        const rangeGrades = fIdx !== -1 && tIdx !== -1 && fIdx <= tIdx ? maxG.slice(fIdx, tIdx + 1) : [];
                        const fromOpen = openGradeDropdown === `eb-from-${bCode}`;
                        const toOpen = openGradeDropdown === `eb-to-${bCode}`;
                        return (
                          <View key={bCode} style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 10, gap: 6, zIndex: fromOpen || toOpen ? 500 : 1, overflow: 'visible' }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>{meta?.name || bCode}</Text>
                              {meta?.rangeNote ? <Text style={{ fontSize: 11.5, color: '#1D4ED8', fontWeight: '700' }}>Approved range: {meta.rangeNote}</Text> : null}
                            </View>
                            <View>
                              <Text style={styles.label}>{meta?.name || bCode} Licence / Affiliation Number *</Text>
                              <TextInput
                                style={[styles.input, webInputReset]}
                                value={boardLicences[bCode] || ''}
                                onChangeText={(v) => {
                                  if (errorMsg && errorMsg.toLowerCase().includes('licence')) setErrorMsg(null);
                                  setBoardLicences((prev) => ({ ...prev, [bCode]: v }));
                                }}
                                placeholder={`e.g., ${bCode}-AFF-2026-001`}
                                placeholderTextColor="#94A3B8"
                              />
                            </View>
                            {meta && meta.category === 'SCHOOL' && maxG.length > 0 && (
                              <>
                                <View style={styles.row2}>
                                  <View style={styles.col}>
                                    <FloatingSelect
                                      label="From Grade"
                                      required
                                      value={rng.fromGrade || maxG[0]}
                                      options={maxG}
                                      onSelect={(g) => {
                                        const fi = maxG.indexOf(g);
                                        const ti = maxG.indexOf(rng.toGrade);
                                        const updated = { fromGrade: g, toGrade: fi > ti ? g : rng.toGrade };
                                        const nextRanges = { ...boardRanges, [bCode]: updated };
                                        setBoardRanges(nextRanges);
                                        setOpenGradeDropdown(null);
                                        const elig = getEligibleGradesForBoardConfigs(
                                          boards.map((c) => ({ code: c, fromGrade: nextRanges[c]?.fromGrade, toGrade: nextRanges[c]?.toGrade })),
                                          institutionType
                                        );
                                        const allowedSet = new Set([...elig.schoolGrades, ...elig.puProgrammes, ...elig.degreeProgrammes]);
                                        setGradeRows((prev) => prev.filter((r) => allowedSet.has(r.gradeName) || (!SCHOOL_GRADES.includes(r.gradeName) && !PU_PROGRAMS.includes(r.gradeName))));
                                        const autoRange = maxG.slice(fi, (fi > ti ? fi : ti) + 1);
                                        selectGradeRange(autoRange);
                                      }}
                                    />
                                  </View>

                                  <View style={styles.col}>
                                    <FloatingSelect
                                      label="To Grade"
                                      required
                                      value={rng.toGrade || maxG[maxG.length - 1]}
                                      options={toOptions}
                                      onSelect={(g) => {
                                        const fi = maxG.indexOf(rng.fromGrade);
                                        const ti = maxG.indexOf(g);
                                        const updated = { fromGrade: fi > ti ? g : rng.fromGrade, toGrade: g };
                                        const nextRanges = { ...boardRanges, [bCode]: updated };
                                        setBoardRanges(nextRanges);
                                        setOpenGradeDropdown(null);
                                        const elig = getEligibleGradesForBoardConfigs(
                                          boards.map((c) => ({ code: c, fromGrade: nextRanges[c]?.fromGrade, toGrade: nextRanges[c]?.toGrade })),
                                          institutionType
                                        );
                                        const allowedSet = new Set([...elig.schoolGrades, ...elig.puProgrammes, ...elig.degreeProgrammes]);
                                        setGradeRows((prev) => prev.filter((r) => allowedSet.has(r.gradeName) || (!SCHOOL_GRADES.includes(r.gradeName) && !PU_PROGRAMS.includes(r.gradeName))));
                                        const autoRange = maxG.slice(fi > ti ? ti : fi, ti + 1);
                                        selectGradeRange(autoRange);
                                      }}
                                    />
                                  </View>
                                </View>

                                <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, gap: 8, marginTop: 4 }}>
                                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                                    {rng.fromGrade} to {rng.toGrade} · {rangeGrades.filter((g) => gradeRows.some((r) => r.gradeName === g)).length} of {rangeGrades.length} grades selected
                                  </Text>
                                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                    {rangeGrades.map((g) => {
                                      const active = gradeRows.some((r) => r.gradeName === g);
                                      return (
                                        <Pressable
                                          key={`eb-pill-${bCode}-${g}`}
                                          onPress={() => toggleGrade(g, 'SCHOOL')}
                                          style={[
                                            {
                                              borderRadius: 999,
                                              paddingHorizontal: 11,
                                              paddingVertical: 5,
                                              borderWidth: 1,
                                              backgroundColor: active ? '#1D4ED8' : '#FFFFFF',
                                              borderColor: active ? '#1D4ED8' : '#CBD5E1',
                                            },
                                            webInputReset
                                          ]}
                                        >
                                          <Text
                                            style={{
                                              fontSize: 11.5,
                                              fontWeight: '700',
                                              color: active ? '#FFFFFF' : '#64748B',
                                              textDecorationLine: active ? 'none' : 'line-through',
                                            }}
                                          >
                                            {active ? `✓ ${g}` : g}
                                          </Text>
                                        </Pressable>
                                      );
                                    })}
                                  </View>
                                  <Text style={{ fontSize: 11.5, color: '#64748B' }}>
                                    Click any grade pill above to exclude or re-include a grade. Active grades populate the fee table below.
                                  </Text>
                                </View>
                              </>
                            )}
                            {meta && meta.category !== 'SCHOOL' && (
                              <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, gap: 10, marginTop: 4 }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                                  {bCode === 'DPUE' ? 'Select PU College Streams' : 'Select Degree / UG & PG Programmes'}
                                </Text>
                                <View style={styles.chipRow}>
                                  {(() => {
                                    const list =
                                      bCode === 'DPUE'
                                        ? Array.from(new Set([...PU_PROGRAMS, ...gradeRows.map((r) => r.gradeName).filter((n) => /\bpuc\b/i.test(n))]))
                                        : (() => {
                                            const schoolLower = new Set(SCHOOL_GRADES.map((g) => g.toLowerCase()));
                                            const puLower = new Set(PU_PROGRAMS.map((g) => g.toLowerCase()));
                                            const merged: string[] = [];
                                            const seen = new Set<string>();
                                            for (const item of [...DEGREE_PROGRAMS, ...gradeRows.map((r) => r.gradeName)]) {
                                              const key = item.trim().toLowerCase();
                                              if (!key || schoolLower.has(key) || puLower.has(key) || /\bpuc\b/i.test(key) || seen.has(key)) continue;
                                              seen.add(key);
                                              merged.push(item.trim());
                                            }
                                            return merged;
                                          })();
                                    return list.map((p) => {
                                      const active = gradeRows.some((r) => r.gradeName.toLowerCase() === p.toLowerCase());
                                      return (
                                        <Pressable
                                          key={`${bCode}-${p}`}
                                          onPress={() => toggleGrade(p, 'COLLEGE')}
                                          style={[styles.miniChip, active && styles.miniChipActive, webInputReset]}
                                        >
                                          <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{p}</Text>
                                        </Pressable>
                                      );
                                    });
                                  })()}
                                </View>
                                <View style={[styles.row2, { alignItems: 'flex-end' }]}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.label}>Add Custom Course</Text>
                                    <TextInput
                                      style={[styles.input, webInputReset]}
                                      placeholder={bCode === 'DPUE' ? 'e.g. 1st PUC PCMB' : 'e.g. B.Sc Data Science'}
                                      placeholderTextColor="#94A3B8"
                                      value={customGrade}
                                      onChangeText={(t) => {
                                        setCustomGrade(t);
                                        if (customGradeHint) setCustomGradeHint('');
                                      }}
                                      onSubmitEditing={addCustomGrade}
                                    />
                                  </View>
                                  <Pressable onPress={addCustomGrade} style={styles.secondaryBtn}>
                                    <Text style={styles.secondaryBtnText}>+ Add Course</Text>
                                  </Pressable>
                                </View>
                                {customGradeHint ? (
                                  <Text style={{ fontSize: 11, color: '#D97706', fontWeight: '600' }}>{customGradeHint}</Text>
                                ) : null}
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* Apply Defaults Bar + Dynamic Grade-by-Grade Configuration Table */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Grade-by-Grade Sections, Capacity & Fee Structure</Text>

                  <View style={styles.defaultsBar}>
                    <Text style={styles.defaultsTitle}>Bulk Defaults</Text>
                    <View style={styles.defaultsGrid}>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Sections</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defSections} onChangeText={setDefSections} />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Max Intake / Sec</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defIntake} onChangeText={setDefIntake} keyboardType="numeric" />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Medium</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defMedium} onChangeText={setDefMedium} />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Tuition (₹)</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defTuition} onChangeText={setDefTuition} keyboardType="numeric" />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Admission (₹)</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defAdmission} onChangeText={setDefAdmission} keyboardType="numeric" />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Transport (₹)</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defTransport} onChangeText={setDefTransport} keyboardType="numeric" />
                      </View>
                      <View style={styles.defItem}>
                        <Text style={styles.defLabel}>Library (₹)</Text>
                        <TextInput style={[styles.defInput, webInputReset]} value={defLibrary} onChangeText={setDefLibrary} keyboardType="numeric" />
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <Pressable
                        disabled={checkedGradeNames.length === 0}
                        onPress={applyDefaultsToAllGrades}
                        style={[styles.applyDefaultsBtn, checkedGradeNames.length === 0 && { opacity: 0.5 }]}
                      >
                        <Text style={styles.applyDefaultsBtnText}>Apply Defaults to Checked Grades ({checkedGradeNames.length})</Text>
                      </Pressable>
                      {checkedGradeNames.length === 0 && (
                        <Text style={{ fontSize: 12, color: '#64748B' }}>Tick one or more grades below to apply these defaults</Text>
                      )}
                    </View>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginTop: 12 }}>
                    <View style={styles.tableWrap}>
                      <View style={styles.tableHeader}>
                        <Pressable
                          onPress={() => {
                            const allNames = gradeRows.map((g) => g.gradeName);
                            setCheckedGradeNames(checkedGradeNames.length === allNames.length ? [] : allNames);
                          }}
                          style={{ width: 32, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <View style={[styles.checkbox, checkedGradeNames.length === gradeRows.length && gradeRows.length > 0 && styles.checkboxChecked]}>
                            {checkedGradeNames.length === gradeRows.length && gradeRows.length > 0 ? <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✓</Text> : null}
                          </View>
                        </Pressable>
                        <Text style={[styles.th, { width: 140 }]}>Grade / Course</Text>
                        <Text style={[styles.th, { width: 100 }]}>Sections *</Text>
                        <Text style={[styles.th, { width: 105 }]}>Max Intake / Sec *</Text>
                        <Text style={[styles.th, { width: 95 }]}>Medium *</Text>
                        <Text style={[styles.th, { width: 95 }]}>Tuition Fee (₹)</Text>
                        <Text style={[styles.th, { width: 95 }]}>Admission Fee (₹) *</Text>
                        <Text style={[styles.th, { width: 95 }]}>Transport Fee (₹)</Text>
                        <Text style={[styles.th, { width: 95 }]}>Library Fee (₹)</Text>
                        <Text style={[styles.th, { width: 60 }]}>Action</Text>
                      </View>
                      {gradeRows.length === 0 ? (
                        <Text style={styles.emptyTableText}>Select one or more grades/courses above to configure.</Text>
                      ) : (
                        gradeRows.map((row, idx) => {
                          const isChecked = checkedGradeNames.includes(row.gradeName);
                          return (
                          <View key={row.gradeName} style={styles.tableRow}>
                            <Pressable
                              onPress={() =>
                                setCheckedGradeNames((prev) =>
                                  isChecked ? prev.filter((n) => n !== row.gradeName) : [...prev, row.gradeName]
                                )
                              }
                              style={{ width: 32, alignItems: 'center', justifyContent: 'center' }}
                            >
                              <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                                {isChecked ? <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✓</Text> : null}
                              </View>
                            </Pressable>
                            <Text style={[styles.tdName, { width: 140 }]}>{row.gradeName}</Text>
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 100 }]}
                              value={row.sectionsText}
                              onChangeText={(v) => updateGradeRow(idx, 'sectionsText', v)}
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 105 }]}
                              value={row.maxIntake}
                              onChangeText={(v) => updateGradeRow(idx, 'maxIntake', v)}
                              keyboardType="numeric"
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 95 }]}
                              value={row.medium}
                              onChangeText={(v) => updateGradeRow(idx, 'medium', v)}
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 95 }]}
                              value={row.tuitionFee}
                              onChangeText={(v) => updateGradeRow(idx, 'tuitionFee', v)}
                              keyboardType="numeric"
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 95 }]}
                              value={row.admissionFee}
                              onChangeText={(v) => updateGradeRow(idx, 'admissionFee', v)}
                              keyboardType="numeric"
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 95 }]}
                              value={row.transportFee}
                              onChangeText={(v) => updateGradeRow(idx, 'transportFee', v)}
                              keyboardType="numeric"
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 95 }]}
                              value={row.libraryFee}
                              onChangeText={(v) => updateGradeRow(idx, 'libraryFee', v)}
                              keyboardType="numeric"
                            />
                            <Pressable
                              onPress={() => {
                                setCheckedGradeNames((prev) => prev.filter((n) => n !== row.gradeName));
                                setGradeRows((prev) => prev.filter((_, i) => i !== idx));
                              }}
                              style={styles.removeRowBtn}
                            >
                              <Text style={styles.removeRowText}>✕</Text>
                            </Pressable>
                          </View>
                          );
                        })
                      )}
                    </View>
                  </ScrollView>
                </View>

                {/* Academic Calendar & Bell Schedule */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Academic Calendar & Bell Schedule</Text>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Working Days</Text>
                      <View style={styles.chipRow}>
                        {(['MON_FRI', 'MON_SAT'] as const).map((wd) => (
                          <Pressable
                            key={wd}
                            onPress={() => setWorkingDays(wd)}
                            style={[styles.pillBtn, workingDays === wd && styles.pillBtnActive]}
                          >
                            <Text style={[styles.pillBtnText, workingDays === wd && styles.pillBtnTextActive]}>
                              {wd === 'MON_FRI' ? 'Mon – Fri' : 'Mon – Sat'}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                  <Text style={[styles.label, { marginTop: 10 }]}>Academic Term Structure *</Text>
                  <View style={styles.chipRow}>
                    {([
                      { key: '2_TERMS', label: '2 Terms' },
                      { key: '3_TERMS', label: '3 Terms' },
                    ] as const).map((opt) => (
                      <Pressable
                        key={opt.key}
                        onPress={() => setTermStructure(opt.key)}
                        style={[styles.pillBtn, termStructure === opt.key && styles.pillBtnActive]}
                      >
                        <Text style={[styles.pillBtnText, termStructure === opt.key && styles.pillBtnTextActive]}>{opt.label}</Text>
                      </Pressable>
                    ))}
                  </View>

                  {terms.slice(0, termStructure === '3_TERMS' ? 3 : 2).map((t, idx) => (
                    <View key={t.label} style={styles.row2}>
                      <View style={styles.col}>
                        <DateInput
                          label={`${t.label} Start Date`}
                          required
                          value={t.startDate}
                          onChangeText={(v) =>
                            setTerms((prev) => prev.map((item, i) => (i === idx ? { ...item, startDate: v } : item)))
                          }
                        />
                      </View>
                      <View style={styles.col}>
                        <DateInput
                          label={`${t.label} End Date`}
                          required
                          value={t.endDate}
                          onChangeText={(v) =>
                            setTerms((prev) => prev.map((item, i) => (i === idx ? { ...item, endDate: v } : item)))
                          }
                        />
                      </View>
                    </View>
                  ))}

                  <View style={{ marginTop: 10 }}>
                    <BellScheduleEditor
                      splitByGroup
                      periods={gradePeriods}
                      onChange={(next) => setGradePeriods(next as any)}
                      preSchoolPeriods={preSchoolPeriods}
                      onChangePreSchool={(next) => setPreSchoolPeriods(next as any)}
                      gradePeriods={gradePeriods}
                      onChangeGrades={(next) => setGradePeriods(next as any)}
                      gradeRangeLabel={(() => {
                        const nums = gradeRows
                          .map((g) => {
                            const m = String(g.gradeName || '').match(/^Grade\s+(\d+)$/i);
                            return m ? Number(m[1]) : null;
                          })
                          .filter((n): n is number => n !== null)
                          .sort((a, b) => a - b);
                        return nums.length > 0 ? `Grades ${nums[0]}–${nums[nums.length - 1]}` : 'Grades 1–12';
                      })()}
                      bellIntervalMinutes={bellIntervalMinutes}
                      onChangeInterval={setBellIntervalMinutes}
                    />
                  </View>
                </View>
              </>
            )}

            {activeTab === 'OPERATIONS' && (
              <>
                {/* Assigned Branch Admin(s) + Edit / Change Password + Add Another */}
                <View style={styles.sectionBox}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <View>
                      <Text style={styles.sectionTitle}>Assigned Branch Admin Account(s) ({branchAdmins.length})</Text>
                      <Text style={styles.helperText}>
                        Manage existing Branch Admin credentials or reset their password.
                      </Text>
                    </View>
                    {branchAdmins.length > 0 && (
                      <Pressable
                        onPress={() => setShowAddAnotherAdmin((v) => !v)}
                        style={styles.secondaryBtn}
                      >
                        <Text style={styles.secondaryBtnText}>
                          {showAddAnotherAdmin ? 'Hide Add Form' : '+ Add Another Branch Admin'}
                        </Text>
                      </Pressable>
                    )}
                  </View>

                  {adminNotice ? (
                    <View style={[styles.inlineNotice, adminNotice.ok ? styles.inlineOk : styles.inlineErr]}>
                      <Text style={[styles.inlineNoticeText, adminNotice.ok ? { color: '#15803D' } : { color: '#B91C1C' }]}>
                        {adminNotice.text}
                      </Text>
                    </View>
                  ) : null}

                  {branchAdmins.map((adm) => {
                    const isEditingThis = editingAdminId === adm.id;
                    return (
                      <View key={adm.id} style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 12, gap: 8 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <View style={{ gap: 2 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>{adm.fullName}</Text>
                              <View style={{ backgroundColor: '#DCFCE7', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                                <Text style={{ fontSize: 10.5, fontWeight: '800', color: '#15803D' }}>
                                  {adm.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                                </Text>
                              </View>
                            </View>
                            <Text style={{ fontSize: 12.5, color: '#475569' }}>
                              {adm.email} • {adm.phone || '—'}
                            </Text>
                          </View>
                          {!isEditingThis && (
                            <Pressable
                              onPress={() => {
                                setEditingAdminId(adm.id);
                                setEditAdminForm({
                                  fullName: adm.fullName,
                                  email: adm.email,
                                  phone: adm.phone || '',
                                  newPassword: '',
                                  confirmPassword: ''
                                });
                                setAdminNotice(null);
                              }}
                              style={styles.secondaryBtn}
                            >
                              <Text style={styles.secondaryBtnText}>Edit / Change Password</Text>
                            </Pressable>
                          )}
                        </View>

                        {isEditingThis && (
                          <View style={{ gap: 10, marginTop: 6, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0' }}>
                            <View style={styles.row3}>
                              <View style={styles.col}>
                                <Text style={styles.label}>Admin Full Name *</Text>
                                <TextInput
                                  style={[styles.input, webInputReset]}
                                  value={editAdminForm.fullName}
                                  onChangeText={(v) => setEditAdminForm((p) => ({ ...p, fullName: v }))}
                                  placeholder="e.g., Rajesh Kulkarni"
                                  placeholderTextColor="#94A3B8"
                                />
                              </View>
                              <View style={styles.col}>
                                <Text style={styles.label}>Official Email *</Text>
                                <TextInput
                                  style={[styles.input, webInputReset]}
                                  value={editAdminForm.email}
                                  onChangeText={(v) => setEditAdminForm((p) => ({ ...p, email: v }))}
                                  placeholder="e.g., admin@skanda.edu.in"
                                  placeholderTextColor="#94A3B8"
                                  autoCapitalize="none"
                                />
                              </View>
                              <View style={styles.col}>
                                <Text style={styles.label}>10-Digit Phone *</Text>
                                <TextInput
                                  style={[styles.input, webInputReset]}
                                  value={editAdminForm.phone}
                                  onChangeText={(v) => setEditAdminForm((p) => ({ ...p, phone: v.replace(/\D/g, '').slice(0, 10) }))}
                                  placeholder="e.g., 9845012345"
                                  placeholderTextColor="#94A3B8"
                                  keyboardType="phone-pad"
                                  maxLength={10}
                                />
                              </View>
                            </View>
                            <View style={styles.row2}>
                              <View style={styles.col}>
                                <PasswordInput
                                  label="New Password (Optional — Min 8 chars)"
                                  value={editAdminForm.newPassword}
                                  onChangeText={(v) => setEditAdminForm((p) => ({ ...p, newPassword: v }))}
                                  placeholder="Leave blank to keep current"
                                  placeholderTextColor="#94A3B8"
                                  autoComplete="new-password"
                                />
                              </View>
                              <View style={styles.col}>
                                <PasswordInput
                                  label="Confirm New Password"
                                  value={editAdminForm.confirmPassword}
                                  onChangeText={(v) => setEditAdminForm((p) => ({ ...p, confirmPassword: v }))}
                                  placeholder="Re-enter new password"
                                  placeholderTextColor="#94A3B8"
                                  autoComplete="new-password"
                                />
                              </View>
                            </View>
                            <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                              <Pressable onPress={() => setEditingAdminId(null)} disabled={savingAdminEdit} style={styles.cancelBtn}>
                                <Text style={styles.cancelBtnText}>Cancel</Text>
                              </Pressable>
                              <Pressable onPress={handleUpdateExistingAdmin} disabled={savingAdminEdit} style={styles.saveBtn}>
                                <Text style={styles.saveBtnText}>{savingAdminEdit ? 'Updating...' : 'Update Branch Admin'}</Text>
                              </Pressable>
                            </View>
                          </View>
                        )}
                      </View>
                    );
                  })}

                  {(branchAdmins.length === 0 || showAddAnotherAdmin) && (
                    <View style={{ gap: 10, marginTop: 6 }}>
                      <View style={styles.row2}>
                        <View style={styles.col}>
                          <Text style={styles.label}>Admin Full Name *</Text>
                          <TextInput
                            style={[styles.input, webInputReset]}
                            value={adminFullName}
                            onChangeText={setAdminFullName}
                            placeholder="e.g., Rajesh Kulkarni"
                            placeholderTextColor="#94A3B8"
                            autoComplete="off"
                          />
                        </View>
                        <View style={styles.col}>
                          <Text style={styles.label}>Official Email *</Text>
                          <TextInput
                            style={[styles.input, webInputReset]}
                            value={adminEmail}
                            onChangeText={setAdminEmail}
                            placeholder="e.g., admin.wfd@skanda.edu.in"
                            placeholderTextColor="#94A3B8"
                            autoCapitalize="none"
                            autoComplete="off"
                          />
                        </View>
                      </View>
                      <View style={styles.row3}>
                        <View style={styles.col}>
                          <Text style={styles.label}>10-Digit Phone *</Text>
                          <TextInput
                            style={[styles.input, webInputReset]}
                            value={adminPhone}
                            onChangeText={(v) => setAdminPhone(v.replace(/\D/g, '').slice(0, 10))}
                            placeholder="e.g., 9845012345"
                            placeholderTextColor="#94A3B8"
                            keyboardType="phone-pad"
                            maxLength={10}
                            autoComplete="off"
                          />
                        </View>
                        <View style={styles.col}>
                          <PasswordInput
                            label="Temporary Password *"
                            value={adminPassword}
                            onChangeText={setAdminPassword}
                            placeholder="Min 8 characters"
                            placeholderTextColor="#94A3B8"
                            autoComplete="new-password"
                          />
                        </View>
                        <View style={styles.col}>
                          <PasswordInput
                            label="Confirm Password *"
                            value={adminConfirmPassword}
                            onChangeText={setAdminConfirmPassword}
                            placeholder="Re-enter password"
                            placeholderTextColor="#94A3B8"
                            autoComplete="new-password"
                          />
                        </View>
                      </View>
                      <Pressable
                        onPress={handleProvisionAdmin}
                        disabled={provisioningAdmin}
                        style={[styles.secondaryBtn, { alignSelf: 'flex-start' }]}
                      >
                        <Text style={styles.secondaryBtnText}>
                          {provisioningAdmin ? 'Provisioning...' : '+ Create Branch Admin Account'}
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {/* Fee & Receipt Rules */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Fee Receipts, Installments & Academic Policies</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Fee Receipt Prefix</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={receiptPrefix}
                        onChangeText={setReceiptPrefix}
                        placeholder="SKD-WFD-2026-"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Late Fee Rule</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={lateFeeRule}
                        onChangeText={setLateFeeRule}
                        placeholder="₹100/day after 10th"
                      />
                    </View>
                  </View>

                  <Text style={[styles.label, { marginTop: 10 }]}>Installment Schedule</Text>
                  <View style={styles.chipRow}>
                    {INSTALLMENT_OPTIONS.map((opt) => (
                      <Pressable
                        key={opt}
                        onPress={() => setInstallmentSchedule(opt)}
                        style={[styles.pillBtn, installmentSchedule === opt && styles.pillBtnActive]}
                      >
                        <Text style={[styles.pillBtnText, installmentSchedule === opt && styles.pillBtnTextActive]}>
                          {opt.replace('_', ' ')}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={[styles.row2, { marginTop: 12 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Attendance Mode</Text>
                      <View style={styles.chipRow}>
                        {ATTENDANCE_MODES.map((m) => (
                          <Pressable
                            key={m}
                            onPress={() => setAttendanceMode(m)}
                            style={[styles.pillBtn, attendanceMode === m && styles.pillBtnActive]}
                          >
                            <Text style={[styles.pillBtnText, attendanceMode === m && styles.pillBtnTextActive]}>
                              {m.replace('_', ' ')}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Grading Scale</Text>
                      <View style={styles.chipRow}>
                        {GRADING_SCALES.map((gs) => (
                          <Pressable
                            key={gs}
                            onPress={() => setGradingScale(gs)}
                            style={[styles.miniChip, gradingScale === gs && styles.miniChipActive]}
                          >
                            <Text style={[styles.miniChipText, gradingScale === gs && styles.miniChipTextActive]}>
                              {gs}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View style={{ marginTop: 12 }}>
                    <Text style={styles.label}>Exam Hall Ticket Rules</Text>
                    <TextInput
                      style={[styles.input, webInputReset]}
                      value={examHallTicketRules}
                      onChangeText={setExamHallTicketRules}
                    />
                  </View>
                </View>

                {/* Communication & Facilities */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Communication & Campus Facilities</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>WhatsApp Branch Tag</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={whatsappBranchTag}
                        onChangeText={setWhatsappBranchTag}
                        placeholder="SKD-WHITEFIELD"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Email Signature / Template Default</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={emailTemplateDefaults}
                        onChangeText={setEmailTemplateDefaults}
                      />
                    </View>
                  </View>

                  <Text style={[styles.label, { marginTop: 12 }]}>Enabled Campus Facilities</Text>
                  <View style={styles.chipRow}>
                    {FACILITY_OPTIONS.map((fac) => {
                      const active = facilities.includes(fac);
                      return (
                        <Pressable
                          key={fac}
                          onPress={() => toggleFacility(fac)}
                          style={[styles.pillBtn, active && styles.pillBtnActive]}
                        >
                          <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>
                            {active ? `✓ ${fac}` : fac}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              </>
            )}
          </ScrollView>

          {/* Sticky Footer */}
          <View style={styles.footer}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={onClose} style={styles.cancelBtn} disabled={saving}>
                <Text style={styles.cancelBtnText}>Close</Text>
              </Pressable>
              {activeTab !== 'IDENTITY' && (
                <Pressable
                  onPress={() => setActiveTab(activeTab === 'OPERATIONS' ? 'ACADEMICS' : 'IDENTITY')}
                  style={styles.cancelBtn}
                  disabled={saving}
                >
                  <Text style={styles.cancelBtnText}>← Back</Text>
                </Pressable>
              )}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={handleSaveAll} disabled={saving} style={styles.saveBtn}>
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" size="small" />
                ) : (
                  <Text style={styles.saveBtnText}>Save All Changes</Text>
                )}
              </Pressable>
              {activeTab !== 'OPERATIONS' && (
                <Pressable
                  onPress={() => setActiveTab(activeTab === 'IDENTITY' ? 'ACADEMICS' : 'OPERATIONS')}
                  style={styles.saveBtn}
                  disabled={saving}
                >
                  <Text style={styles.saveBtnText}>Next →</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  floatingDropdown: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    zIndex: 9999,
    maxHeight: 220,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    marginTop: 4,
    ...(Platform.OS === 'web'
      ? ({ boxShadow: '0 10px 25px rgba(15, 23, 42, 0.14)' } as any)
      : { elevation: 8 }),
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  workspaceCard: {
    width: '100%',
    maxWidth: 1080,
    maxHeight: '94%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    paddingHorizontal: 22,
    paddingVertical: 14,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    gap: 12,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
    flexWrap: 'wrap',
  },
  codeBadge: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codeBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  typeBadge: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  typeBadgeText: {
    color: '#1D4ED8',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadge: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 6,
  },
  statusBadgeInactive: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  statusBadgeText: {
    color: '#047857',
    fontSize: 11,
    fontWeight: '700',
  },
  statusBadgeTextInactive: {
    color: '#B91C1C',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 13,
    color: '#475569',
    marginTop: 1,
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
  tabBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 22,
    paddingVertical: 10,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 9,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  tabBtnActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8',
  },
  tabBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
  },
  errorBanner: {
    marginHorizontal: 22,
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorText: {
    color: '#B91C1C',
    fontSize: 13,
    fontWeight: '600',
  },
  successBanner: {
    marginHorizontal: 22,
    marginTop: 10,
    padding: 10,
    borderRadius: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  successText: {
    color: '#047857',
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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 8,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchLabel: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#334155',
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
    minWidth: 200,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 5,
  },
  subLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#1E40AF',
    marginBottom: 6,
  },
  helperText: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13.5,
    color: '#0F172A',
  },
  inputError: {
    borderColor: '#DC2626',
    backgroundColor: '#FEF2F2',
  },
  textArea: {
    minHeight: 56,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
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
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
  },
  pillBtnTextActive: {
    color: '#FFFFFF',
  },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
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
  secondaryBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  quickPresetBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 7,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  quickPresetText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  defaultsBar: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  defaultsTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#1E293B',
  },
  defaultsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  defItem: {
    minWidth: 105,
    flex: 1,
  },
  defLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 3,
  },
  defInput: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 7,
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontSize: 12.5,
    color: '#0F172A',
  },
  applyDefaultsBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
  },
  applyDefaultsBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  tableWrap: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    paddingHorizontal: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  th: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#334155',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tdName: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#0F172A',
  },
  tdInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 5,
    fontSize: 12.5,
    color: '#0F172A',
  },
  emptyTableText: {
    padding: 14,
    fontSize: 12.5,
    color: '#64748B',
  },
  removeRowBtn: {
    width: 32,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeRowText: {
    color: '#DC2626',
    fontSize: 12,
    fontWeight: '800',
  },
  bellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inlineNotice: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 6,
  },
  inlineOk: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  inlineErr: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  inlineNoticeText: {
    fontSize: 12.5,
    fontWeight: '600',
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
  saveBtn: {
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 9,
    backgroundColor: '#1D4ED8',
    minWidth: 170,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});

export default EditBranchWorkspaceModal;
