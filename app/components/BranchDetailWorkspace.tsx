import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { api } from '../services/api';
import { PasswordInput } from './PasswordInput';

type InstitutionType = 'SCHOOL' | 'PU_COLLEGE' | 'DEGREE_COLLEGE' | 'MULTI_LEVEL';

interface GradeRow {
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
  label: string;
  startTime: string;
  endTime: string;
}

interface Props {
  branchConfig: any;
  onBack: () => void;
  onOpenEditModal: (branch: any) => void;
  onDeleteBranch: (branch: any) => void;
  onSaved: (updatedBranch: any, message: string) => Promise<void> | void;
}

const INSTITUTION_OPTIONS: Array<{ value: InstitutionType; label: string }> = [
  { value: 'SCHOOL', label: 'School' },
  { value: 'PU_COLLEGE', label: 'Pre-University (PU/Junior College)' },
  { value: 'DEGREE_COLLEGE', label: 'Degree / Engineering College' },
  { value: 'MULTI_LEVEL', label: 'Multi-Level Campus' },
];

const QUICK_BOARDS = ['CBSE', 'ICSE', 'State Board', 'PU Board', 'VTU', 'Autonomous'];

const SCHOOL_GRADES = [
  'Pre-KG',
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

const COLLEGE_STREAMS = ['CSE', 'ECE', 'Mechanical', 'B.Sc.', 'B.Com.', 'BBA', 'BCA', '1st PUC', '2nd PUC'];

const FACILITY_PRESETS = [
  'Library',
  'Smart Classrooms',
  'Transport / Bus Fleet',
  'Hostel Accommodation',
  'Science & Computer Labs',
  'Sports & Extracurriculars',
  'Cafeteria',
  'Medical Bay',
];

const INSTALLMENT_OPTIONS = ['Monthly', 'Quarterly', 'Term-wise', 'Annual'] as const;
const ATTENDANCE_MODES = ['Daily', 'Period-wise'] as const;
const GRADING_SCALES = ['A+ to F', 'CGPA', 'Percentage', 'GPA 10'] as const;

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

function suggestReceiptPrefix(code?: string, academicYear?: string) {
  const cleanCode = (code || 'SKD').toUpperCase();
  const yr = (academicYear || '2026-2027').split('-').map((p) => p.slice(-2)).join('');
  return `${cleanCode}-${yr || '2627'}-`;
}

export function BranchDetailWorkspace({
  branchConfig,
  onBack,
  onOpenEditModal,
  onDeleteBranch,
  onSaved,
}: Props) {
  const branch = branchConfig?.branch;
  const assignedAdmins: any[] = Array.isArray(branchConfig?.assignedAdmins) ? branchConfig.assignedAdmins : [];

  const [institutionType, setInstitutionType] = useState<InstitutionType>('SCHOOL');

  // Step 2: Boards & Grade-by-Grade Configuration
  const [boards, setBoards] = useState<string[]>(['CBSE']);
  const [customBoard, setCustomBoard] = useState('');
  const [customGrade, setCustomGrade] = useState('');
  const [gradeRows, setGradeRows] = useState<GradeRow[]>([]);

  // Bulk defaults
  const [defSections, setDefSections] = useState('A, B, C');
  const [defIntake, setDefIntake] = useState('40');
  const [defMedium, setDefMedium] = useState('English');
  const [defTuition, setDefTuition] = useState('65000');
  const [defAdmission, setDefAdmission] = useState('15000');
  const [defTransport, setDefTransport] = useState('18000');
  const [defLibrary, setDefLibrary] = useState('4000');

  // Academic Calendar & Bell Schedule
  const [workingDays, setWorkingDays] = useState<'MON_FRI' | 'MON_SAT'>('MON_SAT');
  const [term1Start, setTerm1Start] = useState('2026-06-01');
  const [term1End, setTerm1End] = useState('2026-10-15');
  const [term2Start, setTerm2Start] = useState('2026-11-02');
  const [term2End, setTerm2End] = useState('2027-03-25');
  const [bellSchedule, setBellSchedule] = useState<BellPeriod[]>([
    { label: 'P1', startTime: '08:45', endTime: '09:30' },
    { label: 'P2', startTime: '09:30', endTime: '10:15' },
    { label: 'P3', startTime: '10:30', endTime: '11:15' },
    { label: 'P4', startTime: '11:15', endTime: '12:00' },
    { label: 'P5', startTime: '12:45', endTime: '13:30' },
    { label: 'P6', startTime: '13:30', endTime: '14:15' },
  ]);

  // Step 3: Operational, Billing & Portal Setup
  const [receiptPrefix, setReceiptPrefix] = useState('');
  const [installmentSchedule, setInstallmentSchedule] = useState<string>('Term-wise');
  const [lateFeeRule, setLateFeeRule] = useState('₹100/day after 5 grace days');
  const [attendanceMode, setAttendanceMode] = useState<string>('Daily');
  const [gradingScale, setGradingScale] = useState<string>('CGPA');
  const [hallTicketRules, setHallTicketRules] = useState('Minimum 75% attendance & zero pending fee dues');
  const [whatsappBranchTag, setWhatsappBranchTag] = useState('');
  const [emailTemplateDefaults, setEmailTemplateDefaults] = useState('Warm regards, Admissions & Registrar Office');
  const [facilities, setFacilities] = useState<string[]>([]);

  // Inline Branch Admin Quick-Create
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminRole, setAdminRole] = useState('ADMIN');
  const [adminPassword, setAdminPassword] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [adminFeedback, setAdminFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const [savingAll, setSavingAll] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!branch) return;
    const instType: InstitutionType =
      branch.institutionType ||
      (branch.institutionMode === 'COLLEGE'
        ? 'DEGREE_COLLEGE'
        : branch.institutionMode === 'BOTH'
          ? 'MULTI_LEVEL'
          : 'SCHOOL');
    setInstitutionType(instType);

    const ac = (branch.academicConfig && typeof branch.academicConfig === 'object' ? branch.academicConfig : {}) as any;

    const existingBoards =
      Array.isArray(ac.boards) && ac.boards.length > 0
        ? ac.boards
        : Array.isArray(branchConfig.syllabi) && branchConfig.syllabi.length > 0
          ? branchConfig.syllabi.map((s: any) => s.name)
          : ['CBSE'];
    setBoards(existingBoards);

    if (Array.isArray(ac.gradeConfigs) && ac.gradeConfigs.length > 0) {
      setGradeRows(
        ac.gradeConfigs.map((g: any) => ({
          gradeName: String(g.gradeName || g.name || ''),
          category: g.category === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
          sectionsText: Array.isArray(g.sections) ? g.sections.join(', ') : String(g.sectionsText || 'A, B'),
          maxIntake: String(g.maxIntake ?? 40),
          medium: String(g.medium || branch.mediumOfInstruction || 'English'),
          tuitionFee: String(g.tuitionFee ?? 65000),
          admissionFee: String(g.admissionFee ?? 15000),
          transportFee: String(g.transportFee ?? 18000),
          libraryFee: String(g.libraryFee ?? 4000),
        }))
      );
    } else if (Array.isArray(branchConfig.gradesOrCourses) && branchConfig.gradesOrCourses.length > 0) {
      const feeMap = new Map<string, any>(
        (branchConfig.feeStructures || []).map((f: any) => [f.gradeOrCourse, f])
      );
      setGradeRows(
        branchConfig.gradesOrCourses.map((g: any) => {
          const fee = feeMap.get(g.name);
          return {
            gradeName: g.name,
            category: g.institutionType === 'COLLEGE' ? 'COLLEGE' : 'SCHOOL',
            sectionsText: Array.isArray(g.sections) ? g.sections.join(', ') : 'A, B',
            maxIntake: String(g.seatCapacity ?? 40),
            medium: branch.mediumOfInstruction || 'English',
            tuitionFee: String(fee?.tuitionFee ?? 65000),
            admissionFee: String(fee?.admissionFee ?? 15000),
            transportFee: String(fee?.transportFee ?? 18000),
            libraryFee: String(fee?.libraryFee ?? 4000),
          };
        })
      );
    } else {
      setGradeRows([]);
    }

    setWorkingDays(ac.workingDays === 'MON_FRI' ? 'MON_FRI' : 'MON_SAT');
    setTerm1Start(ac.termDates?.term1Start || '2026-06-01');
    setTerm1End(ac.termDates?.term1End || '2026-10-15');
    setTerm2Start(ac.termDates?.term2Start || '2026-11-02');
    setTerm2End(ac.termDates?.term2End || '2027-03-25');
    if (Array.isArray(ac.bellSchedule) && ac.bellSchedule.length > 0) {
      setBellSchedule(
        ac.bellSchedule.map((p: any, idx: number) => ({
          label: p.label || `P${idx + 1}`,
          startTime: p.startTime || (p.time ? p.time.split('-')[0]?.trim() : '08:45'),
          endTime: p.endTime || (p.time ? p.time.split('-')[1]?.trim() : '09:30'),
        }))
      );
    }

    const oc = (branch.operationalConfig && typeof branch.operationalConfig === 'object'
      ? branch.operationalConfig
      : {}) as any;
    setReceiptPrefix(oc.receiptPrefix || suggestReceiptPrefix(branch.code, branch.activeAcademicYear));
    setInstallmentSchedule(oc.installmentSchedule || 'Term-wise');
    setLateFeeRule(oc.lateFeeRule || '₹100/day after 5 grace days');
    setAttendanceMode(oc.attendanceMode || 'Daily');
    setGradingScale(oc.gradingScale || 'CGPA');
    setHallTicketRules(oc.examHallTicketRules || 'Minimum 75% attendance & zero pending fee dues');
    setWhatsappBranchTag(oc.whatsappBranchTag || branch.code || '');
    setEmailTemplateDefaults(oc.emailTemplateDefaults || 'Warm regards, Admissions & Registrar Office');
    setFacilities(Array.isArray(branch.facilities) ? branch.facilities : []);
    setSaveError(null);
    setAdminFeedback(null);
  }, [branchConfig]);

  if (!branch) return null;

  const toggleBoard = (b: string) => {
    setBoards((prev) => (prev.includes(b) ? prev.filter((x) => x !== b) : [...prev, b]));
  };

  const addCustomBoard = () => {
    const val = customBoard.trim();
    if (!val) return;
    if (!boards.includes(val)) setBoards((prev) => [...prev, val]);
    setCustomBoard('');
  };

  const toggleGrade = (gradeName: string, category: 'SCHOOL' | 'COLLEGE') => {
    setGradeRows((prev) => {
      if (prev.some((r) => r.gradeName === gradeName)) {
        return prev.filter((r) => r.gradeName !== gradeName);
      }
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

  const addCustomGrade = () => {
    const val = customGrade.trim();
    if (!val) return;
    if (!gradeRows.some((r) => r.gradeName.toLowerCase() === val.toLowerCase())) {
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
    }
    setCustomGrade('');
  };

  const applyDefaultsToAll = () => {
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
  };

  const updateGradeField = (idx: number, field: keyof GradeRow, value: string) => {
    setGradeRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const toggleFacility = (fac: string) => {
    setFacilities((prev) => (prev.includes(fac) ? prev.filter((f) => f !== fac) : [...prev, fac]));
  };

  const handleCreateAdmin = async () => {
    if (!adminName.trim() || !adminEmail.trim() || !adminPhone.trim() || !adminPassword.trim()) {
      setAdminFeedback({ ok: false, text: 'Please enter Name, Email, Phone, and Password.' });
      return;
    }
    setCreatingAdmin(true);
    setAdminFeedback(null);
    try {
      const res = await api.provisionStaffUser({
        branchId: branch.id,
        role: adminRole,
        fullName: adminName.trim(),
        email: adminEmail.trim(),
        phone: adminPhone.trim(),
        password: adminPassword,
      });
      if (res?.success) {
        setAdminFeedback({ ok: true, text: `Assigned ${adminName.trim()} (${adminRole}) to ${branch.code}.` });
        setAdminName('');
        setAdminEmail('');
        setAdminPhone('');
        setAdminPassword('');
        setShowAdminForm(false);
        await onSaved(branch, `✅ Assigned Branch Admin ${adminName.trim()} to ${branch.code}`);
      } else {
        setAdminFeedback({ ok: false, text: res?.message || 'Failed to assign Branch Admin.' });
      }
    } catch (e: any) {
      setAdminFeedback({ ok: false, text: e?.message || 'Error creating Branch Admin.' });
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleSaveAllChanges = async () => {
    if (savingAll) return;
    setSavingAll(true);
    setSaveError(null);
    try {
      const payload = {
        institutionType,
        facilities,
        academicConfig: {
          boards,
          workingDays,
          termDates: { term1Start, term1End, term2Start, term2End },
          bellSchedule,
          gradeConfigs: gradeRows.map((r) => ({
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
          })),
        },
        operationalConfig: {
          receiptPrefix: receiptPrefix.trim(),
          installmentSchedule,
          lateFeeRule: lateFeeRule.trim(),
          attendanceMode,
          gradingScale,
          examHallTicketRules: hallTicketRules.trim(),
          whatsappBranchTag: whatsappBranchTag.trim(),
          emailTemplateDefaults: emailTemplateDefaults.trim(),
        },
      };

      const res = await api.updateBranch(branch.id, payload);
      if (!res?.success || !res?.branch) {
        setSaveError(res?.message || 'Failed to save branch configuration.');
        setSavingAll(false);
        return;
      }

      setSavingAll(false);
      await onSaved(res.branch, `✅ Saved all branch changes for ${res.branch.name} (${res.branch.code})`);
    } catch (err: any) {
      setSaveError(err?.message || 'Failed to save branch configuration.');
      setSavingAll(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Back to All Branches */}
      <TouchableOpacity style={[styles.backBtn, webNoOutline]} onPress={onBack}>
        <Text style={styles.backBtnText}>← Back to All Branches</Text>
      </TouchableOpacity>

      {/* Step 1: Branch Identity Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              🏫 {branch.name} ({branch.code})
            </Text>
            <Text style={styles.cardMeta}>
              City: {branch.city}
              {branch.state ? `, ${branch.state}` : ''} {branch.pincode || ''} • Active Session:{' '}
              {branch.activeAcademicYear || '2026-2027'} • Status: {branch.admissionStatus || 'OPEN'}
            </Text>
            <Text style={styles.cardMeta}>
              Principal: {branch.principalName || 'Not Set'}
              {branch.principalDesignation ? ` (${branch.principalDesignation})` : ''} • Timings:{' '}
              {branch.campusTimings || '8:30 AM - 3:30 PM'} • Medium: {branch.mediumOfInstruction || 'English'}
            </Text>
            <Text style={styles.cardMeta}>
              Affiliation: {branch.affiliationNo || 'N/A'} • Phone: {branch.phone || 'N/A'} • Email:{' '}
              {branch.email || 'N/A'}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.editBtn, webNoOutline]}
              onPress={() => onOpenEditModal(branch)}
            >
              <Text style={styles.editBtnText}>✏️ Edit Branch</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.deleteBtn, webNoOutline]}
              onPress={() => onDeleteBranch(branch)}
            >
              <Text style={styles.deleteBtnText}>🗑️</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Text style={styles.subTitle}>Institution Type</Text>
        <View style={styles.chipRow}>
          {INSTITUTION_OPTIONS.map((opt) => {
            const active = institutionType === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                style={[styles.pillBtn, active && styles.pillBtnActive, webNoOutline]}
                onPress={() => setInstitutionType(opt.value)}
              >
                <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>{opt.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Step 2A: Enabled Boards / Curricula / University Affiliation */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📚 Enabled Boards / Curricula / University Affiliation</Text>
        <View style={styles.chipRow}>
          {QUICK_BOARDS.map((b) => {
            const active = boards.includes(b);
            return (
              <TouchableOpacity
                key={b}
                style={[styles.pillBtn, active && styles.pillBtnActive, webNoOutline]}
                onPress={() => toggleBoard(b)}
              >
                <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>
                  {active ? `✓ ${b}` : b}
                </Text>
              </TouchableOpacity>
            );
          })}
          {boards
            .filter((b) => !QUICK_BOARDS.includes(b))
            .map((b) => (
              <TouchableOpacity
                key={b}
                style={[styles.pillBtn, styles.pillBtnActive, webNoOutline]}
                onPress={() => toggleBoard(b)}
              >
                <Text style={[styles.pillBtnText, styles.pillBtnTextActive]}>✓ {b}</Text>
              </TouchableOpacity>
            ))}
        </View>

        <View style={styles.inlineRow}>
          <TextInput
            style={[styles.input, webNoOutline, { flex: 1 }]}
            placeholder="Add custom board, curriculum or university affiliation..."
            value={customBoard}
            onChangeText={setCustomBoard}
          />
          <TouchableOpacity style={[styles.primaryBtn, webNoOutline]} onPress={addCustomBoard}>
            <Text style={styles.primaryBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Step 2B: Grade-by-Grade Configuration Table */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🎓 Grade-by-Grade Academic & Fee Configuration</Text>
        <Text style={styles.helperText}>
          Select grades (Pre-KG to Grade 12) or college streams/departments, then customize sections, capacity, medium, and fee heads per grade.
        </Text>

        <Text style={styles.subTitle}>School Grades (Pre-KG to Grade 12)</Text>
        <View style={[styles.chipRow, { marginBottom: 10 }]}>
          {SCHOOL_GRADES.map((g) => {
            const active = gradeRows.some((r) => r.gradeName === g);
            return (
              <TouchableOpacity
                key={g}
                style={[styles.miniChip, active && styles.miniChipActive, webNoOutline]}
                onPress={() => toggleGrade(g, 'SCHOOL')}
              >
                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{g}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={styles.subTitle}>College Streams & Departments</Text>
        <View style={[styles.chipRow, { marginBottom: 10 }]}>
          {COLLEGE_STREAMS.map((s) => {
            const active = gradeRows.some((r) => r.gradeName === s);
            return (
              <TouchableOpacity
                key={s}
                style={[styles.miniChip, active && styles.miniChipActive, webNoOutline]}
                onPress={() => toggleGrade(s, 'COLLEGE')}
              >
                <Text style={[styles.miniChipText, active && styles.miniChipTextActive]}>{s}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.inlineRow, { marginBottom: 14 }]}>
          <TextInput
            style={[styles.input, webNoOutline, { flex: 1 }]}
            placeholder="Add custom grade or college department (e.g., B.Tech AI & ML)..."
            value={customGrade}
            onChangeText={setCustomGrade}
          />
          <TouchableOpacity style={[styles.primaryBtn, webNoOutline]} onPress={addCustomGrade}>
            <Text style={styles.primaryBtnText}>+ Add Grade/Stream</Text>
          </TouchableOpacity>
        </View>

        {/* Bulk Defaults Bar */}
        <View style={styles.defaultsBox}>
          <Text style={styles.defaultsTitle}>Quick Bulk Defaults (Apply to All Enabled Grades)</Text>
          <View style={styles.defaultsGrid}>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Sections</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defSections} onChangeText={setDefSections} />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Max / Section</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defIntake} onChangeText={setDefIntake} keyboardType="numeric" />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Medium</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defMedium} onChangeText={setDefMedium} />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Tuition ₹</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defTuition} onChangeText={setDefTuition} keyboardType="numeric" />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Admission ₹</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defAdmission} onChangeText={setDefAdmission} keyboardType="numeric" />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Transport ₹</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defTransport} onChangeText={setDefTransport} keyboardType="numeric" />
            </View>
            <View style={styles.defField}>
              <Text style={styles.defLabel}>Library ₹</Text>
              <TextInput style={[styles.defInput, webNoOutline]} value={defLibrary} onChangeText={setDefLibrary} keyboardType="numeric" />
            </View>
          </View>
          <TouchableOpacity style={[styles.primaryBtn, { alignSelf: 'flex-start' }, webNoOutline]} onPress={applyDefaultsToAll}>
            <Text style={styles.primaryBtnText}>Apply Defaults to All Grades ({gradeRows.length})</Text>
          </TouchableOpacity>
        </View>

        {/* Grade-by-Grade Editable Table */}
        <ScrollView horizontal showsHorizontalScrollIndicator style={{ marginTop: 12 }}>
          <View style={styles.tableWrap}>
            <View style={styles.tableHeader}>
              <Text style={[styles.th, { width: 135 }]}>Grade / Stream</Text>
              <Text style={[styles.th, { width: 100 }]}>Sections</Text>
              <Text style={[styles.th, { width: 85 }]}>Max/Sec</Text>
              <Text style={[styles.th, { width: 100 }]}>Medium</Text>
              <Text style={[styles.th, { width: 95 }]}>Tuition ₹</Text>
              <Text style={[styles.th, { width: 95 }]}>Admission ₹</Text>
              <Text style={[styles.th, { width: 95 }]}>Transport ₹</Text>
              <Text style={[styles.th, { width: 95 }]}>Library ₹</Text>
              <Text style={[styles.th, { width: 58 }]}>Remove</Text>
            </View>
            {gradeRows.length === 0 ? (
              <Text style={styles.emptyText}>No grades or college streams selected yet. Click chips above to add.</Text>
            ) : (
              gradeRows.map((row, idx) => (
                <View key={row.gradeName} style={styles.tableRow}>
                  <Text style={[styles.tdName, { width: 135 }]}>{row.gradeName}</Text>
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 100 }]}
                    value={row.sectionsText}
                    onChangeText={(v) => updateGradeField(idx, 'sectionsText', v)}
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 85 }]}
                    value={row.maxIntake}
                    onChangeText={(v) => updateGradeField(idx, 'maxIntake', v)}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 100 }]}
                    value={row.medium}
                    onChangeText={(v) => updateGradeField(idx, 'medium', v)}
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 95 }]}
                    value={row.tuitionFee}
                    onChangeText={(v) => updateGradeField(idx, 'tuitionFee', v)}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 95 }]}
                    value={row.admissionFee}
                    onChangeText={(v) => updateGradeField(idx, 'admissionFee', v)}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 95 }]}
                    value={row.transportFee}
                    onChangeText={(v) => updateGradeField(idx, 'transportFee', v)}
                    keyboardType="numeric"
                  />
                  <TextInput
                    style={[styles.tdInput, webNoOutline, { width: 95 }]}
                    value={row.libraryFee}
                    onChangeText={(v) => updateGradeField(idx, 'libraryFee', v)}
                    keyboardType="numeric"
                  />
                  <TouchableOpacity
                    style={[styles.removeBtn, webNoOutline]}
                    onPress={() => setGradeRows((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Text style={styles.removeBtnText}>✕</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </View>

      {/* Step 2C: Academic Calendar & Bell Schedule */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📅 Academic Calendar & Bell Schedule</Text>
        <View style={styles.grid2}>
          <View style={styles.col}>
            <Text style={styles.subTitle}>Working Days</Text>
            <View style={styles.chipRow}>
              {(['MON_FRI', 'MON_SAT'] as const).map((wd) => (
                <TouchableOpacity
                  key={wd}
                  style={[styles.pillBtn, workingDays === wd && styles.pillBtnActive, webNoOutline]}
                  onPress={() => setWorkingDays(wd)}
                >
                  <Text style={[styles.pillBtnText, workingDays === wd && styles.pillBtnTextActive]}>
                    {wd === 'MON_FRI' ? 'Mon – Fri' : 'Mon – Sat'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
          <View style={styles.col}>
            <Text style={styles.subTitle}>Term 1 / Sem 1 (Start → End)</Text>
            <View style={styles.inlineRow}>
              <TextInput style={[styles.input, webNoOutline, { flex: 1 }]} value={term1Start} onChangeText={setTerm1Start} placeholder="YYYY-MM-DD" />
              <TextInput style={[styles.input, webNoOutline, { flex: 1 }]} value={term1End} onChangeText={setTerm1End} placeholder="YYYY-MM-DD" />
            </View>
          </View>
          <View style={styles.col}>
            <Text style={styles.subTitle}>Term 2 / Sem 2 (Start → End)</Text>
            <View style={styles.inlineRow}>
              <TextInput style={[styles.input, webNoOutline, { flex: 1 }]} value={term2Start} onChangeText={setTerm2Start} placeholder="YYYY-MM-DD" />
              <TextInput style={[styles.input, webNoOutline, { flex: 1 }]} value={term2End} onChangeText={setTerm2End} placeholder="YYYY-MM-DD" />
            </View>
          </View>
        </View>

        <Text style={[styles.subTitle, { marginTop: 12 }]}>Period Timings / Bell Schedule</Text>
        <View style={{ gap: 8 }}>
          {bellSchedule.map((p, idx) => (
            <View key={`bell-${idx}`} style={styles.inlineRow}>
              <TextInput
                style={[styles.input, webNoOutline, { width: 90 }]}
                value={p.label}
                onChangeText={(v) => setBellSchedule((prev) => prev.map((x, i) => (i === idx ? { ...x, label: v } : x)))}
                placeholder="P1"
              />
              <TextInput
                style={[styles.input, webNoOutline, { flex: 1 }]}
                value={p.startTime}
                onChangeText={(v) => setBellSchedule((prev) => prev.map((x, i) => (i === idx ? { ...x, startTime: v } : x)))}
                placeholder="08:45"
              />
              <TextInput
                style={[styles.input, webNoOutline, { flex: 1 }]}
                value={p.endTime}
                onChangeText={(v) => setBellSchedule((prev) => prev.map((x, i) => (i === idx ? { ...x, endTime: v } : x)))}
                placeholder="09:30"
              />
              <TouchableOpacity
                style={[styles.removeBtn, webNoOutline]}
                onPress={() => setBellSchedule((prev) => prev.filter((_, i) => i !== idx))}
              >
                <Text style={styles.removeBtnText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
          <TouchableOpacity
            style={[styles.secondaryBtn, { alignSelf: 'flex-start' }, webNoOutline]}
            onPress={() =>
              setBellSchedule((prev) => [...prev, { label: `P${prev.length + 1}`, startTime: '14:15', endTime: '15:00' }])
            }
          >
            <Text style={styles.secondaryBtnText}>+ Add Period Slot</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Step 3: Operational, Billing & Portal Setup */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={styles.cardTitle}>🛡️ Operational, Fee & Portal Setup</Text>
            <Text style={styles.helperText}>Branch Admin assignment, fee billing rules, attendance/exam policies, and messaging defaults.</Text>
          </View>
        </View>

        {/* Assigned Branch Admins */}
        <View style={styles.subBox}>
          <View style={styles.cardHeader}>
            <Text style={styles.subBoxTitle}>Branch Admin Account(s)</Text>
            <TouchableOpacity
              style={[styles.secondaryBtn, webNoOutline]}
              onPress={() => setShowAdminForm((v) => !v)}
            >
              <Text style={styles.secondaryBtnText}>
                {showAdminForm ? 'Cancel' : '+ Assign / Create Branch Admin'}
              </Text>
            </TouchableOpacity>
          </View>

          {assignedAdmins.length === 0 ? (
            <Text style={styles.helperText}>No local Branch Admin assigned yet for {branch.code}.</Text>
          ) : (
            <View style={{ gap: 6, marginTop: 6 }}>
              {assignedAdmins.map((adm: any) => (
                <View key={adm.id} style={styles.adminRow}>
                  <Text style={styles.adminName}>{adm.fullName}</Text>
                  <Text style={styles.adminMeta}>
                    {adm.email} • {adm.mobile || adm.phone || 'No phone'} • {adm.role}
                  </Text>
                </View>
              ))}
            </View>
          )}

          {adminFeedback ? (
            <View style={[styles.feedbackBox, adminFeedback.ok ? styles.feedbackOk : styles.feedbackErr]}>
              <Text style={[styles.feedbackText, { color: adminFeedback.ok ? '#15803D' : '#B91C1C' }]}>
                {adminFeedback.text}
              </Text>
            </View>
          ) : null}

          {showAdminForm ? (
            <View style={{ marginTop: 10, gap: 10 }}>
              <View style={styles.grid2}>
                <View style={styles.col}>
                  <Text style={styles.subTitle}>Full Name *</Text>
                  <TextInput style={[styles.input, webNoOutline]} value={adminName} onChangeText={setAdminName} placeholder="Admin Name" autoComplete="off" />
                </View>
                <View style={styles.col}>
                  <Text style={styles.subTitle}>Official Email *</Text>
                  <TextInput style={[styles.input, webNoOutline]} value={adminEmail} onChangeText={setAdminEmail} placeholder="admin@skanda.edu.in" autoCapitalize="none" autoComplete="off" />
                </View>
              </View>
              <View style={styles.grid2}>
                <View style={styles.col}>
                  <Text style={styles.subTitle}>Phone *</Text>
                  <TextInput style={[styles.input, webNoOutline]} value={adminPhone} onChangeText={setAdminPhone} placeholder="9845012345" keyboardType="phone-pad" autoComplete="off" />
                </View>
                <View style={styles.col}>
                  <Text style={styles.subTitle}>Role</Text>
                  <TextInput style={[styles.input, webNoOutline]} value={adminRole} onChangeText={setAdminRole} placeholder="ADMIN" />
                </View>
                <View style={styles.col}>
                  <Text style={styles.subTitle}>Password *</Text>
                  <PasswordInput value={adminPassword} onChangeText={setAdminPassword} placeholder="Temporary password" autoComplete="new-password" />
                </View>
              </View>
              <TouchableOpacity
                style={[styles.primaryBtn, { alignSelf: 'flex-start' }, webNoOutline]}
                onPress={handleCreateAdmin}
                disabled={creatingAdmin}
              >
                <Text style={styles.primaryBtnText}>{creatingAdmin ? 'Creating...' : 'Create & Assign Admin'}</Text>
              </TouchableOpacity>
            </View>
          ) : null}
        </View>

        {/* Fee & Billing Rules */}
        <View style={styles.subBox}>
          <Text style={styles.subBoxTitle}>Fee & Billing Rules</Text>
          <View style={styles.grid2}>
            <View style={styles.col}>
              <Text style={styles.subTitle}>Receipt Prefix</Text>
              <TextInput style={[styles.input, webNoOutline]} value={receiptPrefix} onChangeText={setReceiptPrefix} placeholder="TMK001-2627-" />
            </View>
            <View style={styles.col}>
              <Text style={styles.subTitle}>Late Fee Rule</Text>
              <TextInput style={[styles.input, webNoOutline]} value={lateFeeRule} onChangeText={setLateFeeRule} placeholder="₹100/day after 5 grace days" />
            </View>
          </View>
          <Text style={[styles.subTitle, { marginTop: 8 }]}>Installment Schedule</Text>
          <View style={styles.chipRow}>
            {INSTALLMENT_OPTIONS.map((opt) => (
              <TouchableOpacity
                key={opt}
                style={[styles.pillBtn, installmentSchedule === opt && styles.pillBtnActive, webNoOutline]}
                onPress={() => setInstallmentSchedule(opt)}
              >
                <Text style={[styles.pillBtnText, installmentSchedule === opt && styles.pillBtnTextActive]}>{opt}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Attendance & Exam Settings */}
        <View style={styles.subBox}>
          <Text style={styles.subBoxTitle}>Attendance & Exam Settings</Text>
          <View style={styles.grid2}>
            <View style={styles.col}>
              <Text style={styles.subTitle}>Attendance Mode</Text>
              <View style={styles.chipRow}>
                {ATTENDANCE_MODES.map((m) => (
                  <TouchableOpacity
                    key={m}
                    style={[styles.pillBtn, attendanceMode === m && styles.pillBtnActive, webNoOutline]}
                    onPress={() => setAttendanceMode(m)}
                  >
                    <Text style={[styles.pillBtnText, attendanceMode === m && styles.pillBtnTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            <View style={styles.col}>
              <Text style={styles.subTitle}>Grading Scale</Text>
              <View style={styles.chipRow}>
                {GRADING_SCALES.map((gs) => (
                  <TouchableOpacity
                    key={gs}
                    style={[styles.miniChip, gradingScale === gs && styles.miniChipActive, webNoOutline]}
                    onPress={() => setGradingScale(gs)}
                  >
                    <Text style={[styles.miniChipText, gradingScale === gs && styles.miniChipTextActive]}>{gs}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          <View style={{ marginTop: 8 }}>
            <Text style={styles.subTitle}>Hall Ticket / Exam Rules</Text>
            <TextInput style={[styles.input, webNoOutline]} value={hallTicketRules} onChangeText={setHallTicketRules} />
          </View>
        </View>

        {/* Notification & Integration Defaults */}
        <View style={styles.subBox}>
          <Text style={styles.subBoxTitle}>Notification & Integration Defaults</Text>
          <View style={styles.grid2}>
            <View style={styles.col}>
              <Text style={styles.subTitle}>WhatsApp Branch Tag / Sender ID</Text>
              <TextInput style={[styles.input, webNoOutline]} value={whatsappBranchTag} onChangeText={setWhatsappBranchTag} placeholder="TMK001" />
            </View>
            <View style={styles.col}>
              <Text style={styles.subTitle}>Email Template Defaults</Text>
              <TextInput style={[styles.input, webNoOutline]} value={emailTemplateDefaults} onChangeText={setEmailTemplateDefaults} />
            </View>
          </View>
        </View>
      </View>

      {/* Campus Facilities */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>🏛️ Campus Facilities</Text>
        <View style={styles.chipRow}>
          {FACILITY_PRESETS.map((fac) => {
            const active = facilities.includes(fac);
            return (
              <TouchableOpacity
                key={fac}
                style={[styles.pillBtn, active && styles.pillBtnActive, webNoOutline]}
                onPress={() => toggleFacility(fac)}
              >
                <Text style={[styles.pillBtnText, active && styles.pillBtnTextActive]}>
                  {active ? `✓ ${fac}` : `+ ${fac}`}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {saveError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠️ {saveError}</Text>
        </View>
      ) : null}

      {/* Sticky Save All Branch Changes Bar */}
      <View style={styles.stickySaveBar}>
        <Text style={styles.stickyHint}>
          Updates Boards, Grade-by-Grade Structure, Calendar, Operational Rules & Facilities for {branch.code}.
        </Text>
        <Pressable
          style={[styles.saveAllBtn, savingAll && { opacity: 0.7 }, webNoOutline]}
          onPress={handleSaveAllChanges}
          disabled={savingAll}
        >
          {savingAll ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Text style={styles.saveAllBtnText}>Save All Branch Changes</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 14, paddingBottom: 28 },
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  backBtnText: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap',
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  cardMeta: { fontSize: 12.5, color: '#475569', marginTop: 3 },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  editBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  editBtnText: { fontSize: 12.5, fontWeight: '700', color: '#1D4ED8' },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  deleteBtnText: { fontSize: 13 },
  subTitle: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  helperText: { fontSize: 12, color: '#64748B' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pillBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  pillBtnActive: { borderColor: '#1D4ED8', backgroundColor: '#1D4ED8' },
  pillBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  pillBtnTextActive: { color: '#FFFFFF' },
  miniChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  miniChipActive: { borderColor: '#1D4ED8', backgroundColor: '#1D4ED8' },
  miniChipText: { fontSize: 11.5, fontWeight: '700', color: '#334155' },
  miniChipTextActive: { color: '#FFFFFF' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 11,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A',
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  secondaryBtn: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  secondaryBtnText: { color: '#1D4ED8', fontSize: 12, fontWeight: '700' },
  defaultsBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  defaultsTitle: { fontSize: 12.5, fontWeight: '800', color: '#1E293B' },
  defaultsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  defField: { flex: 1, minWidth: 100 },
  defLabel: { fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 },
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
  tableWrap: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, overflow: 'hidden' },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    paddingVertical: 9,
    paddingHorizontal: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  th: { fontSize: 11.5, fontWeight: '800', color: '#334155' },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  tdName: { fontSize: 12.5, fontWeight: '700', color: '#0F172A' },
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
  emptyText: { padding: 14, fontSize: 12.5, color: '#64748B' },
  removeBtn: {
    width: 32,
    height: 30,
    borderRadius: 6,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeBtnText: { color: '#DC2626', fontSize: 12, fontWeight: '800' },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  col: { flex: 1, minWidth: 210 },
  subBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12,
    gap: 8,
  },
  subBoxTitle: { fontSize: 13.5, fontWeight: '800', color: '#1E293B' },
  adminRow: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    padding: 10,
  },
  adminName: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  adminMeta: { fontSize: 12, color: '#475569', marginTop: 2 },
  feedbackBox: { padding: 9, borderRadius: 8, borderWidth: 1, marginTop: 4 },
  feedbackOk: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  feedbackErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  feedbackText: { fontSize: 12, fontWeight: '600' },
  errorBanner: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
  },
  errorText: { color: '#B91C1C', fontSize: 13, fontWeight: '700' },
  stickySaveBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#BFDBFE',
    borderRadius: 14,
    padding: 14,
    ...(Platform.OS === 'web'
      ? ({ position: 'sticky', bottom: 12, zIndex: 20, boxShadow: '0 8px 24px rgba(15,23,42,0.10)' } as any)
      : {}),
  },
  stickyHint: { fontSize: 12.5, color: '#475569', flex: 1, minWidth: 220 },
  saveAllBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 10,
    minWidth: 200,
    alignItems: 'center',
  },
  saveAllBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
});

export default BranchDetailWorkspace;
