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
  TouchableOpacity,
  View
} from 'react-native';
import { api } from '../services/api';
import { PasswordInput } from './PasswordInput';
import { DateInput } from './DateInput';
import { BellScheduleEditor } from './BellScheduleEditor';
import { FloatingSelect } from './FloatingSelect';
import { INDIA_STATES_AND_UTS, getCitiesForState } from '../constants/indiaStatesCities';
import {
  BOARD_DEFINITIONS,
  BoardConfigItem,
  getBoardsForInstitutionType,
  getEligibleGradesForBoardConfigs,
  getGradesForBoardCode,
  sortGradeNames,
  sortGradeRows,
  validateAcademicTerms,
  validateConsecutiveAcademicYear,
  AcademicTermInput
} from '../constants/branchRules';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';
type AdmissionStatusType = 'OPEN' | 'CLOSED';

export const CREATE_BRANCH_DRAFT_KEY = 'skanda_create_branch_draft_v1';

interface Props {
  visible: boolean;
  isFirstBranch?: boolean;
  createAsMainBranch?: boolean;
  mainBranches?: Array<{ id: string; name: string; code: string }>;
  initialParentBranchId?: string;
  initialStep?: 1 | 2 | 3;
  onStepChange?: (step: 1 | 2 | 3) => void;
  onClose: () => void;
  onCreated: (branch: any) => void;
}

const INSTITUTION_TYPES: Array<{ value: InstitutionType; label: string; desc: string }> = [
  { value: 'SCHOOL', label: 'School (K-12)', desc: 'Nursery to Grade 12' },
  { value: 'PU_COLLEGE', label: 'PU College', desc: 'Pre-University 1st & 2nd Year' },
  { value: 'DEGREE_COLLEGE', label: 'Degree College', desc: 'UG / PG Programmes' },
  { value: 'MULTI_LEVEL', label: 'Multi-Level Campus', desc: 'School + PU / Degree' }
];

const ADMISSION_STATUSES: Array<{ value: AdmissionStatusType; label: string }> = [
  { value: 'OPEN', label: 'Open' },
  { value: 'CLOSED', label: 'Closed' }
];

const START_TIME_IST_PRESETS = ['07:30 AM', '08:00 AM', '08:30 AM', '09:00 AM', '09:30 AM'];
const END_TIME_IST_PRESETS = ['02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM', '05:30 PM'];

const ACADEMIC_YEARS = [
  '2024-2025',
  '2025-2026',
  '2026-2027',
  '2027-2028',
  '2028-2029',
  '2029-2030',
  '2030-2031'
];

const FACILITY_OPTIONS = [
  'Library',
  'Computer Lab',
  'Science Labs',
  'School Transport',
  'Hostel Accommodation',
  'Sports Ground',
  'Smart Classrooms',
  'Medical Room',
  'CCTV Security',
  'Auditorium',
  'Cafeteria'
];

function sanitizeUserError(err: any, fallback: string): string {
  const raw = String(err?.message || err || '').trim();
  if (!raw || /prisma\.|invocation in|stack|node_modules|c:\\|\/src\//i.test(raw)) {
    return fallback;
  }
  return raw;
}

const PRESET_SCHOOL_GRADES = [
  'Nursery', 'LKG', 'UKG',
  'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6',
  'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'
];

const PRESET_PU_PROGRAMMES = [
  '1st PUC Science', '1st PUC Commerce', '1st PUC Arts',
  '2nd PUC Science', '2nd PUC Commerce', '2nd PUC Arts'
];

const PRESET_DEGREE_PROGRAMMES = [
  'B.Tech CSE', 'B.E.', 'BCA', 'B.Com', 'BBA', 'B.Sc', 'BA', 'MCA', 'MBA', 'M.Sc'
];

function isGradeAllowedForType(grade: string, instType: InstitutionType): boolean {
  if (instType === 'MULTI_LEVEL') return true;
  if (instType === 'SCHOOL') return PRESET_SCHOOL_GRADES.includes(grade);
  if (instType === 'PU_COLLEGE') {
    return PRESET_PU_PROGRAMMES.includes(grade) || /\bpuc\b/i.test(grade);
  }
  if (instType === 'DEGREE_COLLEGE') {
    return !PRESET_SCHOOL_GRADES.includes(grade) && !PRESET_PU_PROGRAMMES.includes(grade) && !/\bpuc\b/i.test(grade);
  }
  return true;
}

const DEFAULT_BELL_SCHEDULE = [
  { id: 'p_init_1', period: 'Period 1', time: '09:00 AM - 09:45 AM' },
  { id: 'p_init_2', period: 'Period 2', time: '09:45 AM - 10:30 AM' },
  { id: 'p_init_b1', period: 'Short Break', time: '10:30 AM - 10:45 AM' },
  { id: 'p_init_3', period: 'Period 3', time: '10:45 AM - 11:30 AM' }
];

function parseIstToMinutes(raw: string): number | null {
  const s = String(raw || '').trim();
  const match = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let h = Number(match[1]);
  const m = Number(match[2]);
  const ampm = match[3].toUpperCase();
  if (h < 1 || h > 12 || m < 0 || m > 59) return null;
  if (ampm === 'AM' && h === 12) h = 0;
  if (ampm === 'PM' && h !== 12) h += 12;
  return h * 60 + m;
}

