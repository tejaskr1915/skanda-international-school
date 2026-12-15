import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import { api } from '../services/api';
import { PasswordInput } from './PasswordInput';
import { KarnatakaCityPicker } from './KarnatakaCityPicker';
import { createPeriodRowId, getNextBellPeriod } from '../utils/bellSchedule';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';
type AdmissionStatusType = 'OPEN' | 'CLOSED';

interface Props {
  visible: boolean;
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

const PREDEFINED_BOARDS: Array<{ code: string; name: string }> = [
  { code: 'CBSE', name: 'CBSE' },
  { code: 'KSE', name: 'KSE (Karnataka State Board / KSEAB)' },
  { code: 'ICSE', name: 'ICSE' },
  { code: 'IB', name: 'IB' },
  { code: 'IGCSE', name: 'IGCSE' },
  { code: 'PU_BOARD', name: 'PU Board (DPUE)' },
  { code: 'VTU', name: 'VTU' },
  { code: 'AUTONOMOUS', name: 'Autonomous' },
  { code: 'UGC', name: 'UGC / University' }
];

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

export function SuperAdminWizardModal({ visible, onClose, onCreated }: Props) {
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

  // Step 1: Core Campus Identity, Contact, IST Timings, Boards & Classes
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Karnataka');
  const [pincode, setPincode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [branchEmail, setBranchEmail] = useState('');
  const [startTime, setStartTime] = useState('08:30 AM');
  const [endTime, setEndTime] = useState('03:30 PM');
  const [activeAcademicYear, setActiveAcademicYear] = useState('2026-2027');
  const [showYearDropdown, setShowYearDropdown] = useState(false);
  const [showCalendarPicker, setShowCalendarPicker] = useState(false);
  const [sessionStartDate, setSessionStartDate] = useState('2026-06-01');
  const [sessionEndDate, setSessionEndDate] = useState('2027-03-31');
  const [admissionStatus, setAdmissionStatus] = useState<AdmissionStatusType>('OPEN');

  const [selectedBoards, setSelectedBoards] = useState<string[]>(['CBSE']);
  const [boardLicences, setBoardLicences] = useState<Record<string, string>>({});
  const [selectedGrades, setSelectedGrades] = useState<string[]>(['Grade 1', 'Grade 2', 'Grade 3']);
  const [customGradeInput, setCustomGradeInput] = useState('');

  // Step 2: Grade-by-Grade Sections, Capacity, Fees, Calendar & Bell Schedule
  const [bulkSections, setBulkSections] = useState('A, B, C');
  const [bulkIntake, setBulkIntake] = useState('40');
  const [bulkMedium, setBulkMedium] = useState('English');
  const [bulkTuition, setBulkTuition] = useState('65000');
  const [bulkAdmission, setBulkAdmission] = useState('15000');
  const [bulkTransport, setBulkTransport] = useState('18000');
  const [bulkLibrary, setBulkLibrary] = useState('4000');
  const [gradeConfigs, setGradeConfigs] = useState<any[]>([]);
  const [workingDays, setWorkingDays] = useState<'MON_FRI' | 'MON_SAT'>('MON_SAT');
  const [term1Dates, setTerm1Dates] = useState('Jun 2026 - Oct 2026');
  const [term2Dates, setTerm2Dates] = useState('Nov 2026 - Mar 2027');
  const [bellSchedule, setBellSchedule] = useState<Array<{ id: string; period: string; time: string }>>(DEFAULT_BELL_SCHEDULE);

  // Step 3: Operational Policies & Branch Admin Provisioning
  const [receiptPrefix, setReceiptPrefix] = useState('');
  const [lateFeeRule, setLateFeeRule] = useState('50/day after 10th of due month');
  const [installmentSchedule, setInstallmentSchedule] = useState('TERM_WISE');
  const [attendanceMode, setAttendanceMode] = useState('DAILY');
  const [gradingScale, setGradingScale] = useState('CBSE_CGPA');
  const [whatsappTag, setWhatsappTag] = useState('');
  const [adminFullName, setAdminFullName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resetForm = () => {
    setStep(1);
    setMaxUnlockedStep(1);
    setCreatedBranchId(null);
    setName('');
    setCode('');
    setInstitutionType('SCHOOL');
    setCity('');
    setStateName('Karnataka');
    setPincode('');
    setAddress('');
    setPhone('');
    setBranchEmail('');
    setStartTime('08:30 AM');
    setEndTime('03:30 PM');
    setActiveAcademicYear('2026-2027');
    setShowYearDropdown(false);
    setShowCalendarPicker(false);
    setSessionStartDate('2026-06-01');
    setSessionEndDate('2027-03-31');
    setAdmissionStatus('OPEN');
    setSelectedBoards(['CBSE']);
    setBoardLicences({});
    setSelectedGrades(['Grade 1', 'Grade 2', 'Grade 3']);
    setCustomGradeInput('');
    setGradeConfigs([]);
    setWorkingDays('MON_SAT');
    setTerm1Dates('Jun 2026 - Oct 2026');
    setTerm2Dates('Nov 2026 - Mar 2027');
    setBellSchedule(DEFAULT_BELL_SCHEDULE);
    setReceiptPrefix('');
    setLateFeeRule('50/day after 10th of due month');
    setInstallmentSchedule('TERM_WISE');
    setAttendanceMode('DAILY');
    setGradingScale('CBSE_CGPA');
    setWhatsappTag('');
    setAdminFullName('');
    setAdminEmail('');
    setAdminPhone('');
    setAdminPassword('');
    setAdminConfirmPassword('');
    setErrorMsg(null);
  };

  const handleClose = () => {
    if (submitting) return;
    resetForm();
    onClose();
  };

  const handleCodeChange = (val: string) => {
    const cleaned = val.toUpperCase().replace(/\s+/g, '-').replace(/[^A-Z0-9-]/g, '');
    setCode(cleaned);
  };

  const toggleBoard = (boardCode: string) => {
    setSelectedBoards((prev) =>
      prev.includes(boardCode) ? prev.filter((b) => b !== boardCode) : [...prev, boardCode]
    );
  };

  const toggleGrade = (gradeName: string) => {
    setSelectedGrades((prev) =>
      prev.includes(gradeName) ? prev.filter((g) => g !== gradeName) : [...prev, gradeName]
    );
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
    setSelectedGrades((prev) => prev.filter((g) => isGradeAllowedForType(g, nextType)));
  };

  const handleAddCustomGrade = () => {
    const clean = customGradeInput.trim();
    if (!clean) return;
    if (!selectedGrades.some((g) => g.toLowerCase() === clean.toLowerCase())) {
      setSelectedGrades((prev) => [...prev, clean]);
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
          maxIntake: Number(bulkIntake) || 40,
          medium: bulkMedium || 'English',
          tuitionFee: Number(bulkTuition) || 65000,
          admissionFee: Number(bulkAdmission) || 15000,
          transportFee: Number(bulkTransport) || 18000,
          libraryFee: Number(bulkLibrary) || 4000
        };
      });
    });
  };

  const validateStep1 = (): string | null => {
    if (name.trim().length < 3) return 'Branch Name must be at least 3 characters.';
    if (!/^[A-Z0-9-]+$/.test(code.trim()) || code.trim().length < 2) {
      return 'Branch Code must be at least 2 uppercase letters, numbers, or hyphens.';
    }
    if (city.trim().length < 2 || stateName.trim().length < 2) return 'City and State are required.';
    if (!/^\d{6}$/.test(pincode.trim())) return 'Pincode must be a valid 6-digit number.';
    if (address.trim().length < 5) return 'Full Campus Address is required.';
    if (!/^\d{10}$/.test(phone.replace(/\D/g, ''))) return 'Official Phone must be a valid 10-digit number.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(branchEmail.trim())) return 'Please enter a valid Branch Email address.';
    const sMins = parseIstToMinutes(startTime);
    const eMins = parseIstToMinutes(endTime);
    if (sMins === null || eMins === null || eMins <= sMins) {
      return 'End Time (IST) must be strictly later than Start Time (IST) (e.g. 08:30 AM to 03:30 PM).';
    }
    if (selectedBoards.length === 0) return 'Select at least one Board / Affiliation.';
    for (const bCode of selectedBoards) {
      if (!String(boardLicences[bCode] || '').trim()) {
        const boardMeta = PREDEFINED_BOARDS.find((b) => b.code === bCode);
        return `Please enter the Licence / Affiliation Number for ${boardMeta?.name || bCode}.`;
      }
    }
    if (selectedGrades.length === 0) return 'Select at least one Class, Grade, or College Programme.';
    return null;
  };

  const handleSaveStep1 = async () => {
    setErrorMsg(null);
    const err = validateStep1();
    if (err) {
      setErrorMsg(err);
      return;
    }

    const boardsPayload = selectedBoards.map((bCode) => {
      const meta = PREDEFINED_BOARDS.find((b) => b.code === bCode);
      return {
        code: bCode,
        name: meta?.name || bCode,
        licenceNumber: String(boardLicences[bCode] || '').trim()
      };
    });

    setSubmitting(true);
    try {
      const cleanCode = code.trim().toUpperCase();
      const payload = {
        name: name.trim(),
        code: cleanCode,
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
        activeAcademicYear,
        admissionStatus,
        boards: boardsPayload,
        selectedGrades
      };

      let branchId = createdBranchId;
      if (!branchId) {
        const res = await api.createBranch(payload);
        if (!res?.success || !res?.branch) {
          setErrorMsg(res?.message || 'Failed to create branch.');
          setSubmitting(false);
          return;
        }
        branchId = res.branch.id;
        setCreatedBranchId(branchId);
      } else {
        const res = await api.updateBranch(branchId, {
          ...payload,
          academicConfig: {
            boards: boardsPayload,
            selectedGrades,
            workingDays,
            termDates: { term1: term1Dates, term2: term2Dates, sessionStartDate, sessionEndDate },
            bellSchedule,
            gradeConfigs
          }
        });
        if (!res?.success) {
          setErrorMsg(res?.message || 'Failed to update Step 1.');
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
      setErrorMsg(e?.message || 'Failed to save Step 1.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveStep2 = async () => {
    setErrorMsg(null);
    if (!createdBranchId) return;
    for (const gc of gradeConfigs) {
      const secs = Array.isArray(gc.sections)
        ? gc.sections
        : String(gc.sections || '').split(',').map((s: string) => s.trim()).filter(Boolean);
      if (secs.length === 0) {
        setErrorMsg(`Sections cannot be empty for ${gc.gradeName}.`);
        return;
      }
      if (!gc.maxIntake || Number(gc.maxIntake) <= 0) {
        setErrorMsg(`Max Intake must be greater than 0 for ${gc.gradeName}.`);
        return;
      }
      if (!String(gc.medium || '').trim()) {
        setErrorMsg(`Medium of instruction is required for ${gc.gradeName}.`);
        return;
      }
    }
    if (!term1Dates.trim() || !term2Dates.trim()) {
      setErrorMsg('Term 1 and Term 2 dates are required.');
      return;
    }
    if (bellSchedule.some((b) => !b.period.trim() || !b.time.trim())) {
      setErrorMsg('Every Bell Schedule row must have a Period Label and 12-hour IST timing.');
      return;
    }

    const boardsPayload = selectedBoards.map((bCode) => {
      const meta = PREDEFINED_BOARDS.find((b) => b.code === bCode);
      return {
        code: bCode,
        name: meta?.name || bCode,
        licenceNumber: String(boardLicences[bCode] || '').trim()
      };
    });

    setSubmitting(true);
    try {
      const res = await api.updateBranch(createdBranchId, {
        academicConfig: {
          boards: boardsPayload,
          selectedGrades,
          workingDays,
          termDates: { term1: term1Dates.trim(), term2: term2Dates.trim(), sessionStartDate, sessionEndDate },
          bellSchedule,
          gradeConfigs
        }
      });
      if (!res?.success) {
        setErrorMsg(res?.message || 'Failed to save Step 2.');
        setSubmitting(false);
        return;
      }
      setMaxUnlockedStep(3);
      setStep(3);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to save Step 2.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteStep3 = async () => {
    setErrorMsg(null);
    if (!createdBranchId) return;
    if (!receiptPrefix.trim() || !lateFeeRule.trim()) {
      setErrorMsg('Fee Receipt Prefix and Late Fee Rule are required.');
      return;
    }

    const hasAnyAdminField =
      adminFullName.trim() || adminEmail.trim() || adminPhone.trim() || adminPassword || adminConfirmPassword;
    if (hasAnyAdminField) {
      if (adminFullName.trim().length < 2) {
        setErrorMsg('Branch Admin Full Name must be at least 2 characters.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
        setErrorMsg('Please enter a valid Official Email for Branch Admin.');
        return;
      }
      if (!/^\d{10}$/.test(adminPhone.replace(/\D/g, ''))) {
        setErrorMsg('Branch Admin 10-Digit Phone must be exactly 10 digits.');
        return;
      }
      if (!adminPassword || adminPassword.length < 6) {
        setErrorMsg('Temporary Password must be at least 6 characters.');
        return;
      }
      if (adminPassword !== adminConfirmPassword) {
        setErrorMsg('Temporary Password and Confirm Password do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      const res = await api.updateBranch(createdBranchId, {
        setupCompleted: true,
        operationalConfig: {
          receiptPrefix: receiptPrefix.trim(),
          lateFeeRule: lateFeeRule.trim(),
          installmentSchedule,
          attendanceMode,
          gradingScale,
          whatsappBranchTag: whatsappTag.trim() || code.trim().toUpperCase()
        }
      });
      if (!res?.success || !res?.branch) {
        setErrorMsg(res?.message || 'Failed to complete branch setup.');
        setSubmitting(false);
        return;
      }

      if (hasAnyAdminField) {
        await api.provisionStaff({
          fullName: adminFullName.trim(),
          email: adminEmail.trim().toLowerCase(),
          phone: adminPhone.replace(/\D/g, ''),
          password: adminPassword,
          role: 'ADMIN',
          branchId: createdBranchId
        });
      }

      const finalBranch = res.branch;
      resetForm();
      setSubmitting(false);
      onCreated(finalBranch);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Failed to complete setup.');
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
              <Text style={styles.eyebrow}>STEP {step} OF 3 • MANDATORY BRANCH SETUP WIZARD</Text>
              <Text style={styles.title}>Create New Branch</Text>
            </View>
            <Pressable onPress={handleClose} style={styles.closeBtn} accessibilityLabel="Close modal">
              <Text style={styles.closeBtnText}>✕</Text>
            </Pressable>
          </View>

          {/* Step Progress Bar */}
          <View style={styles.stepBar}>
            {[
              { num: 1 as const, label: '1. Basic Details, Boards & Classes' },
              { num: 2 as const, label: '2. Grades, Fees & Bell Schedule' },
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
                  <Text style={styles.sectionTitle}>Campus Identity & Classification</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Name <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., Skanda Whitefield Campus"
                        placeholderTextColor="#94A3B8"
                        value={name}
                        onChangeText={setName}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Code <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., SKD-WFD-01"
                        placeholderTextColor="#94A3B8"
                        value={code}
                        onChangeText={handleCodeChange}
                        autoCapitalize="characters"
                      />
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
                      <Text style={styles.label}>City <Text style={styles.req}>*</Text></Text>
                      <KarnatakaCityPicker value={city} onChange={setCity} />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>State <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} placeholder="e.g., Karnataka" placeholderTextColor="#94A3B8" value={stateName} onChangeText={setStateName} />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Pincode (6 digits) <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} placeholder="e.g., 560066" placeholderTextColor="#94A3B8" value={pincode} onChangeText={(v) => setPincode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="numeric" maxLength={6} />
                    </View>
                  </View>

                  <Text style={styles.label}>Full Campus Address <Text style={styles.req}>*</Text></Text>
                  <TextInput
                    style={[styles.input, styles.textArea, webInputReset]}
                    placeholder="Street, Landmark, Locality..."
                    placeholderTextColor="#94A3B8"
                    value={address}
                    onChangeText={setAddress}
                    multiline
                    numberOfLines={2}
                  />

                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Phone (10 digits) <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="e.g., 9845012345"
                        placeholderTextColor="#94A3B8"
                        value={phone}
                        onChangeText={(v) => setPhone(v.replace(/\D/g, '').slice(0, 10))}
                        keyboardType="phone-pad"
                        maxLength={10}
                      />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Branch Email <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="branch.campus@skanda.edu.in"
                        placeholderTextColor="#94A3B8"
                        value={branchEmail}
                        onChangeText={setBranchEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                      />
                    </View>
                  </View>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Campus Timings (IST) & Academic Session</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Start Time (IST) <Text style={styles.req}>*</Text></Text>
                      <TextInput
                        style={[styles.input, webInputReset]}
                        placeholder="08:30 AM"
                        placeholderTextColor="#94A3B8"
                        value={startTime}
                        onChangeText={setStartTime}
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
                        style={[styles.input, webInputReset]}
                        placeholder="03:30 PM"
                        placeholderTextColor="#94A3B8"
                        value={endTime}
                        onChangeText={setEndTime}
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

                  <View style={[styles.row2, { marginTop: 8 }]}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Active Academic Year <Text style={styles.req}>*</Text></Text>
                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <TouchableOpacity
                          style={[styles.input, { flex: 1, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
                          onPress={() => setShowYearDropdown((v) => !v)}
                        >
                          <Text style={{ fontSize: 13, fontWeight: '700', color: '#0F172A' }}>{activeAcademicYear}</Text>
                          <Text style={{ fontSize: 12, color: '#64748B' }}>▼</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.calendarBtn}
                          onPress={() => setShowCalendarPicker((v) => !v)}
                        >
                          <Text style={{ fontSize: 14 }}>📅</Text>
                        </TouchableOpacity>
                      </View>
                      {showYearDropdown && (
                        <View style={styles.dropdownBox}>
                          {ACADEMIC_YEARS.map((y) => (
                            <TouchableOpacity
                              key={y}
                              style={[styles.dropdownItem, activeAcademicYear === y && styles.dropdownItemActive]}
                              onPress={() => {
                                setActiveAcademicYear(y);
                                setShowYearDropdown(false);
                              }}
                            >
                              <Text style={{ fontSize: 13, fontWeight: activeAcademicYear === y ? '800' : '600', color: activeAcademicYear === y ? '#1D4ED8' : '#0F172A' }}>
                                {y}
                              </Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      )}
                      {showCalendarPicker && (
                        <View style={[styles.row2, { marginTop: 6 }]}>
                          <TextInput style={[styles.input, { flex: 1 }]} value={sessionStartDate} onChangeText={setSessionStartDate} placeholder="Start YYYY-MM-DD" placeholderTextColor="#94A3B8" />
                          <TextInput style={[styles.input, { flex: 1 }]} value={sessionEndDate} onChangeText={setSessionEndDate} placeholder="End YYYY-MM-DD" placeholderTextColor="#94A3B8" />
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

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Boards & Per-Board Licence Numbers <Text style={styles.req}>*</Text></Text>
                  <Text style={{ fontSize: 12, color: '#64748B' }}>
                    Select one or more predefined boards. Every selected board requires a Licence / Affiliation Number.
                  </Text>
                  <View style={styles.chipRow}>
                    {PREDEFINED_BOARDS.map((b) => {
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
                    <View style={{ gap: 8, marginTop: 6 }}>
                      {selectedBoards.map((bCode) => {
                        const meta = PREDEFINED_BOARDS.find((b) => b.code === bCode);
                        return (
                          <View key={bCode} style={styles.licenceRow}>
                            <Text style={styles.label}>{meta?.name || bCode} Licence / Affiliation Number <Text style={styles.req}>*</Text></Text>
                            <TextInput
                              style={[styles.input, webInputReset]}
                              placeholder={`Enter ${bCode} Licence / Affiliation No.`}
                              placeholderTextColor="#94A3B8"
                              value={boardLicences[bCode] || ''}
                              onChangeText={(v) => setBoardLicences((prev) => ({ ...prev, [bCode]: v }))}
                            />
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Select Classes, Grades & College Programmes <Text style={styles.req}>*</Text></Text>

                  {(institutionType === 'SCHOOL' || institutionType === 'MULTI_LEVEL') && (
                    <>
                      <View style={styles.chipRow}>
                        <TouchableOpacity
                          style={styles.quickBtn}
                          onPress={() =>
                            setSelectedGrades((prev) =>
                              Array.from(new Set([...prev.filter((g) => !PRESET_SCHOOL_GRADES.includes(g)), ...PRESET_SCHOOL_GRADES.slice(0, 13)]))
                            )
                          }
                        >
                          <Text style={styles.quickBtnText}>Quick: Nursery – Grade 10</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.quickBtn}
                          onPress={() =>
                            setSelectedGrades((prev) =>
                              Array.from(new Set([...prev.filter((g) => !PRESET_SCHOOL_GRADES.includes(g)), ...PRESET_SCHOOL_GRADES]))
                            )
                          }
                        >
                          <Text style={styles.quickBtnText}>Quick: Nursery – Grade 12</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.quickBtn}
                          onPress={() =>
                            setSelectedGrades((prev) =>
                              Array.from(new Set([...prev.filter((g) => !PRESET_SCHOOL_GRADES.includes(g)), ...PRESET_SCHOOL_GRADES.slice(3, 13)]))
                            )
                          }
                        >
                          <Text style={styles.quickBtnText}>Quick: Grade 1 – Grade 10</Text>
                        </TouchableOpacity>
                      </View>

                      <Text style={styles.subLabel}>School Grades</Text>
                      <View style={styles.chipRow}>
                        {PRESET_SCHOOL_GRADES.map((g) => {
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
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }, webInputReset]}
                        placeholder={
                          institutionType === 'PU_COLLEGE'
                            ? 'Add custom PU stream (e.g., 1st PUC PCMB)'
                            : 'Add custom degree programme (e.g., B.Sc Data Science)'
                        }
                        placeholderTextColor="#94A3B8"
                        value={customGradeInput}
                        onChangeText={setCustomGradeInput}
                        onSubmitEditing={handleAddCustomGrade}
                      />
                      <TouchableOpacity style={styles.quickBtn} onPress={handleAddCustomGrade}>
                        <Text style={styles.quickBtnText}>+ Add Grade/Course</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </>
            )}

            {step === 2 && (
              <>
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Grade-by-Grade Sections, Capacity & Fee Structure</Text>
                  <View style={styles.row3}>
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkSections} onChangeText={setBulkSections} placeholder="Sections (A, B, C)" placeholderTextColor="#94A3B8" />
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkIntake} onChangeText={setBulkIntake} placeholder="Max Intake" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkMedium} onChangeText={setBulkMedium} placeholder="Medium" placeholderTextColor="#94A3B8" />
                  </View>
                  <View style={styles.row3}>
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkTuition} onChangeText={setBulkTuition} placeholder="Tuition ₹" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkAdmission} onChangeText={setBulkAdmission} placeholder="Admission ₹" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkTransport} onChangeText={setBulkTransport} placeholder="Transport ₹" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    <TextInput style={[styles.input, { flex: 1 }]} value={bulkLibrary} onChangeText={setBulkLibrary} placeholder="Library ₹" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                  </View>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { alignSelf: 'flex-start' }]}
                    onPress={() =>
                      setGradeConfigs((prev) =>
                        prev.map((gc) => ({
                          ...gc,
                          sections: bulkSections.split(',').map((s) => s.trim()).filter(Boolean),
                          maxIntake: Number(bulkIntake) || 40,
                          medium: bulkMedium || 'English',
                          tuitionFee: Number(bulkTuition) || 0,
                          admissionFee: Number(bulkAdmission) || 0,
                          transportFee: Number(bulkTransport) || 0,
                          libraryFee: Number(bulkLibrary) || 0
                        }))
                      )
                    }
                  >
                    <Text style={styles.primaryBtnText}>Apply Defaults to All Selected Grades ({gradeConfigs.length})</Text>
                  </TouchableOpacity>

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
                        placeholder="Sections"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { width: 65 }]}
                        value={String(gc.maxIntake)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, maxIntake: Number(v.replace(/\D/g, '')) || 0 } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="Intake"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { width: 85 }]}
                        value={String(gc.tuitionFee)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, tuitionFee: Number(v.replace(/\D/g, '')) || 0 } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="Tuition"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { width: 80 }]}
                        value={String(gc.admissionFee)}
                        onChangeText={(v) =>
                          setGradeConfigs((prev) => prev.map((r, i) => (i === idx ? { ...r, admissionFee: Number(v.replace(/\D/g, '')) || 0 } : r)))
                        }
                        keyboardType="numeric"
                        placeholder="Adm ₹"
                        placeholderTextColor="#94A3B8"
                      />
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
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Term 1 Dates *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={term1Dates} onChangeText={setTerm1Dates} placeholder="Jun 2026 - Oct 2026" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Term 2 Dates *</Text>
                      <TextInput style={[styles.input, webInputReset]} value={term2Dates} onChangeText={setTerm2Dates} placeholder="Nov 2026 - Mar 2027" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>

                  <Text style={styles.subLabel}>Bell Schedule / Period Timings (IST)</Text>
                  {bellSchedule.map((b) => (
                    <View key={b.id} style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                      <TextInput
                        style={[styles.input, { flex: 1 }]}
                        value={b.period}
                        onChangeText={(v) => setBellSchedule((prev) => prev.map((p) => (p.id === b.id ? { ...p, period: v } : p)))}
                        placeholder="Period Label"
                        placeholderTextColor="#94A3B8"
                      />
                      <TextInput
                        style={[styles.input, { flex: 1.3 }]}
                        value={b.time}
                        onChangeText={(v) => setBellSchedule((prev) => prev.map((p) => (p.id === b.id ? { ...p, time: v } : p)))}
                        placeholder="09:00 AM - 09:45 AM"
                        placeholderTextColor="#94A3B8"
                      />
                      {bellSchedule.length > 1 && (
                        <TouchableOpacity
                          style={styles.removeBtn}
                          onPress={() => setBellSchedule((prev) => prev.filter((p) => p.id !== b.id))}
                        >
                          <Text style={{ color: '#DC2626', fontWeight: '800' }}>✕</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  ))}
                  <TouchableOpacity
                    style={[styles.quickBtn, { alignSelf: 'flex-start' }]}
                    onPress={() =>
                      setBellSchedule((prev) => {
                        const next = getNextBellPeriod(prev);
                        return [...prev, { id: next.id || createPeriodRowId(), period: next.label, time: next.time }];
                      })
                    }
                  >
                    <Text style={styles.quickBtnText}>+ Add Period</Text>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {step === 3 && (
              <>
                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Provision Branch Admin (Optional)</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Admin Full Name</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminFullName} onChangeText={setAdminFullName} placeholder="e.g., Rajesh Kulkarni" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Official Email</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminEmail} onChangeText={setAdminEmail} placeholder="admin.campus@skanda.edu.in" placeholderTextColor="#94A3B8" autoCapitalize="none" />
                    </View>
                  </View>
                  <View style={styles.row3}>
                    <View style={styles.col}>
                      <Text style={styles.label}>10-Digit Phone</Text>
                      <TextInput style={[styles.input, webInputReset]} value={adminPhone} onChangeText={(v) => setAdminPhone(v.replace(/\D/g, '').slice(0, 10))} placeholder="10-digit mobile number" placeholderTextColor="#94A3B8" keyboardType="numeric" maxLength={10} />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Temporary Password</Text>
                      <PasswordInput value={adminPassword} onChangeText={setAdminPassword} placeholder="Min 6 characters" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Confirm Password</Text>
                      <PasswordInput value={adminConfirmPassword} onChangeText={setAdminConfirmPassword} placeholder="Re-enter password" placeholderTextColor="#94A3B8" autoComplete="new-password" />
                    </View>
                  </View>
                </View>

                <View style={styles.sectionBox}>
                  <Text style={styles.sectionTitle}>Fee Receipts, Installments & Academic Policies</Text>
                  <View style={styles.row2}>
                    <View style={styles.col}>
                      <Text style={styles.label}>Fee Receipt Prefix <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} value={receiptPrefix} onChangeText={setReceiptPrefix} placeholder="e.g., SKD-2627-" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={styles.col}>
                      <Text style={styles.label}>Late Fee Rule <Text style={styles.req}>*</Text></Text>
                      <TextInput style={[styles.input, webInputReset]} value={lateFeeRule} onChangeText={setLateFeeRule} placeholder="50/day after 10th of due month" placeholderTextColor="#94A3B8" />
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

                  <Text style={styles.label}>WhatsApp Tag</Text>
                  <TextInput style={[styles.input, webInputReset]} value={whatsappTag} onChangeText={setWhatsappTag} placeholder="e.g., SKD-WFD-01" placeholderTextColor="#94A3B8" />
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
                  {step === 3 ? 'Save & Complete Setup' : 'Save & Next →'}
                </Text>
              )}
            </Pressable>
          </View>
        </View>
      </View>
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
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF'
  },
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
  dropdownItem: { paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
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
