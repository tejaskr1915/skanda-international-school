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
import { INDIA_STATES_AND_UTS, getCitiesForState } from '../constants/indiaStatesCities';
import {
  BOARD_DEFINITIONS,
  BoardConfigItem,
  getBoardsForInstitutionType,
  getEligibleGradesForBoardConfigs,
  getGradesForBoardCode,
  validateAcademicTerms,
  validateConsecutiveAcademicYear,
  AcademicTermInput
} from '../constants/branchRules';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';
type AdmissionStatusType = 'OPEN' | 'CLOSED';

interface Props {
  visible: boolean;
  isFirstBranch?: boolean;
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

export function SuperAdminWizardModal({ visible, isFirstBranch = false, onClose, onCreated }: Props) {
  const wizardScrollRef = useRef<ScrollView>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1);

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

  // Step 1: Core Campus Identity, Location, Contact & IST Timings (UC-BR-01)
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [campusActive, setCampusActive] = useState(true);
  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('');
  const [stateSearch, setStateSearch] = useState('');
  const [showStateDropdown, setShowStateDropdown] = useState(false);
  const [citySearch, setCitySearch] = useState('');
  const [showCityDropdown, setShowCityDropdown] = useState(false);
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
  const [selectedGrades, setSelectedGrades] = useState<string[]>(['Grade 1', 'Grade 2', 'Grade 3']);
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
  const [bellSchedule, setBellSchedule] = useState<Array<{ id: string; period: string; time: string }>>(DEFAULT_BELL_SCHEDULE);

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
  const [provisionedAdminEmail, setProvisionedAdminEmail] = useState<string | null>(null);
  const [adminInlineMsg, setAdminInlineMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetForm = () => {
    setStep(1);
    setMaxUnlockedStep(1);
    setCreatedBranchId(null);
    setName('');
    setCode('');
    setCampusActive(true);
    setInstitutionType('SCHOOL');
    setCity('');
    setStateName('');
    setStateSearch('');
    setShowStateDropdown(false);
    setCitySearch('');
    setShowCityDropdown(false);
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
    setSelectedGrades(['Grade 1', 'Grade 2', 'Grade 3']);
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
    setBellSchedule(DEFAULT_BELL_SCHEDULE);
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
    setProvisionedAdminEmail(null);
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

  const handleClose = () => {
    if (submitting || provisioningAdmin) return;
    if (hasUnsavedChanges) {
      setShowDiscardConfirm(true);
      return;
    }
    resetForm();
    onClose();
  };

  const confirmDiscardAndClose = () => {
    setShowDiscardConfirm(false);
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
      const pruned = curr.filter((g) => allowedSet.has(g) || (!PRESET_SCHOOL_GRADES.includes(g) && !PRESET_PU_PROGRAMMES.includes(g)));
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
    pruneOutOfRangeGrades(selectedBoards, nextConfigs, institutionType);
  };

  const toggleGrade = (gradeName: string) => {
    setSelectedGrades((prev) => {
      const next = prev.includes(gradeName) ? prev.filter((g) => g !== gradeName) : [...prev, gradeName];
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
      const next = [...selectedGrades, clean];
      setSelectedGrades(next);
      syncGradeConfigsFromSelection(next);
    }
    setCustomGradeInput('');
  };

  const syncGradeConfigsFromSelection = (gradesList: string[]) => {
    setGradeConfigs((prev) => {
      const existingMap = new Map(prev.map((gc) => [gc.gradeName, gc]));
      return gradesList.map((g) => {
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
    if (phone.trim() && !/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
      errs.phone = 'Official Phone must be a valid 10-digit number.';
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
      if (gc.tuitionFee === '' || gc.tuitionFee === undefined || Number.isNaN(Number(gc.tuitionFee)) || Number(gc.tuitionFee) <= 0) {
        return `Tuition Fee (₹) for ${gc.gradeName} is required and must be greater than 0.`;
      }
      if (gc.admissionFee === '' || gc.admissionFee === undefined || Number.isNaN(Number(gc.admissionFee)) || Number(gc.admissionFee) < 0) {
        return `Admission Fee (₹) for ${gc.gradeName} must be 0 or greater.`;
      }
    }
    const termErr = validateAcademicTerms(termStructure, terms);
    if (termErr) return termErr;
    if (bellSchedule.some((b) => !b.period.trim() || !b.time.trim())) {
      return 'Every Bell Schedule row must have a Period Label and 12-hour IST timing.';
    }
    return null;
  };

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
          bellSchedule,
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
    if (!/^\d{10}$/.test(adminPhone.replace(/\D/g, ''))) return 'Branch Admin 10-Digit Phone must be exactly 10 digits.';
    if (!adminPassword || adminPassword.length < 8) return 'Temporary Password must be at least 8 characters long.';
    if (adminPassword !== adminConfirmPassword) return 'Temporary Password and Confirm Password do not match.';
    return null;
  };

  const handleProvisionAdminNow = async () => {
    setAdminInlineMsg(null);
    setErrorMsg(null);
    if (provisionedAdminEmail) return;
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
      const staffRes = await api.provisionStaff(
        {
          fullName: adminFullName.trim(),
          email: adminEmail.trim().toLowerCase(),
          phone: adminPhone.replace(/\D/g, ''),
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
      const emailSaved = adminEmail.trim().toLowerCase();
      setProvisionedAdminEmail(emailSaved);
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

    const hasAnyAdminField =
      !provisionedAdminEmail &&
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
                <View style={{ backgroundColor: isFirstBranch ? '#DBEAFE' : '#F1F5F9', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
                  <Text style={{ fontSize: 10.5, fontWeight: '800', color: isFirstBranch ? '#1D4ED8' : '#334155' }}>
                    {isFirstBranch ? 'Creating Main Branch (Primary Campus)' : 'Creating Sub Branch'}
                  </Text>
                </View>
              </View>
              <Text style={styles.title}>Create Branch</Text>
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

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Location & Contact Details</Text>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>State / UT <Text style={styles.req}>*</Text></Text>
                      <TouchableOpacity
                        style={[styles.input, { justifyContent: 'center' }, fieldErrors.state ? styles.inputErr : null]}
                        onPress={() => {
                          setShowStateDropdown((v) => !v);
                          setShowCityDropdown(false);
                        }}
                      >
                        <Text style={{ fontSize: 13.5, color: stateName ? '#0F172A' : '#94A3B8' }}>
                          {stateName || 'Select State / UT...'}
                        </Text>
                      </TouchableOpacity>
                      {fieldErrors.state ? <Text style={styles.fieldErrText}>{fieldErrors.state}</Text> : null}
                      {showStateDropdown && (
                        <View style={styles.dropdownPanel}>
                          <TextInput
                            style={[styles.input, webInputReset, { marginBottom: 6 }]}
                            placeholder="Search State or UT..."
                            placeholderTextColor="#94A3B8"
                            value={stateSearch}
                            onChangeText={setStateSearch}
                          />
                          <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled>
                            {INDIA_STATES_AND_UTS.filter((s) =>
                              s.name.toLowerCase().includes(stateSearch.trim().toLowerCase())
                            ).map((st) => (
                              <TouchableOpacity
                                key={st.name}
                                style={styles.dropdownItem}
                                onPress={() => {
                                  setStateName(st.name);
                                  setCity('');
                                  setCitySearch('');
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

                    <View style={styles.col}>
                      <Text style={styles.label}>City <Text style={styles.req}>*</Text></Text>
                      <TouchableOpacity
                        disabled={!stateName}
                        style={[styles.input, { justifyContent: 'center', opacity: stateName ? 1 : 0.6 }, fieldErrors.city ? styles.inputErr : null]}
                        onPress={() => {
                          if (!stateName) return;
                          setShowCityDropdown((v) => !v);
                          setShowStateDropdown(false);
                        }}
                      >
                        <Text style={{ fontSize: 13.5, color: city ? '#0F172A' : '#94A3B8' }}>
                          {!stateName ? 'Select a state first' : city || 'Select City...'}
                        </Text>
                      </TouchableOpacity>
                      {fieldErrors.city ? <Text style={styles.fieldErrText}>{fieldErrors.city}</Text> : null}
                      {showCityDropdown && stateName && (
                        <View style={styles.dropdownPanel}>
                          <TextInput
                            style={[styles.input, webInputReset, { marginBottom: 6 }]}
                            placeholder="Search city..."
                            placeholderTextColor="#94A3B8"
                            value={citySearch}
                            onChangeText={setCitySearch}
                          />
                          <ScrollView style={{ maxHeight: 160 }} nestedScrollEnabled>
                            {getCitiesForState(stateName)
                              .filter((c) => c.toLowerCase().includes(citySearch.trim().toLowerCase()))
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
                        return (
                          <View key={bCode} style={styles.licenceRow}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                              <Text style={styles.label}>{def?.name || bCode} Licence / Affiliation Number <Text style={styles.req}>*</Text></Text>
                              {def?.rangeNote ? <Text style={{ fontSize: 11, color: '#1D4ED8', fontWeight: '600' }}>{def.rangeNote}</Text> : null}
                            </View>
                            <TextInput
                              style={[styles.input, webInputReset]}
                              placeholder={`e.g., ${bCode}-AFF-2026-001`}
                              placeholderTextColor="#94A3B8"
                              value={cfg.licenceNumber}
                              onChangeText={(v) =>
                                setBoardConfigs((prev) => ({
                                  ...prev,
                                  [bCode]: { ...cfg, licenceNumber: v }
                                }))
                              }
                            />
                            {def && def.category === 'SCHOOL' && maxGrades.length > 0 && (
                              <View style={[styles.row2, { marginTop: 4 }]}>
                                <View style={styles.col}>
                                  <Text style={styles.label}>From Grade <Text style={styles.req}>*</Text></Text>
                                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                                    {maxGrades.map((g) => (
                                      <Pressable
                                        key={`from-${bCode}-${g}`}
                                        onPress={() => updateBoardRange(bCode, 'fromGrade', g)}
                                        style={[styles.smallChip, cfg.fromGrade === g && styles.smallChipActive]}
                                      >
                                        <Text style={[styles.smallChipText, cfg.fromGrade === g && styles.smallChipTextActive]}>{g}</Text>
                                      </Pressable>
                                    ))}
                                  </ScrollView>
                                </View>
                                <View style={styles.col}>
                                  <Text style={styles.label}>To Grade <Text style={styles.req}>*</Text></Text>
                                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 5 }}>
                                    {maxGrades.map((g) => (
                                      <Pressable
                                        key={`to-${bCode}-${g}`}
                                        onPress={() => updateBoardRange(bCode, 'toGrade', g)}
                                        style={[styles.smallChip, cfg.toGrade === g && styles.smallChipActive]}
                                      >
                                        <Text style={[styles.smallChipText, cfg.toGrade === g && styles.smallChipTextActive]}>{g}</Text>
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

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Select Classes, Grades & College Programmes <Text style={styles.req}>*</Text></Text>

                  {selectedBoards.length === 0 ? (
                    <Text style={{ fontSize: 12.5, color: '#64748B', fontStyle: 'italic' }}>
                      Select at least one board above to view eligible classes/grades.
                    </Text>
                  ) : null}

                  {(institutionType === 'SCHOOL' || institutionType === 'MULTI_LEVEL') && eligibleByBoard.schoolGrades.length > 0 && (
                    <>
                      <View style={styles.chipRow}>
                        {eligibleByBoard.schoolGrades.includes('Nursery') && eligibleByBoard.schoolGrades.includes('Grade 10') && (
                          <TouchableOpacity
                            style={styles.quickBtn}
                            onPress={() => {
                              const next = Array.from(new Set([...selectedGrades, ...eligibleByBoard.schoolGrades.filter((g) => g !== 'Grade 11' && g !== 'Grade 12')]));
                              setSelectedGrades(next);
                              syncGradeConfigsFromSelection(next);
                            }}
                          >
                            <Text style={styles.quickBtnText}>Quick: Nursery – Grade 10</Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          style={styles.quickBtn}
                          onPress={() => {
                            const next = Array.from(new Set([...selectedGrades, ...eligibleByBoard.schoolGrades]));
                            setSelectedGrades(next);
                            syncGradeConfigsFromSelection(next);
                          }}
                        >
                          <Text style={styles.quickBtnText}>Quick: All Eligible Grades</Text>
                        </TouchableOpacity>
                        {eligibleByBoard.schoolGrades.includes('Grade 1') && (
                          <TouchableOpacity
                            style={styles.quickBtn}
                            onPress={() => {
                              const next = Array.from(new Set([...selectedGrades, ...eligibleByBoard.schoolGrades.filter((g) => !['Nursery', 'LKG', 'UKG', 'Grade 11', 'Grade 12'].includes(g))]));
                              setSelectedGrades(next);
                              syncGradeConfigsFromSelection(next);
                            }}
                          >
                            <Text style={styles.quickBtnText}>Quick: Grade 1 – Grade 10</Text>
                          </TouchableOpacity>
                        )}
                      </View>

                      <Text style={styles.subLabel}>School Grades (Bounded by Selected Boards & Ranges)</Text>
                      <View style={styles.chipRow}>
                        {eligibleByBoard.schoolGrades.map((g) => {
                          const active = selectedGrades.includes(g);
                          return (
                            <Pressable key={g} onPress={() => toggleGrade(g)} style={[styles.pillChip, active && styles.pillChipActive]}>
                              <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>{g}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}

                  {(institutionType === 'PU_COLLEGE' || institutionType === 'MULTI_LEVEL') && (
                    <>
                      <Text style={styles.subLabel}>PU College Programmes</Text>
                      <View style={styles.chipRow}>
                        {displayedPuProgrammes.map((g) => {
                          const active = selectedGrades.includes(g);
                          return (
                            <Pressable key={g} onPress={() => toggleGrade(g)} style={[styles.pillChip, active && styles.pillChipActive]}>
                              <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>{g}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}

                  {(institutionType === 'DEGREE_COLLEGE' || institutionType === 'MULTI_LEVEL') && (
                    <>
                      <Text style={styles.subLabel}>Degree / UG & PG Programmes</Text>
                      <View style={styles.chipRow}>
                        {displayedDegreeProgrammes.map((g) => {
                          const active = selectedGrades.includes(g);
                          return (
                            <Pressable key={g} onPress={() => toggleGrade(g)} style={[styles.pillChip, active && styles.pillChipActive]}>
                              <Text style={[styles.pillChipText, active && styles.pillChipTextActive]}>{g}</Text>
                            </Pressable>
                          );
                        })}
                      </View>
                    </>
                  )}

                  {institutionType !== 'SCHOOL' && (
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4, alignItems: 'flex-end' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.label}>Add Custom Grade / Course</Text>
                        <TextInput
                          style={[styles.input, webInputReset]}
                          placeholder={
                            institutionType === 'PU_COLLEGE'
                              ? 'e.g., 1st PUC PCMB'
                              : 'e.g., B.Sc Data Science'
                          }
                          placeholderTextColor="#94A3B8"
                          value={customGradeInput}
                          onChangeText={setCustomGradeInput}
                          onSubmitEditing={handleAddCustomGrade}
                        />
                      </View>
                      <TouchableOpacity style={styles.quickBtn} onPress={handleAddCustomGrade}>
                        <Text style={styles.quickBtnText}>+ Add Grade/Course</Text>
                      </TouchableOpacity>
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
                      <Text style={styles.label}>Tuition Fee (₹) *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={bulkTuition} onChangeText={(v) => setBulkTuition(v.replace(/\D/g, ''))} placeholder="e.g. 45000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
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
                  <TouchableOpacity
                    style={[styles.primaryBtn, { alignSelf: 'flex-start' }]}
                    onPress={() => {
                      setBulkFeeError(null);
                      const secs = bulkSections.split(',').map((s) => s.trim()).filter(Boolean);
                      const intakeNum = Number(bulkIntake);
                      const tFee = bulkTuition.trim() === '' ? NaN : Number(bulkTuition);
                      const aFee = bulkAdmission.trim() === '' ? NaN : Number(bulkAdmission);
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
                      if (Number.isNaN(tFee) || tFee <= 0) {
                        setBulkFeeError('Tuition Fee (₹) is required and must be greater than 0.');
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
                      setGradeConfigs((prev) =>
                        prev.map((gc) => ({
                          ...gc,
                          sections: secs,
                          maxIntake: intakeNum,
                          medium: bulkMedium.trim(),
                          tuitionFee: tFee,
                          admissionFee: aFee,
                          transportFee: trFee,
                          libraryFee: lFee
                        }))
                      );
                    }}
                  >
                    <Text style={styles.primaryBtnText}>Apply Defaults to All Selected Grades ({gradeConfigs.length})</Text>
                  </TouchableOpacity>

                  <View style={[styles.gradeRow, { backgroundColor: '#F1F5F9', paddingVertical: 6, paddingHorizontal: 8, borderRadius: 6 }]}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', minWidth: 110 }}>Grade / Class</Text>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 85 }}>Sections *</Text>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 65 }}>Intake *</Text>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 85 }}>Tuition ₹ *</Text>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: '#475569', width: 80 }}>Adm ₹ *</Text>
                  </View>

                  {gradeConfigs.map((gc, idx) => (
                    <View key={gc.gradeName} style={styles.gradeRow}>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A', minWidth: 110 }}>{gc.gradeName}</Text>
                      <TextInput
                        style={[styles.input, { width: 85 }]}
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
                        style={[styles.input, { width: 65 }]}
                        value={gc.maxIntake === '' || gc.maxIntake === undefined ? '' : String(gc.maxIntake)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, maxIntake: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="40"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { width: 85 }]}
                        value={gc.tuitionFee === '' || gc.tuitionFee === undefined ? '' : String(gc.tuitionFee)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, tuitionFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="e.g. 45000"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { width: 80 }]}
                        value={gc.admissionFee === '' || gc.admissionFee === undefined ? '' : String(gc.admissionFee)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, admissionFee: v === '' ? '' : Number(v.replace(/\D/g, '')) } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="e.g. 10000"
                        placeholderTextColor="#94A3B8"
                      />
                      <TouchableOpacity
                        style={styles.removeBtn}
                        onPress={() => {
                          setSelectedGrades((prev) => prev.filter((g) => g !== gc.gradeName));
                          setGradeConfigs((prev) => prev.filter((_, i) => i !== idx));
                        }}
                      >
                        <Text style={{ fontSize: 12, fontWeight: '800', color: '#DC2626' }}>✕</Text>
                      </TouchableOpacity>
                    </View>
                  ))}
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
                    periods={bellSchedule}
                    onChange={(next) => setBellSchedule(next as any)}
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
                  {provisionedAdminEmail ? (
                    <View style={{ backgroundColor: '#DCFCE7', borderWidth: 1, borderColor: '#86EFAC', borderRadius: 8, padding: 10 }}>
                      <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#15803D' }}>
                        ✓ Branch Admin provisioned: {provisionedAdminEmail}
                      </Text>
                    </View>
                  ) : null}
                  {adminInlineMsg && !adminInlineMsg.ok ? (
                    <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10 }}>
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>⚠️ {adminInlineMsg.text}</Text>
                    </View>
                  ) : null}
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admin Full Name</Text>
                      <TextInput editable={!provisionedAdminEmail} style={[styles.input, webInputReset]} value={adminFullName} onChangeText={setAdminFullName} placeholder="e.g., Rajesh Kulkarni" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Email</Text>
                      <TextInput editable={!provisionedAdminEmail} style={[styles.input, webInputReset]} value={adminEmail} onChangeText={setAdminEmail} placeholder="e.g., admin.campus@skanda.edu.in" placeholderTextColor="#94A3B8" autoCapitalize="none" />
                    </View>
                  </View>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>10-Digit Phone</Text>
                      <TextInput editable={!provisionedAdminEmail} style={[styles.input, webInputReset]} value={adminPhone} onChangeText={(v) => setAdminPhone(v.replace(/\D/g, '').slice(0, 10))} placeholder="e.g., 9845012345" placeholderTextColor="#94A3B8" keyboardType="numeric" maxLength={10} />
                    </View>
                    <View style={styles.col}>
                      <PasswordInput label="Temporary Password" editable={!provisionedAdminEmail} value={adminPassword} onChangeText={setAdminPassword} placeholder="Min 8 characters" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                    <View style={styles.col}>
                      <PasswordInput label="Confirm Password" editable={!provisionedAdminEmail} value={adminConfirmPassword} onChangeText={setAdminConfirmPassword} placeholder="Re-enter password" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                  </View>
                  {!provisionedAdminEmail && (
                    <TouchableOpacity
                      disabled={provisioningAdmin}
                      onPress={handleProvisionAdminNow}
                      style={[styles.quickBtn, { alignSelf: 'flex-start', opacity: provisioningAdmin ? 0.6 : 1 }]}
                    >
                      <Text style={styles.quickBtnText}>
                        {provisioningAdmin ? 'Creating Branch Admin...' : 'Create Branch Admin Account'}
                      </Text>
                    </TouchableOpacity>
                  )}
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
