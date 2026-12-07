import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { PublicHeader } from '../components/PublicHeader';
import { StudentHeader } from '../components/StudentHeader';
import { PublicFooter } from '../components/PublicFooter';
import { StudentFooter } from '../components/StudentFooter';
import { AdmissionStepper } from '../components/AdmissionStepper';
import { CurriculumModal } from '../components/CurriculumModal';
import { generateApplicationPdf } from '../utils/pdfGenerator';

interface WizardProps {
  initialStep?: number;
}

const STEP_NAMES = [
  'Student Details',
  'Programme',
  'Board Selection',
  'Curriculum & Subjects',
  'Parent / Guardian',
  'Previous Education',
  'Facilities & Documents',
  'Review & Submit',
];

const LEVEL_CARDS = [
  { key: 'Pre-Primary', icon: '🧸', title: 'Pre-Primary', desc: 'Nursery, LKG, UKG', typeIdx: 0 },
  { key: 'Primary', icon: '📖', title: 'Primary', desc: 'Grade 1 to 5', typeIdx: 0 },
  { key: 'Secondary', icon: '🏫', title: 'Secondary', desc: 'Grade 6 to 10', typeIdx: 0 },
  { key: 'PU', icon: '📚', title: 'Senior Secondary (PU)', desc: 'Grade 11–12 / 1st & 2nd PU', typeIdx: 1 },
  { key: 'UG', icon: '🎓', title: 'Undergraduate (UG)', desc: 'B.Tech, B.E., BCA, BBA, B.Com, B.Sc', typeIdx: 2 },
  { key: 'PG', icon: '🏛️', title: 'Postgraduate (PG)', desc: 'M.Tech, MBA, MCA, M.Sc', typeIdx: 3 },
];

const STAGE_CLASSES: Record<string, string[]> = {
  'Pre-Primary': ['Nursery', 'LKG', 'UKG'],
  Primary: ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5'],
  Secondary: ['Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10'],
};

const ALL_SCHOOL_CLASSES = [...STAGE_CLASSES['Pre-Primary'], ...STAGE_CLASSES.Primary, ...STAGE_CLASSES.Secondary, 'Grade 11', 'Grade 12'];

const COURSE_LIST: Record<number, string[]> = {
  1: ['Grade 11', 'Grade 12', '1st PU', '2nd PU'],
  2: ['B.Tech', 'B.E.', 'BCA', 'BBA', 'B.Com', 'B.Sc'],
  3: ['M.Tech', 'MBA', 'MCA', 'M.Sc'],
};

const SPECIALIZATIONS: Record<string, string[]> = {
  'B.Tech': ['Computer Science', 'Electronics', 'Mechanical', 'AI & Data Science'],
  'B.E.': ['Computer Science', 'Electronics', 'Mechanical', 'Civil', 'AI & Data Science'],
  BCA: ['Cloud Computing', 'Data Science'],
  BBA: ['Finance', 'Marketing', 'HR'],
  'B.Com': ['Accounting', 'Taxation'],
  'B.Sc': ['PCM', 'Computer Science'],
  'M.Tech': ['VLSI', 'Data Science'],
  MBA: ['Finance', 'Marketing', 'HR', 'Business Analytics'],
  MCA: ['General', 'AI & ML'],
  'M.Sc': ['Maths', 'Physics', 'Chemistry'],
};