const webInputReset = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export function SuperAdminWizardModal({
  visible,
  isFirstBranch = false,
  createAsMainBranch = false,
  mainBranches = [],
  initialParentBranchId,
  initialStep,
  onStepChange,
  onClose,
  onCreated,
}: Props) {
  const defaultParentBranchId = initialParentBranchId || mainBranches[0]?.id || '';
  const isMainCreation = createAsMainBranch || isFirstBranch;
  const wizardScrollRef = useRef<ScrollView>(null);
  const [step, setStep] = useState<1 | 2 | 3>(initialStep || 1);
  const hydratedDraftRef = useRef(false);

  useEffect(() => {
    if (!visible) return;
    requestAnimationFrame(() => {
      wizardScrollRef.current?.scrollTo({ y: 0, animated: false });
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const node = wizardScrollRef.current as any;
        if (node && typeof node.scrollTop === 'number') node.scrollTop = 0;
      }
    });
  }, [step, visible]);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState<1 | 2 | 3>(1);
  const [createdBranchId, setCreatedBranchId] = useState<string | null>(null);
  const [parentBranchId, setParentBranchId] = useState(defaultParentBranchId);

  // Step 1: Core Campus Identity, Location, Contact & IST Timings (UC-BR-01)
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [campusActive, setCampusActive] = useState(true);
  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [openGradeDropdown, setOpenGradeDropdown] = useState<string | null>(null);
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [startTime, setStartTime] = useState('08:30 AM');
  const [endTime, setEndTime] = useState('03:30 PM');
  const [activeAcademicYear, setActiveAcademicYear] = useState('2026-2027');
  const [showYearDropdown, setShowYearDropdown] = useState(false);
  const [admissionStatus, setAdmissionStatus] = useState<AdmissionStatusType>('OPEN');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  // Step 2: Boards, Grade Ranges, Courses, Fees, Calendar & Bell Schedule (UC-BR-02)
  const [selectedBoards, setSelectedBoards] = useState<string[]>(['CBSE']);
  const [boardConfigs, setBoardConfigs] = useState<Record<string, { licenceNumber: string; fromGrade: string; toGrade: string }>>({
    CBSE: { licenceNumber: '', fromGrade: 'Nursery', toGrade: 'Grade 12' }
  });
  const [selectedGrades, setSelectedGrades] = useState<string[]>([]);
  const [checkedGradeNames, setCheckedGradeNames] = useState<string[]>([]);
  const [gradeSelectionTouched, setGradeSelectionTouched] = useState(false);
  const [customGradeInput, setCustomGradeInput] = useState('');
  const [bulkSections, setBulkSections] = useState('');
  const [bulkIntake, setBulkIntake] = useState('');
  const [bulkMedium, setBulkMedium] = useState('');
  const [bulkTuition, setBulkTuition] = useState('');
  const [bulkAdmission, setBulkAdmission] = useState('');
  const [bulkTransport, setBulkTransport] = useState('');
  const [bulkLibrary, setBulkLibrary] = useState('');
  const [bulkFeeError, setBulkFeeError] = useState<string | null>(null);
  const [gradeConfigs, setGradeConfigs] = useState<any[]>([]);
  const [workingDays, setWorkingDays] = useState<'MON_FRI' | 'MON_SAT'>('MON_SAT');
  const [termStructure, setTermStructure] = useState<'2_TERMS' | '3_TERMS'>('2_TERMS');
  const [terms, setTerms] = useState<AcademicTermInput[]>([
    { label: 'Term 1', startDate: '2026-06-01', endDate: '2026-10-15' },
    { label: 'Term 2', startDate: '2026-11-01', endDate: '2027-03-31' },
    { label: 'Term 3', startDate: '', endDate: '' }
  ]);
  const [preSchoolPeriods, setPreSchoolPeriods] = useState<Array<{ id: string; period?: string; label?: string; time: string }>>([]);
  const [gradePeriods, setGradePeriods] = useState<Array<{ id: string; period?: string; label?: string; time: string }>>(DEFAULT_BELL_SCHEDULE);
  const [bellIntervalMinutes, setBellIntervalMinutes] = useState<number>(45);

  // Step 3: Operational Policies, Communication, Facilities & Branch Admin (UC-BR-03)
  const [receiptPrefix, setReceiptPrefix] = useState('');
  const [lateFeeRule, setLateFeeRule] = useState('₹50/day after 10th of due month');
  const [installmentSchedule, setInstallmentSchedule] = useState('TERM_WISE');
  const [attendanceMode, setAttendanceMode] = useState('DAILY');
  const [gradingScale, setGradingScale] = useState('CBSE_CGPA');
  const [examHallTicketRules, setExamHallTicketRules] = useState('Minimum 75% attendance & fee clearance required.');
  const [whatsappTag, setWhatsappTag] = useState('');
  const [defaultEmailSignature, setDefaultEmailSignature] = useState('');
  const [facilities, setFacilities] = useState<string[]>(['Library', 'Smart Classrooms']);
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [provisioningAdmin, setProvisioningAdmin] = useState(false);
  const [provisionedAdmins, setProvisionedAdmins] = useState<Array<{ fullName: string; email: string; phone: string }>>([]);
  const [adminInlineMsg, setAdminInlineMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowStateDropdown(false);
        setShowCityDropdown(false);
        setShowYearDropdown(false);
        setOpenGradeDropdown(null);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!visible) return;
    setParentBranchId(defaultParentBranchId);
  }, [visible, defaultParentBranchId]);

  const resetForm = () => {
    setStep(1);
    setMaxUnlockedStep(1);
    setCreatedBranchId(null);
    setParentBranchId(defaultParentBranchId);
    setName('');
    setCode('');
    setCampusActive(true);
    setInstitutionType('SCHOOL');
    setCity('');
    setStateName('');
    setShowStateDropdown(false);
    setShowCityDropdown(false);
    setOpenGradeDropdown(null);
    setPincode('');
    setAddress('');
    setPhone('');
    setBranchEmail('');
    setStartTime('08:30 AM');
    setEndTime('03:30 PM');
    setActiveAcademicYear('2026-2027');
    setShowYearDropdown(false);
    setAdmissionStatus('OPEN');
    setFieldErrors({});
    setShowDiscardConfirm(false);
    setSelectedBoards(['CBSE']);
    setBoardConfigs({ CBSE: { licenceNumber: '', fromGrade: 'Nursery', toGrade: 'Grade 12' } });
    setSelectedGrades([]);
    setCheckedGradeNames([]);
    setGradeSelectionTouched(false);
    setCustomGradeInput('');
    setBulkSections('');
    setBulkIntake('');
    setBulkMedium('');
    setBulkTuition('');
    setBulkAdmission('');
    setBulkTransport('');
    setBulkLibrary('');
    setBulkFeeError(null);
    setGradeConfigs([]);
    setWorkingDays('MON_SAT');
    setTermStructure('2_TERMS');
    setTerms([
      { label: 'Term 1', startDate: '2026-06-01', endDate: '2026-10-15' },
      { label: 'Term 2', startDate: '2026-11-01', endDate: '2027-03-31' },
      { label: 'Term 3', startDate: '', endDate: '' }
    ]);
    setPreSchoolPeriods([]);
    setGradePeriods(DEFAULT_BELL_SCHEDULE);
    setBellIntervalMinutes(45);
    setReceiptPrefix('');
    setLateFeeRule('₹50/day after 10th of due month');
    setInstallmentSchedule('TERM_WISE');
    setAttendanceMode('DAILY');
    setGradingScale('CBSE_CGPA');
    setExamHallTicketRules('Minimum 75% attendance & fee clearance required.');
    setWhatsappTag('');
    setDefaultEmailSignature('');
    setFacilities(['Library', 'Smart Classrooms']);
    setAdminFullName('');
    setAdminEmail('');
    setAdminPhone('');
    setAdminPassword('');
    setAdminConfirmPassword('');
    setProvisioningAdmin(false);
    setProvisionedAdmins([]);
    setAdminInlineMsg(null);
    setErrorMsg(null);
  };

  const hasUnsavedChanges = Boolean(
    createdBranchId ||
    name.trim() ||
    code.trim() ||
    stateName ||
    city ||
    pincode.trim() ||
    address.trim() ||
    phone.trim() ||
    branchEmail.trim() ||
    adminFullName.trim() ||
    adminEmail.trim() ||
    adminPhone.trim()
  );

  const clearDraftStorage = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.removeItem(CREATE_BRANCH_DRAFT_KEY);
      } catch {}
    }
  };

  useEffect(() => {
    if (!visible) {
      hydratedDraftRef.current = false;
      return;
    }
    if (hydratedDraftRef.current) return;
    hydratedDraftRef.current = true;
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        const raw = window.sessionStorage.getItem(CREATE_BRANCH_DRAFT_KEY);
        if (raw) {
          const d = JSON.parse(raw);
          if (d && typeof d === 'object' && Boolean(d.createAsMainBranch) === isMainCreation) {
            if (initialStep) setStep(initialStep);
            else if (d.step === 1 || d.step === 2 || d.step === 3) setStep(d.step);
            if (d.maxUnlockedStep === 1 || d.maxUnlockedStep === 2 || d.maxUnlockedStep === 3) {
              setMaxUnlockedStep(d.maxUnlockedStep);
            }
            if (d.createdBranchId !== undefined) setCreatedBranchId(d.createdBranchId);
            if (typeof d.name === 'string') setName(d.name);
            if (typeof d.code === 'string') setCode(d.code);
            if (typeof d.parentBranchId === 'string') setParentBranchId(d.parentBranchId);
            if (typeof d.campusActive === 'boolean') setCampusActive(d.campusActive);
            if (d.institutionType) setInstitutionType(d.institutionType);
            if (typeof d.city === 'string') setCity(d.city);
            if (typeof d.stateName === 'string') setStateName(d.stateName);
            if (typeof d.pincode === 'string') setPincode(d.pincode);
            if (typeof d.address === 'string') setAddress(d.address);
            if (typeof d.phone === 'string') setPhone(d.phone);
            if (typeof d.branchEmail === 'string') setBranchEmail(d.branchEmail);
            if (typeof d.startTime === 'string') setStartTime(d.startTime);
            if (typeof d.endTime === 'string') setEndTime(d.endTime);
            if (typeof d.activeAcademicYear === 'string') setActiveAcademicYear(d.activeAcademicYear);
            if (d.admissionStatus === 'OPEN' || d.admissionStatus === 'CLOSED') setAdmissionStatus(d.admissionStatus);
            if (Array.isArray(d.selectedBoards)) setSelectedBoards(d.selectedBoards);
            if (d.boardConfigs && typeof d.boardConfigs === 'object') setBoardConfigs(d.boardConfigs);
            const restoredGrades = Array.isArray(d.selectedGrades) ? sortGradeNames(d.selectedGrades) : [];
            const legacyDefaultGrades = ['Grade 1', 'Grade 2', 'Grade 3'];
            const isLegacyDefaultSelection =
              d.gradeSelectionTouched !== true &&
              restoredGrades.length === legacyDefaultGrades.length &&
              legacyDefaultGrades.every((grade) => restoredGrades.includes(grade));
            const shouldRestoreGradeSelection = d.gradeSelectionTouched === true || (restoredGrades.length > 0 && !isLegacyDefaultSelection);
            if (Array.isArray(d.selectedGrades)) setSelectedGrades(shouldRestoreGradeSelection ? restoredGrades : []);
            if (Array.isArray(d.checkedGradeNames)) {
              setCheckedGradeNames(shouldRestoreGradeSelection ? sortGradeNames(d.checkedGradeNames) : []);
            }
            setGradeSelectionTouched(shouldRestoreGradeSelection);
            if (typeof d.bulkSections === 'string') setBulkSections(d.bulkSections);
            if (typeof d.bulkIntake === 'string') setBulkIntake(d.bulkIntake);
            if (typeof d.bulkMedium === 'string') setBulkMedium(d.bulkMedium);
            if (typeof d.bulkTuition === 'string') setBulkTuition(d.bulkTuition);
            if (typeof d.bulkAdmission === 'string') setBulkAdmission(d.bulkAdmission);
            if (typeof d.bulkTransport === 'string') setBulkTransport(d.bulkTransport);
            if (typeof d.bulkLibrary === 'string') setBulkLibrary(d.bulkLibrary);
            if (Array.isArray(d.gradeConfigs)) {
              setGradeConfigs(shouldRestoreGradeSelection ? sortGradeRows(d.gradeConfigs) : []);
            }
            if (d.workingDays === 'MON_FRI' || d.workingDays === 'MON_SAT') setWorkingDays(d.workingDays);
            if (d.termStructure === '2_TERMS' || d.termStructure === '3_TERMS') setTermStructure(d.termStructure);
            if (Array.isArray(d.terms)) setTerms(d.terms);
            if (Array.isArray(d.preSchoolPeriods)) setPreSchoolPeriods(d.preSchoolPeriods);
            if (Array.isArray(d.gradePeriods)) setGradePeriods(d.gradePeriods);
            else if (Array.isArray(d.bellSchedule)) setGradePeriods(d.bellSchedule);
            if (typeof d.bellIntervalMinutes === 'number') setBellIntervalMinutes(d.bellIntervalMinutes);
            if (typeof d.receiptPrefix === 'string') setReceiptPrefix(d.receiptPrefix);
            if (typeof d.lateFeeRule === 'string') setLateFeeRule(d.lateFeeRule);
            if (typeof d.installmentSchedule === 'string') setInstallmentSchedule(d.installmentSchedule);
            if (typeof d.attendanceMode === 'string') setAttendanceMode(d.attendanceMode);
            if (typeof d.gradingScale === 'string') setGradingScale(d.gradingScale);
            if (typeof d.examHallTicketRules === 'string') setExamHallTicketRules(d.examHallTicketRules);
            if (typeof d.whatsappTag === 'string') setWhatsappTag(d.whatsappTag);
            if (typeof d.defaultEmailSignature === 'string') setDefaultEmailSignature(d.defaultEmailSignature);
            if (Array.isArray(d.facilities)) setFacilities(d.facilities);
            if (Array.isArray(d.provisionedAdmins)) setProvisionedAdmins(d.provisionedAdmins);
            if (typeof d.adminFullName === 'string') setAdminFullName(d.adminFullName);
            if (typeof d.adminEmail === 'string') setAdminEmail(d.adminEmail);
            if (typeof d.adminPhone === 'string') setAdminPhone(d.adminPhone);
          }
        }
      } catch {}
    }
  }, [visible, isMainCreation]);

  useEffect(() => {
    if (!visible) return;
    onStepChange?.(step);
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
      try {
        window.sessionStorage.setItem(
          CREATE_BRANCH_DRAFT_KEY,
          JSON.stringify({
            step,
            createAsMainBranch: isMainCreation,
            maxUnlockedStep,
            createdBranchId,
            parentBranchId,
            name,
            code,
            campusActive,
            institutionType,
            city,
            stateName,
            pincode,
            address,
            phone,
            branchEmail,
            startTime,
            endTime,
            activeAcademicYear,
            admissionStatus,
            selectedBoards,
            boardConfigs,
            selectedGrades,
            checkedGradeNames,
            gradeSelectionTouched,
            bulkSections,
            bulkIntake,
            bulkMedium,
            bulkTuition,
            bulkAdmission,
            bulkTransport,
            bulkLibrary,
            gradeConfigs,
            workingDays,
            termStructure,
            terms,
            preSchoolPeriods,
            gradePeriods,
            bellIntervalMinutes,
            receiptPrefix,
            lateFeeRule,
            installmentSchedule,
            attendanceMode,
            gradingScale,
            examHallTicketRules,
            whatsappTag,
            defaultEmailSignature,
            facilities,
            provisionedAdmins,
            adminFullName,
            adminEmail,
            adminPhone,
          })
        );
      } catch {}
    }
  }, [
    visible,
    isMainCreation,
    step,
    maxUnlockedStep,
    createdBranchId,
    parentBranchId,
    name,
    code,
    campusActive,
    institutionType,
    city,
    stateName,
    pincode,
    address,
    phone,
    branchEmail,
    startTime,
    endTime,
    activeAcademicYear,
    admissionStatus,
    selectedBoards,
    boardConfigs,
    selectedGrades,
    checkedGradeNames,
    gradeSelectionTouched,
    bulkSections,
    bulkIntake,
    bulkMedium,
    bulkTuition,
    bulkAdmission,
    bulkTransport,
    bulkLibrary,
    gradeConfigs,
    workingDays,
    termStructure,
    terms,
    preSchoolPeriods,
    gradePeriods,
    bellIntervalMinutes,
    receiptPrefix,
    lateFeeRule,
    installmentSchedule,
    attendanceMode,
    gradingScale,
    examHallTicketRules,
    whatsappTag,
    defaultEmailSignature,
    facilities,
    provisionedAdmins,
    adminFullName,
    adminEmail,
    adminPhone,
  ]);

  const handleClose = () => {
    if (submitting || provisioningAdmin) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
      return;
    }
    clearDraftStorage();
    resetForm();
    onClose();
  };

  const confirmDiscardAndClose = () => {
    setShowDiscardConfirm(false);
    clearDraftStorage();
    resetForm();
    onClose();
  };

  const handleCodeChange = (val: string) => {
    const cleaned = val.toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');
    setCode(cleaned);
    if (fieldErrors.code) setFieldErrors((p) => ({ ...p, code: '' }));
  };

  const availableBoardsForType = useMemo(
    () => getBoardsForInstitutionType(institutionType),
    [institutionType]
  );

  const activeBoardConfigsList: BoardConfigItem[] = useMemo(
    () =>
      selectedBoards.map((bCode) => {
        const def = BOARD_DEFINITIONS.find((b) => b.code === bCode);
        const cfg = boardConfigs[bCode];
        const maxG = def?.maxGrades || [];
        return {
          code: bCode,
          name: def?.name || bCode,
          licenceNumber: String(cfg?.licenceNumber || '').trim(),
          fromGrade: cfg?.fromGrade || maxG[0] || '',
          toGrade: cfg?.toGrade || maxG[maxG.length - 1] || ''
        };
      }),
    [selectedBoards, boardConfigs]
  );

  const eligibleByBoard = useMemo(
    () => getEligibleGradesForBoardConfigs(activeBoardConfigsList, institutionType),
    [activeBoardConfigsList, institutionType]
  );

  const pruneOutOfRangeGrades = (nextBoards: string[], nextConfigs: typeof boardConfigs, nextInstType: InstitutionType) => {
    const list = nextBoards.map((bCode) => {
      const def = BOARD_DEFINITIONS.find((b) => b.code === bCode);
      const cfg = nextConfigs[bCode];
      const maxG = def?.maxGrades || [];
      return {
        code: bCode,
        fromGrade: cfg?.fromGrade || maxG[0] || '',
        toGrade: cfg?.toGrade || maxG[maxG.length - 1] || ''
      };
    });
    const nextEligible = getEligibleGradesForBoardConfigs(list, nextInstType);
    const allowedSet = new Set([
      ...nextEligible.schoolGrades,
      ...nextEligible.puProgrammes,
      ...nextEligible.degreeProgrammes
    ]);
    setSelectedGrades((curr) => {
      const pruned = sortGradeNames(
        curr.filter((g) => allowedSet.has(g) || (!PRESET_SCHOOL_GRADES.includes(g) && !PRESET_PU_PROGRAMMES.includes(g)))
      );
      syncGradeConfigsFromSelection(pruned);
      return pruned;
    });
  };

  const toggleBoard = (boardCode: string) => {
    const isRemoving = selectedBoards.includes(boardCode);
    const nextBoards = isRemoving ? selectedBoards.filter((b) => b !== boardCode) : [...selectedBoards, boardCode];
    const nextConfigs = { ...boardConfigs };
    if (!isRemoving && !nextConfigs[boardCode]) {
      const maxG = getGradesForBoardCode(boardCode);
      nextConfigs[boardCode] = {
        licenceNumber: '',
        fromGrade: maxG[0] || '',
        toGrade: maxG[maxG.length - 1] || ''
      };
    }
    setSelectedBoards(nextBoards);
    setBoardConfigs(nextConfigs);
    pruneOutOfRangeGrades(nextBoards, nextConfigs, institutionType);
  };

  const updateBoardRange = (boardCode: string, key: 'fromGrade' | 'toGrade', value: string) => {
    const maxG = getGradesForBoardCode(boardCode);
    const curr = boardConfigs[boardCode] || { licenceNumber: '', fromGrade: maxG[0] || '', toGrade: maxG[maxG.length - 1] || '' };
    const updated = { ...curr, [key]: value };
    const fromIdx = maxG.indexOf(updated.fromGrade);
    const toIdx = maxG.indexOf(updated.toGrade);
    if (fromIdx !== -1 && toIdx !== -1 && fromIdx > toIdx) {
      if (key === 'fromGrade') updated.toGrade = value;
      else updated.fromGrade = value;
    }
    const nextConfigs = { ...boardConfigs, [boardCode]: updated };
    setBoardConfigs(nextConfigs);
    setOpenGradeDropdown(null);
    setGradeSelectionTouched(true);

    // Auto-tick all grades in the selected From-To range while pruning out-of-range grades
    const fIdx = maxG.indexOf(updated.fromGrade);
    const tIdx = maxG.indexOf(updated.toGrade);
    const rangeGrades = fIdx !== -1 && tIdx !== -1 && fIdx <= tIdx ? maxG.slice(fIdx, tIdx + 1) : [];
    const list = selectedBoards.map((b) => {
      const cfg = nextConfigs[b];
      const mg = getGradesForBoardCode(b);
      return { code: b, fromGrade: cfg?.fromGrade || mg[0] || '', toGrade: cfg?.toGrade || mg[mg.length - 1] || '' };
    });
    const nextEligible = getEligibleGradesForBoardConfigs(list, institutionType);
    const allowedSet = new Set([...nextEligible.schoolGrades, ...nextEligible.puProgrammes, ...nextEligible.degreeProgrammes]);
    setSelectedGrades((currGrades) => {
      const kept = currGrades.filter((g) => allowedSet.has(g) || (!PRESET_SCHOOL_GRADES.includes(g) && !PRESET_PU_PROGRAMMES.includes(g)));
      const merged = sortGradeNames(Array.from(new Set([...kept, ...rangeGrades])));
      syncGradeConfigsFromSelection(merged);
      return merged;
    });
  };

  const toggleGrade = (gradeName: string) => {
    setGradeSelectionTouched(true);
    setSelectedGrades((prev) => {
      const next = sortGradeNames(prev.includes(gradeName) ? prev.filter((g) => g !== gradeName) : [...prev, gradeName]);
      syncGradeConfigsFromSelection(next);
      return next;
    });
  };

  const displayedPuProgrammes = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRESET_PU_PROGRAMMES,
          ...selectedGrades.filter((g) => /\bpuc\b/i.test(g))
        ])
      ),
    [selectedGrades]
  );

  const displayedDegreeProgrammes = useMemo(
    () =>
      Array.from(
        new Set([
          ...PRESET_DEGREE_PROGRAMMES,
          ...selectedGrades.filter(
            (g) => !PRESET_SCHOOL_GRADES.includes(g) && !PRESET_PU_PROGRAMMES.includes(g) && !/\bpuc\b/i.test(g)
          )
        ])
      ),
    [selectedGrades]
  );

  const handleInstitutionTypeChange = (nextType: InstitutionType) => {
    setInstitutionType(nextType);
    const allowedBoards = getBoardsForInstitutionType(nextType).map((b) => b.code);
    const nextBoards = selectedBoards.filter((b) => allowedBoards.includes(b));
    const finalBoards = nextBoards.length > 0 ? nextBoards : [allowedBoards[0]];
    const nextConfigs = { ...boardConfigs };
    for (const b of finalBoards) {
      if (!nextConfigs[b]) {
        const maxG = getGradesForBoardCode(b);
        nextConfigs[b] = { licenceNumber: '', fromGrade: maxG[0] || '', toGrade: maxG[maxG.length - 1] || '' };
      }
    }
    setSelectedBoards(finalBoards);
    setBoardConfigs(nextConfigs);
    pruneOutOfRangeGrades(finalBoards, nextConfigs, nextType);
  };

  const handleAddCustomGrade = () => {
    const clean = customGradeInput.trim();
    if (!clean) return;
    if (!selectedGrades.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      setGradeSelectionTouched(true);
      const next = sortGradeNames([...selectedGrades, clean]);
      setSelectedGrades(next);
      syncGradeConfigsFromSelection(next);
    }
    setCustomGradeInput('');
  };

  const syncGradeConfigsFromSelection = (gradesList: string[]) => {
    setGradeConfigs((prev) => {
      const existingMap = new Map(prev.map((gc) => [gc.gradeName, gc]));
      return sortGradeNames(gradesList).map((g) => {
        if (existingMap.has(g)) return existingMap.get(g);
        const isCollege = !PRESET_SCHOOL_GRADES.includes(g);
        return {
          gradeName: g,
          category: isCollege ? 'COLLEGE' : 'SCHOOL',
          sections: bulkSections.split(',').map((s) => s.trim()).filter(Boolean),
          maxIntake: bulkIntake.trim() ? Number(bulkIntake) : '',
          medium: bulkMedium.trim() || '',
          tuitionFee: bulkTuition !== '' ? Number(bulkTuition) : '',
          admissionFee: bulkAdmission !== '' ? Number(bulkAdmission) : '',
          transportFee: bulkTransport !== '' ? Number(bulkTransport) : '',
          libraryFee: bulkLibrary !== '' ? Number(bulkLibrary) : ''
        };
      });
    });
  };

  const validateStep1Fields = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!createAsMainBranch && !isFirstBranch && mainBranches.length > 0 && !parentBranchId) {
      errs.parentBranchId = 'Select the MAIN branch that owns this sub branch.';
    }
    if (!name.trim()) errs.name = 'Branch Name is required.';
    else if (name.trim().length < 2) errs.name = 'Branch Name must be at least 2 characters.';
    if (!code.trim() || !/^[A-Z0-9-]+$/.test(code.trim()) || code.trim().length < 2) {
      errs.code = 'Branch Code must be at least 2 uppercase letters, numbers, or hyphens (e.g. VID001).';
    }
    const yearErr = validateConsecutiveAcademicYear(activeAcademicYear);
    if (yearErr) errs.activeAcademicYear = yearErr;
    if (!stateName.trim()) errs.state = 'State / UT is required.';
    if (!city.trim()) errs.city = 'City is required.';
    if (address.trim().length > 500) errs.address = 'Address must be 500 characters or fewer.';
    if (address.trim() && !pincode.trim()) errs.pincode = '6-digit Pincode is required when address is entered.';
    else if (pincode.trim() && !/^\d{6}$/.test(pincode.trim())) errs.pincode = 'Pincode must be a valid 6-digit number.';
    if (phone.trim()) {
      const digits = phone.replace(/\D/g, '');
      if (!/^[2-9]\d{9}$/.test(digits) || /^(\d)\1{9}$/.test(digits)) {
        errs.phone = 'Enter a valid 10-digit Official Phone (no repeating dummy digits).';
      }
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(branchEmail.trim())) {
      errs.branchEmail = 'Please enter a valid Branch Email address.';
    }
    const sMins = parseIstToMinutes(startTime);
    const eMins = parseIstToMinutes(endTime);
    if (sMins === null || eMins === null || eMins <= sMins) {
      errs.timings = 'End Time (IST) must be strictly later than Start Time (IST).';
    }
    return errs;
  };

  const handleSaveStep1 = async () => {
    setErrorMsg(null);
    const errs = validateStep1Fields();
    setFieldErrors(errs);
    if (Object.keys(errs).length > 0) {
      setErrorMsg(Object.values(errs)[0]);
      return;
    }

    setSubmitting(true);
    try {
      const cleanCode = code.trim().toUpperCase();
      const checkRes = await api.checkBranchCode(cleanCode, createdBranchId || undefined);
      if (checkRes && checkRes.available === false) {
        const msg = checkRes.message || `Branch Code "${cleanCode}" is already taken.`;
        setFieldErrors((p) => ({ ...p, code: msg }));
        setErrorMsg(msg);
        setSubmitting(false);
        return;
      }

      const payload = {
        name: name.trim(),
        code: cleanCode,
        isMainBranch: createAsMainBranch || isFirstBranch,
        parentBranchId: createAsMainBranch || isFirstBranch ? undefined : parentBranchId || undefined,
        campusActive,
        isActive: campusActive,
        institutionType,
        city: city.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
        address: address.trim(),
        phone: phone.replace(/\D/g, ''),
        branchEmail: branchEmail.trim().toLowerCase(),
        email: branchEmail.trim().toLowerCase(),
        startTime: startTime.trim(),
        endTime: endTime.trim(),
        campusTimings: `${startTime.trim()} - ${endTime.trim()} IST`,
        activeAcademicYear: activeAcademicYear.trim(),
        admissionStatus
      };

      let branchId = createdBranchId;
      if (!branchId) {
        const res = await api.createBranch(payload);
        const newBranchId = res?.branch?.id || res?.id;
        if (!res?.success || !newBranchId) {
          setErrorMsg(sanitizeUserError(res?.message, 'Failed to save Step 1.'));
          setSubmitting(false);
          return;
        }
        branchId = newBranchId;
        setCreatedBranchId(branchId);
      } else {
        const res = await api.updateBranch(branchId, payload);
        if (!res?.success) {
          setErrorMsg(sanitizeUserError(res?.message, 'Failed to update Step 1.'));
          setSubmitting(false);
          return;
        }
      }

      syncGradeConfigsFromSelection(selectedGrades);
      const yearShort = activeAcademicYear.replace(/20(\d{2})-20(\d{2})/, '$1$2').slice(0, 4) || '2627';
      if (!receiptPrefix) setReceiptPrefix(`${cleanCode}-${yearShort}-`);
      if (!whatsappTag) setWhatsappTag(cleanCode);

      setMaxUnlockedStep((prev) => (prev < 2 ? 2 : prev));
      setStep(2);
    } catch (e: any) {
      setErrorMsg(sanitizeUserError(e, 'Failed to save Step 1.'));
    } finally {
      setSubmitting(false);
    }
  };

  const validateStep2 = (): string | null => {
    if (selectedBoards.length === 0) return 'Select at least one Board / Affiliation.';
    for (const b of activeBoardConfigsList) {
      if (!b.licenceNumber) {
        return `Please enter the Licence / Affiliation Number for ${b.name}.`;
      }
      const maxG = getGradesForBoardCode(b.code);
      if (maxG.length > 0) {
        const fIdx = maxG.indexOf(b.fromGrade);
        const tIdx = maxG.indexOf(b.toGrade);
        if (fIdx === -1 || tIdx === -1 || fIdx > tIdx) {
          return `Invalid From/To Grade range for ${b.name}. Ensure From Grade <= To Grade.`;
        }
      }
    }
    if (selectedGrades.length === 0) return 'Select at least one Class, Grade, or College Programme.';
    if (gradeConfigs.length === 0) return 'Configure at least one Grade / Course row.';
    for (const gc of gradeConfigs) {
      const secs = Array.isArray(gc.sections)
        ? gc.sections
        : String(gc.sections || '').split(',').map((s: string) => s.trim()).filter(Boolean);
      if (secs.length === 0) return `Sections cannot be empty for ${gc.gradeName}.`;
      if (!gc.maxIntake || !Number.isInteger(Number(gc.maxIntake)) || Number(gc.maxIntake) < 1 || Number(gc.maxIntake) > 500) {
        return `Max Intake for ${gc.gradeName} must be a whole number between 1 and 500.`;
      }
      if (!String(gc.medium || '').trim()) return `Medium of instruction is required for ${gc.gradeName}.`;
      const tuitionVal = gc.tuitionFee === '' || gc.tuitionFee === undefined ? 0 : Number(gc.tuitionFee);
      const admVal = gc.admissionFee === '' || gc.admissionFee === undefined ? 0 : Number(gc.admissionFee);
      if (Number.isNaN(tuitionVal) || tuitionVal < 0) {
        return `Tuition Fee (₹) for ${gc.gradeName} must be 0 or greater.`;
      }
      if (Number.isNaN(admVal) || admVal < 0) {
        return `Admission Fee (₹) for ${gc.gradeName} must be 0 or greater.`;
      }
      const trVal = gc.transportFee === '' || gc.transportFee === undefined ? 0 : Number(gc.transportFee);
      const libVal = gc.libraryFee === '' || gc.libraryFee === undefined ? 0 : Number(gc.libraryFee);
      if (Number.isNaN(trVal) || trVal < 0) {
        return `Transport Fee (₹) for ${gc.gradeName} must be 0 or greater.`;
      }
      if (Number.isNaN(libVal) || libVal < 0) {
        return `Library Fee (₹) for ${gc.gradeName} must be 0 or greater.`;
      }
    }
    const termErr = validateAcademicTerms(termStructure, terms);
    if (termErr) return termErr;
    if ([...preSchoolPeriods, ...gradePeriods].some((b) => !(b.period ?? b.label ?? '').trim() || !b.time.trim())) {
      return 'Every Bell Schedule row must have a Period Label and 12-hour IST timing.';
    }
    return null;
  };

  const wizardGradeRangeLabel = (() => {
    const nums = selectedGrades
      .map((g) => {
        const m = String(g || '').match(/^Grade\s+(\d+)$/i);
        return m ? Number(m[1]) : null;
      })
      .filter((n): n is number => n !== null)
      .sort((a, b) => a - b);
    return nums.length > 0 ? `Grades ${nums[0]}–${nums[nums.length - 1]}` : 'Grades 1–12';
  })();

  const handleSaveStep2 = async () => {
    setErrorMsg(null);
    if (!createdBranchId) return;
    const err = validateStep2();
    if (err) {
      setErrorMsg(err);
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.updateBranch(createdBranchId, {
        academicConfig: {
          boards: activeBoardConfigsList,
          selectedGrades,
          workingDays,
          termStructure,
          terms: terms.slice(0, termStructure === '3_TERMS' ? 3 : 2),
          bellSchedule: gradePeriods.length > 0 ? gradePeriods : preSchoolPeriods,
          preSchoolPeriods,
          gradePeriods,
          gradeRange: wizardGradeRangeLabel,
          bellIntervalMinutes,
          gradeConfigs
        }
      });
      if (!res?.success) {
        setErrorMsg(sanitizeUserError(res?.message, 'Failed to save Step 2.'));
        setSubmitting(false);
        return;
      }
      setMaxUnlockedStep(3);
      setStep(3);
    } catch (e: any) {
      setErrorMsg(sanitizeUserError(e, 'Failed to save Step 2.'));
    } finally {
      setSubmitting(false);
    }
  };

  const validateAdminFields = (): string | null => {
    if (adminFullName.trim().length < 2) return 'Branch Admin Full Name must be at least 2 characters.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) return 'Please enter a valid Official Email for Branch Admin.';
    const digits = adminPhone.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(digits) || /^(\d)\1{9}$/.test(digits)) {
      return 'Branch Admin Phone must be a valid 10-digit Indian mobile number (starts with 6-9).';
    }
    if (!adminPassword || adminPassword.length < 8) return 'Temporary Password must be at least 8 characters long.';
    if (adminPassword !== adminConfirmPassword) return 'Temporary Password and Confirm Password do not match.';
    return null;
  };

  const handleProvisionAdminNow = async () => {
    setAdminInlineMsg(null);
    setErrorMsg(null);
    const adminErr = validateAdminFields();
    if (adminErr) {
      setAdminInlineMsg({ ok: false, text: adminErr });
      return;
    }
    if (!createdBranchId) {
      setAdminInlineMsg({ ok: false, text: 'Please save Step 1 before provisioning a Branch Admin.' });
      return;
    }

    setProvisioningAdmin(true);
    try {
      const emailSaved = adminEmail.trim().toLowerCase();
      const nameSaved = adminFullName.trim();
      const phoneSaved = adminPhone.replace(/\D/g, '');
      const staffRes = await api.provisionStaff(
        {
          fullName: nameSaved,
          email: emailSaved,
          phone: phoneSaved,
          password: adminPassword,
          role: 'ADMIN',
          branchId: createdBranchId
        },
        { branchId: createdBranchId }
      );
      if (!staffRes?.success) {
        setAdminInlineMsg({ ok: false, text: sanitizeUserError(staffRes?.message, 'Failed to provision Branch Admin.') });
        return;
      }
      setProvisionedAdmins((prev) => [...prev, { fullName: nameSaved, email: emailSaved, phone: phoneSaved }]);
      setAdminFullName('');
      setAdminEmail('');
      setAdminPhone('');
      setAdminPassword('');
      setAdminConfirmPassword('');
      setAdminInlineMsg({ ok: true, text: `Branch Admin provisioned: ${emailSaved}` });
    } catch (e: any) {
      setAdminInlineMsg({ ok: false, text: sanitizeUserError(e, 'Failed to provision Branch Admin.') });
    } finally {
      setProvisioningAdmin(false);
    }
  };

  const handleCompleteStep3 = async () => {
    setErrorMsg(null);
    const s1Errs = validateStep1Fields();
    if (Object.keys(s1Errs).length > 0) {
      setFieldErrors(s1Errs);
      setErrorMsg(Object.values(s1Errs)[0]);
      setStep(1);
      return;
    }
    const s2Err = validateStep2();
    if (s2Err) {
      setErrorMsg(s2Err);
      setStep(2);
      return;
    }
    if (!createdBranchId) return;
    if (!receiptPrefix.trim() || !lateFeeRule.trim()) {
      setErrorMsg('Fee Receipt Prefix and Late Fee Rule are required.');
      return;
    }

    const emailLower = adminEmail.trim().toLowerCase();
    const alreadyProvisioned = provisionedAdmins.some((a) => a.email === emailLower);
    const hasAnyAdminField =
      !alreadyProvisioned &&
      Boolean(adminFullName.trim() || adminEmail.trim() || adminPhone.trim() || adminPassword || adminConfirmPassword);
    if (hasAnyAdminField) {
      const adminErr = validateAdminFields();
      if (adminErr) {
        setErrorMsg(adminErr);
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await api.updateBranch(createdBranchId, {
        setupCompleted: true,
        campusActive,
        isActive: campusActive,
        facilities,
        examHallTicketRules: examHallTicketRules.trim(),
        defaultEmailSignature: defaultEmailSignature.trim(),
        whatsappBranchTag: whatsappTag.trim() || code.trim().toUpperCase(),
        operationalConfig: {
          receiptPrefix: receiptPrefix.trim(),
          lateFeeRule: lateFeeRule.trim(),
          installmentSchedule,
          attendanceMode,
          gradingScale,
          examHallTicketRules: examHallTicketRules.trim(),
          whatsappBranchTag: whatsappTag.trim() || code.trim().toUpperCase(),
          emailTemplateDefaults: defaultEmailSignature.trim()
        },
        ...(hasAnyAdminField
          ? {
              branchAdmin: {
                fullName: adminFullName.trim(),
                email: adminEmail.trim().toLowerCase(),
                phone: adminPhone.replace(/\D/g, ''),
                password: adminPassword
              }
            }
          : {})
      });
      if (!res?.success || !res?.branch) {
        setErrorMsg(sanitizeUserError(res?.message, 'Failed to complete branch setup.'));
        setSubmitting(false);
        return;
      }

      const finalBranch = res.branch;
      clearDraftStorage();
      resetForm();
      setSubmitting(false);
      onCreated(finalBranch);
    } catch (e: any) {
      setErrorMsg(sanitizeUserError(e, 'Failed to complete setup.'));
      setSubmitting(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text style={styles.eyebrow}>STEP {step} OF 3 • MANDATORY BRANCH SETUP WIZARD</Text>
                <View style={{ backgroundColor: createAsMainBranch || isFirstBranch ? '#DBEAFE' : '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: createAsMainBranch || isFirstBranch ? '#1D4ED8' : '#334155' }}>
                    {createAsMainBranch || isFirstBranch ? 'Creating Main Branch (Primary Campus)' : 'Creating Sub Branch'}
                  </Text>
                </View>
              </View>
              <Text style={styles.title}>{createAsMainBranch || isFirstBranch ? 'Create Main Branch' : 'Create Sub Branch'}</Text>
              {(createAsMainBranch || isFirstBranch) && (
                <Text style={{ fontSize: 12, color: '#475569', lineHeight: 18, maxWidth: 720 }}>
                  Complete all 3 setup steps to configure this MAIN branch as a school, college, or multi-level campus. You can create SUB branches after setup.
                </Text>
              )}
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close modal">
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Step Progress Bar */}
          <View style={styles.stepBar}>
            {[
              { num: 1 as const, label: '1. Identity & Contact' },
              { num: 2 as const, label: '2. Boards, Courses & Fees' },
              { num: 3 as const, label: '3. Operational & Portal Setup' }
            ].map((sItem) => {
              const active = step === sItem.num;
              const unlocked = sItem.num <= maxUnlockedStep;
              return (
                <TouchableOpacity
                  key={sItem.num}
                  disabled={!unlocked}
                  onPress={() => unlocked && setStep(sItem.num)}
                  style={[
                    styles.stepPill,
                    active && styles.stepPillActive,
                    !unlocked && styles.stepPillLocked
                  ]}
                >
                  <Text
                    style={[
                      styles.stepPillText,
                      active && styles.stepPillTextActive,
                      !unlocked && styles.stepPillTextLocked
                    ]}
                  >
                    {sItem.num < step ? `✓ ${sItem.label}` : sItem.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {errorMsg ? (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
            </View>
          ) : null}

          <ScrollView ref={wizardScrollRef} style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator>
            {step === 1 && (
              <>
                <View style={styles.sectionBox}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <Text style={styles.sectionTitle}>Campus Identity & Classification</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '700', color: campusActive ? '#15803D' : '#64748B' }}>
                        Campus Active: {campusActive ? 'Active' : 'Inactive'}
                      </Text>
                      <Switch
                        value={campusActive}
                        onValueChange={setCampusActive}
                        trackColor={{ false: '#CBD5E1', true: '#93C5FD' }}
                        thumbColor={campusActive ? '#1D4ED8' : '#64748B'}
                      />
                    </View>
                  </View>
                  {!createAsMainBranch && mainBranches.length > 1 && (
                    <View style={{ marginBottom: 14 }}>
                      <Text style={styles.label}>Parent MAIN Branch <Text style={styles.req}>*</Text></Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        {mainBranches.map((main) => {
                          const active = parentBranchId === main.id;
                          return (
                            <TouchableOpacity
                              key={main.id}
                              onPress={() => {
                                setParentBranchId(main.id);
                                if (fieldErrors.parentBranchId) setFieldErrors((prev) => ({ ...prev, parentBranchId: '' }));
                              }}
                              style={{
                                paddingHorizontal: 12,
                                paddingVertical: 8,
                                borderRadius: 8,
                                borderWidth: 1,
                                borderColor: active ? '#1D4ED8' : '#CBD5E1',
                                backgroundColor: active ? '#EFF6FF' : '#FFFFFF'
                              }}
                            >
                              <Text style={{ fontSize: 12, fontWeight: '700', color: active ? '#1D4ED8' : '#334155' }}>
                                {main.name} ({main.code})
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      {fieldErrors.parentBranchId ? <Text style={styles.fieldErrText}>{fieldErrors.parentBranchId}</Text> : null}
                    </View>
                  )}
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Name <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.name ? styles.inputErr : null]}
                        placeholder="e.g., Skanda Whitefield Campus"
                        placeholderTextColor="#94A3B8"
                        value={name}
                        onChangeText={(v) => {
                          setName(v);
                          if (fieldErrors.name) setFieldErrors((p) => ({ ...p, name: '' }));
                        }}
                      />
                      {fieldErrors.name ? <Text style={styles.fieldErrText}>{fieldErrors.name}</Text> : null}
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Code <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.code ? styles.inputErr : null]}
                        placeholder="e.g., VID001"
                        placeholderTextColor="#94A3B8"
                        value={code}
                        onChangeText={handleCodeChange}
                        autoCapitalize="characters"
                      />
                      {fieldErrors.code ? <Text style={styles.fieldErrText}>{fieldErrors.code}</Text> : null}
                    </View>
                  </View>

                  <Text style={styles.label}>Institution Type <Text style={styles.req}>*</Text></Text>
                  <View style={styles.typeGrid}>
                    {INSTITUTION_TYPES.map((t) => {
                      const active = institutionType === t.value;
                      return (
                        <Pressable
                          key={t.value}
                          onPress={() => handleInstitutionTypeChange(t.value)}
                          style={[styles.typeCard, active && styles.typeCardActive]}
                        >
                          <Text style={[styles.typeLabel, active && styles.typeLabelActive]}>{t.label}</Text>
                          <Text style={[styles.typeDesc, active && styles.typeDescActive]}>{t.desc}</Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                <View style={[styles.sectionBox, (showStateDropdown || showCityDropdown) ? { zIndex: 9999, overflow: 'visible' } : { overflow: 'visible' }]}>
                  <Text style={styles.sectionTitle}>Location & Contact Details</Text>
                  <View style={[styles.row3, { overflow: 'visible', zIndex: 9999 }]}>
                    <View style={[styles.col, { position: 'relative', zIndex: showStateDropdown ? 9999 : 20 }]}>
                      <Text style={styles.label}>State / UT <Text style={styles.req}>*</Text></Text>
                      <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 }, fieldErrors.state ? styles.inputErr : null]}>
                        <TextInput
                          style={[{ flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 9 }, webInputReset]}
                          placeholder="e.g., Karnataka (type to search)"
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
                            if (fieldErrors.state) setFieldErrors((p) => ({ ...p, state: '' }));
                          }}
                        />
                        {stateName ? (
                          <TouchableOpacity
                            onPress={() => {
                              setStateName('');
                              setCity('');
                              setShowStateDropdown(true);
                            }}
                            style={{ paddingHorizontal: 4 }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B' }}>✕</Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity onPress={() => { setShowStateDropdown((v) => !v); setShowCityDropdown(false); }} style={{ paddingLeft: 4 }}>
                          <Text style={{ fontSize: 11, color: '#64748B' }}>▼</Text>
                        </TouchableOpacity>
                      </View>
                      {fieldErrors.state ? <Text style={styles.fieldErrText}>{fieldErrors.state}</Text> : null}
                      {showStateDropdown && (
                        <View style={styles.floatingDropdown}>
                          <ScrollView style={{ maxHeight: 210 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                            {INDIA_STATES_AND_UTS.filter((s) =>
                              s.name.toLowerCase().includes(stateName.trim().toLowerCase())
                            ).map((st) => (
                              <TouchableOpacity
                                key={st.name}
                                style={styles.dropdownItem}
                                onPress={() => {
                                  setStateName(st.name);
                                  setCity('');
                                  setShowStateDropdown(false);
                                  if (fieldErrors.state) setFieldErrors((p) => ({ ...p, state: '' }));
                                }}
                              >
                                <Text style={styles.dropdownItemText}>
                                  {st.name} {st.type === 'UT' ? '(UT)' : ''}
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    <View style={[styles.col, { position: 'relative', zIndex: showCityDropdown ? 9999 : 19 }]}>
                      <Text style={styles.label}>City <Text style={styles.req}>*</Text></Text>
                      <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 0, opacity: stateName ? 1 : 0.6 }, fieldErrors.city ? styles.inputErr : null]}>
                        <TextInput
                          editable={Boolean(stateName)}
                          style={[{ flex: 1, fontSize: 13.5, color: '#0F172A', paddingVertical: 9 }, webInputReset]}
                          placeholder={!stateName ? 'Select a state first' : 'e.g., Bengaluru (type to search)'}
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
                            if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: '' }));
                          }}
                        />
                        {city ? (
                          <TouchableOpacity onPress={() => { setCity(''); setShowCityDropdown(true); }} style={{ paddingHorizontal: 4 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#64748B' }}>✕</Text>
                          </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                          disabled={!stateName}
                          onPress={() => {
                            if (!stateName) return;
                            setShowCityDropdown((v) => !v);
                            setShowStateDropdown(false);
                          }}
                          style={{ paddingLeft: 4 }}
                        >
                          <Text style={{ fontSize: 11, color: '#64748B' }}>▼</Text>
                        </TouchableOpacity>
                      </View>
                      {fieldErrors.city ? <Text style={styles.fieldErrText}>{fieldErrors.city}</Text> : null}
                      {showCityDropdown && stateName && (
                        <View style={styles.floatingDropdown}>
                          <ScrollView style={{ maxHeight: 210 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                            {getCitiesForState(stateName)
                              .filter((c) => c.toLowerCase().includes(city.trim().toLowerCase()))
                              .map((cName) => (
                                <TouchableOpacity
                                  key={cName}
                                  style={styles.dropdownItem}
                                  onPress={() => {
                                    setCity(cName === 'Other' ? '' : cName);
                                    setShowCityDropdown(false);
                                    if (fieldErrors.city) setFieldErrors((p) => ({ ...p, city: '' }));
                                  }}
                                >
                                  <Text style={styles.dropdownItemText}>{cName}</Text>
                                </TouchableOpacity>
                              ))}
                          </ScrollView>
                        </View>
                      )}
                    </View>

                    <View style={styles.col}>
                      <Text style={styles.label}>Pincode (6 digits){address.trim() ? <Text style={styles.req}> *</Text> : null}</Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.pincode ? styles.inputErr : null]}
                        placeholder="e.g., 560066"
                        placeholderTextColor="#94A3B8"
                        value={pincode}
                        onChangeText={(v) => {
                          setPincode(v.replace(/\D/g, '').slice(0, 6));
                          if (fieldErrors.pincode) setFieldErrors((p) => ({ ...p, pincode: '' }));
                        }}
                        keyboardType="numeric"
                        maxLength={6}
                      />
                      {fieldErrors.pincode ? <Text style={styles.fieldErrText}>{fieldErrors.pincode}</Text> : null}
                    </View>
                  </View>

                  <View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={styles.label}>Full Campus Address</Text>
                      <Text style={{ fontSize: 11, color: '#64748B' }}>{address.length}/500</Text>
                    </View>
                    <TextInput
                      style={[styles.input, styles.textArea, webInputReset, fieldErrors.address ? styles.inputErr : null]}
                      placeholder="e.g., #42, ITPL Main Road, Whitefield, Bengaluru"
                      placeholderTextColor="#94A3B8"
                      value={address}
                      onChangeText={(v) => {
                        setAddress(v.slice(0, 500));
                        if (fieldErrors.address) setFieldErrors((p) => ({ ...p, address: '' }));
                      }}
                      maxLength={500}
                      multiline
                      numberOfLines={2}
                    />
                    {fieldErrors.address ? <Text style={styles.fieldErrText}>{fieldErrors.address}</Text> : null}
                  </View>

                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Phone (10 digits)</Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.phone ? styles.inputErr : null]}
                        placeholder="e.g., 9845012345"
                        placeholderTextColor="#94A3B8"
                        value={phone}
                        onChangeText={(v) => {
                          setPhone(v.replace(/\D/g, '').slice(0, 10));
                          if (fieldErrors.phone) setFieldErrors((p) => ({ ...p, phone: '' }));
                        }}
                        keyboardType="phone-pad"
                        maxLength={10}
                      />
                      {fieldErrors.phone ? <Text style={styles.fieldErrText}>{fieldErrors.phone}</Text> : null}
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Email <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.branchEmail ? styles.inputErr : null]}
                        placeholder="e.g., branch.campus@skanda.edu.in"
                        placeholderTextColor="#94A3B8"
                        value={branchEmail}
                        onChangeText={(v) => {
                          setBranchEmail(v);
                          if (fieldErrors.branchEmail) setFieldErrors((p) => ({ ...p, branchEmail: '' }));
                        }}
                        keyboardType="email-address"
                        autoCapitalize="none"
                      />
                      {fieldErrors.branchEmail ? <Text style={styles.fieldErrText}>{fieldErrors.branchEmail}</Text> : null}
                    </View>
                  </View>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Campus Timings (IST) & Academic Session</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Start Time (IST) <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.timings ? styles.inputErr : null]}
                        placeholder="e.g., 08:30 AM"
                        placeholderTextColor="#94A3B8"
                        value={startTime}
                        onChangeText={(v) => {
                          setStartTime(v);
                          if (fieldErrors.timings) setFieldErrors((p) => ({ ...p, timings: '' }));
                        }}
                      />
                      <View style={styles.chipRow}>
                        {START_TIME_IST_PRESETS.map((t) => (
                          <Pressable key={t} onPress={() => setStartTime(t)} style={[styles.smallChip, startTime === t && styles.smallChipActive]}>
                            <Text style={[styles.smallChipText, startTime === t && styles.smallChipTextActive]}>{t}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>End Time (IST) <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset, fieldErrors.timings ? styles.inputErr : null]}
                        placeholder="e.g., 03:30 PM"
                        placeholderTextColor="#94A3B8"
                        value={endTime}
                        onChangeText={(v) => {
                          setEndTime(v);
                          if (fieldErrors.timings) setFieldErrors((p) => ({ ...p, timings: '' }));
                        }}
                      />
                      <View style={styles.chipRow}>
                        {END_TIME_IST_PRESETS.map((t) => (
                          <Pressable key={t} onPress={() => setEndTime(t)} style={[styles.smallChip, endTime === t && styles.smallChipActive]}>
                            <Text style={[styles.smallChipText, endTime === t && styles.smallChipTextActive]}>{t}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                  {fieldErrors.timings ? <Text style={styles.fieldErrText}>{fieldErrors.timings}</Text> : null}

                  <View style={[styles.row2, { marginTop: 8 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Active Academic Year <Text style={styles.req}>*</Text></Text>
                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <TextInput
                          style={[styles.input, webInputReset, { flex: 1 }, fieldErrors.activeAcademicYear ? styles.inputErr : null]}
                          value={activeAcademicYear}
                          onChangeText={(v) => {
                            setActiveAcademicYear(v);
                            if (fieldErrors.activeAcademicYear) setFieldErrors((p) => ({ ...p, activeAcademicYear: '' }));
                          }}
                          placeholder="e.g., 2026-2027"
                          placeholderTextColor="#94A3B8"
                        />
                        <TouchableOpacity
                          style={styles.calendarBtn}
                          onPress={() => setShowYearDropdown((v) => !v)}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>▼</Text>
                        </TouchableOpacity>
                      </View>
                      {fieldErrors.activeAcademicYear ? <Text style={styles.fieldErrText}>{fieldErrors.activeAcademicYear}</Text> : null}
                      {showYearDropdown && (
                        <View style={styles.dropdownBox}>
                          {ACADEMIC_YEARS.map((y) => (
                            <TouchableOpacity
                              key={y}
                              style={[styles.dropdownItem, activeAcademicYear === y && styles.dropdownItemActive]}
                              onPress={() => {
                                setActiveAcademicYear(y);
                                setShowYearDropdown(false);
                                if (fieldErrors.activeAcademicYear) setFieldErrors((p) => ({ ...p, activeAcademicYear: '' }));
                              }}
                            >
                              <Text style={{ fontSize: 13, fontWeight: activeAcademicYear === y ? '800' : '600', color: activeAcademicYear === y ? '#1D4ED8' : '#0F172A' }}>
                                {y}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                    </View>

                    <View style={styles.col}>
                      <Text style={styles.label}>Admission Status <Text style={styles.req}>*</Text></Text>
                      <View style={styles.chipRow}>
                        {ADMISSION_STATUSES.map((s) => (
                          <Pressable
                            key={s.value}
                            onPress={() => setAdmissionStatus(s.value)}
                            style={[styles.pillChip, admissionStatus === s.value && styles.pillChipActive]}
                          >
                            <Text style={[styles.pillChipText, admissionStatus === s.value && styles.pillChipTextActive]}>{s.label}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>
                </View>
              </>
            )}

            {step === 2 && (
              <>
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Boards, Licence Numbers & Approved Grade Ranges <Text style={styles.req}>*</Text></Text>
                  <Text style={{ fontSize: 12, color: '#64748B' }}>
                    Select predefined boards for {institutionType.replace('_', ' ')}. Each board requires a Licence / Affiliation Number and approved From–To Grade range.
                  </Text>
                  <View style={styles.chipRow}>
                    {availableBoardsForType.map((b) => {
                      const active = selectedBoards.includes(b.code);
                      return (
                        <Pressable key={b.code} onPress={() => toggleBoard(b.code)} style={[styles.pillChip, active && styles.pillChipActive]}>
                          <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
                            {active ? `✓ ${b.name}` : b.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  {selectedBoards.length > 0 && (
                    <View style={{ gap: 10, marginTop: 6 }}>
                      {selectedBoards.map((bCode) => {
                        const def = BOARD_DEFINITIONS.find((b) => b.code === bCode);
                        const cfg = boardConfigs[bCode] || {
                          licenceNumber: '',
                          fromGrade: def?.maxGrades[0] || '',
                          toGrade: def?.maxGrades[def.maxGrades.length - 1] || ''
                        };
                        const maxGrades = def?.maxGrades || [];
                        const fromIdx = maxGrades.indexOf(cfg.fromGrade);
                        const toIdx = maxGrades.indexOf(cfg.toGrade);
                        const toOptions = fromIdx !== -1 ? maxGrades.slice(fromIdx) : maxGrades;
                        const rangeGrades = fromIdx !== -1 && toIdx !== -1 && fromIdx <= toIdx ? maxGrades.slice(fromIdx, toIdx + 1) : [];
                        const fromOpen = openGradeDropdown === `from-${bCode}`;
                        const toOpen = openGradeDropdown === `to-${bCode}`;
                        return (
                          <View key={bCode} style={[styles.licenceRow, { zIndex: fromOpen || toOpen ? 500 : 1, overflow: 'visible' }]}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                              <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#0F172A' }}>{def?.name || bCode}</Text>
                              {def?.rangeNote ? <Text style={{ fontSize: 11.5, color: '#1D4ED8', fontWeight: '700' }}>Approved range: {def.rangeNote}</Text> : null}
                            </View>
                            <View>
                              <Text style={styles.label}>{def?.name || bCode} Licence / Affiliation Number <Text style={styles.req}>*</Text></Text>
                              <TextInput
                                style={[styles.input, webInputReset]}
                                placeholder={`e.g., ${bCode}-AFF-2026-001`}
                                placeholderTextColor="#94A3B8"
                                value={cfg.licenceNumber}
                                onChangeText={(v) => {
                                  if (errorMsg && errorMsg.toLowerCase().includes('licence')) setErrorMsg(null);
                                  setBoardConfigs((prev) => ({
                                    ...prev,
                                    [bCode]: { ...(prev[bCode] || cfg), licenceNumber: v }
                                  }));
                                }}
                              />
                            </View>
                            {def && def.category === 'SCHOOL' && maxGrades.length > 0 && (
                              <>
                                <View style={[styles.row2, { marginTop: 4 }]}>
                                  <View style={styles.col}>
                                    <FloatingSelect
                                      label="From Grade"
                                      required
                                      value={cfg.fromGrade || maxGrades[0]}
                                      options={maxGrades}
                                      onSelect={(g) => updateBoardRange(bCode, 'fromGrade', g)}
                                    />
                                  </View>

                                  <View style={styles.col}>
                                    <FloatingSelect
                                      label="To Grade"
                                      required
                                      value={cfg.toGrade || maxGrades[maxGrades.length - 1]}
                                      options={toOptions}
                                      onSelect={(g) => updateBoardRange(bCode, 'toGrade', g)}
                                    />
                                  </View>
                                </View>

                                <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, gap: 8, marginTop: 4 }}>
                                  <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                                    {cfg.fromGrade} to {cfg.toGrade} · {rangeGrades.filter((g) => selectedGrades.includes(g)).length} of {rangeGrades.length} grades selected
                                  </Text>
                                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                                    {rangeGrades.map((g) => {
                                      const active = selectedGrades.includes(g);
                                      return (
                                        <Pressable
                                          key={`pill-${bCode}-${g}`}
                                          onPress={() => toggleGrade(g)}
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
                            {def && def.category !== 'SCHOOL' && (
                              <View style={{ backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, padding: 14, gap: 10, marginTop: 4 }}>
                                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#0F172A' }}>
                                  {bCode === 'DPUE' ? 'Select PU College Streams' : 'Select Degree / UG & PG Programmes'}
                                </Text>
                                <View style={styles.chipRow}>
                                  {(bCode === 'DPUE' ? displayedPuProgrammes : displayedDegreeProgrammes).map((g) => {
                                    const active = selectedGrades.includes(g);
                                    return (
                                      <Pressable key={`${bCode}-${g}`} onPress={() => toggleGrade(g)} style={[styles.pillChip, active && styles.pillChipActive, webInputReset]}>
                                        <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>{g}</Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.label}>Add Custom Course</Text>
                                    <TextInput
                                      style={[styles.input, webInputReset]}
                                      placeholder={bCode === 'DPUE' ? 'e.g., 1st PUC PCMB' : 'e.g., B.Sc Data Science'}
                                      placeholderTextColor="#94A3B8"
                                      value={customGradeInput}
                                      onChangeText={setCustomGradeInput}
                                      onSubmitEditing={handleAddCustomGrade}
                                    />
                                  </View>
                                  <TouchableOpacity style={styles.quickBtn} onPress={handleAddCustomGrade}>
                                    <Text style={styles.quickBtnText}>+ Add Course</Text>
                                  </TouchableOpacity>
                                </View>
                              </View>
                            )}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Grade-by-Grade Sections, Capacity & Fee Structure</Text>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Sections *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkSections} onChangeText={setBulkSections} placeholder="e.g. A, B, C" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Max Intake *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkIntake} onChangeText={(v) => setBulkIntake(v.replace(/\D/g, ''))} placeholder="e.g. 40" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Medium *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkMedium} onChangeText={setBulkMedium} placeholder="e.g. English" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Tuition / Annual Fee (₹)</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkTuition} onChangeText={(v) => setBulkTuition(v.replace(/\D/g, ''))} placeholder="Optional (e.g. 45000)" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admission Fee (₹) *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkAdmission} onChangeText={(v) => setBulkAdmission(v.replace(/\D/g, ''))} placeholder="e.g. 10000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Transport Fee (₹)</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkTransport} onChangeText={(v) => setBulkTransport(v.replace(/\D/g, ''))} placeholder="Optional (e.g. 12000)" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Library Fee (₹)</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkLibrary} onChangeText={(v) => setBulkLibrary(v.replace(/\D/g, ''))} placeholder="Optional (e.g. 2500)" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                  </View>
                  {bulkFeeError ? <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>⚠️ {bulkFeeError}</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <TouchableOpacity
                      disabled={checkedGradeNames.length === 0}
                      style={[styles.primaryBtn, { alignSelf: 'flex-start', opacity: checkedGradeNames.length === 0 ? 0.5 : 1 }]}
                      onPress={() => {
                        setBulkFeeError(null);
                        if (checkedGradeNames.length === 0) {
                          setBulkFeeError('Tick one or more grades below to apply these defaults.');
                          return;
                        }
                        const secs = bulkSections.split(',').map((s) => s.trim()).filter(Boolean);
                        const intakeNum = Number(bulkIntake);
                        const tFee = bulkTuition.trim() === '' ? 0 : Number(bulkTuition);
                        const aFee = bulkAdmission.trim() === '' ? 0 : Number(bulkAdmission);
                        const trFee = bulkTransport.trim() === '' ? 0 : Number(bulkTransport);
                        const lFee = bulkLibrary.trim() === '' ? 0 : Number(bulkLibrary);
                        if (secs.length === 0) {
                          setBulkFeeError('Sections cannot be empty.');
                          return;
                        }
                        if (!Number.isInteger(intakeNum) || intakeNum < 1 || intakeNum > 500) {
                          setBulkFeeError('Max Intake must be a whole number between 1 and 500.');
                          return;
                        }
                        if (!bulkMedium.trim()) {
                          setBulkFeeError('Medium of instruction is required.');
                          return;
                        }
                        if (Number.isNaN(tFee) || tFee < 0) {
                          setBulkFeeError('Tuition Fee (₹) must be 0 or greater (optional).');
                          return;
                        }
                        if (Number.isNaN(aFee) || aFee < 0) {
                          setBulkFeeError('Admission Fee (₹) is required and must be 0 or greater.');
                          return;
                        }
                        if (Number.isNaN(trFee) || trFee < 0 || Number.isNaN(lFee) || lFee < 0) {
                          setBulkFeeError('Transport and Library fees must be non-negative numbers.');
                          return;
                        }
                        const checkedSet = new Set(checkedGradeNames);
                        setGradeConfigs((prev) =>
                          prev.map((gc) =>
                            checkedSet.has(gc.gradeName)
                              ? {
                                  ...gc,
                                  sections: secs,
                                  maxIntake: intakeNum,
                                  medium: bulkMedium.trim(),
                                  tuitionFee: tFee,
                                  admissionFee: aFee,
                                  transportFee: trFee,
                                  libraryFee: lFee
                                }
                              : gc
                          )
                        );
                      }}
                    >
                      <Text style={styles.primaryBtnText}>Apply Defaults to Checked Grades ({checkedGradeNames.length})</Text>
                    </TouchableOpacity>
                    {checkedGradeNames.length === 0 && (
                      <Text style={{ fontSize: 12, color: '#64748B' }}>Tick one or more grades below to apply these defaults</Text>
                    )}
                  </View>

                  <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginTop: 10 }}>
                    <View style={{ gap: 6 }}>
                      <View style={[styles.gradeRow, { backgroundColor: '#F1F5F9', paddingVertical: 8, paddingHorizontal: 8, borderRadius: 6 }]}>
                        <TouchableOpacity
                          onPress={() => {
                            const allNames = gradeConfigs.map((g) => g.gradeName);
                            setCheckedGradeNames(checkedGradeNames.length === allNames.length ? [] : allNames);
                          }}
                          style={{ width: 28, height: 22, alignItems: 'center', justifyContent: 'center' }}
                        >
                          <View style={[styles.checkbox, checkedGradeNames.length === gradeConfigs.length && gradeConfigs.length > 0 && styles.checkboxChecked]}>
                            {checkedGradeNames.length === gradeConfigs.length && gradeConfigs.length > 0 ? <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✓</Text> : null}
                          </View>
                        </TouchableOpacity>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 120 }}>Grade / Course</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 95 }}>Sections *</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 85 }}>Max Intake *</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 95 }}>Medium *</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 105 }}>Tuition Fee (₹) *</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 110 }}>Admission Fee (₹) *</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 105 }}>Transport Fee (₹)</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 100 }}>Library Fee (₹)</Text>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 46 }}>Action</Text>
                      </View>

                      {gradeConfigs.map((gc, idx) => {
                        const isChecked = checkedGradeNames.includes(gc.gradeName);
                        return (
                        <View key={gc.gradeName} style={[styles.gradeRow, { paddingHorizontal: 8 }]}>
                          <TouchableOpacity
                            onPress={() =>
                              setCheckedGradeNames((prev) =>
                                isChecked ? prev.filter((n) => n !== gc.gradeName) : [...prev, gc.gradeName]
                              )
                            }
                            style={{ width: 28, height: 24, alignItems: 'center', justifyContent: 'center' }}
                          >
                            <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                              {isChecked ? <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '900' }}>✓</Text> : null}
                            </View>
                          </TouchableOpacity>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A', width: 120 }}>{gc.gradeName}</Text>
                          <TextInput
                            style={[styles.input, webInputReset, { width: 95 }]}
                            value={Array.isArray(gc.sections) ? gc.sections.join(', ') : String(gc.sections || '')}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, sections: v.split(',').map((s) => s.trim()).filter(Boolean) } : r))
                              )
                            }
                            placeholder="A, B, C"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 85 }]}
                            value={gc.maxIntake === '' || gc.maxIntake === undefined ? '' : String(gc.maxIntake)}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, maxIntake: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                            }
                            keyboardType="numeric"
                            placeholder="40"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 95 }]}
                            value={String(gc.medium || '')}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, medium: v } : r)))
                            }
                            placeholder="English"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 105 }]}
                            value={gc.tuitionFee === '' || gc.tuitionFee === undefined ? '' : String(gc.tuitionFee)}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, tuitionFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                            }
                            keyboardType="numeric"
                            placeholder="e.g. 45000"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 110 }]}
                            value={gc.admissionFee === '' || gc.admissionFee === undefined ? '' : String(gc.admissionFee)}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, admissionFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                            }
                            keyboardType="numeric"
                            placeholder="e.g. 10000"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 105 }]}
                            value={gc.transportFee === '' || gc.transportFee === undefined ? '' : String(gc.transportFee)}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, transportFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                            }
                            keyboardType="numeric"
                            placeholder="e.g. 12000"
                            placeholderTextColor="#94A3B8"
                          />
                          <TextInput
                            style={[styles.input, webInputReset, { width: 100 }]}
                            value={gc.libraryFee === '' || gc.libraryFee === undefined ? '' : String(gc.libraryFee)}
                            onChangeText={(v) =>
                              setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, libraryFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                            }
                            keyboardType="numeric"
                            placeholder="e.g. 2500"
                            placeholderTextColor="#94A3B8"
                          />
                          <TouchableOpacity
                            style={[styles.removeBtn, { width: 34, marginLeft: 6 }]}
                            onPress={() => {
                              setSelectedGrades((prev) => prev.filter((g) => g !== gc.gradeName));
                              setCheckedGradeNames((prev) => prev.filter((g) => g !== gc.gradeName));
                              setGradeConfigs((prev) => prev.filter((_, i) => i !== idx));
                            }}
                          >
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>✕</Text>
                          </TouchableOpacity>
                        </View>
                      );
                      })}
                    </View>
                  </ScrollView>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Academic Calendar & Bell Schedule (12-Hour IST)</Text>
                  <View style={styles.chipRow}>
                    {(['MON_FRI', 'MON_SAT'] as const).map((wd) => (
                      <Pressable key={wd} onPress={() => setWorkingDays(wd)} style={[styles.pillChip, workingDays === wd && styles.pillChipActive]}>
                        <Text style={[styles.pillChipText, workingDays === wd && styles.pillChipTextActive]}>
                          {wd === 'MON_FRI' ? 'Mon - Fri' : 'Mon - Sat'}
                        </Text>
                      </Pressable>
                    ))}
                  </View>

                  <Text style={styles.label}>Academic Term Structure *</Text>
                  <View style={styles.chipRow}>
                    {([
                      { key: '2_TERMS', label: '2 Terms' },
                      { key: '3_TERMS', label: '3 Terms' }
                    ] as const).map((opt) => (
                      <Pressable
                        key={opt.key}
                        onPress={() => setTermStructure(opt.key)}
                        style={[styles.pillChip, termStructure === opt.key && styles.pillChipActive]}
                      >
                        <Text style={[styles.pillChipText, termStructure === opt.key && styles.pillChipTextActive]}>{opt.label}</Text>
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

                  <BellScheduleEditor
                    splitByGroup
                    periods={gradePeriods}
                    onChange={(next) => setGradePeriods(next as any)}
                    preSchoolPeriods={preSchoolPeriods}
                    onChangePreSchool={(next) => setPreSchoolPeriods(next as any)}
                    gradePeriods={gradePeriods}
                    onChangeGrades={(next) => setGradePeriods(next as any)}
                    gradeRangeLabel={wizardGradeRangeLabel}
                    bellIntervalMinutes={bellIntervalMinutes}
                    onChangeInterval={setBellIntervalMinutes}
                  />
                </View>
              </>
            )}

            {step === 3 && (
              <>
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Section A — Provision Branch Admin (Optional)</Text>
                  <Text style={{ fontSize: 12, color: '#64748B' }}>
                    Create a dedicated Branch Admin login scoped strictly to this campus, or leave blank to skip.
                  </Text>
                  {provisionedAdmins.map((adm) => (
                    <View key={adm.email} style={{ backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 8, padding: 10 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#15803D' }}>
                        ✓ Branch Admin provisioned: {adm.fullName} ({adm.email})
                      </Text>
                    </View>
                  ))}
                  {adminInlineMsg && !adminInlineMsg.ok ? (
                    <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>⚠️ {adminInlineMsg.text}</Text>
                    </View>
                  ) : null}
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admin Full Name</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminFullName} onChangeText={setAdminFullName} placeholder="e.g., Rajesh Kulkarni" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Email</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminEmail} onChangeText={setAdminEmail} placeholder="e.g., admin.campus@skanda.edu.in" placeholderTextColor="#94A3B8" autoCapitalize="none" />
                    </View>
                  </View>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>10-Digit Phone</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminPhone} onChangeText={(v) => setAdminPhone(v.replace(/\D/g, '').slice(0, 10))} placeholder="e.g., 9845012345" placeholderTextColor="#94A3B8" keyboardType="phone-pad" maxLength={10} />
                    </View>
                    <View style={styles.col}>
                      <PasswordInput label="Temporary Password" value={adminPassword} onChangeText={setAdminPassword} placeholder="Min 8 characters" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                    <View style={styles.col}>
                      <PasswordInput label="Confirm Password" value={adminConfirmPassword} onChangeText={setAdminConfirmPassword} placeholder="Re-enter password" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                  </View>
                  <TouchableOpacity
                    disabled={provisioningAdmin}
                    onPress={handleProvisionAdminNow}
                    style={[styles.quickBtn, { alignSelf: 'flex-start', opacity: provisioningAdmin ? 0.6 : 1 }]}
                  >
                    <Text style={styles.quickBtnText}>
                      {provisioningAdmin ? 'Creating Branch Admin...' : '+ Create Branch Admin Account'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Section B — Fee & Academic Policies</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Fee Receipt Prefix <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} value={receiptPrefix} onChangeText={setReceiptPrefix} placeholder="e.g., VID001-2627-" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Late Fee Rule <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} value={lateFeeRule} onChangeText={setLateFeeRule} placeholder="e.g., ₹50/day after 10th of due month" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>

                  <Text style={styles.label}>Installment Schedule <Text style={styles.req}>*</Text></Text>
                  <View style={styles.chipRow}>
                    {['ANNUAL', 'TERM_WISE', 'QUARTERLY', 'MONTHLY'].map((opt) => (
                      <Pressable key={opt} onPress={() => setInstallmentSchedule(opt)} style={[styles.pillChip, installmentSchedule === opt && styles.pillChipActive]}>
                        <Text style={[styles.pillChipText, installmentSchedule === opt && styles.pillChipTextActive]}>{opt.replace('_', ' ')}</Text>
                      </Pressable>
                    ))}
                  </View>

                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Attendance Mode <Text style={styles.req}>*</Text></Text>
                      <View style={styles.chipRow}>
                        {['DAILY', 'PERIOD_WISE'].map((opt) => (
                          <Pressable key={opt} onPress={() => setAttendanceMode(opt)} style={[styles.pillChip, attendanceMode === opt && styles.pillChipActive]}>
                            <Text style={[styles.pillChipText, attendanceMode === opt && styles.pillChipTextActive]}>{opt.replace('_', ' ')}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Grading Scale <Text style={styles.req}>*</Text></Text>
                      <View style={styles.chipRow}>
                        {['PERCENTAGE', 'CBSE_CGPA', 'GPA_10', 'LETTER'].map((opt) => (
                          <Pressable key={opt} onPress={() => setGradingScale(opt)} style={[styles.pillChip, gradingScale === opt && styles.pillChipActive]}>
                            <Text style={[styles.pillChipText, gradingScale === opt && styles.pillChipTextActive]}>{opt}</Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>
                  </View>

                  <View>
                    <Text style={styles.label}>Exam Hall Ticket Rules</Text>
                    <TextInput
                      style={[styles.input, styles.textArea, webInputReset]}
                      value={examHallTicketRules}
                      onChangeText={setExamHallTicketRules}
                      placeholder="e.g., Minimum 75% attendance & full fee clearance required."
                      placeholderTextColor="#94A3B8"
                      multiline
                    />
                  </View>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Section C — Communication Defaults</Text>
                  <View>
                    <Text style={styles.label}>WhatsApp Branch Tag</Text>
                    <TextInput style={[styles.input, webInputReset]} value={whatsappTag} onChangeText={setWhatsappTag} placeholder="e.g., [Skanda Bengaluru]" placeholderTextColor="#94A3B8" />
                  </View>
                  <View>
                    <Text style={styles.label}>Default Email Signature</Text>
                    <TextInput
                      style={[styles.input, styles.textArea, webInputReset]}
                      value={defaultEmailSignature}
                      onChangeText={setDefaultEmailSignature}
                      placeholder="e.g., Regards, Admissions Office, Skanda International School"
                      placeholderTextColor="#94A3B8"
                      multiline
                    />
                  </View>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Section D — Campus Facilities</Text>
                  <View style={styles.chipRow}>
                    {FACILITY_OPTIONS.map((fac) => {
                      const active = facilities.includes(fac);
                      return (
                        <Pressable
                          key={fac}
                          onPress={() =>
                            setFacilities((prev) => (prev.includes(fac) ? prev.filter((x) => x !== fac) : [...prev, fac]))
                          }
                          style={[styles.pillChip, active && styles.pillChipActive]}
                        >
                          <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>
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

          {/* Footer */}
          <View style={styles.footer}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pressable onPress={handleClose} disabled={submitting} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
              {step > 1 && (
                <Pressable onPress={() => setStep((s) => (s === 3 ? 2 : 1))} disabled={submitting} style={styles.cancelBtn}>
                  <Text style={styles.cancelBtnText}>← Back</Text>
                </Pressable>
              )}
            </View>

            <Pressable
              onPress={step === 1 ? handleSaveStep1 : step === 2 ? handleSaveStep2 : handleCompleteStep3}
              disabled={submitting}
              style={[styles.primaryBtn, submitting && styles.primaryBtnDisabled]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" size="small" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {step === 3 ? 'Save All Changes' : step === 1 ? 'Next → Boards & Grades' : 'Save & Next →'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>

      <Modal visible={showDiscardConfirm} transparent animationType="fade" onRequestClose={() => setShowDiscardConfirm(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.card, { maxWidth: 420, padding: 20 }]}>
            <Text style={{ fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 6 }}>
              Discard unsaved branch changes?
            </Text>
            <Text style={{ fontSize: 13, color: '#475569', marginBottom: 16 }}>
              You have unsaved entries in this branch wizard. Closing now will discard them.
            </Text>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
              <Pressable onPress={() => setShowDiscardConfirm(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Keep Editing</Text>
              </Pressable>
              <Pressable onPress={confirmDiscardAndClose} style={[styles.primaryBtn, { backgroundColor: '#DC2626' }]}>
                <Text style={styles.primaryBtnText}>Discard & Close</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: {
    width: '100%',
    maxWidth: 900,
    maxHeight: '90vh' as any,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC'
  },
  eyebrow: { fontSize: 11, fontWeight: '700', color: '#1D4ED8', letterSpacing: 0.6, marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '800', color: '#0F172A' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', justifyContent: 'center', alignItems: 'center' },
  closeBtnText: { fontSize: 15, fontWeight: '700', color: '#334155' },
  stepBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 22, paddingVertical: 10, backgroundColor: '#FFFFFF', borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  stepPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' },
  stepPillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  stepPillLocked: { opacity: 0.5 },
  stepPillText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  stepPillTextActive: { color: '#FFFFFF' },
  stepPillTextLocked: { color: '#94A3B8' },
  errorBanner: { marginHorizontal: 22, marginTop: 10, padding: 10, borderRadius: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA' },
  errorText: { fontSize: 12, color: '#DC2626', fontWeight: '700' },
  body: { flex: 1 },
  bodyContent: { padding: 20, gap: 14 },
  sectionBox: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 12, padding: 14, backgroundColor: '#FFFFFF', gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  subLabel: { fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 4 },
  row2: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  row3: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
  col: { flex: 1, minWidth: 180, gap: 5 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155' },
  req: { color: '#DC2626' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    minHeight: 42,
    paddingHorizontal: 11,
    paddingVertical: 9,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF'
  },
  inputErr: { borderColor: '#DC2626', backgroundColor: '#FEF2F2' },
  fieldErrText: { fontSize: 11.5, fontWeight: '700', color: '#DC2626', marginTop: 2 },
  textArea: { minHeight: 56, textAlignVertical: 'top' },
  typeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  typeCard: { flex: 1, minWidth: 150, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, padding: 10, backgroundColor: '#FFFFFF' },
  typeCardActive: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
  typeLabel: { fontSize: 12, fontWeight: '800', color: '#0F172A' },
  typeLabelActive: { color: '#1D4ED8' },
  typeDesc: { fontSize: 11, color: '#64748B' },
  typeDescActive: { color: '#1E40AF' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  smallChip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: '#FFFFFF' },
  smallChipActive: { borderColor: '#1D4ED8', backgroundColor: '#1D4ED8' },
  smallChipText: { fontSize: 11, fontWeight: '600', color: '#334155' },
  smallChipTextActive: { color: '#FFFFFF' },
  pillChip: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: '#FFFFFF' },
  pillChipActive: { borderColor: '#1D4ED8', backgroundColor: '#1D4ED8' },
  pillChipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pillChipTextActive: { color: '#FFFFFF' },
  quickBtn: { borderWidth: 1, borderColor: '#BFDBFE', backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 7 },
  quickBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  licenceRow: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 8, padding: 10, gap: 5 },
  calendarBtn: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, padding: 8, backgroundColor: '#F8FAFC' },
  dropdownBox: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, backgroundColor: '#FFFFFF', marginTop: 4, maxHeight: 160 },
  dropdownPanel: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, backgroundColor: '#FFFFFF', marginTop: 4, padding: 8 },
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
      : { elevation: 8 })
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxChecked: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  dropdownItemText: { fontSize: 13, color: '#0F172A', fontWeight: '600' },
  dropdownItemActive: { backgroundColor: '#EFF6FF' },
  gradeRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  removeBtn: { width: 32, height: 32, borderRadius: 8, borderWidth: 1, borderColor: '#FECACA', backgroundColor: '#FEF2F2', justifyContent: 'center', alignItems: 'center' },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 22,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#F8FAFC'
  },
  cancelBtn: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: '#FFFFFF' },
  cancelBtnText: { fontSize: 13, fontWeight: '700', color: '#334155' },
  primaryBtn: { backgroundColor: '#1D4ED8', borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10, justifyContent: 'center', alignItems: 'center' },
  primaryBtnDisabled: { opacity: 0.6 },
  primaryBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' }
});

export default SuperAdminWizardModal;
