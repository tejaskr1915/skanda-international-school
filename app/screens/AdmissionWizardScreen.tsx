import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useAppDispatch } from '../store/hooks';
import { setAdmissionStep } from '../store/slices/admissionsSlice';
import api from '../services/api';
import { PublicHeader } from '../components/PublicHeader';
import { StudentHeader } from '../components/StudentHeader';
import { PublicFooter } from '../components/PublicFooter';
import { StudentFooter } from '../components/StudentFooter';
import { AdmissionStepper } from '../components/AdmissionStepper';
import { DateInput } from '../components/DateInput';
import { FloatingSelect } from '../components/FloatingSelect';
import { generateApplicationPdf } from '../utils/pdfGenerator';
import { formatAadhaarSpaced, normalizeAadhaarDigits, validateIndianPhone } from '../utils/validators';

interface WizardProps {
  initialStep?: number;
}

const STEP_NAMES = [
  'Student Details',
  'Programme & State',
  'Board / University',
  'Curriculum & Subjects',
  'Parent / Guardian',
  'Previous Education',
  'Facilities & Documents',
  'Review & Submit',
];

const PROGRAMME_ICONS: Record<string, string> = {
  PRE_PRIMARY: '🧸',
  PRIMARY: '📖',
  SECONDARY: '🏫',
  SENIOR_SECONDARY_PU: '📚',
  UG: '🎓',
  PG: '🏛️',
};

const COMPETITIVE_EXAM_MAP: Record<string, string[]> = {
  PCMB: ['CET', 'NEET', 'JEE (Main) & Advanced', 'None'],
  PCMC: ['CET', 'JEE (Main) & Advanced', 'None'],
  PCME: ['CET', 'JEE (Main) & Advanced', 'None'],
  PCMS: ['CET', 'CUET', 'None'],
  PCBT: ['NEET', 'CET', 'None'],
  CEBA: ['CA Foundation', 'CUET', 'CLAT', 'None'],
  SEBA: ['CA Foundation', 'CUET', 'CLAT', 'None'],
  MEBA: ['CA Foundation', 'CUET', 'None'],
  HEPS: ['CLAT', 'CUET', 'None'],
};

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

