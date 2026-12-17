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
import { PasswordInput } from './PasswordInput';
import { KarnatakaCityPicker } from './KarnatakaCityPicker';
import { createPeriodRowId, getNextBellPeriod } from '../utils/bellSchedule';
import { DateInput } from './DateInput';
import { BellScheduleEditor } from './BellScheduleEditor';
import { INDIA_STATES_AND_UTS, getCitiesForState } from '../constants/indiaStatesCities';
import {
  BOARD_DEFINITIONS,
  getBoardsForInstitutionType,
  getEligibleGradesForBoardConfigs,
  getGradesForBoardCode,
  normalizeBoardCode,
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

export function EditBranchWorkspaceModal({ visible, branch, onClose, onSaved }: Props) {
  const wizardScrollRef = useRef<ScrollView>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('IDENTITY');
  const [saving, setSaving] = useState(false);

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
  const [bellSchedule, setBellSchedule] = useState<BellPeriod[]>([
    { id: 'eb_p1', label: 'Period 1', time: '09:00 AM - 09:45 AM' },
    { id: 'eb_p2', label: 'Period 2', time: '09:45 AM - 10:30 AM' },
    { id: 'eb_b1', label: 'Short Break', time: '10:30 AM - 10:45 AM' },
    { id: 'eb_p3', label: 'Period 3', time: '10:45 AM - 11:30 AM' },
  ]);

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

  // Branch Admin Quick-Provision inside Tab 3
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
    const rawBell = Array.isArray(bRec.bellScheduleJson) && bRec.bellScheduleJson.length > 0 ? bRec.bellScheduleJson : ac.bellSchedule;
    if (Array.isArray(rawBell) && rawBell.length > 0) {
      setBellSchedule(
        rawBell.map((p: any, idx: number) => ({
          id: p.id || `eb_hyd_${idx}_${createPeriodRowId()}`,
          label: p.label ?? p.period ?? `Period ${idx + 1}`,
          time: p.time || '09:00 AM - 09:45 AM',
        }))
      );
    }

    if (Array.isArray(ac.gradeConfigs) && ac.gradeConfigs.length > 0) {
      setGradeRows(
        ac.gradeConfigs.map((g: any) => ({
          gradeName: String(g.gradeName || g.name || ''),
          category: g.category === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
          sectionsText: Array.isArray(g.sections) ? g.sections.join(', ') : String(g.sectionsText || 'A, B'),
          maxIntake: String(g.maxIntake ?? 40),
          medium: String(g.medium || bRec.mediumOfInstruction || 'English'),
          tuitionFee: g.tuitionFee === '' || g.tuitionFee === undefined || g.tuitionFee === null ? '' : String(g.tuitionFee),
          admissionFee: g.admissionFee === '' || g.admissionFee === undefined || g.admissionFee === null ? '' : String(g.admissionFee),
          transportFee: g.transportFee === '' || g.transportFee === undefined || g.transportFee === null ? '' : String(g.transportFee),
          libraryFee: g.libraryFee === '' || g.libraryFee === undefined || g.libraryFee === null ? '' : String(g.libraryFee),
        }))
      );
    } else if (Array.isArray(bRec.gradesOrCourses) && bRec.gradesOrCourses.length > 0) {
      const feeByGrade = new Map((bRec.feeStructures || []).map((f: any) => [f.gradeOrCourse, f]));
      setGradeRows(
        bRec.gradesOrCourses.map((g: any) => {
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
        })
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
      if (exists) return prev.filter((r) => r.gradeName !== gradeName);
      return [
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
      ];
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
      return [...next, ...collegeRows];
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
    setGradeRows((prev) => [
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
    ]);
    setCustomGrade('');
  };

  const applyDefaultsToAllGrades = () => {
    const secs = defSections.split(',').map((s) => s.trim()).filter(Boolean);
    const intakeNum = Number(defIntake);
    const tFee = defTuition.trim() === '' ? NaN : Number(defTuition);
    const aFee = defAdmission.trim() === '' ? NaN : Number(defAdmission);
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
    if (Number.isNaN(tFee) || tFee <= 0) {
      setErrorMsg('Bulk Defaults: Tuition Fee (₹) is required and must be greater than 0.');
      return;
    }
    if (Number.isNaN(aFee) || aFee < 0 || Number.isNaN(trFee) || trFee < 0 || Number.isNaN(lFee) || lFee < 0) {
      setErrorMsg('Bulk Defaults: Admission, Transport, and Library fees must be non-negative numbers.');
      return;
    }
    setErrorMsg(null);
    setGradeRows((prev) =>
      prev.map((r) => ({
        ...r,
        sectionsText: defSections,
        maxIntake: defIntake,
        medium: defMedium,
        tuitionFee: defTuition,
        admissionFee: defAdmission,
        transportFee: defTransport,
        libraryFee: defLibrary,
      }))
    );
    setSuccessMsg('Applied default sections, intake, medium & fees to all selected grades.');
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
    if (!/^\d{10}$/.test(adminPhone.replace(/\D/g, ''))) {
      setAdminNotice({ ok: false, text: '10-Digit Phone must be exactly 10 digits.' });
      return;
    }
    if (!adminPassword || adminPassword.length < 8) {
      setAdminNotice({ ok: false, text: 'Temporary Password must be at least 8 characters.' });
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
        phone: adminPhone.replace(/\D/g, ''),
        password: adminPassword,
      });
      if (res?.success) {
        setAdminNotice({ ok: true, text: `Branch Admin ${adminFullName.trim()} provisioned successfully.` });
        setAdminFullName('');
        setAdminEmail('');
        setAdminPhone('');
        setAdminPassword('');
        setAdminConfirmPassword('');
      } else {
        setAdminNotice({ ok: false, text: res?.message || 'Failed to provision Branch Admin.' });
      }
    } catch (err: any) {
      setAdminNotice({ ok: false, text: err?.message || 'Error provisioning Branch Admin.' });
    } finally {
      setProvisioningAdmin(false);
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
    if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) {
      setErrorMsg('Pincode must be a valid 6-digit number.');
      setActiveTab('IDENTITY');
      return;
    }
    if (phone.trim() && !/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
      setErrorMsg('Official Phone must be a valid 10-digit number.');
      setActiveTab('IDENTITY');
      return;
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
          bellSchedule,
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

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Location, Contact & Timings (IST)</Text>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>State / UT *</Text>
                      <Pressable
                        style={[styles.input, { justifyContent: 'center' }]}
                        onPress={() => {
                          setShowStateDropdown((v) => !v);
                          setShowCityDropdown(false);
                        }}
                      >
                        <Text style={{ fontSize: 13.5, color: stateName ? '#0F172A' : '#94A3B8' }}>
                          {stateName || 'Select State / UT...'}
                        </Text>
                      </Pressable>
                      {showStateDropdown && (
                        <View style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, backgroundColor: '#FFFFFF', marginTop: 4, padding: 8 }}>
                          <TextInput
                            style={[styles.input, webInputReset, { marginBottom: 6 }]}
                            placeholder="Search State or UT..."
                            placeholderTextColor="#94A3B8"
                            value={stateSearch}
                            onChangeText={setStateSearch}
                          />
                          <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled>
                            {INDIA_STATES_AND_UTS.filter((s) =>
                              s.name.toLowerCase().includes(stateSearch.trim().toLowerCase())
                            ).map((st) => (
                              <Pressable
                                key={st.name}
                                style={{ paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}
                                onPress={() => {
                                  setStateName(st.name);
                                  setCity('');
                                  setCitySearch('');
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
                    <View style={styles.col}>
                      <Text style={styles.label}>City *</Text>
                      <Pressable
                        disabled={!stateName}
                        style={[styles.input, { justifyContent: 'center', opacity: stateName ? 1 : 0.6 }]}
                        onPress={() => {
                          if (!stateName) return;
                          setShowCityDropdown((v) => !v);
                          setShowStateDropdown(false);
                        }}
                      >
                        <Text style={{ fontSize: 13.5, color: city ? '#0F172A' : '#94A3B8' }}>
                          {!stateName ? 'Select a state first' : city || 'Select City...'}
                        </Text>
                      </Pressable>
                      {showCityDropdown && stateName && (
                        <View style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, backgroundColor: '#FFFFFF', marginTop: 4, padding: 8 }}>
                          <TextInput
                            style={[styles.input, webInputReset, { marginBottom: 6 }]}
                            placeholder="Search city..."
                            placeholderTextColor="#94A3B8"
                            value={citySearch}
                            onChangeText={setCitySearch}
                          />
                          <ScrollView style={{ maxHeight: 150 }} nestedScrollEnabled>
                            {getCitiesForState(stateName)
                              .filter((c) => c.toLowerCase().includes(citySearch.trim().toLowerCase()))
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
                      <Text style={styles.label}>Pincode{address.trim() ? ' *' : ''}</Text>
                      <TextInput style={[styles.input, webInputReset]} value={pincode} onChangeText={(v) => setPincode(v.replace(/\D/g, '').slice(0, 6))} placeholder="e.g. 560066" placeholderTextColor="#94A3B8" keyboardType="numeric" maxLength={6} />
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
                        return (
                          <View key={bCode} style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 10, gap: 6 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
                              <Text style={styles.label}>{meta?.name || bCode} Licence / Affiliation Number *</Text>
                              {meta?.rangeNote ? <Text style={{ fontSize: 11, color: '#1D4ED8', fontWeight: '600' }}>{meta.rangeNote}</Text> : null}
                            </View>
                            <TextInput
                              style={[styles.input, webInputReset]}
                              value={boardLicences[bCode] || ''}
                              onChangeText={(v) => setBoardLicences((prev) => ({ ...prev, [bCode]: v }))}
                              placeholder={`e.g., ${bCode}-AFF-2026-001`}
                              placeholderTextColor="#94A3B8"
                            />
                            {meta && meta.category === 'SCHOOL' && maxG.length > 0 && (
                              <View style={styles.row2}>
                                <View style={styles.col}>
                                  <Text style={styles.label}>From Grade *</Text>
                                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                                    {maxG.map((g) => (
                                      <Pressable
                                        key={`eb-from-${bCode}-${g}`}
                                        onPress={() => {
                                          const fIdx = maxG.indexOf(g);
                                          const tIdx = maxG.indexOf(rng.toGrade);
                                          const updated = { fromGrade: g, toGrade: fIdx > tIdx ? g : rng.toGrade };
                                          const nextRanges = { ...boardRanges, [bCode]: updated };
                                          setBoardRanges(nextRanges);
                                          const elig = getEligibleGradesForBoardConfigs(
                                            boards.map((c) => ({ code: c, fromGrade: nextRanges[c]?.fromGrade, toGrade: nextRanges[c]?.toGrade })),
                                            institutionType
                                          );
                                          const allowedSet = new Set([...elig.schoolGrades, ...elig.puProgrammes, ...elig.degreeProgrammes]);
                                          setGradeRows((prev) => prev.filter((r) => allowedSet.has(r.gradeName) || (!SCHOOL_GRADES.includes(r.gradeName) && !PU_PROGRAMS.includes(r.gradeName))));
                                        }}
                                        style={[styles.miniChip, rng.fromGrade === g && styles.miniChipActive]}
                                      >
                                        <Text style={[styles.miniChipText, rng.fromGrade === g && styles.miniChipTextActive]}>{g}</Text>
                                      </Pressable>
                                    ))}
                                  </ScrollView>
                                </View>
                                <View style={styles.col}>
                                  <Text style={styles.label}>To Grade *</Text>
                                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                                    {maxG.map((g) => (
                                      <Pressable
                                        key={`eb-to-${bCode}-${g}`}
                                        onPress={() => {
                                          const fIdx = maxG.indexOf(rng.fromGrade);
                                          const tIdx = maxG.indexOf(g);
                                          const updated = { fromGrade: fIdx > tIdx ? g : rng.fromGrade, toGrade: g };
                                          const nextRanges = { ...boardRanges, [bCode]: updated };
                                          setBoardRanges(nextRanges);
                                          const elig = getEligibleGradesForBoardConfigs(
                                            boards.map((c) => ({ code: c, fromGrade: nextRanges[c]?.fromGrade, toGrade: nextRanges[c]?.toGrade })),
                                            institutionType
                                          );
                                          const allowedSet = new Set([...elig.schoolGrades, ...elig.puProgrammes, ...elig.degreeProgrammes]);
                                          setGradeRows((prev) => prev.filter((r) => allowedSet.has(r.gradeName) || (!SCHOOL_GRADES.includes(r.gradeName) && !PU_PROGRAMS.includes(r.gradeName))));
                                        }}
                                        style={[styles.miniChip, rng.toGrade === g && styles.miniChipActive]}
                                      >
                                        <Text style={[styles.miniChipText, rng.toGrade === g && styles.miniChipTextActive]}>{g}</Text>
                                      </Pressable>
                                    ))}
                                  </ScrollView>
                                </View>
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>

                {/* Grades & College Streams Selection */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Select Classes, Grades & College Programmes</Text>

                  {(institutionType === 'SCHOOL' || institutionType === 'MULTI_LEVEL') && (() => {
                    const elig = getEligibleGradesForBoardConfigs(
                      boards.map((c) => ({ code: c, fromGrade: boardRanges[c]?.fromGrade, toGrade: boardRanges[c]?.toGrade })),
                      institutionType
                    );
                    const allowedSchool = elig.schoolGrades;
                    return (
                      <>
                        <View style={[styles.chipRow, { marginBottom: 10 }]}>
                          {allowedSchool.includes('Nursery') && allowedSchool.includes('Grade 10') && (
                            <Pressable
                              onPress={() => selectGradeRange(allowedSchool.filter((g) => g !== 'Grade 11' && g !== 'Grade 12'))}
                              style={styles.quickPresetBtn}
                            >
                              <Text style={styles.quickPresetText}>Quick Select: Nursery – Grade 10</Text>
                            </Pressable>
                          )}
                          {allowedSchool.length > 0 && (
                            <Pressable onPress={() => selectGradeRange(allowedSchool)} style={styles.quickPresetBtn}>
                              <Text style={styles.quickPresetText}>Quick Select: All Eligible Grades</Text>
                            </Pressable>
                          )}
                          {allowedSchool.includes('Grade 1') && (
                            <Pressable
                              onPress={() => selectGradeRange(allowedSchool.filter((g) => !['Nursery', 'LKG', 'UKG', 'Grade 11', 'Grade 12'].includes(g)))}
                              style={styles.quickPresetBtn}
                            >
                              <Text style={styles.quickPresetText}>Grade 1 – Grade 10</Text>
                            </Pressable>
                          )}
                        </View>

                        <Text style={styles.subLabel}>School Grades (Bounded by Selected Boards & Ranges)</Text>
                        <View style={[styles.chipRow, { marginBottom: 12 }]}>
                          {allowedSchool.map((g) => {
                            const active = gradeRows.some((r) => r.gradeName === g);
                            return (
                              <Pressable
                                key={g}
                                onPress={() => toggleGrade(g, 'SCHOOL')}
                                style={[styles.miniChip, active && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{g}</Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </>
                    );
                  })()}

                  {(institutionType === 'PU_COLLEGE' || institutionType === 'MULTI_LEVEL') && (
                    <>
                      <Text style={styles.subLabel}>PU College Programmes</Text>
                      <View style={[styles.chipRow, { marginBottom: 12 }]}>
                        {(() => {
                          const merged = Array.from(
                            new Set([
                              ...PU_PROGRAMS,
                              ...gradeRows.map((r) => r.gradeName).filter((n) => /\bpuc\b/i.test(n))
                            ])
                          );
                          return merged.map((p) => {
                            const active = gradeRows.some((r) => r.gradeName.toLowerCase() === p.toLowerCase());
                            return (
                              <Pressable
                                key={p}
                                onPress={() => toggleGrade(p, 'COLLEGE')}
                                style={[styles.miniChip, active && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{p}</Text>
                              </Pressable>
                            );
                          });
                        })()}
                      </View>
                    </>
                  )}

                  {(institutionType === 'DEGREE_COLLEGE' || institutionType === 'MULTI_LEVEL') && (
                    <>
                      <Text style={styles.subLabel}>Degree / UG & PG Programmes</Text>
                      <View style={[styles.chipRow, { marginBottom: 12 }]}>
                        {(() => {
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
                          return merged.map((p) => {
                            const active = gradeRows.some((r) => r.gradeName.toLowerCase() === p.toLowerCase());
                            return (
                              <Pressable
                                key={p}
                                onPress={() => toggleGrade(p, 'COLLEGE')}
                                style={[styles.miniChip, active && styles.miniChipActive]}
                              >
                                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{p}</Text>
                              </Pressable>
                            );
                          });
                        })()}
                      </View>
                    </>
                  )}

                  <View style={[styles.row2, { alignItems: 'flex-end' }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.label}>Add Custom Grade / Stream</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g. B.Sc Data Science"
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
                      <Text style={styles.secondaryBtnText}>+ Add Grade/Course</Text>
                    </Pressable>
                  </View>
                  {customGradeHint ? (
                    <Text style={{ fontSize: 11, color: '#D97706', fontWeight: '600', marginTop: 4 }}>{customGradeHint}</Text>
                  ) : null}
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
                        <Text style={styles.defLabel}>Max Intake</Text>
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
                    <Pressable onPress={applyDefaultsToAllGrades} style={styles.applyDefaultsBtn}>
                      <Text style={styles.applyDefaultsBtnText}>Apply Defaults to All Selected Grades ({gradeRows.length})</Text>
                    </Pressable>
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginTop: 12 }}>
                    <View style={styles.tableWrap}>
                      <View style={styles.tableHeader}>
                        <Text style={[styles.th, { width: 140 }]}>Grade / Course</Text>
                        <Text style={[styles.th, { width: 100 }]}>Sections</Text>
                        <Text style={[styles.th, { width: 80 }]}>Intake</Text>
                        <Text style={[styles.th, { width: 95 }]}>Medium</Text>
                        <Text style={[styles.th, { width: 95 }]}>Tuition ₹</Text>
                        <Text style={[styles.th, { width: 95 }]}>Adm ₹</Text>
                        <Text style={[styles.th, { width: 95 }]}>Trans ₹</Text>
                        <Text style={[styles.th, { width: 95 }]}>Lib ₹</Text>
                        <Text style={[styles.th, { width: 60 }]}>Action</Text>
                      </View>
                      {gradeRows.length === 0 ? (
                        <Text style={styles.emptyTableText}>Select one or more grades/courses above to configure.</Text>
                      ) : (
                        gradeRows.map((row, idx) => (
                          <View key={row.gradeName} style={styles.tableRow}>
                            <Text style={[styles.tdName, { width: 140 }]}>{row.gradeName}</Text>
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 100 }]}
                              value={row.sectionsText}
                              onChangeText={(v) => updateGradeRow(idx, 'sectionsText', v)}
                            />
                            <TextInput
                              style={[styles.tdInput, webInputReset, { width: 80 }]}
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
                              onPress={() => setGradeRows((prev) => prev.filter((_, i) => i !== idx))}
                              style={styles.removeRowBtn}
                            >
                              <Text style={styles.removeRowText}>✕</Text>
                            </Pressable>
                          </View>
                        ))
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
                      periods={bellSchedule}
                      onChange={(next) => setBellSchedule(next as any)}
                    />
                  </View>
                </View>
              </>
            )}

            {activeTab === 'OPERATIONS' && (
              <>
                {/* Branch Admin Quick-Create */}
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Provision Branch Admin (Scoped to {code || branch.code})</Text>
                  <Text style={styles.helperText}>
                    Quickly create a dedicated Branch Admin login for this campus. Leave blank if already provisioned.
                  </Text>

                  {adminNotice ? (
                    <View style={[styles.inlineNotice, adminNotice.ok ? styles.inlineOk : styles.inlineErr]}>
                      <Text style={[styles.inlineNoticeText, adminNotice.ok ? { color: '#15803D' } : { color: '#B91C1C' }]}>
                        {adminNotice.text}
                      </Text>
                    </View>
                  ) : null}

                  <View style={[styles.row2, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admin Full Name</Text>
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
                      <Text style={styles.label}>Official Email</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={adminEmail}
                        onChangeText={setAdminEmail}
                        placeholder="admin.wfd@skanda.edu.in"
                        placeholderTextColor="#94A3B8"
                        autoCapitalize="none"
                        autoComplete="off"
                      />
                    </View>
                  </View>
                  <View style={[styles.row3, { marginTop: 10 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>10-Digit Phone</Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        value={adminPhone}
                        onChangeText={(v) => setAdminPhone(v.replace(/\D/g, '').slice(0, 10))}
                        placeholder="9845012345"
                        placeholderTextColor="#94A3B8"
                        keyboardType="phone-pad"
                        maxLength={10}
                        autoComplete="off"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Temporary Password</Text>
                      <PasswordInput
                        value={adminPassword}
                        onChangeText={setAdminPassword}
                        placeholder="Set strong password"
                        placeholderTextColor="#94A3B8"
                        autoComplete="new-password"
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Confirm Password</Text>
                      <PasswordInput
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
                    style={[styles.secondaryBtn, { marginTop: 12, alignSelf: 'flex-start' }]}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {provisioningAdmin ? 'Provisioning...' : '+ Create Branch Admin Account'}
                    </Text>
                  </Pressable>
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
            <Pressable onPress={onClose} style={styles.cancelBtn} disabled={saving}>
              <Text style={styles.cancelBtnText}>Close</Text>
            </Pressable>
            <Pressable onPress={handleSaveAll} disabled={saving} style={styles.saveBtn}>
              {saving ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Save All Changes</Text>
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