const COMPETITIVE_EXAM_MAP: Record<string, string[]> = {
  'Science – PCMB': ['CET', 'NEET', 'JEE (Main) & Advanced', 'None'],
  'Science – PCMC': ['CET', 'JEE (Main) & Advanced', 'None'],
  'Commerce – CEBA': ['CA Foundation', 'CUET', 'CLAT', 'None'],
  'Commerce – SEBA': ['CA Foundation', 'CUET', 'CLAT', 'None'],
  'Arts – HEPS': ['CLAT', 'CUET', 'None'],
};

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const AdmissionWizardScreen: React.FC<WizardProps> = ({ initialStep = 1 }) => {
  const { user, application, updateApplicationLocally, navigateTo } = useAuth();

  const [currentStep, setCurrentStep] = useState<number>(Math.min(8, Math.max(1, initialStep)));
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [submittedApp, setSubmittedApp] = useState<any>(null);

  const [curriculumModalOpen, setCurriculumModalOpen] = useState(false);
  const [previewBoardKey, setPreviewBoardKey] = useState<'CBSE' | 'ICSE_ISC' | 'STATE' | null>(null);

  // Step 1: Student Details
  const [fname, setFname] = useState('');
  const [mname, setMname] = useState('');
  const [lname, setLname] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('');
  const [category, setCategory] = useState('General');
  const [bloodGroup, setBloodGroup] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [nationality, setNationality] = useState('Indian');
  const [address, setAddress] = useState('');

  // Step 2: Programme
  const [typeIdx, setTypeIdx] = useState<number | null>(null);
  const [stage, setStage] = useState<string | null>(null);
  const [cls, setCls] = useState<string | null>(null);
  const [entryType, setEntryType] = useState<'Regular' | 'Lateral entry' | 'Mid-year transfer'>('Regular');
  const [comingFrom, setComingFrom] = useState('');
  const [lastCompletedYear, setLastCompletedYear] = useState('');
  const [previousTechRegNo, setPreviousTechRegNo] = useState('');
  const [publicExamRegNo, setPublicExamRegNo] = useState('');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [attendanceMode, setAttendanceMode] = useState<'Regular Full-Time' | 'Part-Time' | 'Online' | ''>('Regular Full-Time');
  const [hostelRequired, setHostelRequired] = useState<boolean>(false);
  const [transportRequired, setTransportRequired] = useState<boolean>(false);

  // Step 3: Board Selection
  const [board, setBoard] = useState<string | null>(null);

  // Step 4: Curriculum & Subjects + Competitive Exams
  const [langOrStream, setLangOrStream] = useState<string | null>(null);
  const [competitiveExams, setCompetitiveExams] = useState<string[]>([]);

  // Step 5: Parent / Guardian
  const [fatherName, setFatherName] = useState('');
  const [fatherOccupation, setFatherOccupation] = useState('');
  const [motherName, setMotherName] = useState('');
  const [motherOccupation, setMotherOccupation] = useState('');
  const [guardianName, setGuardianName] = useState('');
  const [annualIncome, setAnnualIncome] = useState('');
  const [parentMobile, setParentMobile] = useState('');
  const [parentEmail, setParentEmail] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');

  // Step 6: Previous Education
  const [skipPrevEdu, setSkipPrevEdu] = useState(false);
  const [lastSchool, setLastSchool] = useState('');
  const [lastBoard, setLastBoard] = useState('');
  const [passingYear, setPassingYear] = useState('');
  const [marksPct, setMarksPct] = useState('');
  const [prevMedium, setPrevMedium] = useState('English');
  const [reasonLeaving, setReasonLeaving] = useState('');
  const [tcNumber, setTcNumber] = useState('');

  // Step 7: Facilities & Documents
  const [libraryOpted, setLibraryOpted] = useState(true);
  const [uploadedDocs, setUploadedDocs] = useState<Record<string, any>>({});

  // Step 8: Declaration
  const [declared, setDeclared] = useState(false);

  const scrollViewRef = useRef<ScrollView>(null);

  const scrollPageToTop = () => {
    scrollViewRef.current?.scrollTo({ y: 0, animated: false });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
    }
  };

  useEffect(() => {
    setCurrentStep(Math.min(8, Math.max(1, initialStep)));
  }, [initialStep]);

  useEffect(() => {
    scrollPageToTop();
  }, [currentStep]);

  // Show resume banner if resumed=1
  useEffect(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search);
      if (qs.get('resumed') === '1') {
        setBanner({
          text: `Welcome back! Resuming your saved application from Step ${initialStep}.`,
          type: 'success',
        });
      }
    }
  }, [initialStep]);

  // Hydrate from saved application
  useEffect(() => {
    if (!application) return;
    const sd = (application.studentDetails || {}) as any;
    if (sd.firstName) setFname(sd.firstName);
    else if (sd.fullName) setFname(sd.fullName.split(' ')[0] || '');
    if (sd.middleName) setMname(sd.middleName);
    if (sd.lastName) setLname(sd.lastName);
    if (sd.dob) setDob(sd.dob);
    if (sd.gender) setGender(sd.gender);
    if (sd.category) setCategory(sd.category);
    if (sd.bloodGroup) setBloodGroup(sd.bloodGroup);
    if (application.aadhaarNumber || sd.aadhaarNumber) {
      setAadhaarNumber(application.aadhaarNumber || sd.aadhaarNumber);
    }
    if (sd.nationality) setNationality(sd.nationality);
    if (sd.address) setAddress(sd.address);

    if (application.academicYear) setAcademicYear(application.academicYear);
    if (application.course || application.classOrCourse) {
      const savedCls = application.course || application.classOrCourse || '';
      setCls(savedCls);
      if (COURSE_LIST[1].includes(savedCls)) setTypeIdx(1);
      else if (COURSE_LIST[2].includes(savedCls)) setTypeIdx(2);
      else if (COURSE_LIST[3].includes(savedCls)) setTypeIdx(3);
      else {
        setTypeIdx(0);
        if (STAGE_CLASSES['Pre-Primary'].includes(savedCls)) setStage('Pre-Primary');
        else if (STAGE_CLASSES.Primary.includes(savedCls)) setStage('Primary');
        else setStage('Secondary');
      }
    }
    if (sd.entryType) setEntryType(sd.entryType);
    if (sd.comingFrom) setComingFrom(sd.comingFrom);
    if (sd.lastCompletedYear) setLastCompletedYear(sd.lastCompletedYear);
    if (application.previousTechRegNo) setPreviousTechRegNo(application.previousTechRegNo);
    if (application.publicExamRegNo) setPublicExamRegNo(application.publicExamRegNo);
    if (application.attendanceMode) setAttendanceMode(application.attendanceMode as any);
    if (application.hostelRequired !== undefined) setHostelRequired(Boolean(application.hostelRequired));
    if (application.transportRequired !== undefined) setTransportRequired(Boolean(application.transportRequired));

    if (application.board) setBoard(application.board);
    if (application.specializationOrStream) setLangOrStream(application.specializationOrStream);
    if (Array.isArray(application.competitiveExams)) setCompetitiveExams(application.competitiveExams);

    const pd = (application.parentDetails || {}) as any;
    if (pd.fatherName) setFatherName(pd.fatherName);
    if (pd.fatherOccupation) setFatherOccupation(pd.fatherOccupation);
    if (pd.motherName) setMotherName(pd.motherName);
    if (pd.motherOccupation) setMotherOccupation(pd.motherOccupation);
    if (pd.guardianName) setGuardianName(pd.guardianName);
    if (pd.annualIncome) setAnnualIncome(pd.annualIncome);
    if (pd.mobile || user?.mobile) setParentMobile(pd.mobile || user?.mobile || '');
    if (pd.email || user?.email) setParentEmail(pd.email || user?.email || '');
    if (pd.emergencyContact) setEmergencyContact(pd.emergencyContact);

    const pe = (application.previousEducation || {}) as any;
    if (pe.skipped) setSkipPrevEdu(true);
    if (pe.lastSchool) setLastSchool(pe.lastSchool);
    if (pe.lastBoard) setLastBoard(pe.lastBoard);
    if (pe.passingYear) setPassingYear(pe.passingYear);
    if (pe.marksPct) setMarksPct(pe.marksPct);
    if (pe.prevMedium) setPrevMedium(pe.prevMedium);
    if (pe.reasonLeaving) setReasonLeaving(pe.reasonLeaving);
    if (pe.tcNumber) setTcNumber(pe.tcNumber);

    const fac = (application.facilities || {}) as any;
    if (fac.library !== undefined) setLibraryOpted(Boolean(fac.library));
    if (application.documents && typeof application.documents === 'object') {
      setUploadedDocs(application.documents as any);
    }
  }, [application?.id]);

  const schoolIdx = cls ? ALL_SCHOOL_CLASSES.indexOf(cls) : -1;
  const isPrePrimary = typeIdx === 0 && schoolIdx >= 0 && schoolIdx < 3;
  const isStreamLevel = typeIdx === 1 || (typeIdx === 0 && schoolIdx >= 13);
  const isLateral = entryType === 'Lateral entry' || entryType === 'Mid-year transfer';

  const calculatedAge = useMemo(() => {
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return '';
    const d = new Date(dob);
    if (isNaN(d.getTime())) return '';
    const n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a >= 0 ? String(a) : '';
  }, [dob]);

  const availableBoards = useMemo(() => {
    if (!cls) return [];
    if (typeIdx === 0) {
      const list = [
        { code: 'CBSE', title: 'Central Board of Secondary Education', range: 'Nursery to Grade 12', fee: '₹85,000', badge: '34 Seats Left', tone: 'g' },
      ];
      if (schoolIdx >= 3) {
        list.push({ code: 'ICSE_ISC', title: 'Council for Indian School Certificate', range: 'Grade 1 to 12', fee: '₹1,10,000', badge: '8 Seats Left', tone: 'w' });
      }
      if (schoolIdx >= 3 && schoolIdx <= 12) {
        list.push({ code: 'STATE', title: 'Karnataka State Education Board', range: 'Grade 1 to 10', fee: '₹48,000', badge: 'Waitlist Only', tone: 'r' });
      }
      return list;
    }
    if (typeIdx === 1) {
      const isPu = /PU/.test(cls);
      const list: any[] = [];
      if (isPu) {
        list.push({ code: 'STATE', title: 'Department of Pre-University Education (PU Board)', range: '1st PU & 2nd PU', fee: '₹40,000', badge: '60 Seats Left', tone: 'g' });
      }
      list.push({ code: 'CBSE', title: 'Central Board of Secondary Education', range: 'Grade 11 & 12', fee: '₹95,000', badge: '20 Seats Left', tone: 'g' });
      if (!isPu) {
        list.push({ code: 'ICSE_ISC', title: 'ISC Senior Secondary', range: 'Grade 11 & 12', fee: '₹1,15,000', badge: '6 Seats Left', tone: 'w' });
      }
      return list;
    }
    // UG / PG
    const list = [
      { code: 'Bangalore University', title: 'Bangalore University Affiliated Degree', range: 'BCA, BBA, B.Com, B.Sc, M.Sc', fee: '₹70,000', badge: '25 Seats Left', tone: 'g' },
      { code: 'VTU', title: 'Visvesvaraya Technological University', range: 'B.Tech, B.E., M.Tech, MBA, MCA', fee: '₹1,20,000', badge: '10 Seats Left', tone: 'w' },
      { code: 'Skanda Autonomous', title: 'Skanda Autonomous University Programmes', range: 'B.Tech, B.E., BCA, BBA, MBA, MCA', fee: '₹1,50,000', badge: 'Open', tone: 'g' },
    ];
    return list.filter((x) => x.range.includes(cls));
  }, [typeIdx, cls, schoolIdx]);

  const coreSubjects = useMemo(() => {
    if (isPrePrimary) return ['Language & Stories', 'Numbers & Counting', 'Art & Craft', 'Rhymes & Music', 'Play & Motor Skills'];
    if (typeIdx === 0 && schoolIdx < 5) return ['English', 'Mathematics', 'Environmental Studies (EVS)', 'Art & Craft', 'Physical Education'];
    if (typeIdx === 0 && schoolIdx < 13) return ['English Language & Literature', 'Mathematics', 'Science', 'Social Science', 'ICT Basics'];
    if (isStreamLevel) return ['English', 'Subjects of the chosen combination'];
    return [`Core papers of ${cls || 'Programme'}`, 'Project work', 'Communication skills'];
  }, [typeIdx, schoolIdx, isPrePrimary, isStreamLevel, cls]);

  const step4Options = useMemo(() => {
    if (isPrePrimary) return { label: 'Select Medium of Instruction *', options: ['English', 'Kannada', 'Hindi'] };
    if (typeIdx === 0 && schoolIdx < 13) {
      return {
        label: 'Select Second Language Choice *',
        options: ['Hindi Course-A', 'Kannada (State Language)', 'Sanskrit', ...(schoolIdx >= 8 ? ['French', 'German'] : [])],
      };
    }
    if (isStreamLevel) {
      return {
        label: 'Select Stream & Subject Combination *',
        options: ['Science – PCMB', 'Science – PCMC', 'Commerce – CEBA', 'Commerce – SEBA', 'Arts – HEPS'],
      };
    }
    return {
      label: 'Select Specialisation *',
      options: (cls && SPECIALIZATIONS[cls]) || ['General'],
    };
  }, [typeIdx, schoolIdx, isPrePrimary, isStreamLevel, cls]);

  const competitiveExamChoices = useMemo(() => {
    if (!isStreamLevel || !langOrStream) return [];
    return COMPETITIVE_EXAM_MAP[langOrStream] || [];
  }, [isStreamLevel, langOrStream]);

  // Reset invalid competitive exam selections when stream changes
  useEffect(() => {
    if (!isStreamLevel || !langOrStream) {
      if (competitiveExams.length > 0) setCompetitiveExams([]);
      return;
    }
    const allowed = COMPETITIVE_EXAM_MAP[langOrStream] || [];
    setCompetitiveExams((prev) => prev.filter((ex) => allowed.includes(ex)));
  }, [langOrStream, isStreamLevel]);

  const requiredDocs = useMemo(() => {
    if (isPrePrimary) {
      return [
        { key: 'Child Photo', desc: 'Passport size JPG/PNG (max 5MB)', req: true },
        { key: 'Birth Certificate', desc: 'Mandatory proof of age', req: true },
        { key: 'Immunisation Record', desc: 'Latest vaccination card', req: true },
        { key: 'Parent ID Proof', desc: 'Aadhaar card', req: true },
      ];
    }
    const list = [
      { key: 'Student Photo', desc: 'Passport size JPG/PNG (max 5MB)', req: true },
      { key: 'Identity Proof', desc: 'Aadhaar card or Birth Certificate', req: true },
      { key: typeIdx === 0 ? 'Previous Marksheet' : typeIdx === 1 ? '10th Marksheet' : '12th / Previous Degree Marksheet', desc: 'Last academic session report card', req: typeIdx !== 0 },
      { key: 'Transfer Certificate (TC)', desc: 'Institution leaving certificate with seal', req: isLateral },
    ];
    if (isLateral) {
      list.push({ key: 'Completed-Year Marksheets', desc: 'All years or semesters finished', req: true });
      list.push({ key: 'Bridge / Equivalence Form', desc: 'Signed by previous institution', req: true });
    }
    return list;
  }, [isPrePrimary, typeIdx, isLateral]);

  const validateCurrentStep = (): string | null => {
    if (currentStep === 1) {
      if (!fname.trim()) return 'First Name is required.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) return 'Valid Date of Birth (YYYY-MM-DD) is required.';
      if (!gender) return 'Gender is required.';
      if (!/^\d{12}$/.test(aadhaarNumber.trim())) return 'Aadhaar Number is mandatory and must be exactly 12 digits.';
      if (!address.trim()) return 'Residential Address is required.';
    }
    if (currentStep === 2) {
      if (typeIdx === null || !cls) return 'Select a Programme Level and Class / Course to continue.';
      if (entryType === 'Lateral entry') {
        if (!comingFrom.trim() || !lastCompletedYear.trim() || !previousTechRegNo.trim() || !publicExamRegNo.trim()) {
          return 'For Lateral Entry, Coming From, Last Completed Year/Semester, Previous Technical Course Reg. No., and Public Exam Reg. No. (e.g., DCET) are all mandatory.';
        }
      }
      if (typeIdx >= 2 && !attendanceMode) return 'Select Mode of Attendance to continue.';
    }
    if (currentStep === 3 && !board) return 'Select a Board / University Affiliation to continue.';
    if (currentStep === 4 && !langOrStream) return 'Select the option marked * to continue.';
    if (currentStep === 5) {
      if (!/^\d{10}$/.test(parentMobile.replace(/\D/g, ''))) return 'Valid 10-digit Parent Mobile Number is required.';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail.trim())) return 'Valid Parent Email Address is required.';
      if (!/^\d{10}$/.test(emergencyContact.replace(/\D/g, ''))) return 'Valid 10-digit Emergency Contact is required.';
    }
    if (currentStep === 6 && !(isPrePrimary && skipPrevEdu)) {
      if (!lastSchool.trim()) return 'Last School / Institution Name is required.';
    }
    return null;
  };

  const buildPayload = (advance: boolean) => ({
    completedStep: currentStep,
    advance,
    institutionType: typeIdx !== null && typeIdx >= 2 ? 'COLLEGE' : 'SCHOOL',
    classOrCourse: cls,
    course: cls,
    academicYear,
    board: board === 'CBSE' || board === 'ICSE_ISC' || board === 'STATE' ? board : null,
    specializationOrStream: langOrStream || board,
    mode: attendanceMode || 'Regular Full-Time',
    attendanceMode: attendanceMode || 'Regular Full-Time',
    aadhaarNumber: aadhaarNumber.trim(),
    previousTechRegNo: previousTechRegNo.trim() || null,
    publicExamRegNo: publicExamRegNo.trim() || null,
    hostelRequired,
    transportRequired,
    competitiveExams,
    selectedSubjects: coreSubjects,
    studentDetails: {
      firstName: fname.trim(),
      middleName: mname.trim(),
      lastName: lname.trim(),
      fullName: [fname.trim(), mname.trim(), lname.trim()].filter(Boolean).join(' '),
      dob: dob.trim(),
      gender,
      category,
      bloodGroup: bloodGroup.trim(),
      aadhaarNumber: aadhaarNumber.trim(),
      nationality: nationality.trim() || 'Indian',
      address: address.trim(),
      entryType,
      comingFrom: comingFrom.trim(),
      lastCompletedYear: lastCompletedYear.trim(),
    },
    parentDetails: {
      fatherName: fatherName.trim(),
      fatherOccupation: fatherOccupation.trim(),
      motherName: motherName.trim(),
      motherOccupation: motherOccupation.trim(),
      guardianName: guardianName.trim(),
      annualIncome: annualIncome.trim(),
      mobile: parentMobile.replace(/\D/g, ''),
      email: parentEmail.trim(),
      emergencyContact: emergencyContact.replace(/\D/g, ''),
    },
    previousEducation: {
      skipped: isPrePrimary && skipPrevEdu,
      lastSchool: lastSchool.trim(),
      lastBoard: lastBoard.trim(),
      passingYear: passingYear.trim(),
      marksPct: marksPct.trim(),
      prevMedium: prevMedium.trim(),
      reasonLeaving: reasonLeaving.trim(),
      tcNumber: tcNumber.trim(),
    },
    facilities: {
      hostel: { opted: hostelRequired },
      transport: { opted: transportRequired },
      library: libraryOpted,
    },
    documents: uploadedDocs,
  });

  const persistStep = async (advance: boolean, targetStep?: number) => {
    setBanner(null);
    if (advance) {
      const err = validateCurrentStep();
      if (err) {
        setBanner({ text: err, type: 'error' });
        return;
      }
    }
    setSaving(true);
    try {
      if (application?.id) {
        const res = await api.saveAdmissionStep(application.id, buildPayload(advance));
        if (res?.application) updateApplicationLocally(res.application);
      }
      if (advance) {
        const next = targetStep || Math.min(8, currentStep + 1);
        setCurrentStep(next);
        navigateTo(`/apply/step/${next}`, { replace: true });
        scrollPageToTop();
      } else {
        setBanner({ text: 'Draft saved to MySQL ✓', type: 'success' });
      }
    } catch (e: any) {
      setBanner({ text: e?.message || 'Failed to save progress.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitFinal = async () => {
    if (!declared) {
      setBanner({ text: 'Please accept the declaration before submitting.', type: 'error' });
      return;
    }
    setSubmitting(true);
    setBanner(null);
    try {
      if (application?.id) {
        await api.saveAdmissionStep(application.id, buildPayload(false));
      }
      const res = await api.submitApplication();
      setSubmittedApp(res?.application || application);
      if (res?.application) updateApplicationLocally(res.application);
      setBanner({ text: 'Application submitted successfully!', type: 'success' });
    } catch (e: any) {
      setBanner({ text: e?.message || 'Submission failed. Please verify all required steps.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCompetitiveExam = (ex: string) => {
    if (ex === 'None') {
      setCompetitiveExams(['None']);
      return;
    }
    setCompetitiveExams((prev) => {
      const withoutNone = prev.filter((x) => x !== 'None');
      return withoutNone.includes(ex) ? withoutNone.filter((x) => x !== ex) : [...withoutNone, ex];
    });
  };

  if (submittedApp) {
    return (
      <View style={styles.root}>
        {user ? <StudentHeader /> : <PublicHeader activeNav="apply" />}
        <ScrollView contentContainerStyle={styles.scrollContent}>
          <View style={styles.container}>
            <View style={styles.card}>
              <Text style={styles.title}>✅ Application Submitted</Text>
              <Text style={styles.subtitle}>
                Your application ID is <Text style={{ fontWeight: '800', color: '#0F172A' }}>{submittedApp.applicationNo}</Text>.
              </Text>
              <Text style={styles.bodyText}>
                Programme: {cls || 'N/A'} • Board/University: {board || 'N/A'} • Academic Year: {academicYear}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 18, flexWrap: 'wrap' }}>
                <TouchableOpacity
                  style={[styles.primaryBtn, webNoOutline]}
                  onPress={() => generateApplicationPdf(submittedApp)}
                >
                  <Text style={styles.primaryBtnText}>📥 Download Application PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.secondaryBtn, webNoOutline]}
                  onPress={() => navigateTo('/student/dashboard')}
                >
                  <Text style={styles.secondaryBtnText}>Go to Applicant Dashboard →</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </ScrollView>
        {user ? <StudentFooter /> : <PublicFooter />}
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {user ? <StudentHeader /> : <PublicHeader activeNav="apply" />}
      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          <TouchableOpacity style={[styles.backOverviewBtn, webNoOutline]} onPress={() => navigateTo('/apply')}>
            <Text style={styles.backOverviewText}>← Back to Admissions Overview</Text>
          </TouchableOpacity>

          <AdmissionStepper
            currentStep={currentStep}
            maxUnlockedStep={Math.max(currentStep, application?.currentStep || 1)}
            onSelectStep={(s) => {
              if (s <= Math.max(currentStep, application?.currentStep || 1)) {
                setCurrentStep(s);
                navigateTo(`/apply/step/${s}`, { replace: true });
                scrollPageToTop();
              }
            }}
          />

          {banner ? (
            <View style={[styles.banner, banner.type === 'error' ? styles.bannerErr : styles.bannerOk]}>
              <Text style={[styles.bannerText, banner.type === 'error' ? { color: '#B91C1C' } : { color: '#047857' }]}>
                {banner.text}
              </Text>
            </View>
          ) : null}

          <View style={styles.card}>
            {/* STEP 1: STUDENT DETAILS */}
            {currentStep === 1 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 1: Student Details</Text>
                <Text style={styles.subtitle}>Enter the details exactly as they appear on the birth certificate or marksheet.</Text>

                <View style={styles.row3}>
                  <View style={styles.col}>
                    <Text style={styles.label}>First Name *</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="First name" value={fname} onChangeText={setFname} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Middle Name (Optional)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Middle name" value={mname} onChangeText={setMname} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Last Name (Optional)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Last name (optional)" value={lname} onChangeText={setLname} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Date of Birth * (YYYY-MM-DD)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="YYYY-MM-DD" value={dob} onChangeText={setDob} />
                    {calculatedAge !== '' ? <Text style={styles.ageHint}>Calculated age: {calculatedAge} yrs</Text> : null}
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Aadhaar Number * (12 Digits)</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="12-digit Aadhaar number"
                      keyboardType="numeric"
                      maxLength={12}
                      value={aadhaarNumber}
                      onChangeText={(v) => setAadhaarNumber(v.replace(/\D/g, ''))}
                    />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Gender *</Text>
                    <View style={styles.chipRow}>
                      {['Female', 'Male', 'Other'].map((g) => (
                        <TouchableOpacity key={g} style={[styles.chip, gender === g && styles.chipActive, webNoOutline]} onPress={() => setGender(g)}>
                          <Text style={[styles.chipText, gender === g && styles.chipTextActive]}>{g}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Category</Text>
                    <View style={styles.chipRow}>
                      {['General', 'OBC', 'SC / ST'].map((c) => (
                        <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipActive, webNoOutline]} onPress={() => setCategory(c)}>
                          <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Blood Group</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. O+" value={bloodGroup} onChangeText={setBloodGroup} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Nationality</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Indian" value={nationality} onChangeText={setNationality} />
                  </View>
                </View>

                <View>
                  <Text style={styles.label}>Residential Address *</Text>
                  <TextInput style={[styles.input, webNoOutline]} placeholder="House no, street, city, PIN" value={address} onChangeText={setAddress} />
                </View>
              </View>
            )}

            {/* STEP 2: PROGRAMME */}
            {currentStep === 2 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 2: Programme</Text>
                <Text style={styles.subtitle}>Choose the level you are applying for. Your next steps adapt automatically.</Text>

                <View style={styles.levelGrid}>
                  {LEVEL_CARDS.map((lv) => {
                    const active = lv.typeIdx === 0 ? typeIdx === 0 && stage === lv.key : typeIdx === lv.typeIdx;
                    return (
                      <TouchableOpacity
                        key={lv.key}
                        style={[styles.levelCard, active && styles.levelCardActive, webNoOutline]}
                        onPress={() => {
                          setTypeIdx(lv.typeIdx);
                          setStage(lv.typeIdx === 0 ? lv.key : null);
                          setCls(null);
                          setBoard(null);
                          setLangOrStream(null);
                          setEntryType('Regular');
                        }}
                      >
                        <Text style={styles.levelIcon}>{lv.icon}</Text>
                        <Text style={styles.levelTitle}>{lv.title}</Text>
                        <Text style={styles.levelDesc}>{lv.desc}</Text>
                        {active ? <Text style={styles.levelSel}>✓ Selected</Text> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {typeIdx !== null && (
                  <>
                    <Text style={styles.label}>{typeIdx >= 2 ? 'Course *' : 'Class *'}</Text>
                    <View style={styles.chipRow}>
                      {(typeIdx === 0 ? STAGE_CLASSES[stage || 'Primary'] || [] : COURSE_LIST[typeIdx] || []).map((c) => (
                        <TouchableOpacity
                          key={c}
                          style={[styles.chip, cls === c && styles.chipActive, webNoOutline]}
                          onPress={() => {
                            setCls(c);
                            if (typeIdx >= 2 && c !== 'B.Tech' && c !== 'B.E.') setEntryType('Regular');
                          }}
                        >
                          <Text style={[styles.chipText, cls === c && styles.chipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <Text style={styles.label}>Entry type *</Text>
                    <View style={styles.chipRow}>
                      {(typeIdx >= 2
                        ? cls === 'B.Tech' || cls === 'B.E.'
                          ? (['Regular', 'Lateral entry'] as const)
                          : (['Regular'] as const)
                        : (['Regular', 'Mid-year transfer'] as const)
                      ).map((et) => (
                        <TouchableOpacity
                          key={et}
                          style={[styles.chip, entryType === et && styles.chipActive, webNoOutline]}
                          onPress={() => setEntryType(et)}
                        >
                          <Text style={[styles.chipText, entryType === et && styles.chipTextActive]}>{et}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    {typeIdx >= 2 && cls !== 'B.Tech' && cls !== 'B.E.' ? (
                      <Text style={styles.helperText}>Lateral entry is available for B.Tech and B.E. only (joining Year 2 / Semester 3).</Text>
                    ) : null}

                    {entryType === 'Lateral entry' && (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>↪ Lateral Entry Compulsory Details (Year 2 / Semester 3)</Text>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Coming From * (Previous College / Polytechnic)</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="Previous polytechnic / college" value={comingFrom} onChangeText={setComingFrom} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Last Completed Class / Year / Semester *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Diploma Sem 6" value={lastCompletedYear} onChangeText={setLastCompletedYear} />
                          </View>
                        </View>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Previous Technical Course Registration Number *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 21CS045" value={previousTechRegNo} onChangeText={setPreviousTechRegNo} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Public Exam Registration Number (e.g., DCET) *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. DCET-2026-8812" value={publicExamRegNo} onChangeText={setPublicExamRegNo} />
                          </View>
                        </View>
                      </View>
                    )}

                    <View style={styles.row2}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Academic year *</Text>
                        <TextInput style={[styles.input, webNoOutline]} value={academicYear} onChangeText={setAcademicYear} />
                      </View>
                      {typeIdx >= 2 && (
                        <View style={styles.col}>
                          <Text style={styles.label}>Mode of Attendance *</Text>
                          <View style={styles.chipRow}>
                            {(['Regular Full-Time', 'Part-Time', 'Online'] as const).map((m) => (
                              <TouchableOpacity
                                key={m}
                                style={[styles.chip, attendanceMode === m && styles.chipActive, webNoOutline]}
                                onPress={() => setAttendanceMode(m)}
                              >
                                <Text style={[styles.chipText, attendanceMode === m && styles.chipTextActive]}>{m}</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      )}
                    </View>

                    {/* New Accommodation & Transportation Card */}
                    <View style={styles.subBox}>
                      <Text style={styles.subBoxTitle}>🏨 Accommodation & Transportation</Text>
                      <View style={styles.row2}>
                        <View style={styles.col}>
                          <Text style={styles.label}>Hostel / Residential Required? *</Text>
                          <View style={styles.chipRow}>
                            {[true, false].map((val) => (
                              <TouchableOpacity
                                key={`h-${String(val)}`}
                                style={[styles.chip, hostelRequired === val && styles.chipActive, webNoOutline]}
                                onPress={() => setHostelRequired(val)}
                              >
                                <Text style={[styles.chipText, hostelRequired === val && styles.chipTextActive]}>{val ? 'Yes' : 'No'}</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                        <View style={styles.col}>
                          <Text style={styles.label}>Transportation Required? *</Text>
                          <View style={styles.chipRow}>
                            {[true, false].map((val) => (
                              <TouchableOpacity
                                key={`t-${String(val)}`}
                                style={[styles.chip, transportRequired === val && styles.chipActive, webNoOutline]}
                                onPress={() => setTransportRequired(val)}
                              >
                                <Text style={[styles.chipText, transportRequired === val && styles.chipTextActive]}>{val ? 'Yes' : 'No'}</Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        </View>
                      </View>
                    </View>
                  </>
                )}
              </View>
            )}

            {/* STEP 3: BOARD SELECTION */}
            {currentStep === 3 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 3: Board Selection</Text>
                <Text style={styles.subtitle}>
                  Choose the affiliated board or university for {cls || 'your chosen programme'}.
                </Text>
                <View style={{ gap: 10 }}>
                  {availableBoards.map((b) => {
                    const active = board === b.code;
                    return (
                      <TouchableOpacity
                        key={b.code}
                        style={[styles.boardCard, active && styles.boardCardActive, webNoOutline]}
                        onPress={() => {
                          setBoard(b.code);
                          setLangOrStream(null);
                        }}
                      >
                        <View style={styles.boardTop}>
                          <Text style={styles.boardCode}>{b.code === 'ICSE_ISC' ? 'ICSE / ISC' : b.code === 'STATE' ? 'State / PU Board' : b.code}</Text>
                          <Text style={styles.boardSeat}>{b.badge}</Text>
                        </View>
                        <Text style={styles.boardTitle}>{b.title}</Text>
                        <Text style={styles.boardMeta}>
                          Applicable: {b.range} • Annual Fee: {b.fee}
                        </Text>
                        {(b.code === 'CBSE' || b.code === 'ICSE_ISC' || b.code === 'STATE') && (
                          <TouchableOpacity
                            onPress={() => {
                              setPreviewBoardKey(b.code as any);
                              setCurriculumModalOpen(true);
                            }}
                          >
                            <Text style={styles.boardLink}>📖 View Curriculum & Books →</Text>
                          </TouchableOpacity>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* STEP 4: CURRICULUM & SUBJECTS + COMPETITIVE EXAM */}
            {currentStep === 4 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 4: Curriculum & Subjects</Text>
                <Text style={styles.subtitle}>
                  Subjects loaded for {cls || 'Programme'} under {board || 'Selected Board'}.
                </Text>

                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>📚 {isPrePrimary ? 'Learning Areas' : 'Core Compulsory Subjects'}</Text>
                  <View style={styles.chipRow}>
                    {coreSubjects.map((sub) => (
                      <View key={sub} style={styles.staticChip}>
                        <Text style={styles.staticChipText}>✓ {sub}</Text>
                      </View>
                    ))}
                  </View>
                </View>

                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>🌐 {step4Options.label}</Text>
                  <View style={styles.chipRow}>
                    {step4Options.options.map((opt) => (
                      <TouchableOpacity
                        key={opt}
                        style={[styles.chip, langOrStream === opt && styles.chipActive, webNoOutline]}
                        onPress={() => setLangOrStream(opt)}
                      >
                        <Text style={[styles.chipText, langOrStream === opt && styles.chipTextActive]}>{opt}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>

                {isStreamLevel && competitiveExamChoices.length > 0 && (
                  <View style={styles.subBox}>
                    <Text style={styles.subBoxTitle}>🎯 Select Competitive Exam (Optional Coaching / Track)</Text>
                    <View style={styles.chipRow}>
                      {competitiveExamChoices.map((ex) => {
                        const active = competitiveExams.includes(ex);
                        return (
                          <TouchableOpacity
                            key={ex}
                            style={[styles.chip, active && styles.chipActive, webNoOutline]}
                            onPress={() => toggleCompetitiveExam(ex)}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {active ? `✓ ${ex}` : ex}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* STEP 5: PARENT / GUARDIAN */}
            {currentStep === 5 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 5: Parent / Guardian</Text>
                <Text style={styles.subtitle}>Provide details of father, mother, or legal guardian for official communication.</Text>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Father’s Full Name</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Father Name" value={fatherName} onChangeText={setFatherName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Father’s Occupation</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Architect / Business" value={fatherOccupation} onChangeText={setFatherOccupation} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Mother’s Full Name</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Mother Name" value={motherName} onChangeText={setMotherName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Mother’s Occupation</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Professor / Banking" value={motherOccupation} onChangeText={setMotherOccupation} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Guardian Name (If applicable)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Legal guardian name" value={guardianName} onChangeText={setGuardianName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Annual Household Income</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 15-20 Lakhs" value={annualIncome} onChangeText={setAnnualIncome} />
                  </View>
                </View>

                <View style={styles.row3}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Parent Mobile Number *</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="10-digit mobile"
                      keyboardType="numeric"
                      maxLength={10}
                      value={parentMobile}
                      onChangeText={(v) => setParentMobile(v.replace(/\D/g, ''))}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Parent Email Address *</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="name@example.com"
                      autoCapitalize="none"
                      value={parentEmail}
                      onChangeText={setParentEmail}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Emergency Contact *</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="10-digit emergency number"
                      keyboardType="numeric"
                      maxLength={10}
                      value={emergencyContact}
                      onChangeText={(v) => setEmergencyContact(v.replace(/\D/g, ''))}
                    />
                  </View>
                </View>
              </View>
            )}

            {/* STEP 6: PREVIOUS EDUCATION */}
            {currentStep === 6 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 6: Previous Education</Text>
                <Text style={styles.subtitle}>Academic performance and transfer certificate details from your previous institution.</Text>

                {isPrePrimary && (
                  <View style={styles.subBox}>
                    <Text style={styles.subBoxTitle}>🌱 First-Time Nursery / Pre-Primary Admission</Text>
                    <TouchableOpacity
                      style={[styles.chip, skipPrevEdu && styles.chipActive, { alignSelf: 'flex-start' }, webNoOutline]}
                      onPress={() => setSkipPrevEdu((v) => !v)}
                    >
                      <Text style={[styles.chipText, skipPrevEdu && styles.chipTextActive]}>
                        {skipPrevEdu ? '✓ Skipped for Nursery Admissions (Undo)' : 'Skip for Nursery Admissions'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                )}

                {!(isPrePrimary && skipPrevEdu) && (
                  <>
                    <View style={styles.row2}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Last School / Institution Name *</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="Previous institution name" value={lastSchool} onChangeText={setLastSchool} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Affiliated Board / University</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="CBSE / ICSE / State / VTU" value={lastBoard} onChangeText={setLastBoard} />
                      </View>
                    </View>
                    <View style={styles.row3}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Passing Year</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="2026" value={passingYear} onChangeText={setPassingYear} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Marks % / CGPA</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 91.4%" value={marksPct} onChangeText={setMarksPct} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>TC Number</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="TC-2026-8849" value={tcNumber} onChangeText={setTcNumber} />
                      </View>
                    </View>
                  </>
                )}
              </View>
            )}

            {/* STEP 7: FACILITIES & DOCUMENTS */}
            {currentStep === 7 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 7: Facilities & Documents</Text>
                <Text style={styles.subtitle}>Hostel & Transport preferences synced from Step 2. Upload required application documents.</Text>

                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>Campus Amenities (Synced with Step 2)</Text>
                  <View style={styles.chipRow}>
                    <TouchableOpacity style={[styles.chip, hostelRequired && styles.chipActive, webNoOutline]} onPress={() => setHostelRequired((v) => !v)}>
                      <Text style={[styles.chipText, hostelRequired && styles.chipTextActive]}>🏨 Hostel: {hostelRequired ? 'Yes' : 'No'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.chip, transportRequired && styles.chipActive, webNoOutline]} onPress={() => setTransportRequired((v) => !v)}>
                      <Text style={[styles.chipText, transportRequired && styles.chipTextActive]}>🚌 Transport: {transportRequired ? 'Yes' : 'No'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.chip, libraryOpted && styles.chipActive, webNoOutline]} onPress={() => setLibraryOpted((v) => !v)}>
                      <Text style={[styles.chipText, libraryOpted && styles.chipTextActive]}>📚 Library: {libraryOpted ? 'Included' : 'No'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={styles.subBoxTitle}>📑 Document Upload Slots</Text>
                <View style={styles.docGrid}>
                  {requiredDocs.map((d) => {
                    const isUp = Boolean(uploadedDocs[d.key]);
                    return (
                      <View key={d.key} style={styles.docCard}>
                        <Text style={styles.docTitle}>
                          {d.key} {d.req ? '*' : ''}
                        </Text>
                        <Text style={styles.docDesc}>{d.desc}</Text>
                        <TouchableOpacity
                          style={[styles.docBtn, isUp && styles.docBtnUp, webNoOutline]}
                          onPress={() => setUploadedDocs((prev) => ({ ...prev, [d.key]: !prev[d.key] }))}
                        >
                          <Text style={[styles.docBtnText, isUp && styles.docBtnTextUp]}>
                            {isUp ? '✓ Uploaded' : `⬆ Upload ${d.key}`}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* STEP 8: REVIEW & SUBMIT */}
            {currentStep === 8 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 8: Review & Submit</Text>
                <Text style={styles.subtitle}>Review your completed application before final submission.</Text>

                <View style={styles.reviewBox}>
                  <Text style={styles.reviewHeading}>1. Student Personal Details</Text>
                  <Text style={styles.reviewLine}>• Full Name: {[fname, mname, lname].filter(Boolean).join(' ') || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• DOB: {dob || 'N/A'} {calculatedAge ? `(${calculatedAge} yrs)` : ''} • Gender: {gender || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Aadhaar Number: {aadhaarNumber || 'N/A'} • Nationality: {nationality}</Text>
                  <Text style={styles.reviewLine}>• Address: {address || 'N/A'}</Text>

                  <Text style={styles.reviewHeading}>2. Programme, Lateral Entry & Facilities</Text>
                  <Text style={styles.reviewLine}>• Class / Course: {cls || 'N/A'} • Entry Type: {entryType} • Academic Year: {academicYear}</Text>
                  {entryType === 'Lateral entry' && (
                    <Text style={styles.reviewLine}>
                      • Lateral Entry: From {comingFrom} ({lastCompletedYear}) • Prev Tech Reg No: {previousTechRegNo} • Public Exam Reg No: {publicExamRegNo}
                    </Text>
                  )}
                  {typeIdx !== null && typeIdx >= 2 && (
                    <Text style={styles.reviewLine}>• Mode of Attendance: {attendanceMode}</Text>
                  )}
                  <Text style={styles.reviewLine}>
                    • Hostel / Residential: {hostelRequired ? 'Yes' : 'No'} • Transportation: {transportRequired ? 'Yes' : 'No'}
                  </Text>

                  <Text style={styles.reviewHeading}>3. Board, Curriculum & Competitive Exams</Text>
                  <Text style={styles.reviewLine}>• Board / University: {board || 'N/A'} • Stream / Choice: {langOrStream || 'N/A'}</Text>
                  {competitiveExams.length > 0 && (
                    <Text style={styles.reviewLine}>• Competitive Exam(s): {competitiveExams.join(', ')}</Text>
                  )}

                  <Text style={styles.reviewHeading}>4. Parent / Guardian & Previous Education</Text>
                  <Text style={styles.reviewLine}>• Father: {fatherName || 'N/A'} • Mother: {motherName || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Mobile: {parentMobile || 'N/A'} • Email: {parentEmail || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Previous Institution: {skipPrevEdu ? 'Skipped (Nursery)' : lastSchool || 'N/A'}</Text>
                </View>

                <TouchableOpacity
                  style={[styles.declBox, webNoOutline]}
                  onPress={() => setDeclared((v) => !v)}
                >
                  <View style={[styles.declCheck, declared && styles.declCheckOn]}>
                    <Text style={styles.declCheckText}>{declared ? '✓' : ''}</Text>
                  </View>
                  <Text style={styles.declText}>
                    I hereby solemnly declare that all statements made in this admission application are true, complete and correct to the best of my knowledge and belief.
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Navigation Footer */}
            <View style={styles.navFooter}>
              {currentStep < 8 ? (
                <TouchableOpacity
                  style={[styles.primaryBtn, saving && { opacity: 0.7 }, webNoOutline]}
                  onPress={() => persistStep(true)}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Next → {STEP_NAMES[currentStep]}</Text>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.primaryBtn, (!declared || submitting) && { opacity: 0.6 }, webNoOutline]}
                  onPress={handleSubmitFinal}
                  disabled={!declared || submitting}
                >
                  {submitting ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Submit Application → Confirmation</Text>
                  )}
                </TouchableOpacity>
              )}

              {currentStep < 8 && (
                <TouchableOpacity style={[styles.secondaryBtn, webNoOutline]} onPress={() => persistStep(false)} disabled={saving}>
                  <Text style={styles.secondaryBtnText}>Save Draft</Text>
                </TouchableOpacity>
              )}

              {currentStep > 1 && (
                <TouchableOpacity
                  style={[styles.secondaryBtn, webNoOutline]}
                  onPress={() => {
                    const prev = currentStep - 1;
                    setCurrentStep(prev);
                    navigateTo(`/apply/step/${prev}`, { replace: true });
                    scrollPageToTop();
                  }}
                >
                  <Text style={styles.secondaryBtnText}>Back → {STEP_NAMES[currentStep - 2]}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <CurriculumModal
        visible={curriculumModalOpen}
        boardKey={previewBoardKey}
        onClose={() => setCurriculumModalOpen(false)}
      />
      {user ? <StudentFooter /> : <PublicFooter />}
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#F8FAFC' },
  scrollContent: { flexGrow: 1, paddingVertical: 20, paddingHorizontal: 16 },
  container: { width: '100%', maxWidth: 960, alignSelf: 'center', gap: 14 },
  backOverviewBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  backOverviewText: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  banner: { borderRadius: 10, borderWidth: 1, padding: 12 },
  bannerErr: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  bannerOk: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  bannerText: { fontSize: 13, fontWeight: '700' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 16, borderWidth: 1, borderColor: '#E2E8F0', padding: 22 },
  stepBody: { gap: 12 },
  title: { fontSize: 22, fontWeight: '800', color: '#1D4ED8' },
  subtitle: { fontSize: 13.5, color: '#64748B', paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  bodyText: { fontSize: 14, color: '#334155', marginTop: 8 },
  row2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  row3: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  col: { flex: 1, minWidth: 200 },
  label: { fontSize: 12.5, fontWeight: '700', color: '#334155', marginBottom: 5 },
  input: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    color: '#0F172A',
  },
  ageHint: { fontSize: 12, fontWeight: '700', color: '#16A34A', marginTop: 4 },
  helperText: { fontSize: 12, color: '#B45309' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  chipActive: { backgroundColor: '#EFF6FF', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#1D4ED8' },
  staticChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  staticChipText: { fontSize: 12.5, fontWeight: '600', color: '#0F172A' },
  levelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  levelCard: {
    flexBasis: '31%',
    flexGrow: 1,
    minWidth: 190,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 14,
  },
  levelCardActive: { backgroundColor: '#EFF6FF', borderColor: '#1D4ED8' },
  levelIcon: { fontSize: 22, marginBottom: 4 },
  levelTitle: { fontSize: 14.5, fontWeight: '800', color: '#1D4ED8' },
  levelDesc: { fontSize: 12, color: '#64748B', marginTop: 2 },
  levelSel: { fontSize: 11.5, fontWeight: '800', color: '#1D4ED8', marginTop: 6 },
  subBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    gap: 10,
  },
  subBoxTitle: { fontSize: 13.5, fontWeight: '800', color: '#1D4ED8' },
  boardCard: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  boardCardActive: { backgroundColor: '#EFF6FF', borderColor: '#1D4ED8' },
  boardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boardCode: { fontSize: 14, fontWeight: '800', color: '#1D4ED8' },
  boardSeat: { fontSize: 11, fontWeight: '700', color: '#15803D', backgroundColor: '#DCFCE7', paddingHorizontal: 9, paddingVertical: 2, borderRadius: 999 },
  boardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  boardMeta: { fontSize: 12.5, color: '#475569' },
  boardLink: { fontSize: 12.5, fontWeight: '700', color: '#1D4ED8', marginTop: 4 },
  docGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  docCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 220,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 4,
  },
  docTitle: { fontSize: 13, fontWeight: '700', color: '#0F172A' },
  docDesc: { fontSize: 11.5, color: '#64748B' },
  docBtn: {
    marginTop: 6,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 8,
    paddingVertical: 7,
    alignItems: 'center',
  },
  docBtnUp: { backgroundColor: '#16A34A', borderColor: '#16A34A' },
  docBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },
  docBtnTextUp: { color: '#FFFFFF' },
  reviewBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 16,
    gap: 4,
  },
  reviewHeading: { fontSize: 13.5, fontWeight: '800', color: '#1D4ED8', marginTop: 8 },
  reviewLine: { fontSize: 12.5, color: '#334155' },
  declBox: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 12,
    padding: 12,
  },
  declCheck: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#1D4ED8',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  declCheckOn: { backgroundColor: '#1D4ED8' },
  declCheckText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  declText: { flex: 1, fontSize: 12, color: '#78350F' },
  navFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 18,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 13.5, fontWeight: '800' },
  secondaryBtn: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  secondaryBtnText: { color: '#334155', fontSize: 13.5, fontWeight: '700' },
});

export default AdmissionWizardScreen;