export const AdmissionWizardScreen: React.FC<WizardProps> = ({ initialStep = 1 }) => {
  const dispatch = useAppDispatch();
  const { user, application, updateApplicationLocally, navigateTo } = useAuth();

  const [currentStep, setCurrentStep] = useState<number>(Math.min(8, Math.max(1, initialStep)));

  useEffect(() => {
    dispatch(setAdmissionStep(currentStep));
  }, [currentStep, dispatch]);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [submittedApp, setSubmittedApp] = useState<any>(null);

  // Dynamic All-India Catalogue state
  const [branches, setBranches] = useState<any[]>([]);
  const [preferredBranchId, setPreferredBranchId] = useState<string>('');
  const [statesList, setStatesList] = useState<any[]>([]);
  const [stateSearch, setStateSearch] = useState('');
  const [selectedStateId, setSelectedStateId] = useState<string>('');
  const [programmesList, setProgrammesList] = useState<any[]>([]);
  const [boardsList, setBoardsList] = useState<any[]>([]);
  const [coursesList, setCoursesList] = useState<any[]>([]);
  const [streamsData, setStreamsData] = useState<{ streams: any[]; combinations: any[]; specializations: any[] }>({
    streams: [],
    combinations: [],
    specializations: [],
  });
  const [curriculumData, setCurriculumData] = useState<any>(null);
  const [loadingCurriculum, setLoadingCurriculum] = useState(false);

  // Textbook modal
  const [textbooksModalOpen, setTextbooksModalOpen] = useState(false);
  const [textbooksList, setTextbooksList] = useState<any[]>([]);
  const [loadingTextbooks, setLoadingTextbooks] = useState(false);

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
  const [specialSupport, setSpecialSupport] = useState('');

  // Step 2: Programme, State, Course, Stream/Spec & Admission Type
  const [programmeCode, setProgrammeCode] = useState<string>('');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [cls, setCls] = useState<string>('');
  const [selectedPuStream, setSelectedPuStream] = useState<string>(''); // Science | Commerce | Arts / Humanities
  const [selectedStreamId, setSelectedStreamId] = useState<string>('');
  const [streamOrSpecName, setStreamOrSpecName] = useState<string>('');
  const [subjectCombination, setSubjectCombination] = useState<string>('');
  const [admissionType, setAdmissionType] = useState<'FRESH' | 'TRANSFER' | 'LATERAL_ENTRY'>('FRESH');
  const [academicYear, setAcademicYear] = useState('2026-2027');
  const [attendanceMode, setAttendanceMode] = useState<'Regular Full-Time' | 'Part-Time' | 'Online'>('Regular Full-Time');
  const [hostelRequired, setHostelRequired] = useState<boolean>(false);
  const [transportRequired, setTransportRequired] = useState<boolean>(false);

  // Lateral Entry details
  const [latEntryYearSem, setLatEntryYearSem] = useState('');
  const [latPrevQual, setLatPrevQual] = useState('');
  const [latPrevBranch, setLatPrevBranch] = useState('');
  const [latPrevInstBoard, setLatPrevInstBoard] = useState('');
  const [latPassingYear, setLatPassingYear] = useState('');
  const [latMarksCgpa, setLatMarksCgpa] = useState('');
  const [latBridgeCourse, setLatBridgeCourse] = useState('');
  const [latEntranceResult, setLatEntranceResult] = useState('');

  // Step 3: Board / University Selection
  const [selectedBoardId, setSelectedBoardId] = useState<string>('');
  const [boardCode, setBoardCode] = useState<string>('');
  const [boardName, setBoardName] = useState<string>('');

  // Step 4: Curriculum & Subjects
  const [mediumOfInstruction, setMediumOfInstruction] = useState('English');
  const [secondLanguage, setSecondLanguage] = useState<string>('');
  const [customSecondLangText, setCustomSecondLangText] = useState<string>('');
  const [additionalSubject, setAdditionalSubject] = useState<string>('');
  const [thirdLanguageChoice, setThirdLanguageChoice] = useState<string>('');
  const [customAdditionalText, setCustomAdditionalText] = useState<string>('');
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
  const [prevClassCourse, setPrevClassCourse] = useState('');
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

  // Initial load: Branches & All-India States/UTs
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [brRes, stRes] = await Promise.all([api.getPublicBranches(), api.getCatalogueStates()]);
        if (!mounted) return;
        const bList = brRes?.branches || [];
        setBranches(bList);
        if (!preferredBranchId && application?.branchId) {
          setPreferredBranchId(application.branchId);
        } else if (!preferredBranchId && bList.length > 0) {
          setPreferredBranchId(bList[0].id);
        }
        const sList = stRes?.states || [];
        setStatesList(sList);
        if (!selectedStateId && sList.length > 0) {
          const defaultState =
            sList.find((s: any) => s.name === application?.stateUt) ||
            sList.find((s: any) => s.name === 'Karnataka') ||
            sList[0];
          if (defaultState) setSelectedStateId(defaultState.id);
        }
      } catch (e) {
        console.error('Failed to load initial catalogue metadata:', e);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Load Programmes scoped to preferredBranchId
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const res = await api.getCatalogueProgrammes(preferredBranchId || null);
        if (!mounted) return;
        setProgrammesList(res?.programmes || []);
      } catch {
        if (mounted) setProgrammesList([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [preferredBranchId]);

  // Load Boards / Universities when programmeCode, selectedStateId, or preferredBranchId changes
  useEffect(() => {
    if (!programmeCode) {
      setBoardsList([]);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const res = await api.getCatalogueBoards({
          programmeCode,
          stateUtId: selectedStateId || undefined,
          branchId: preferredBranchId || null,
        });
        if (!mounted) return;
        const bList = res?.boards || [];
        setBoardsList(bList);
        if (selectedBoardId) {
          const match = bList.find((b: any) => b.id === selectedBoardId || b.code === boardCode);
          if (match) {
            setSelectedBoardId(match.id);
            setBoardCode(match.code);
            setBoardName(match.displayName || match.name);
          }
        }
      } catch {
        if (mounted) setBoardsList([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [programmeCode, selectedStateId, preferredBranchId]);

  // Load Courses / Classes when programmeCode or selectedBoardId changes
  useEffect(() => {
    if (!programmeCode) {
      setCoursesList([]);
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const res = await api.getCatalogueCourses({
          programmeCode,
          boardId: selectedBoardId || undefined,
          branchId: preferredBranchId || null,
        });
        if (!mounted) return;
        const cList = res?.courses || [];
        setCoursesList(cList);
        if (cls && !selectedCourseId) {
          const found = cList.find((c: any) => c.name === cls);
          if (found) setSelectedCourseId(found.id);
        }
      } catch {
        if (mounted) setCoursesList([]);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [programmeCode, selectedBoardId, preferredBranchId]);

  // Load Streams / Combinations / Specializations when programmeCode or selectedCourseId changes
  useEffect(() => {
    if (!programmeCode || !['SENIOR_SECONDARY_PU', 'UG', 'PG'].includes(programmeCode)) {
      setStreamsData({ streams: [], combinations: [], specializations: [] });
      return;
    }
    let mounted = true;
    (async () => {
      try {
        const res = await api.getCatalogueStreamsSpecializations({
          programmeCode,
          courseClassId: selectedCourseId || undefined,
          branchId: preferredBranchId || null,
        });
        if (!mounted) return;
        setStreamsData({
          streams: res?.streams || [],
          combinations: res?.combinations || [],
          specializations: res?.specializations || [],
        });
      } catch {
        if (mounted) setStreamsData({ streams: [], combinations: [], specializations: [] });
      }
    })();
    return () => {
      mounted = false;
    };
  }, [programmeCode, selectedCourseId, preferredBranchId]);

  // Load Curriculum when entering Step 4 or when selections change
  useEffect(() => {
    if (!programmeCode) {
      setCurriculumData(null);
      return;
    }
    let mounted = true;
    setLoadingCurriculum(true);
    (async () => {
      try {
        const res = await api.getCatalogueCurriculum({
          programmeCode,
          boardId: selectedBoardId || undefined,
          courseClassId: selectedCourseId || undefined,
          streamId: selectedStreamId || undefined,
          stateUtId: selectedStateId || undefined,
          branchId: preferredBranchId || null,
        });
        if (!mounted) return;
        setCurriculumData(res);
      } catch {
        if (mounted) setCurriculumData(null);
      } finally {
        if (mounted) setLoadingCurriculum(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [programmeCode, selectedBoardId, selectedCourseId, selectedStreamId, selectedStateId, preferredBranchId]);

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
    if (application.aadhaarNumber || sd.aadhaarNumber) setAadhaarNumber(application.aadhaarNumber || sd.aadhaarNumber);
    if (sd.nationality) setNationality(sd.nationality);
    if (sd.address) setAddress(sd.address);
    if (application.specialEducationalSupport) setSpecialSupport(application.specialEducationalSupport);

    if (application.preferredBranchId || application.branchId) {
      setPreferredBranchId(application.preferredBranchId || application.branchId || '');
    }
    if (application.academicYear) setAcademicYear(application.academicYear);
    if (application.programmeCode) setProgrammeCode(application.programmeCode);
    if (application.course || application.classOrCourse) setCls(application.course || application.classOrCourse || '');
    if (application.streamOrSpecialization || application.specializationOrStream) {
      setStreamOrSpecName(application.streamOrSpecialization || application.specializationOrStream || '');
    }
    if (application.subjectCombination) setSubjectCombination(application.subjectCombination);
    if (application.admissionType) setAdmissionType(application.admissionType as any);
    if (application.boardOrUniversity) setBoardName(application.boardOrUniversity);
    if (application.board) setBoardCode(application.board);
    if (application.secondLanguage) setSecondLanguage(application.secondLanguage);
    if (application.additionalSubject) setAdditionalSubject(application.additionalSubject);
    if (application.customSubjectText) setCustomSecondLangText(application.customSubjectText);
    if (application.mediumOfInstruction) setMediumOfInstruction(application.mediumOfInstruction);
    if (application.attendanceMode) setAttendanceMode(application.attendanceMode as any);
    if (application.hostelRequired !== undefined) setHostelRequired(Boolean(application.hostelRequired));
    if (application.transportRequired !== undefined) setTransportRequired(Boolean(application.transportRequired));
    if (Array.isArray(application.competitiveExams)) setCompetitiveExams(application.competitiveExams);

    const lat = (application.lateralEntryDetailsJson || {}) as any;
    if (lat.entryClassYearSemester) setLatEntryYearSem(lat.entryClassYearSemester);
    if (lat.previousQualification) setLatPrevQual(lat.previousQualification);
    if (lat.previousBranchStream) setLatPrevBranch(lat.previousBranchStream);
    if (lat.previousInstitutionBoard) setLatPrevInstBoard(lat.previousInstitutionBoard);
    if (lat.passingYear) setLatPassingYear(lat.passingYear);
    if (lat.marksOrCgpa) setLatMarksCgpa(lat.marksOrCgpa);
    if (lat.creditTransferOrBridgeCourse) setLatBridgeCourse(lat.creditTransferOrBridgeCourse);
    if (lat.entranceEligibilityResult) setLatEntranceResult(lat.entranceEligibilityResult);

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
    if (pe.lastSchool || application.previousInstitution) setLastSchool(pe.lastSchool || application.previousInstitution || '');
    if (pe.lastBoard || application.previousBoardOrUniversity) setLastBoard(pe.lastBoard || application.previousBoardOrUniversity || '');
    if (application.previousClassOrCourse) setPrevClassCourse(application.previousClassOrCourse);
    if (pe.passingYear || application.previousAcademicYear) setPassingYear(pe.passingYear || application.previousAcademicYear || '');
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

  const selectedStateObj = useMemo(
    () => statesList.find((s) => s.id === selectedStateId) || null,
    [statesList, selectedStateId]
  );

  const selectedCourseObj = useMemo(
    () => coursesList.find((c) => c.id === selectedCourseId || c.name === cls) || null,
    [coursesList, selectedCourseId, cls]
  );

  const selectedBranchObj = useMemo(
    () => branches.find((b) => b.id === preferredBranchId) || null,
    [branches, preferredBranchId]
  );

  const isPrePrimary = programmeCode === 'PRE_PRIMARY';
  const isPu = programmeCode === 'SENIOR_SECONDARY_PU';
  const isCollege = programmeCode === 'UG' || programmeCode === 'PG';
  const isLateral = admissionType === 'LATERAL_ENTRY';
  const isTransferOrLateral = admissionType === 'LATERAL_ENTRY' || admissionType === 'TRANSFER';

  const lateralEntryEnabledForCourse = Boolean(
    selectedCourseObj?.lateralEntryEnabled ||
      (isCollege && ['B.Tech', 'B.E.', 'B.Pharm', 'MCA', 'MBA'].includes(cls))
  );

  const filteredStates = useMemo(() => {
    const q = stateSearch.trim().toLowerCase();
    if (!q) return statesList;
    return statesList.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        String(s.defaultRegionalLanguage || '').toLowerCase().includes(q) ||
        String(s.defaultStateBoardName || '').toLowerCase().includes(q)
    );
  }, [statesList, stateSearch]);

  const puCombinationsFiltered = useMemo(() => {
    if (!selectedPuStream) return streamsData.combinations;
    return streamsData.combinations.filter((c) => c.parentStreamName === selectedPuStream);
  }, [streamsData.combinations, selectedPuStream]);

  const coreSubjectNames: string[] = useMemo(() => {
    const base = (curriculumData?.coreSubjects || []).map((s: any) => s.name);
    if (isPu && subjectCombination) {
      return Array.from(new Set([...base, `Combination: ${subjectCombination}`]));
    }
    return base;
  }, [curriculumData, isPu, subjectCombination]);

  const filteredAdditionalSubjects = useMemo(() => {
    const list = curriculumData?.additionalSubjects || [];
    const comboUpper = subjectCombination.toUpperCase();
    return list.filter((sub: any) => {
      if (coreSubjectNames.includes(sub.name)) return false;
      if (comboUpper.includes('PCMB') && ['Physics', 'Chemistry', 'Mathematics', 'Biology'].includes(sub.name)) return false;
      if (comboUpper.includes('PCMC') && ['Physics', 'Chemistry', 'Mathematics', 'Computer Science'].includes(sub.name)) return false;
      if (comboUpper.includes('CEBA') && ['Computer Science', 'Economics'].includes(sub.name)) return false;
      return true;
    });
  }, [curriculumData, coreSubjectNames, subjectCombination]);

  const isStep4Valid = useMemo(() => {
    if (isPrePrimary) return Boolean(mediumOfInstruction.trim());
    if (curriculumData?.requiresSecondLanguage) {
      if (!secondLanguage) return false;
      if (/other/i.test(secondLanguage) && !customSecondLangText.trim()) return false;
    }
    if (additionalSubject === 'Third Language' && !thirdLanguageChoice.trim()) return false;
    if (/other/i.test(additionalSubject) && !customAdditionalText.trim()) return false;
    return true;
  }, [
    isPrePrimary,
    mediumOfInstruction,
    curriculumData,
    secondLanguage,
    customSecondLangText,
    additionalSubject,
    thirdLanguageChoice,
    customAdditionalText,
  ]);

  const calculatedAge = useMemo(() => {
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return '';
    const d = new Date(dob);
    if (isNaN(d.getTime())) return '';
    const n = new Date();
    let a = n.getFullYear() - d.getFullYear();
    if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--;
    return a >= 0 ? String(a) : '';
  }, [dob]);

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
      { key: isCollege ? '12th / Previous Degree Marksheet' : 'Previous Marksheet', desc: 'Last academic session report card', req: true },
      { key: 'Transfer / Migration Certificate', desc: 'Institution leaving / migration certificate', req: isTransferOrLateral },
    ];
    if (isLateral) {
      list.push({ key: 'Completed-Year / Diploma Marksheets', desc: 'All semesters / years completed', req: true });
      list.push({ key: 'Bridge / Equivalence Form', desc: 'Signed by previous institution / board', req: true });
    }
    return list;
  }, [isPrePrimary, isCollege, isTransferOrLateral, isLateral]);

  const validateCurrentStep = (): string | null => {
    if (currentStep === 1) {
      if (!fname.trim()) return 'First Name is required.';
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dob.trim())) return 'Valid Date of Birth (YYYY-MM-DD) is required.';
      if (!gender) return 'Gender is required.';
      if (!/^\d{12}$/.test(normalizeAadhaarDigits(aadhaarNumber))) return 'Aadhaar Number is mandatory and must be exactly 12 digits.';
      if (!address.trim()) return 'Residential Address is required.';
    }
    if (currentStep === 2) {
      if (!programmeCode) return 'Select a Programme to continue.';
      if (!selectedStateId) return 'Select State / Union Territory to continue.';
      if (!cls) return 'Select Class / Course to continue.';
      if (isPu && (!selectedPuStream || !subjectCombination)) {
        return 'Select Stream and Subject Combination to continue.';
      }
      if (isCollege && streamsData.specializations.length > 0 && !streamOrSpecName) {
        return 'Select Specialization to continue.';
      }
      if (isLateral) {
        if (!latEntryYearSem.trim() || !latPrevQual.trim() || !latPrevBranch.trim() || !latPrevInstBoard.trim() || !latPassingYear.trim() || !latMarksCgpa.trim()) {
          return 'Please fill all mandatory (*) Lateral Entry fields.';
        }
      }
    }
    if (currentStep === 3 && !boardName) {
      return 'Select a Board / University Affiliation to continue.';
    }
    if (currentStep === 4 && !isStep4Valid) {
      return 'Select the option marked * to continue.';
    }
    if (currentStep === 5) {
      const pmCheck = validateIndianPhone(parentMobile);
      if (!pmCheck.valid) return `Parent Mobile: ${pmCheck.error}`;
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(parentEmail.trim())) return 'Valid Parent Email Address is required.';
      const ecCheck = validateIndianPhone(emergencyContact);
      if (!ecCheck.valid) return `Emergency Contact: ${ecCheck.error}`;
    }
    if (currentStep === 6 && !(isPrePrimary && skipPrevEdu)) {
      if (!lastSchool.trim()) return 'Last School / Institution Name is required.';
    }
    return null;
  };

  const buildPayload = (advance: boolean) => ({
    completedStep: currentStep,
    advance,
    branchId: preferredBranchId || null,
    preferredBranchId: preferredBranchId || null,
    institutionType: isCollege ? 'COLLEGE' : 'SCHOOL',
    programmeCode,
    stateUt: selectedStateObj?.name || null,
    regionalLanguage: selectedStateObj?.defaultRegionalLanguage || null,
    boardOrUniversity: boardName || null,
    board: boardCode === 'CBSE' || boardCode === 'STATE' ? boardCode : boardCode === 'CISCE' ? 'ICSE_ISC' : null,
    classOrCourse: cls,
    course: cls,
    academicYear,
    admissionType,
    streamOrSpecialization: streamOrSpecName || selectedPuStream || null,
    specializationOrStream: subjectCombination || streamOrSpecName || selectedPuStream || boardName || null,
    subjectCombination: subjectCombination || null,
    coreSubjectsJson: coreSubjectNames,
    secondLanguage: isPrePrimary ? null : (/other/i.test(secondLanguage) ? customSecondLangText.trim() : secondLanguage) || null,
    additionalSubject: additionalSubject
      ? additionalSubject === 'Third Language'
        ? `Third Language: ${thirdLanguageChoice}`
        : /other/i.test(additionalSubject)
          ? customAdditionalText.trim()
          : additionalSubject
      : null,
    customSubjectText: customSecondLangText.trim() || customAdditionalText.trim() || null,
    mediumOfInstruction,
    mode: attendanceMode || 'Regular Full-Time',
    attendanceMode: attendanceMode || 'Regular Full-Time',
    aadhaarNumber: normalizeAadhaarDigits(aadhaarNumber),
    previousInstitution: lastSchool.trim() || latPrevInstBoard.trim() || null,
    previousBoardOrUniversity: lastBoard.trim() || null,
    previousClassOrCourse: prevClassCourse.trim() || null,
    previousAcademicYear: passingYear.trim() || latPassingYear.trim() || null,
    specialEducationalSupport: specialSupport.trim() || null,
    lateralEntryDetailsJson: isLateral
      ? {
          entryClassYearSemester: latEntryYearSem.trim(),
          previousQualification: latPrevQual.trim(),
          previousBranchStream: latPrevBranch.trim(),
          previousInstitutionBoard: latPrevInstBoard.trim(),
          passingYear: latPassingYear.trim(),
          marksOrCgpa: latMarksCgpa.trim(),
          creditTransferOrBridgeCourse: latBridgeCourse.trim(),
          entranceEligibilityResult: latEntranceResult.trim(),
        }
      : null,
    hostelRequired,
    transportRequired,
    competitiveExams,
    selectedSubjects: coreSubjectNames,
    studentDetails: {
      firstName: fname.trim(),
      middleName: mname.trim(),
      lastName: lname.trim(),
      fullName: [fname.trim(), mname.trim(), lname.trim()].filter(Boolean).join(' '),
      dob: dob.trim(),
      gender,
      category,
      bloodGroup: bloodGroup.trim(),
      aadhaarNumber: normalizeAadhaarDigits(aadhaarNumber),
      nationality: nationality.trim() || 'Indian',
      address: address.trim(),
      entryType: admissionType,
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

  const handleOpenTextbooks = async () => {
    setTextbooksModalOpen(true);
    setLoadingTextbooks(true);
    try {
      const res = await api.getCatalogueTextbooks({
        programmeCode,
        boardId: selectedBoardId || undefined,
        courseClassId: selectedCourseId || undefined,
        stateUtId: selectedStateId || undefined,
        branchId: preferredBranchId || null,
      });
      setTextbooksList(res?.textbooks || []);
    } catch {
      setTextbooksList([]);
    } finally {
      setLoadingTextbooks(false);
    }
  };

  const handleDownloadSyllabusPdf = () => {
    const url = api.getCatalogueSyllabusPdfUrl({
      programmeCode,
      boardId: selectedBoardId || undefined,
      courseClassId: selectedCourseId || undefined,
      stateUtId: selectedStateId || undefined,
      branchId: preferredBranchId || null,
    });
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank');
    } else {
      Linking.openURL(url);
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

  if (submittedApp || application?.status === 'SUBMITTED') {
    const finalApp = submittedApp || application;
    return (
      <View style={styles.root}>
        {user ? <StudentHeader /> : <PublicHeader onOpenLogin={() => navigateTo('/login')} />}
        <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent}>
          <View style={styles.container}>
            <View style={styles.card}>
              <Text style={styles.title}>🎉 Application Submitted!</Text>
              <Text style={styles.bodyText}>
                Application ID: <Text style={{ fontWeight: '800', color: '#1D4ED8' }}>{finalApp?.applicationNo}</Text>
              </Text>
              <Text style={styles.bodyText}>
                Status: <Text style={{ fontWeight: '800', color: '#047857' }}>{finalApp?.status}</Text>
              </Text>
              <View style={[styles.chipRow, { marginTop: 18 }]}>
                <TouchableOpacity style={[styles.primaryBtn, webNoOutline]} onPress={() => generateApplicationPdf(finalApp)}>
                  <Text style={styles.primaryBtnText}>📄 Download Application PDF</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.secondaryBtn, webNoOutline]} onPress={() => navigateTo('/apply')}>
                  <Text style={styles.secondaryBtnText}>← Back to Admissions</Text>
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
      {user ? <StudentHeader /> : <PublicHeader onOpenLogin={() => navigateTo('/login')} />}

      <ScrollView ref={scrollViewRef} contentContainerStyle={styles.scrollContent}>
        <View style={styles.container}>
          <TouchableOpacity style={[styles.backOverviewBtn, webNoOutline]} onPress={() => navigateTo('/apply')}>
            <Text style={styles.backOverviewText}>← Back to Admissions Overview</Text>
          </TouchableOpacity>

          <AdmissionStepper
            currentStep={currentStep}
            maxUnlockedStep={application?.currentStep || currentStep}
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
            {/* STEP 1: STUDENT DETAILS & PREFERRED CAMPUS */}
            {currentStep === 1 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 1: Student Details</Text>
                <Text style={styles.subtitle}>Enter the details exactly as they appear on the birth certificate or marksheet.</Text>

                {branches.length > 0 && (
                  <View>
                    <Text style={styles.label}>Preferred Campus *</Text>
                    <View style={styles.chipRow}>
                      {branches.map((br) => (
                        <TouchableOpacity
                          key={br.id}
                          style={[styles.chip, preferredBranchId === br.id && styles.chipActive, webNoOutline]}
                          onPress={() => setPreferredBranchId(br.id)}
                        >
                          <Text style={[styles.chipText, preferredBranchId === br.id && styles.chipTextActive]}>
                            {br.name} ({br.city})
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                )}

                <View style={styles.row3}>
                  <View style={styles.col}>
                    <Text style={styles.label}>First Name *</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="First name" placeholderTextColor="#94A3B8" value={fname} onChangeText={setFname} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Middle Name (Optional)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Middle name" placeholderTextColor="#94A3B8" value={mname} onChangeText={setMname} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Last Name (Optional)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Last name" placeholderTextColor="#94A3B8" value={lname} onChangeText={setLname} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <DateInput label="Date of Birth" required value={dob} onChangeText={setDob} />
                    {calculatedAge !== '' ? <Text style={styles.ageHint}>Calculated age: {calculatedAge} yrs</Text> : null}
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Aadhaar Number * (12 Digits)</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="XXXX XXXX XXXX"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numeric"
                      maxLength={14}
                      value={formatAadhaarSpaced(aadhaarNumber)}
                      onChangeText={(v) => setAadhaarNumber(normalizeAadhaarDigits(v))}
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
                    <FloatingSelect
                      value={bloodGroup}
                      placeholder="Select Blood Group"
                      options={['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => ({
                        label: bg,
                        value: bg
                      }))}
                      onSelect={setBloodGroup}
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Nationality</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Indian" placeholderTextColor="#94A3B8" value={nationality} onChangeText={setNationality} />
                  </View>
                </View>

                <View>
                  <Text style={styles.label}>Residential Address *</Text>
                  <TextInput style={[styles.input, webNoOutline]} placeholder="House no, street, city, PIN" placeholderTextColor="#94A3B8" value={address} onChangeText={setAddress} />
                </View>

                <View>
                  <Text style={styles.label}>Special Educational / Medical Support (Optional)</Text>
                  <TextInput style={[styles.input, webNoOutline]} placeholder="Any learning support or allergies" placeholderTextColor="#94A3B8" value={specialSupport} onChangeText={setSpecialSupport} />
                </View>
              </View>
            )}

            {/* STEP 2: PROGRAMME, STATE/UT, COURSE & STREAM/SPECIALIZATION */}
            {currentStep === 2 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 2: Programme & State Selection</Text>
                <Text style={styles.subtitle}>Choose your academic programme, State/UT, and class or degree. Everything below adapts automatically.</Text>

                {/* 6 Programme Cards */}
                <Text style={styles.label}>1. Select Academic Programme *</Text>
                <View style={styles.levelGrid}>
                  {programmesList.map((prog) => {
                    const active = programmeCode === prog.code;
                    return (
                      <TouchableOpacity
                        key={prog.id}
                        style={[styles.levelCard, active && styles.levelCardActive, webNoOutline]}
                        onPress={() => {
                          setProgrammeCode(prog.code);
                          setSelectedCourseId('');
                          setCls('');
                          setSelectedPuStream('');
                          setSelectedStreamId('');
                          setStreamOrSpecName('');
                          setSubjectCombination('');
                          setSelectedBoardId('');
                          setBoardCode('');
                          setBoardName('');
                          setSecondLanguage('');
                          setAdditionalSubject('');
                          setAdmissionType('FRESH');
                        }}
                      >
                        <Text style={styles.levelIcon}>{PROGRAMME_ICONS[prog.code] || '🎓'}</Text>
                        <Text style={styles.levelTitle}>{prog.name}</Text>
                        <Text style={styles.levelDesc}>{prog.subtitle}</Text>
                        {active ? <Text style={styles.levelSel}>✓ Selected</Text> : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* State / UT Selection (All 28 States + 8 UTs) */}
                <View style={styles.subBox}>
                  <Text style={styles.subBoxTitle}>2. State / Union Territory & Regional Language *</Text>
                  <TextInput
                    style={[styles.input, webNoOutline]}
                    placeholder="Search 28 States or 8 Union Territories..."
                    placeholderTextColor="#94A3B8"
                    value={stateSearch}
                    onChangeText={setStateSearch}
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={true} style={{ maxHeight: 54 }}>
                    <View style={[styles.chipRow, { flexWrap: 'nowrap', paddingVertical: 4 }]}>
                      {filteredStates.map((st) => {
                        const active = selectedStateId === st.id;
                        return (
                          <TouchableOpacity
                            key={st.id}
                            style={[styles.chip, active && styles.chipActive, webNoOutline]}
                            onPress={() => {
                              setSelectedStateId(st.id);
                              setSecondLanguage('');
                            }}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>
                              {st.name} {st.type === 'UT' ? '(UT)' : ''}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </ScrollView>
                  {selectedStateObj && (
                    <View style={styles.greenNotice}>
                      <Text style={styles.greenNoticeText}>
                        State Board: {selectedStateObj.defaultStateBoardName} • Regional Language: {selectedStateObj.defaultRegionalLanguage}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Class / Degree Course */}
                {programmeCode !== '' && (
                  <>
                    <Text style={styles.label}>3. Select {isCollege ? 'Degree / Course' : 'Class / Grade'} *</Text>
                    <View style={styles.chipRow}>
                      {coursesList.map((c) => {
                        const active = selectedCourseId === c.id || cls === c.name;
                        return (
                          <TouchableOpacity
                            key={c.id}
                            style={[styles.chip, active && styles.chipActive, webNoOutline]}
                            onPress={() => {
                              setSelectedCourseId(c.id);
                              setCls(c.name);
                              setStreamOrSpecName('');
                              setSelectedStreamId('');
                              if (!c.lateralEntryEnabled && admissionType === 'LATERAL_ENTRY') {
                                setAdmissionType('FRESH');
                              }
                            }}
                          >
                            <Text style={[styles.chipText, active && styles.chipTextActive]}>{c.name}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* PU 3-Stage Stream + Combination */}
                    {isPu && cls !== '' && (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>4. Senior Secondary / PU Stream & Subject Combination *</Text>
                        <Text style={styles.label}>Stage 1 — Select Stream *</Text>
                        <View style={styles.chipRow}>
                          {streamsData.streams.map((st) => (
                            <TouchableOpacity
                              key={st.id}
                              style={[styles.chip, selectedPuStream === st.name && styles.chipActive, webNoOutline]}
                              onPress={() => {
                                setSelectedPuStream(st.name);
                                setSelectedStreamId(st.id);
                                setSubjectCombination('');
                                setStreamOrSpecName(st.name);
                              }}
                            >
                              <Text style={[styles.chipText, selectedPuStream === st.name && styles.chipTextActive]}>{st.name}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        {selectedPuStream !== '' && (
                          <>
                            <Text style={styles.label}>Stage 2 — Select Subject Combination *</Text>
                            <View style={styles.chipRow}>
                              {puCombinationsFiltered.map((comb) => (
                                <TouchableOpacity
                                  key={comb.id}
                                  style={[styles.chip, subjectCombination === comb.name && styles.chipActive, webNoOutline]}
                                  onPress={() => {
                                    setSubjectCombination(comb.name);
                                    setStreamOrSpecName(`${selectedPuStream} — ${comb.code || comb.name}`);
                                  }}
                                >
                                  <Text style={[styles.chipText, subjectCombination === comb.name && styles.chipTextActive]}>
                                    {comb.name}
                                  </Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </>
                        )}
                      </View>
                    )}

                    {/* UG / PG Specialization */}
                    {isCollege && cls !== '' && streamsData.specializations.length > 0 && (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>4. Select {cls} Specialization *</Text>
                        <View style={styles.chipRow}>
                          {streamsData.specializations.map((sp) => (
                            <TouchableOpacity
                              key={sp.id}
                              style={[styles.chip, streamOrSpecName === sp.name && styles.chipActive, webNoOutline]}
                              onPress={() => {
                                setStreamOrSpecName(sp.name);
                                setSelectedStreamId(sp.id);
                              }}
                            >
                              <Text style={[styles.chipText, streamOrSpecName === sp.name && styles.chipTextActive]}>{sp.name}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    )}

                    {/* Admission Type (Conditional Lateral Entry) */}
                    <Text style={styles.label}>Admission Type *</Text>
                    <View style={styles.chipRow}>
                      {(['FRESH', 'TRANSFER', ...(lateralEntryEnabledForCourse ? ['LATERAL_ENTRY'] : [])] as const).map((at) => (
                        <TouchableOpacity
                          key={at}
                          style={[styles.chip, admissionType === at && styles.chipActive, webNoOutline]}
                          onPress={() => setAdmissionType(at as any)}
                        >
                          <Text style={[styles.chipText, admissionType === at && styles.chipTextActive]}>
                            {at === 'FRESH' ? 'Fresh Admission' : at === 'TRANSFER' ? 'Transfer Admission' : 'Lateral Entry'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    {isLateral && (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>↪ Lateral Entry Details</Text>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Entry Class / Year / Semester *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 2nd Year / Sem 3" placeholderTextColor="#94A3B8" value={latEntryYearSem} onChangeText={setLatEntryYearSem} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Previous Qualification *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 3-Year Diploma / B.Sc" placeholderTextColor="#94A3B8" value={latPrevQual} onChangeText={setLatPrevQual} />
                          </View>
                        </View>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Previous Branch / Stream *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Computer Science" placeholderTextColor="#94A3B8" value={latPrevBranch} onChangeText={setLatPrevBranch} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Previous Institution & Board / University *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Govt Polytechnic / DTE" placeholderTextColor="#94A3B8" value={latPrevInstBoard} onChangeText={setLatPrevInstBoard} />
                          </View>
                        </View>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Year of Passing *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 2026" placeholderTextColor="#94A3B8" value={latPassingYear} onChangeText={setLatPassingYear} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Marks % / CGPA *</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 84% / 8.6 CGPA" placeholderTextColor="#94A3B8" value={latMarksCgpa} onChangeText={setLatMarksCgpa} />
                          </View>
                        </View>
                        <View style={styles.row2}>
                          <View style={styles.col}>
                            <Text style={styles.label}>Credit Transfer / Bridge Course Requirement (Optional)</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="Bridge mathematics / credits" placeholderTextColor="#94A3B8" value={latBridgeCourse} onChangeText={setLatBridgeCourse} />
                          </View>
                          <View style={styles.col}>
                            <Text style={styles.label}>Entrance Test / Eligibility Result (If applicable)</Text>
                            <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. DCET Rank 1420" placeholderTextColor="#94A3B8" value={latEntranceResult} onChangeText={setLatEntranceResult} />
                          </View>
                        </View>
                      </View>
                    )}

                    <View style={styles.row2}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Academic Year *</Text>
                        <TextInput style={[styles.input, webNoOutline]} value={academicYear} onChangeText={setAcademicYear} />
                      </View>
                      {isCollege && (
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

            {/* STEP 3: BOARD / UNIVERSITY SELECTION */}
            {currentStep === 3 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 3: {isCollege ? 'University / Affiliation Selection' : 'Board Selection'}</Text>
                <Text style={styles.subtitle}>
                  Choose the affiliated {isCollege ? 'university or institution' : 'school board'} for {cls || 'your chosen programme'} in {selectedStateObj?.name || 'India'}.
                </Text>
                <View style={{ gap: 10 }}>
                  {boardsList.map((b) => {
                    const active = selectedBoardId === b.id || boardName === (b.displayName || b.name);
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.boardCard, active && styles.boardCardActive, webNoOutline]}
                        onPress={() => {
                          setSelectedBoardId(b.id);
                          setBoardCode(b.code);
                          setBoardName(b.displayName || b.name);
                        }}
                      >
                        <View style={styles.boardTop}>
                          <Text style={styles.boardCode}>{b.code}</Text>
                          <Text style={styles.boardSeat}>{b.category === 'SCHOOL_BOARD' ? 'School Board' : b.category}</Text>
                        </View>
                        <Text style={styles.boardTitle}>{b.displayName || b.name}</Text>
                        {b.stateBoardResolved && (
                          <Text style={styles.boardMeta}>Auto-resolved for {selectedStateObj?.name} • Regional Language: {selectedStateObj?.defaultRegionalLanguage}</Text>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* STEP 4: CURRICULUM & SUBJECTS (EXACT 3-CARD LAYOUT) */}
            {currentStep === 4 && (
              <View style={styles.stepBody}>
                <Text style={styles.title}>Apply Step 4: Curriculum & Subjects</Text>
                <Text style={styles.subtitle}>
                  Subjects loaded for {cls || 'Programme'} under {boardName || 'Selected Board / University'}
                </Text>

                {loadingCurriculum ? (
                  <ActivityIndicator color="#1D4ED8" style={{ marginVertical: 24 }} />
                ) : (
                  <>
                    <View style={styles.greenNotice}>
                      <Text style={styles.greenNoticeText}>
                        ✓ Subjects auto-selected for {cls || 'your class'}. Pick a different option if needed. Regional language for {selectedStateObj?.name || 'State'}: {curriculumData?.regionalLanguage || selectedStateObj?.defaultRegionalLanguage || 'Kannada'}
                      </Text>
                      {curriculumData?.classFocusSummary ? (
                        <Text style={[styles.greenNoticeText, { marginTop: 4, fontWeight: '600' }]}>
                          {cls} Focus: {curriculumData.classFocusSummary}
                        </Text>
                      ) : null}
                    </View>

                    {/* Card 1 — Core Compulsory Subjects (Read-only ticked) */}
                    <View style={styles.subBox}>
                      <Text style={styles.subBoxTitle}>1. Core Compulsory Subjects</Text>
                      <View style={styles.chipRow}>
                        {coreSubjectNames.map((sub) => (
                          <View key={sub} style={styles.staticChip}>
                            <Text style={styles.staticChipText}>✓ {sub}</Text>
                          </View>
                        ))}
                      </View>
                    </View>

                    {/* Card 2 — Select Second Language Choice * (Hidden for Pre-Primary, or Medium for Pre-Primary) */}
                    {isPrePrimary ? (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>2. Medium of Instruction *</Text>
                        <View style={styles.chipRow}>
                          {['English', selectedStateObj?.defaultRegionalLanguage || 'Kannada', 'Hindi'].map((m) => (
                            <TouchableOpacity
                              key={m}
                              style={[styles.chip, mediumOfInstruction === m && styles.chipActive, webNoOutline]}
                              onPress={() => setMediumOfInstruction(m)}
                            >
                              <Text style={[styles.chipText, mediumOfInstruction === m && styles.chipTextActive]}>{m}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    ) : curriculumData?.requiresSecondLanguage ? (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>2. Select Second Language Choice *</Text>
                        <View style={styles.chipRow}>
                          {(curriculumData?.secondLanguageOptions || []).map((opt: any) => {
                            const active = secondLanguage === opt.name;
                            return (
                              <TouchableOpacity
                                key={opt.id}
                                style={[styles.chip, active && styles.chipActive, webNoOutline]}
                                onPress={() => setSecondLanguage(opt.name)}
                              >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.name}</Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        {/other/i.test(secondLanguage) && (
                          <View style={{ marginTop: 8 }}>
                            <Text style={styles.label}>Specify Second Language *</Text>
                            <TextInput
                              style={[styles.input, webNoOutline]}
                              placeholder="Enter second language name..."
                              placeholderTextColor="#94A3B8"
                              value={customSecondLangText}
                              onChangeText={setCustomSecondLangText}
                            />
                          </View>
                        )}
                      </View>
                    ) : null}

                    {/* Card 3 — Additional Subject (Optional) / Optional Add-On Course */}
                    {filteredAdditionalSubjects.length > 0 && (
                      <View style={styles.subBox}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={styles.subBoxTitle}>
                            3. {isCollege ? 'Optional Add-On Course (Optional)' : 'Additional Subject (Optional)'}
                          </Text>
                          {additionalSubject !== '' && (
                            <TouchableOpacity
                              onPress={() => {
                                setAdditionalSubject('');
                                setThirdLanguageChoice('');
                                setCustomAdditionalText('');
                              }}
                            >
                              <Text style={styles.clearLink}>Clear Selection</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                        <View style={styles.chipRow}>
                          {filteredAdditionalSubjects.map((opt: any) => {
                            const active = additionalSubject === opt.name;
                            return (
                              <TouchableOpacity
                                key={opt.id}
                                style={[styles.chip, active && styles.chipActive, webNoOutline]}
                                onPress={() => setAdditionalSubject(active ? '' : opt.name)}
                              >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt.name}</Text>
                              </TouchableOpacity>
                            );
                          })}
                        </View>
                        {additionalSubject === 'Third Language' && (
                          <View style={{ marginTop: 8 }}>
                            <Text style={styles.label}>Select Third Language *</Text>
                            <View style={styles.chipRow}>
                              {(curriculumData?.thirdLanguageChoices || []).map((tl: string) => (
                                <TouchableOpacity
                                  key={tl}
                                  style={[styles.chip, thirdLanguageChoice === tl && styles.chipActive, webNoOutline]}
                                  onPress={() => setThirdLanguageChoice(tl)}
                                >
                                  <Text style={[styles.chipText, thirdLanguageChoice === tl && styles.chipTextActive]}>{tl}</Text>
                                </TouchableOpacity>
                              ))}
                            </View>
                          </View>
                        )}
                        {/other/i.test(additionalSubject) && (
                          <View style={{ marginTop: 8 }}>
                            <Text style={styles.label}>Specify Additional Subject *</Text>
                            <TextInput
                              style={[styles.input, webNoOutline]}
                              placeholder="Enter additional subject / add-on course..."
                              placeholderTextColor="#94A3B8"
                              value={customAdditionalText}
                              onChangeText={setCustomAdditionalText}
                            />
                          </View>
                        )}
                      </View>
                    )}

                    {/* Competitive Exams (PU) */}
                    {isPu && subjectCombination !== '' && (
                      <View style={styles.subBox}>
                        <Text style={styles.subBoxTitle}>🎯 Competitive Exam Coaching Track (Optional)</Text>
                        <View style={styles.chipRow}>
                          {(COMPETITIVE_EXAM_MAP[subjectCombination.split(' ')[0]] || ['CET', 'NEET', 'JEE', 'CUET', 'None']).map((ex) => {
                            const active = competitiveExams.includes(ex);
                            return (
                              <TouchableOpacity
                                key={ex}
                                style={[styles.chip, active && styles.chipActive, webNoOutline]}
                                onPress={() =>
                                  setCompetitiveExams((prev) =>
                                    prev.includes(ex) ? prev.filter((x) => x !== ex) : [...prev, ex]
                                  )
                                }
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

                    {/* Action Links: Syllabus PDF & Prescribed Textbook List */}
                    <View style={styles.chipRow}>
                      <TouchableOpacity style={[styles.outlineActionBtn, webNoOutline]} onPress={handleDownloadSyllabusPdf}>
                        <Text style={styles.outlineActionText}>📄 Download Syllabus PDF</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={[styles.outlineActionBtn, webNoOutline]} onPress={handleOpenTextbooks}>
                        <Text style={styles.outlineActionText}>📚 Prescribed Textbook List</Text>
                      </TouchableOpacity>
                    </View>
                  </>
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
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Father Name" placeholderTextColor="#94A3B8" value={fatherName} onChangeText={setFatherName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Father’s Occupation</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Architect / Business" placeholderTextColor="#94A3B8" value={fatherOccupation} onChangeText={setFatherOccupation} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Mother’s Full Name</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Mother Name" placeholderTextColor="#94A3B8" value={motherName} onChangeText={setMotherName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Mother’s Occupation</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Professor / Banking" placeholderTextColor="#94A3B8" value={motherOccupation} onChangeText={setMotherOccupation} />
                  </View>
                </View>

                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Guardian Name (If applicable)</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="Legal guardian name" placeholderTextColor="#94A3B8" value={guardianName} onChangeText={setGuardianName} />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>Annual Household Income</Text>
                    <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 15-20 Lakhs" placeholderTextColor="#94A3B8" value={annualIncome} onChangeText={setAnnualIncome} />
                  </View>
                </View>

                <View style={styles.row3}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Parent Mobile Number *</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="10-digit mobile"
                      placeholderTextColor="#94A3B8"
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
                      placeholderTextColor="#94A3B8"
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
                      placeholderTextColor="#94A3B8"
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
                        <TextInput style={[styles.input, webNoOutline]} placeholder="Previous institution name" placeholderTextColor="#94A3B8" value={lastSchool} onChangeText={setLastSchool} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Affiliated Board / University</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="CBSE / ICSE / State / VTU" placeholderTextColor="#94A3B8" value={lastBoard} onChangeText={setLastBoard} />
                      </View>
                    </View>
                    <View style={styles.row3}>
                      <View style={styles.col}>
                        <Text style={styles.label}>Previous Class / Course</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. Grade 10 / 2nd PU" placeholderTextColor="#94A3B8" value={prevClassCourse} onChangeText={setPrevClassCourse} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Passing Year</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="2026" placeholderTextColor="#94A3B8" value={passingYear} onChangeText={setPassingYear} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Marks % / CGPA</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="e.g. 91.4%" placeholderTextColor="#94A3B8" value={marksPct} onChangeText={setMarksPct} />
                      </View>
                    </View>
                    <View style={styles.row2}>
                      <View style={styles.col}>
                        <Text style={styles.label}>TC / Migration Number</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="TC-2026-8849" placeholderTextColor="#94A3B8" value={tcNumber} onChangeText={setTcNumber} />
                      </View>
                      <View style={styles.col}>
                        <Text style={styles.label}>Reason for Leaving</Text>
                        <TextInput style={[styles.input, webNoOutline]} placeholder="Optional" placeholderTextColor="#94A3B8" value={reasonLeaving} onChangeText={setReasonLeaving} />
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
                  <Text style={styles.subBoxTitle}>Campus Amenities</Text>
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
                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewHeading}>1. Student Personal Details</Text>
                    <TouchableOpacity onPress={() => setCurrentStep(1)}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
                  </View>
                  <Text style={styles.reviewLine}>• Selected Campus: {selectedBranchObj ? `${selectedBranchObj.name} (${selectedBranchObj.city})` : 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Full Name: {[fname, mname, lname].filter(Boolean).join(' ') || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• DOB: {dob || 'N/A'} {calculatedAge ? `(${calculatedAge} yrs)` : ''} • Gender: {gender || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Aadhaar Number: {aadhaarNumber || 'N/A'} • Nationality: {nationality}</Text>

                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewHeading}>2. Programme, State & Class / Course</Text>
                    <TouchableOpacity onPress={() => setCurrentStep(2)}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
                  </View>
                  <Text style={styles.reviewLine}>• Programme: {programmeCode || 'N/A'} • Class / Course: {cls || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• State / UT: {selectedStateObj?.name || 'N/A'} • Regional Language: {selectedStateObj?.defaultRegionalLanguage || 'N/A'}</Text>
                  {(streamOrSpecName || subjectCombination) ? (
                    <Text style={styles.reviewLine}>• Stream / Specialization / Combination: {subjectCombination || streamOrSpecName}</Text>
                  ) : null}
                  <Text style={styles.reviewLine}>• Admission Type: {admissionType} • Academic Year: {academicYear}</Text>
                  {isLateral && (
                    <Text style={styles.reviewLine}>
                      • Lateral Entry: {latEntryYearSem} • Prev Qual: {latPrevQual} ({latPrevBranch}) from {latPrevInstBoard} ({latPassingYear}, {latMarksCgpa})
                    </Text>
                  )}

                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewHeading}>3. Board / University & Curriculum</Text>
                    <TouchableOpacity onPress={() => setCurrentStep(4)}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
                  </View>
                  <Text style={styles.reviewLine}>• Board / University: {boardName || 'N/A'}</Text>
                  <Text style={styles.reviewLine}>• Core Compulsory Subjects: {coreSubjectNames.join(', ') || 'N/A'}</Text>
                  {!isPrePrimary && (
                    <Text style={styles.reviewLine}>
                      • Second Language: {/other/i.test(secondLanguage) ? customSecondLangText : secondLanguage || 'N/A'}
                    </Text>
                  )}
                  <Text style={styles.reviewLine}>
                    • Additional Subject: {additionalSubject ? (additionalSubject === 'Third Language' ? `Third Language (${thirdLanguageChoice})` : /other/i.test(additionalSubject) ? customAdditionalText : additionalSubject) : 'None'}
                  </Text>

                  <View style={styles.reviewHeadRow}>
                    <Text style={styles.reviewHeading}>4. Parent / Guardian & Previous Education</Text>
                    <TouchableOpacity onPress={() => setCurrentStep(5)}><Text style={styles.editLink}>Edit</Text></TouchableOpacity>
                  </View>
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
            <View style={{ gap: 6 }}>
              <View style={styles.navFooter}>
                {currentStep < 8 ? (
                  <TouchableOpacity
                    style={[
                      styles.primaryBtn,
                      (saving || (currentStep === 4 && !isStep4Valid)) && { opacity: 0.55 },
                      webNoOutline,
                    ]}
                    onPress={() => persistStep(true)}
                    disabled={saving || (currentStep === 4 && !isStep4Valid)}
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
              {currentStep === 4 && !isStep4Valid && (
                <Text style={styles.helperTextErr}>Select the option marked * to continue</Text>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Prescribed Textbook List Modal */}
      <Modal visible={textbooksModalOpen} transparent animationType="fade" onRequestClose={() => setTextbooksModalOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>📚 Prescribed Textbook List</Text>
              <TouchableOpacity onPress={() => setTextbooksModalOpen(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {loadingTextbooks ? (
                <ActivityIndicator color="#1D4ED8" style={{ marginVertical: 20 }} />
              ) : textbooksList.length === 0 ? (
                <Text style={styles.helperText}>No textbook items configured yet for this selection.</Text>
              ) : (
                textbooksList.map((tb, idx) => (
                  <View key={`${tb.subject}-${idx}`} style={styles.tbRow}>
                    <Text style={styles.tbSubject}>{tb.slNo || idx + 1}. {tb.subject}</Text>
                    <Text style={styles.tbTitle}>{tb.bookTitle}</Text>
                    {tb.publisher ? <Text style={styles.tbPub}>Publisher: {tb.publisher}</Text> : null}
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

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
    fontSize: 14,
    color: '#0F172A',
  },
  ageHint: { fontSize: 11.5, color: '#1D4ED8', fontWeight: '700', marginTop: 4 },
  helperText: { fontSize: 12, color: '#64748B', fontStyle: 'italic' },
  helperTextErr: { fontSize: 12.5, color: '#DC2626', fontWeight: '700', marginTop: 2 },
  greenNotice: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    padding: 12,
  },
  greenNoticeText: { fontSize: 13, color: '#047857', fontWeight: '700' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12.5, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  staticChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  staticChipText: { fontSize: 12.5, fontWeight: '700', color: '#1D4ED8' },
  levelGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  levelCard: {
    flex: 1,
    minWidth: 165,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 14,
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  levelCardActive: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
  levelIcon: { fontSize: 22 },
  levelTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  levelDesc: { fontSize: 12, color: '#64748B' },
  levelSel: { fontSize: 11.5, fontWeight: '800', color: '#1D4ED8', marginTop: 4 },
  subBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 14,
    gap: 8,
  },
  subBoxTitle: { fontSize: 13.5, fontWeight: '800', color: '#1E293B' },
  clearLink: { fontSize: 12, fontWeight: '800', color: '#DC2626' },
  boardCard: {
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    padding: 14,
    backgroundColor: '#FFFFFF',
    gap: 4,
  },
  boardCardActive: { borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
  boardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  boardCode: { fontSize: 15, fontWeight: '800', color: '#1D4ED8' },
  boardSeat: { fontSize: 11.5, fontWeight: '800', color: '#047857', backgroundColor: '#ECFDF5', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  boardTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  boardMeta: { fontSize: 12.5, color: '#64748B' },
  outlineActionBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#1D4ED8',
    backgroundColor: '#EFF6FF',
  },
  outlineActionText: { fontSize: 13, fontWeight: '800', color: '#1D4ED8' },
  docGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  docCard: { flex: 1, minWidth: 230, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, backgroundColor: '#FFFFFF', gap: 6 },
  docTitle: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  docDesc: { fontSize: 12, color: '#64748B' },
  docBtn: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingVertical: 8, alignItems: 'center', borderWidth: 1, borderColor: '#BFDBFE' },
  docBtnUp: { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' },
  docBtnText: { fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' },
  docBtnTextUp: { color: '#047857' },
  reviewBox: { backgroundColor: '#F8FAFC', borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0', padding: 16, gap: 6 },
  reviewHeadRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  reviewHeading: { fontSize: 13.5, fontWeight: '800', color: '#1D4ED8' },
  editLink: { fontSize: 12, fontWeight: '800', color: '#1D4ED8', textDecorationLine: 'underline' },
  reviewLine: { fontSize: 13, color: '#334155', lineHeight: 19 },
  declBox: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#FFFFFF' },
  declCheck: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: '#1D4ED8', alignItems: 'center', justifyContent: 'center', marginTop: 2 },
  declCheckOn: { backgroundColor: '#1D4ED8' },
  declCheckText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  declText: { flex: 1, fontSize: 13, color: '#334155', lineHeight: 19 },
  navFooter: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#E2E8F0', marginTop: 8 },
  primaryBtn: { backgroundColor: '#1D4ED8', borderRadius: 10, paddingHorizontal: 18, paddingVertical: 12, alignItems: 'center' },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13.5 },
  secondaryBtn: { backgroundColor: '#FFFFFF', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 12, borderWidth: 1.5, borderColor: '#CBD5E1' },
  secondaryBtnText: { color: '#334155', fontWeight: '800', fontSize: 13.5 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 620, maxHeight: '85vh' as any, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20, gap: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '800', color: '#1D4ED8' },
  modalClose: { fontSize: 18, fontWeight: '800', color: '#64748B', padding: 4 },
  tbRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' },
  tbSubject: { fontSize: 13.5, fontWeight: '800', color: '#0F172A' },
  tbTitle: { fontSize: 13, color: '#334155', marginTop: 2 },
  tbPub: { fontSize: 11.5, color: '#64748B', marginTop: 1 },
});
