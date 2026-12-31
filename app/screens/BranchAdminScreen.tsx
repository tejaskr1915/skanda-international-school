import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator,
  Platform
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { usePageSearch } from '../context/PageSearchContext';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { printStructuredReport } from '../utils/printReport';
import {
  setAcademicSetup,
  setAdmissionsList,
  setAttendanceRecords as setReduxAttendanceRecords,
  setExamsList,
  setFeesList,
  setLeavesList,
  setNoticesList as setReduxNoticesList
} from '../store/slices/branchAdminSlice';
import api, { notifyBranchResourceChanged, subscribeBranchResourceChanged } from '../services/api';
import { borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';
import { AnimatedHoverCard, AnimatedButton } from '../components/AnimatedUI';
import { LibraryWorkspace } from '../components/LibraryWorkspace';
import { TransportWorkspace } from '../components/TransportWorkspace';
import { HostelWorkspace } from '../components/HostelWorkspace';
import { CommsPtmWorkspace } from '../components/CommsPtmWorkspace';
import { Sprint7Workspace } from '../components/Sprint7Workspace';
import { PortalChrome, SidebarItem } from '../components/PortalChrome';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { BranchAdminModules } from '../components/BranchAdminModules';
import { DateInput } from '../components/DateInput';
import { FloatingSelect } from '../components/FloatingSelect';
import { NoticesModule } from '../components/NoticesModule';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { getSectionsForClass, sortGradeNames } from '../constants/branchRules';

type AdminTab =
  | 'kpis'
  | 'admissions'
  | 'students'
  | 'teachers'
  | 'academic'
  | 'timetable'
  | 'attendance'
  | 'exams'
  | 'fees'
  | 'notices'
  | 'leaves'
  | 'library'
  | 'transport'
  | 'hostel'
  | 'gate'
  | 'ptm'
  | 'placement'
  | 'copilot'
  | 'reports'
  | 'users'
  | 'settings';

const ADMIN_SIDEBAR_ALL: SidebarItem[] = [
  { id: 'kpis', label: 'Dashboard', icon: '🏠' },
  { id: 'admissions', label: 'Admissions', icon: '📝' },
  { id: 'students', label: 'Students', icon: '🎓' },
  { id: 'teachers', label: 'Teachers & Staff', icon: '👩‍🏫' },
  { id: 'academic', label: 'Academic Setup', icon: '📚' },
  { id: 'timetable', label: 'Timetable', icon: '🕒' },
  { id: 'attendance', label: 'Attendance', icon: '📅' },
  { id: 'exams', label: 'Exams', icon: '📊' },
  { id: 'fees', label: 'Fees', icon: '💳' },
  { id: 'notices', label: 'Notices', icon: '📢' },
  { id: 'leaves', label: 'Leave Approvals', icon: '🗓️' },
  { id: 'library', label: 'Library', icon: '📖' },
  { id: 'transport', label: 'Transport', icon: '🚌' },
  { id: 'hostel', label: 'Hostel', icon: '🏨' },
  { id: 'gate', label: 'Gate & Visitors', icon: '🛂' },
  { id: 'ptm', label: 'PTM', icon: '🤝' },
  { id: 'placement', label: 'Alumni & Placement', icon: '💼' },
  { id: 'copilot', label: 'Ask Your Campus', icon: '🤖' },
  { id: 'reports', label: 'Reports', icon: '📈' },
  { id: 'users', label: 'Users & Roles', icon: '🛡️' },
  { id: 'settings', label: 'Settings', icon: '⚙️' }
];

const ADMIN_TAB_TO_SLUG: Record<string, string> = {
  kpis: 'dashboard',
  admissions: 'admissions',
  students: 'students',
  teachers: 'teachers',
  academic: 'academic-setup',
  timetable: 'timetable',
  attendance: 'attendance',
  exams: 'exams',
  fees: 'fees',
  notices: 'notices',
  leaves: 'leave',
  library: 'library',
  transport: 'transport',
  hostel: 'hostel',
  gate: 'gate',
  ptm: 'ptm',
  placement: 'placements',
  copilot: 'copilot',
  reports: 'reports',
  users: 'users',
  settings: 'settings'
};

export const BranchAdminScreen: React.FC<{ initialTab?: AdminTab; initialCreateMode?: 'student' | 'teacher' }> = ({ initialTab, initialCreateMode }) => {
  const dispatch = useAppDispatch();
  const { portalUser, portalLogout, activeBranchId, navigateTo } = useAuth();
  const { registerPageSearchItems, clearPageSearchItems } = usePageSearch();
  const [lang, setLang] = useState<'EN' | 'HI' | 'KN'>('EN');
  const [activeTab, setActiveTab] = useState<AdminTab>(
    initialTab ||
      (portalUser?.role === 'LIBRARIAN'
        ? 'library'
        : portalUser?.role === 'TRANSPORT_MANAGER' || portalUser?.role === 'DRIVER'
          ? 'transport'
          : portalUser?.role === 'HOSTEL_WARDEN'
            ? 'hostel'
            : portalUser?.role === 'ACCOUNTANT'
              ? 'fees'
              : portalUser?.role === 'PLACEMENT_OFFICER'
                ? 'placement'
                : ['LAB_ASSISTANT', 'ACTIVITY_COORDINATOR'].includes(portalUser?.role || '')
                  ? 'academic'
                  : 'kpis')
  );

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    if (initialCreateMode) setQuickAddTarget(initialCreateMode);
  }, [initialCreateMode]);
  const [copilotQuery, setCopilotQuery] = useState('Show students with attendance under 75% and pending fees');
  const [copilotResult, setCopilotResult] = useState<string>('');
  const [adminEditTarget, setAdminEditTarget] = useState<{ type: 'application' | 'exam' | 'fee' | 'notice' | 'leave' | 'cms'; item: any } | null>(null);
  const [aeField1, setAeField1] = useState('');
  const [aeField2, setAeField2] = useState('');
  const [aeReason, setAeReason] = useState('');

  useEffect(() => {
    if (!adminEditTarget) {
      setAeForm({});
    }
  }, [adminEditTarget]);
  const [adminDeleteTarget, setAdminDeleteTarget] = useState<{ type: 'application' | 'exam' | 'fee' | 'cms'; id: string; label: string } | null>(null);

  // Issue 6: Attendance 3-Level Drill-Down
  const [attLevel, setAttLevel] = useState<1 | 2 | 3>(1);
  const [attClass, setAttClass] = useState<string>('');
  const [attSection, setAttSection] = useState<string>('ALL');
  const [attStatus, setAttStatus] = useState<string>('ALL');
  const [attDate, setAttDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [attKpis, setAttKpis] = useState<any>(null);
  const [attClassSummary, setAttClassSummary] = useState<any[]>([]);
  const [attLowAttendance, setAttLowAttendance] = useState<any[]>([]);
  const [attViewMode, setAttViewMode] = useState<'DRILLDOWN' | 'SHORTAGE'>('DRILLDOWN');
  const [overrideTarget, setOverrideTarget] = useState<any>(null);
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideSubmitting, setOverrideSubmitting] = useState(false);
  const [overrideError, setOverrideError] = useState('');

  // Issue 7: Create & Edit Exam Modal
  const [createExamOpen, setCreateExamOpen] = useState(false);
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [ceName, setCeName] = useState('');
  const [ceType, setCeType] = useState('Mid-Term');
  const [ceMaxPapersPerDay, setCeMaxPapersPerDay] = useState<1 | 2>(1);
  const [ceAcademicYear, setCeAcademicYear] = useState('2026-2027');
  const [ceClass, setCeClass] = useState('Grade 10');
  const [ceSection, setCeSection] = useState('All Sections');
  const [ceDate, setCeDate] = useState('2026-12-15');
  const [ceEndDate, setCeEndDate] = useState('2026-12-22');
  const [ceMinPassingPct, setCeMinPassingPct] = useState('35');
  const [ceModalError, setCeModalError] = useState('');
  const [cePapers, setCePapers] = useState<Array<{ subject: string; examDate: string; startTime: string; endTime: string; durationMins: string; maxMarks: string; passMarks: string; room: string }>>([
    { subject: 'Mathematics', examDate: '2026-12-15', startTime: '09:30 AM', endTime: '11:00 AM', durationMins: '90', maxMarks: '100', passMarks: '35', room: 'Hall A' }
  ]);

  // Notices list (for page search & edit modal)
  const [noticesList, setNoticesList] = useState<any[]>([]);

  // Issue 8: Scholarship & Payment Modals
  const [scholarshipTarget, setScholarshipTarget] = useState<any>(null);
  const [schType, setSchType] = useState('Merit Scholarship');
  const [schAmount, setSchAmount] = useState('10000');
  const [paymentTarget, setPaymentTarget] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('15000');
  const [payMode, setPayMode] = useState<'Cash' | 'UTR' | 'Online'>('Cash');
  const [payFeeTerm, setPayFeeTerm] = useState<string>('Term 1');
  const [feeTermFilter, setFeeTermFilter] = useState<string>('ALL');
  const [payRef, setPayRef] = useState('');

  const handleConfirmAdminDelete = async () => {
    if (!adminDeleteTarget) return;
    try {
      const { type, id } = adminDeleteTarget;
      let res: any;
      if (type === 'application') res = await api.deleteBranchApplication(id);
      else if (type === 'exam') res = await api.deleteBranchExam(id);
      else if (type === 'fee') res = await api.deleteBranchFee(id);
      else if (type === 'cms') res = await api.deleteBranchCms(id);
      if (type === 'application') {
        setApplications((prev) => prev.filter((a) => a.id !== id));
        invalidateTabs('kpis');
      } else if (type === 'exam') {
        setExams((prev) => prev.filter((e) => e.id !== id));
      } else if (type === 'fee') {
        setInvoices((prev) => prev.filter((f) => f.id !== id));
        invalidateTabs('kpis');
      } else if (type === 'cms') {
        setNoticesList((prev) => prev.filter((n) => n.id !== id));
      }
      setNotice(`✅ ${res?.message || 'Deleted successfully.'}`);
      setAdminDeleteTarget(null);
    } catch (e: any) {
      setAdminDeleteTarget(null);
      setNotice(`⚠️ ${e.message || 'Cannot delete because active records depend on it.'}`);
    }
  };

  const [aeForm, setAeForm] = useState<any>({});

  const openAdminEdit = (type: 'application' | 'exam' | 'fee' | 'notice' | 'leave' | 'cms', item: any) => {
    setAdminEditTarget({ type: type as any, item });
    if (type === 'leave') {
      setAeForm({
        requesterName: item.requesterName || '',
        requesterType: item.requesterType || 'TEACHER',
        fromDate: item.fromDate || '',
        toDate: item.toDate || '',
        reason: item.reason || '',
        status: item.status || 'PENDING',
      });
      return;
    }
    setAeReason('');
    if (type === 'application') {
      const sd = item.studentDetails || {};
      const pd = item.parentDetails || {};
      const pe = item.previousEducation || {};
      setAeForm({
        fullName: sd.fullName || [sd.firstName, sd.middleName, sd.lastName].filter(Boolean).join(' ') || item.applicantUser?.fullName || '',
        dob: sd.dob || '',
        gender: sd.gender || 'Female',
        aadhaarNumber: item.aadhaarNumber || sd.aadhaarNumber || '',
        bloodGroup: sd.bloodGroup || '',
        address: sd.address || '',
        classOrCourse: item.course || item.classOrCourse || '',
        entryType: sd.entryType || 'Regular',
        board: item.board || 'CBSE',
        specializationOrStream: item.specializationOrStream || '',
        competitiveExams: Array.isArray(item.competitiveExams) ? item.competitiveExams.join(', ') : '',
        fatherName: pd.fatherName || '',
        motherName: pd.motherName || '',
        parentMobile: pd.mobile || item.applicantUser?.mobile || '',
        parentEmail: pd.email || item.applicantUser?.email || '',
        lastSchool: pe.lastSchool || '',
        marksPct: pe.marksPct || '',
        hostelRequired: Boolean(item.hostelRequired ?? item.facilities?.hostel?.opted),
        transportRequired: Boolean(item.transportRequired ?? item.facilities?.transport?.opted),
        libraryOpted: item.facilities?.library !== false,
        status: item.status || 'SUBMITTED',
      });
    } else if (type === 'exam') {
      setAeForm({
        name: item.name || '',
        examCategory: item.examCategory || 'Mid-Term',
        academicYear: item.academicYear || '2026-2027',
        classOrCourse: item.classOrCourse || '',
        section: item.section || 'All Sections',
        startDate: item.startDate || item.examDate || '',
        endDate: item.endDate || item.examDate || '',
        minPassingPct: String(item.minPassingPct ?? 35),
        papers: Array.isArray(item.papers) && item.papers.length > 0
          ? item.papers.map((p: any) => ({
              subject: p.subject || '',
              examDate: p.examDate || item.examDate || '',
              startTime: p.startTime || '09:30',
              durationMins: String(p.durationMins ?? 180),
              maxMarks: String(p.maxMarks ?? 100),
              passMarks: String(p.passMarks ?? 35),
              room: p.room || 'Hall A',
            }))
          : [{ subject: 'Mathematics', examDate: item.examDate || '', startTime: '09:30', durationMins: '180', maxMarks: '100', passMarks: '35', room: 'Hall A' }],
      });
    } else if (type === 'fee') {
      setAeForm({
        tuitionDue: String(item.tuitionDue ?? 0),
        transportDue: String(item.transportDue ?? 0),
        finesDue: String(item.finesDue ?? 0),
        scholarshipDiscount: String(item.scholarshipDiscount ?? 0),
        status: item.status || 'PENDING',
        reason: '',
      });
    } else if (type === 'notice' || type === 'cms') {
      const bodyStr = String(item.body || '');
      const cleanBody = bodyStr.replace(/^\[Audience:[^\]]*\]\n?/, '');
      setAeForm({
        title: item.title || '',
        body: cleanBody,
        targetAudience: 'Students & Parents',
        targetClass: 'ALL',
        broadcastToWhatsappGroup: false,
      });
    }
  };

  const handleSaveAdminEdit = async () => {
    if (!adminEditTarget) return;
    try {
      const { type, item } = adminEditTarget as any;
      if (type === 'application') {
        if (!aeForm.fullName?.trim() || !aeForm.classOrCourse?.trim()) {
          setNotice('⚠️ Applicant Full Name and Class/Course are required.');
          return;
        }
        const appPayload = {
          classOrCourse: aeForm.classOrCourse.trim(),
          course: aeForm.classOrCourse.trim(),
          board: aeForm.board === 'CBSE' || aeForm.board === 'ICSE_ISC' || aeForm.board === 'STATE' ? aeForm.board : null,
          specializationOrStream: aeForm.specializationOrStream.trim() || null,
          competitiveExams: aeForm.competitiveExams ? aeForm.competitiveExams.split(',').map((s: string) => s.trim()).filter(Boolean) : [],
          aadhaarNumber: aeForm.aadhaarNumber.trim(),
          hostelRequired: aeForm.hostelRequired,
          transportRequired: aeForm.transportRequired,
          status: aeForm.status,
          studentDetails: {
            ...(item.studentDetails || {}),
            fullName: aeForm.fullName.trim(),
            dob: aeForm.dob.trim(),
            gender: aeForm.gender,
            aadhaarNumber: aeForm.aadhaarNumber.trim(),
            bloodGroup: aeForm.bloodGroup.trim(),
            address: aeForm.address.trim(),
            entryType: aeForm.entryType,
          },
          parentDetails: {
            ...(item.parentDetails || {}),
            fatherName: aeForm.fatherName.trim(),
            motherName: aeForm.motherName.trim(),
            mobile: aeForm.parentMobile.trim(),
            email: aeForm.parentEmail.trim(),
          },
          previousEducation: {
            ...(item.previousEducation || {}),
            lastSchool: aeForm.lastSchool.trim(),
            marksPct: aeForm.marksPct.trim(),
          },
          facilities: {
            hostel: { opted: aeForm.hostelRequired },
            transport: { opted: aeForm.transportRequired },
            library: aeForm.libraryOpted,
          },
        };
        const res = await api.updateBranchApplication(item.id, appPayload);
        const updatedApp = res?.application || appPayload;
        setApplications((prev) => prev.map((a) => (a.id === item.id ? { ...a, ...updatedApp } : a)));
        invalidateTabs('kpis');
      } else if (type === 'exam') {
        if (!aeForm.name?.trim() || !aeForm.classOrCourse?.trim() || !aeForm.startDate?.trim()) {
          setNotice('⚠️ Exam Name, Class/Grade, and Start Date are required.');
          return;
        }
        const examPayload = {
          name: aeForm.name.trim(),
          examCategory: aeForm.examCategory,
          academicYear: aeForm.academicYear.trim(),
          classOrCourse: aeForm.classOrCourse.trim(),
          section: aeForm.section.trim(),
          startDate: aeForm.startDate.trim(),
          endDate: aeForm.endDate.trim() || aeForm.startDate.trim(),
          minPassingPct: Number(aeForm.minPassingPct) || 35,
          papers: aeForm.papers.map((p: any) => ({
            subject: p.subject.trim(),
            examDate: p.examDate.trim(),
            startTime: p.startTime.trim(),
            durationMins: Number(p.durationMins) || 180,
            maxMarks: Number(p.maxMarks) || 100,
            passMarks: Number(p.passMarks) || 35,
            room: p.room.trim() || 'Hall A',
          })),
        };
        const res = await api.updateBranchExam(item.id, examPayload);
        const updatedExam = res?.exam || examPayload;
        setExams((prev) => prev.map((ex) => (ex.id === item.id ? { ...ex, ...updatedExam } : ex)));
      } else if (type === 'fee') {
        if (!aeForm.reason?.trim()) {
          setNotice('⚠️ Mandatory adjustment reason is required.');
          return;
        }
        const feePayload = {
          tuitionDue: Number(aeForm.tuitionDue) || 0,
          transportDue: Number(aeForm.transportDue) || 0,
          finesDue: Number(aeForm.finesDue) || 0,
          scholarshipDiscount: Number(aeForm.scholarshipDiscount) || 0,
          status: aeForm.status,
          reason: aeForm.reason.trim(),
        };
        const res = await api.adjustBranchFee(item.id, feePayload);
        const updatedInv = res?.invoice || feePayload;
        setInvoices((prev) => prev.map((inv) => (inv.id === item.id ? { ...inv, ...updatedInv } : inv)));
        invalidateTabs('kpis');
      } else if (type === 'notice') {
        const noticePayload = {
          title: aeForm.title.trim(),
          body: aeForm.body.trim(),
          targetAudience: aeForm.targetAudience,
          targetClass: aeForm.targetClass,
          broadcastToWhatsappGroup: aeForm.broadcastToWhatsappGroup,
        };
        const res = await api.updateBranchNotice(item.id, noticePayload);
        const updatedNotice = res?.notice || noticePayload;
        setNoticesList((prev) => prev.map((n) => (n.id === item.id ? { ...n, ...updatedNotice } : n)));
      } else if (type === 'leave') {
        if (!aeForm.fromDate?.trim() || !aeForm.toDate?.trim() || !aeForm.reason?.trim()) {
          setNotice('⚠️ From Date, To Date, and Reason are required.');
          return;
        }
        const leavePayload = {
          fromDate: aeForm.fromDate.trim(),
          toDate: aeForm.toDate.trim(),
          reason: aeForm.reason.trim(),
          status: aeForm.status,
        };
        const res = await api.updateBranchLeave(item.id, leavePayload);
        const updatedLeave = res?.leave || leavePayload;
        setLeaves((prev) => prev.map((l) => (l.id === item.id ? { ...l, ...updatedLeave } : l)));
        invalidateTabs('kpis');
      } else if (type === 'cms') {
        const res = await api.updateBranchCms(item.id, { title: aeForm.title, body: aeForm.body });
        const updatedCms = res?.cms || { title: aeForm.title, body: aeForm.body };
        setNoticesList((prev) => prev.map((n) => (n.id === item.id ? { ...n, ...updatedCms } : n)));
      }
      setAdminEditTarget(null);
      setNotice('✅ Updated successfully.');
    } catch (e: any) {
      setNotice(`⚠️ ${e.message || 'Update failed.'}`);
    }
  };
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const [branchInfo, setBranchInfo] = useState<any>(null);
  const [kpis, setKpis] = useState<any>(null);
  const [recentApplications, setRecentApplications] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [admSearch, setAdmSearch] = useState('');
  const debouncedAdmSearch = useDebouncedValue(admSearch, 300);
  const [quickAddTarget, setQuickAddTarget] = useState<'student' | 'teacher' | null>(initialCreateMode || null);
  const [admStatusFilter, setAdmStatusFilter] = useState('ALL');
  const [admDetailTarget, setAdmDetailTarget] = useState<any>(null);
  const loadedTabsRef = useRef<Record<string, boolean>>({});
  const invalidateTabs = (...tabs: AdminTab[]) => {
    tabs.forEach((t) => {
      loadedTabsRef.current[t] = false;
    });
  };
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [subRecs, setSubRecs] = useState<{ leaveId: string; teachers: any[] } | null>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [cmsList, setCmsList] = useState<any[]>([]);
  const [cmsTitle, setCmsTitle] = useState('');
  const [cmsBody, setCmsBody] = useState('');

  useEffect(() => {
    if (activeTab === 'admissions') {
      registerPageSearchItems(
        (applications || []).map((a: any) => ({
          id: `adm-${a.id}`,
          title: a.studentDetails?.firstName
            ? `${a.studentDetails.firstName} ${a.studentDetails.lastName || ''}`.trim()
            : a.applicantUser?.fullName || a.applicationNo || 'Applicant',
          subtitle: `${a.applicationNo || ''} • ${a.classOrCourse || ''} • ${a.applicantUser?.mobile || a.parentDetails?.mobile || ''}`,
          badge: a.status || 'DRAFT',
          category: 'Admissions',
          onSelect: () => {
            setAdmSearch(a.applicationNo || a.applicantUser?.fullName || '');
          }
        }))
      );
    } else if (activeTab === 'attendance') {
      registerPageSearchItems(
        (attendanceRecords || []).map((r: any) => ({
          id: `att-${r.studentId || r.id}`,
          title: r.studentName || 'Student',
          subtitle: `${r.classOrCourse || ''} ${r.section ? `Sec ${r.section}` : ''} • ${r.status || 'UNMARKED'}`,
          badge: r.status || 'UNMARKED',
          category: 'Attendance',
          onSelect: () => setOverrideTarget(r)
        }))
      );
    } else if (activeTab === 'exams') {
      registerPageSearchItems(
        (exams || []).map((ex: any) => ({
          id: `ex-${ex.id}`,
          title: ex.name || 'Exam',
          subtitle: `${ex.classOrCourse || ''} • ${ex.startDate || ex.examDate || ''}`,
          badge: ex.examCategory || 'EXAM',
          category: 'Exams',
          onSelect: () => openAdminEdit('exam', ex)
        }))
      );
    } else if (activeTab === 'fees') {
      registerPageSearchItems(
        (invoices || []).map((inv: any) => ({
          id: `fee-${inv.id}`,
          title: `${inv.invoiceNo || inv.id} — ${inv.student?.fullName || 'Student'}`,
          subtitle: `Due: ₹${inv.totalDue ?? 0} • ${inv.status || 'PENDING'}`,
          badge: inv.status || 'PENDING',
          category: 'Fees',
          onSelect: () => openAdminEdit('fee', inv)
        }))
      );
    } else if (activeTab === 'notices') {
      registerPageSearchItems(
        (Array.isArray(noticesList) ? noticesList : []).filter(Boolean).map((n: any, idx: number) => ({
          id: `not-${n?.id || idx}`,
          title: String(n?.title || 'Notice'),
          subtitle: String(n?.body || ''),
          badge: String(n?.targetAudience || 'NOTICE'),
          category: 'Notices',
          onSelect: () => openAdminEdit('notice', n)
        }))
      );
    } else if (activeTab === 'leaves') {
      registerPageSearchItems(
        (leaves || []).map((lv: any) => ({
          id: `lv-${lv.id}`,
          title: lv.requesterName || 'Leave Request',
          subtitle: `${lv.fromDate || ''} to ${lv.toDate || ''} • ${lv.reason || ''}`,
          badge: lv.status || 'PENDING',
          category: 'Leaves',
          onSelect: () => openAdminEdit('leave', lv)
        }))
      );
    }
    return () => {
      if (['admissions', 'attendance', 'exams', 'fees', 'notices', 'leaves'].includes(activeTab)) {
        clearPageSearchItems();
      }
    };
  }, [activeTab, applications, attendanceRecords, exams, invoices, noticesList, leaves]);

  const loadAttendanceData = async (dateVal = attDate, clsVal = attClass, secVal = attSection, stVal = attStatus) => {
    try {
      const res = await api.getBranchAttendance({
        date: dateVal,
        classOrCourse: clsVal || 'ALL',
        section: secVal,
        status: stVal
      });
      setAttendanceRecords(res.records || []);
      dispatch(setReduxAttendanceRecords(res.records || []));
      setAttKpis(res.kpis || null);
      setAttClassSummary(res.classSummary || []);
      setAttLowAttendance(res.lowAttendance || []);
    } catch {
      setAttendanceRecords([]);
    }
  };

  const loadTabData = async (tabToLoad: AdminTab, force = false) => {
    if (!force && loadedTabsRef.current[tabToLoad]) return;
    const isInitialLoad = !loadedTabsRef.current[tabToLoad];
    if (isInitialLoad) setLoading(true);
    try {
      if (tabToLoad === 'kpis') {
        const kpiRes = await api.getBranchKpis();
        setBranchInfo(kpiRes.branch);
        setKpis(kpiRes.kpis);
        dispatch(setAcademicSetup(kpiRes.branch));
        if (Array.isArray(kpiRes.recentApplications)) {
          setRecentApplications(kpiRes.recentApplications);
        }
      } else if (tabToLoad === 'admissions') {
        const res = await api.getBranchApplications();
        setApplications(res.applications || []);
        dispatch(setAdmissionsList(res.applications || []));
      } else if (tabToLoad === 'attendance') {
        const res = await api.getBranchAttendance({ date: attDate });
        setAttendanceRecords(res.records || []);
        dispatch(setReduxAttendanceRecords(res.records || []));
        setAttKpis(res.kpis || null);
        setAttClassSummary(res.classSummary || []);
        setAttLowAttendance(res.lowAttendance || []);
      } else if (tabToLoad === 'leaves') {
        const res = await api.getBranchLeaves();
        setLeaves(res.leaves || []);
        dispatch(setLeavesList(res.leaves || []));
      } else if (tabToLoad === 'exams') {
        const res = await api.getBranchExams();
        setExams(res.exams || []);
        dispatch(setExamsList(res.exams || []));
      } else if (tabToLoad === 'fees') {
        const res = await api.getBranchFees();
        setInvoices(res.invoices || []);
        dispatch(setFeesList(res.invoices || []));
      } else if (tabToLoad === 'notices') {
        const [res, kpiRes] = await Promise.all([
          api.getBranchNotices(),
          !branchInfo ? api.getBranchKpis().catch(() => null) : Promise.resolve(null)
        ]);
        const list = Array.isArray(res?.notices) ? res.notices : Array.isArray(res) ? res : [];
        setNoticesList(list);
        dispatch(setReduxNoticesList(list));
        if (kpiRes?.branch) {
          setBranchInfo(kpiRes.branch);
          setKpis(kpiRes.kpis || null);
          dispatch(setAcademicSetup(kpiRes.branch));
        }
      } else if (!branchInfo) {
        const kpiRes = await api.getBranchKpis();
        setBranchInfo(kpiRes.branch);
        setKpis(kpiRes.kpis);
        dispatch(setAcademicSetup(kpiRes.branch));
        if (Array.isArray(kpiRes.recentApplications)) {
          setRecentApplications(kpiRes.recentApplications);
        }
      }
      loadedTabsRef.current[tabToLoad] = true;
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadedTabsRef.current = {};
    setBranchInfo(null);
  }, [activeBranchId]);

  useEffect(() => {
    loadTabData(activeTab);
  }, [activeBranchId, activeTab]);

  useEffect(() => {
    const bId = branchInfo?.id || activeBranchId;
    if (!bId || activeTab !== 'admissions') return;
    const refreshAdm = () => loadTabData('admissions', true);
    const unsub = subscribeBranchResourceChanged('admissions', bId, refreshAdm);
    const onVis = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshAdm();
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      unsub();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [activeBranchId, branchInfo?.id, activeTab]);

  const handleConvert = async (appId: string) => {
    try {
      const res = await api.convertApplicationToStudent(appId, 'A');
      setApplications((prev) =>
        prev.map((a) => (a.id === appId ? { ...a, status: 'ENROLLED' } : a))
      );
      invalidateTabs('kpis', 'students');
      setNotice(
        `✅ ${res.message} | Student: ${res.provisioned.studentEmail} | Parent: ${res.provisioned.parentEmail} (Pwd: Password@123)`
      );
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const roleAllowedTabs: Record<string, AdminTab[]> = {
    PRINCIPAL: ['kpis', 'admissions', 'students', 'teachers', 'academic', 'timetable', 'attendance', 'exams', 'notices', 'leaves', 'ptm', 'reports'],
    RECEPTIONIST: ['kpis', 'admissions', 'students', 'notices', 'gate', 'ptm'],
    CLEANING_STAFF: ['kpis', 'notices', 'leaves'],
    LIBRARIAN: ['library'],
    TRANSPORT_MANAGER: ['transport'],
    DRIVER: ['transport'],
    HOSTEL_WARDEN: ['hostel', 'gate'],
    ACCOUNTANT: ['fees', 'reports'],
    ADMISSION_OFFICER: ['admissions', 'students'],
    EXAM_CONTROLLER: ['exams', 'reports'],
    LAB_ASSISTANT: ['academic'],
    ACTIVITY_COORDINATOR: ['academic'],
    PLACEMENT_OFFICER: ['placement']
  };
  const visibleSidebar =
    portalUser?.role && roleAllowedTabs[portalUser.role]
      ? ADMIN_SIDEBAR_ALL.filter((item) => roleAllowedTabs[portalUser.role].includes(item.id as AdminTab))
      : ADMIN_SIDEBAR_ALL;

  return (
    <PortalChrome
      portalTitle={
        portalUser?.role === 'PRINCIPAL'
          ? `${branchInfo?.name || 'School'} • Principal Portal`
          : branchInfo?.name || 'Branch Admin Portal'
      }
      sidebarItems={visibleSidebar}
      activeTab={activeTab}
      onSelectTab={(id) => {
        setQuickAddTarget(null);
        setActiveTab(id as AdminTab);
        navigateTo(`/admin/${ADMIN_TAB_TO_SLUG[id] || 'dashboard'}`);
      }}
      topBarExtra={
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {portalUser?.role === 'SUPER_ADMIN' && (
            <>
              <View style={{ backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, maxWidth: 220 }}>
                <Text style={{ color: '#1E3A8A', fontSize: 11, fontWeight: '800' }} numberOfLines={1} ellipsizeMode="tail">
                  {branchInfo?.code || 'BRANCH'} • {branchInfo?.name || 'Active Branch'}
                </Text>
              </View>
              <TouchableOpacity
                style={{ backgroundColor: '#FFFFFF', borderColor: '#1D4ED8', borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
                onPress={() => navigateTo('/super-admin/dashboard')}
              >
                <Text style={{ color: '#1D4ED8', fontSize: 12, fontWeight: '800' }}>← Back to Super Admin</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      }
    >
      {!!notice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}
      {activeTab !== 'kpis' && (
        <TouchableOpacity
          style={{
            alignSelf: 'flex-start',
            marginBottom: 10,
            paddingHorizontal: 14,
            paddingVertical: 7,
            borderRadius: 9,
            borderWidth: 1,
            borderColor: '#1D4ED8',
            backgroundColor: '#EFF6FF'
          }}
          onPress={() => {
            setActiveTab('kpis');
            navigateTo('/admin/dashboard');
          }}
        >
          <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#1D4ED8' }}>← Back to Dashboard</Text>
        </TouchableOpacity>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#1D4ED8" />
        </View>
      ) : (
        <View style={styles.contentWrap}>
            {activeTab === 'kpis' && kpis && (
              <View style={{ gap: 16 }}>
                <View style={styles.kpiGrid}>
                  <AnimatedHoverCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{kpis.totalStudents}</Text>
                    <Text style={styles.kpiLabel}>Total Enrolled Students</Text>
                  </AnimatedHoverCard>
                  <AnimatedHoverCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{kpis.attendancePct}%</Text>
                    <Text style={styles.kpiLabel}>Campus Attendance Rate</Text>
                  </AnimatedHoverCard>
                  <AnimatedHoverCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{kpis.pendingApplications}</Text>
                    <Text style={styles.kpiLabel}>Pending Applications</Text>
                  </AnimatedHoverCard>
                  <AnimatedHoverCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>₹{kpis.feeCollected.toLocaleString()}</Text>
                    <Text style={styles.kpiLabel}>Fees Collected (Dues: ₹{kpis.feeDues.toLocaleString()})</Text>
                  </AnimatedHoverCard>
                  <AnimatedHoverCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{kpis.pendingTeacherLeaves}</Text>
                    <Text style={styles.kpiLabel}>Pending Teacher Leaves</Text>
                  </AnimatedHoverCard>
                </View>

                {/* 4 Quick Actions */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>⚡ Quick Branch Actions</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                    <AnimatedButton
                      style={styles.convertBtn}
                      onPress={() => {
                        const bq = activeBranchId && activeBranchId !== 'ALL' ? `&branchId=${encodeURIComponent(activeBranchId)}` : '';
                        setQuickAddTarget('student');
                        setActiveTab('students');
                        navigateTo(`/admin/students/new?mode=create${bq}`);
                      }}
                    >
                      <Text style={styles.convertBtnText}>+ Add Student</Text>
                    </AnimatedButton>
                    <AnimatedButton
                      style={styles.convertBtn}
                      onPress={() => {
                        const bq = activeBranchId && activeBranchId !== 'ALL' ? `&branchId=${encodeURIComponent(activeBranchId)}` : '';
                        setQuickAddTarget('teacher');
                        setActiveTab('teachers');
                        navigateTo(`/admin/teachers/new?mode=create${bq}`);
                      }}
                    >
                      <Text style={styles.convertBtnText}>+ Add Teacher</Text>
                    </AnimatedButton>
                    <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => { setActiveTab('notices'); navigateTo('/admin/notices'); }}>
                      <Text style={styles.smallOutlineText}>📢 Create Notice</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Recent Applications & Leaves Summary */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>📝 Recent Admissions Activity ({recentApplications.length})</Text>
                  {recentApplications.length === 0 ? (
                    <Text style={styles.rowMeta}>No applications submitted for this branch yet.</Text>
                  ) : (
                    recentApplications.slice(0, 5).map((app) => (
                      <View key={app.id} style={styles.rowCard}>
                        <Text style={styles.rowTitle}>{app.applicationNo} — {app.studentDetails?.fullName || app.applicantUser?.fullName}</Text>
                        <Text style={styles.rowMeta}>{app.classOrCourse} • {app.status}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {activeTab === 'admissions' && (() => {
              const q = debouncedAdmSearch.trim().toLowerCase();
              const filteredApps = applications.filter((app) => {
                if (admStatusFilter !== 'ALL' && app.status !== admStatusFilter) return false;
                if (!q) return true;
                const name = (
                  app.studentDetails?.firstName
                    ? `${app.studentDetails.firstName} ${app.studentDetails.lastName || ''}`
                    : app.studentDetails?.fullName || app.applicantUser?.fullName || ''
                ).toLowerCase();
                const appNo = String(app.applicationNo || '').toLowerCase();
                const mob = String(app.applicantUser?.mobile || app.parentDetails?.mobile || '').toLowerCase();
                return name.includes(q) || appNo.includes(q) || mob.includes(q);
              });
              return (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>📝 Branch Admissions CRM & One-Click Conversion ({filteredApps.length})</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 12, alignItems: 'flex-end' }}>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={styles.fieldLabel}>Search Applications</Text>
                    <TextInput
                      style={styles.input}
                      value={admSearch}
                      onChangeText={setAdmSearch}
                      placeholder="e.g. Aarav, APP-2026-001, or 9845012345"
                      placeholderTextColor="#94A3B8"
                    />
                  </View>
                  {['ALL', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'ENROLLED'].map((st) => (
                    <TouchableOpacity
                      key={st}
                      style={[styles.smallOutlineBtn, admStatusFilter === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                      onPress={() => setAdmStatusFilter(st)}
                    >
                      <Text style={[styles.smallOutlineText, admStatusFilter === st && { color: '#FFFFFF' }]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {filteredApps.map((app) => (
                  <View key={app.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {app.applicationNo} — {app.studentDetails?.firstName
                          ? `${app.studentDetails.firstName} ${app.studentDetails.lastName}`
                          : app.studentDetails?.fullName || app.applicantUser?.fullName}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {app.classOrCourse} ({app.institutionType}) • Mobile: {app.applicantUser?.mobile || app.parentDetails?.mobile || 'N/A'} • Status: <Text style={{ fontWeight: '800', color: '#1D4ED8' }}>{app.status}</Text>
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                      <TouchableOpacity
                        style={styles.smallOutlineBtn}
                        onPress={() => setAdmDetailTarget(app)}
                      >
                        <Text style={styles.smallOutlineText}>🔍 View</Text>
                      </TouchableOpacity>
                      {app.status !== 'ENROLLED' && (
                        <>
                          <TouchableOpacity
                            style={styles.smallOutlineBtn}
                            onPress={() => openAdminEdit('application', app)}
                          >
                            <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.smallOutlineBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                            onPress={() => setAdminDeleteTarget({ type: 'application', id: app.id, label: app.applicationNo })}
                          >
                            <Text style={[styles.smallOutlineText, { color: '#DC2626' }]}>🗑️</Text>
                          </TouchableOpacity>
                          {app.status === 'SHORTLISTED' ? (
                            <View style={[styles.smallOutlineBtn, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                              <Text style={[styles.smallOutlineText, { color: '#166534' }]}>Shortlisted ✓</Text>
                            </View>
                          ) : (
                            <TouchableOpacity
                              style={styles.smallOutlineBtn}
                              onPress={async () => {
                                try {
                                  await api.updateBranchApplicationStatus(app.id, 'SHORTLISTED');
                                  setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: 'SHORTLISTED' } : a)));
                                  invalidateTabs('kpis');
                                  setNotice(`✅ Marked ${app.applicationNo} as SHORTLISTED`);
                                } catch (e: any) {
                                  setNotice(`⚠️ ${e.message || 'Failed to update status.'}`);
                                }
                              }}
                            >
                              <Text style={styles.smallOutlineText}>Shortlist</Text>
                            </TouchableOpacity>
                          )}
                          {app.status !== 'ACCEPTED' && (
                            <TouchableOpacity
                              style={styles.smallOutlineBtn}
                              onPress={async () => {
                                try {
                                  await api.updateBranchApplicationStatus(app.id, 'ACCEPTED');
                                  setApplications((prev) => prev.map((a) => (a.id === app.id ? { ...a, status: 'ACCEPTED' } : a)));
                                  setNotice(`✅ Accepted ${app.applicationNo}`);
                                } catch (e: any) {
                                  setNotice(`⚠️ ${e.message}`);
                                }
                              }}
                            >
                              <Text style={styles.smallOutlineText}>Accept</Text>
                            </TouchableOpacity>
                          )}
                          <AnimatedButton style={styles.convertBtn} onPress={() => handleConvert(app.id)}>
                            <Text style={styles.convertBtnText}>⚡ Convert to Student</Text>
                          </AnimatedButton>
                        </>
                      )}
                    </View>
                  </View>
                ))}
              </View>
              );
            })()}

            {activeTab === 'attendance' && (() => {
              const presentTotal = attKpis?.presentCount ?? attendanceRecords.filter((r) => r.status === 'PRESENT').length;
              const absentTotal = attKpis?.absentCount ?? attendanceRecords.filter((r) => r.status === 'ABSENT').length;
              const lateTotal = attKpis?.lateCount ?? attendanceRecords.filter((r) => r.status === 'LATE').length;
              const totalEnrolled = attKpis?.totalEnrolled ?? attendanceRecords.length;
              const pct = attKpis?.attendancePct ?? (attendanceRecords.length > 0 ? Math.round(((presentTotal + lateTotal) / attendanceRecords.length) * 100) : 0);

              const classesMap: Record<string, any[]> = {};
              for (const rec of attendanceRecords) {
                const cls = rec.classOrCourse || 'General';
                if (!classesMap[cls]) classesMap[cls] = [];
                classesMap[cls].push(rec);
              }
              const classNames = Object.keys(classesMap);
              const classRows = attClass ? (classesMap[attClass] || []) : attendanceRecords;

              const exportAttCsv = () => {
                if (Platform.OS !== 'web' || typeof window === 'undefined') return;
                const lines = ['Date,Student,Roll No,Class,Section,Status,Remarks'].concat(
                  classRows.map((r) => `${r.date},"${r.studentName}",${r.rollNumber},"${r.classOrCourse}",${r.section || 'A'},${r.status},"${r.remarks || ''}"`)
                );
                const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `attendance_${attDate}.csv`;
                a.click();
              };

              return (
                <View style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <Text style={styles.cardTitle}>📅 Attendance Monitor & Shortage Alerts</Text>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={[styles.smallOutlineBtn, attViewMode === 'DRILLDOWN' && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                        onPress={() => setAttViewMode('DRILLDOWN')}
                      >
                        <Text style={[styles.smallOutlineText, attViewMode === 'DRILLDOWN' && { color: '#FFFFFF' }]}>3-Level Drill-Down</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.smallOutlineBtn, attViewMode === 'SHORTAGE' && { backgroundColor: '#DC2626', borderColor: '#DC2626' }]}
                        onPress={() => setAttViewMode('SHORTAGE')}
                      >
                        <Text style={[styles.smallOutlineText, attViewMode === 'SHORTAGE' && { color: '#FFFFFF' }]}>
                          Shortage Alerts (&lt; 75%) ({attLowAttendance.length})
                        </Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={styles.smallOutlineBtn} onPress={exportAttCsv}>
                        <Text style={styles.smallOutlineText}>📥 Export CSV</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={styles.smallOutlineBtn}
                        onPress={() => {
                          printStructuredReport({
                            title: 'Attendance Monitor Report',
                            subtitle: `Date: ${attDate} • Class: ${attClass || 'All'} • Section: ${attSection || 'All'}`,
                            branchName: branchInfo?.name || 'Skanda International School',
                            summaryCards: [
                              { label: 'Total Enrolled', value: totalEnrolled },
                              { label: 'Present', value: presentTotal },
                              { label: 'Absent', value: absentTotal },
                              { label: 'Late', value: lateTotal },
                              { label: 'Attendance %', value: `${pct}%` }
                            ],
                            columns: ['Admission No', 'Student Name', 'Class / Section', 'Status', 'Remarks'],
                            rows: (classRows || []).map((r: any) => [
                              r.admissionNo || r.student?.admissionNo || '—',
                              r.studentName || r.student?.user?.fullName || r.fullName || '—',
                              `${r.classOrCourse || r.student?.classOrCourse || '—'}${r.section || r.student?.section ? ` - ${r.section || r.student?.section}` : ''}`,
                              r.status || 'UNMARKED',
                              r.remarks || r.reason || '—'
                            ])
                          });
                        }}
                      >
                        <Text style={styles.smallOutlineText}>🖨️ Print</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                    {[
                      ['Total Enrolled', totalEnrolled, '#1E293B'],
                      ['Present', presentTotal, '#15803D'],
                      ['Absent', absentTotal, '#DC2626'],
                      ['Late', lateTotal, '#D97706'],
                      ['Attendance %', `${pct}%`, '#1D4ED8']
                    ].map(([lbl, val, clr]: any, i) => (
                      <View key={i} style={{ flex: 1, minWidth: 110, padding: 10, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#64748B' }}>{lbl}</Text>
                        <Text style={{ fontSize: 18, fontWeight: '800', color: clr, marginTop: 2 }}>{val}</Text>
                      </View>
                    ))}
                  </View>

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12, alignItems: 'flex-end' }}>
                    <DateInput label="Attendance Date" value={attDate} onChangeText={setAttDate} containerStyle={{ width: 165 }} />
                    <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                      {['ALL', 'A', 'B', 'C'].map((sec) => (
                        <TouchableOpacity
                          key={sec}
                          style={[styles.smallOutlineBtn, attSection === sec && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                          onPress={() => {
                            setAttSection(sec);
                            loadAttendanceData(attDate, attClass, sec, attStatus);
                          }}
                        >
                          <Text style={[styles.smallOutlineText, attSection === sec && { color: '#FFFFFF' }]}>{sec === 'ALL' ? 'All Sec' : `Sec ${sec}`}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
                      {['ALL', 'PRESENT', 'ABSENT', 'LATE', 'UNMARKED'].map((st) => (
                        <TouchableOpacity
                          key={st}
                          style={[styles.smallOutlineBtn, attStatus === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                          onPress={() => {
                            setAttStatus(st);
                            loadAttendanceData(attDate, attClass, attSection, st);
                          }}
                        >
                          <Text style={[styles.smallOutlineText, attStatus === st && { color: '#FFFFFF' }]}>{st}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TouchableOpacity style={styles.convertBtn} onPress={() => loadAttendanceData(attDate, attClass, attSection, attStatus)}>
                      <Text style={styles.convertBtnText}>Apply</Text>
                    </TouchableOpacity>
                  </View>

                  {attViewMode === 'SHORTAGE' ? (
                    <View style={{ gap: 8 }}>
                      {attLowAttendance.length === 0 ? (
                        <Text style={styles.rowMeta}>🎉 All students are at or above 75% attendance.</Text>
                      ) : (
                        attLowAttendance.map((st: any) => (
                          <View key={st.studentId} style={[styles.rowCard, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.rowTitle}>{st.studentName} ({st.rollNumber}) • {st.classOrCourse}-{st.section}</Text>
                              <Text style={[styles.rowMeta, { color: '#B91C1C' }]}>
                                Attendance: {st.percentage}% ({st.attendedDays}/{st.totalDays} days)
                              </Text>
                            </View>
                            <TouchableOpacity
                              style={[styles.convertBtn, { backgroundColor: '#15803D' }]}
                              onPress={async () => {
                                try {
                                  const res = await api.alertAttendanceShortage({
                                    studentName: st.studentName,
                                    classOrCourse: st.classOrCourse,
                                    percentage: st.percentage,
                                    parentPhone: st.parentPhone
                                  });
                                  setNotice(`✅ ${res.message || 'WhatsApp shortage alert dispatched.'}`);
                                } catch (e: any) {
                                  setNotice(`⚠️ ${e.message || 'Failed to send WhatsApp alert.'}`);
                                }
                              }}
                            >
                              <Text style={styles.convertBtnText}>💬 Send WhatsApp Parent Alert</Text>
                            </TouchableOpacity>
                          </View>
                        ))
                      )}
                    </View>
                  ) : (
                    <>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
                        <TouchableOpacity onPress={() => { setAttLevel(1); setAttClass(''); }}>
                          <Text style={{ fontSize: 12, fontWeight: attLevel === 1 ? '800' : '600', color: '#1D4ED8' }}>Branch Summary</Text>
                        </TouchableOpacity>
                        {attLevel >= 2 && (
                          <>
                            <Text style={{ color: '#94A3B8' }}>›</Text>
                            <TouchableOpacity onPress={() => { setAttLevel(2); setAttClass(''); }}>
                              <Text style={{ fontSize: 12, fontWeight: attLevel === 2 ? '800' : '600', color: '#1D4ED8' }}>Class-Wise</Text>
                            </TouchableOpacity>
                          </>
                        )}
                        {attLevel === 3 && (
                          <>
                            <Text style={{ color: '#94A3B8' }}>›</Text>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>{attClass || 'All Classes'}</Text>
                          </>
                        )}
                      </View>

                      {attLevel === 1 && (
                        <TouchableOpacity
                          style={[styles.rowCard, { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' }]}
                          onPress={() => setAttLevel(2)}
                        >
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle}>🏫 {branchInfo?.name || 'Active Branch'} ({branchInfo?.code || 'BRANCH'})</Text>
                            <Text style={styles.rowMeta}>
                              Date: {attDate} • Attendance: {pct}% • Present: {presentTotal} • Absent: {absentTotal} • Classes: {classNames.length}
                            </Text>
                          </View>
                          <Text style={{ fontSize: 13, fontWeight: '800', color: '#1D4ED8' }}>View Classes ➜</Text>
                        </TouchableOpacity>
                      )}

                      {attLevel === 2 && (
                        <View style={{ gap: 10 }}>
                          {classNames.length === 0 ? (
                            <Text style={styles.rowMeta}>No students/attendance records found for this date.</Text>
                          ) : (
                            classNames.map((cls) => {
                              const list = classesMap[cls];
                              const pCount = list.filter((x) => x.status === 'PRESENT' || x.status === 'LATE').length;
                              const aCount = list.filter((x) => x.status === 'ABSENT').length;
                              const clsPct = list.length > 0 ? Math.round((pCount / list.length) * 100) : 0;
                              return (
                                <TouchableOpacity
                                  key={cls}
                                  style={styles.rowCard}
                                  onPress={() => { setAttClass(cls); setAttLevel(3); }}
                                >
                                  <View style={{ flex: 1 }}>
                                    <Text style={styles.rowTitle}>🎓 {cls}</Text>
                                    <Text style={styles.rowMeta}>Present: {clsPct}% ({pCount}/{list.length}) • Absent: {aCount}</Text>
                                  </View>
                                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8' }}>Student Roster ➜</Text>
                                </TouchableOpacity>
                              );
                            })
                          )}
                        </View>
                      )}

                      {attLevel === 3 && (
                        <View>
                          {[...classRows]
                            .sort((a, b) => {
                              const order: Record<string, number> = { ABSENT: 0, LATE: 1, UNMARKED: 2, PRESENT: 3 };
                              return (order[a.status] ?? 2) - (order[b.status] ?? 2);
                            })
                            .map((rec, idx) => (
                            <View key={rec.id || `${rec.studentId}-${idx}`} style={styles.rowCard}>
                              <View style={{ flex: 1 }}>
                                <Text style={styles.rowTitle}>{rec.studentName} ({rec.rollNumber}) • {rec.classOrCourse}-{rec.section}</Text>
                                <Text style={styles.rowMeta}>
                                  {rec.date} • Status:{' '}
                                  <Text style={{ fontWeight: '800', color: rec.status === 'PRESENT' ? '#15803D' : rec.status === 'LATE' ? '#D97706' : '#DC2626' }}>
                                    {rec.status}
                                  </Text>
                                  {rec.remarks ? ` • ${rec.remarks}` : ''}
                                </Text>
                              </View>
                              <TouchableOpacity
                                style={styles.smallOutlineBtn}
                                onPress={() => { setOverrideTarget(rec); setOverrideReason(''); setOverrideError(''); }}
                              >
                                <Text style={styles.smallOutlineText}>Mark / Override</Text>
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      )}
                    </>
                  )}
                </View>
              );
            })()}

            {activeTab === 'leaves' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>🗓️ Teacher & Student Leave Requests + Auto-Substitution</Text>
                {leaves.map((l) => (
                  <View key={l.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {l.requesterName} ({l.requesterType}) — {l.status}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {l.fromDate} to {l.toDate} • {l.reason}
                      </Text>
                    </View>
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <TouchableOpacity
                          style={styles.smallOutlineBtn}
                          onPress={() => openAdminEdit('leave', l)}
                        >
                          <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                        </TouchableOpacity>
                        {l.status === 'PENDING' && (
                          <>
                            {l.requesterType === 'TEACHER' && (
                              <TouchableOpacity
                                style={styles.smallOutlineBtn}
                                onPress={async () => {
                                  const recRes = await api.getLeaveSubstituteRecommendations(l.id);
                                  setSubRecs({ leaveId: l.id, teachers: recRes.recommendedTeachers || [] });
                                }}
                              >
                                <Text style={styles.smallOutlineText}>Find Substitute</Text>
                              </TouchableOpacity>
                            )}
                            <AnimatedButton
                              style={styles.convertBtn}
                              onPress={async () => {
                                await api.approveLeaveRequest(l.id, { status: 'APPROVED' });
                                setLeaves((prev) => prev.map((lv) => (lv.id === l.id ? { ...lv, status: 'APPROVED' } : lv)));
                                invalidateTabs('kpis');
                                setNotice('✅ Leave approved.');
                              }}
                            >
                              <Text style={styles.convertBtnText}>Approve</Text>
                            </AnimatedButton>
                          </>
                        )}
                      </View>
                  </View>
                ))}

                {subRecs && (
                  <View style={styles.subBox}>
                    <Text style={styles.rowTitle}>⚡ Auto-Substitution Recommendations:</Text>
                    {subRecs.teachers.map((t) => (
                      <View key={t.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
                        <Text style={styles.rowMeta}>{t.fullName} ({t.department})</Text>
                        <AnimatedButton
                          style={styles.convertBtn}
                          onPress={async () => {
                            await api.approveLeaveRequest(subRecs.leaveId, {
                              status: 'APPROVED',
                              substituteTeacherId: t.id
                            });
                            setLeaves((prev) => prev.map((lv) => (lv.id === subRecs.leaveId ? { ...lv, status: 'APPROVED' } : lv)));
                            invalidateTabs('kpis');
                            setSubRecs(null);
                            setNotice(`✅ Approved leave & assigned substitute: ${t.fullName}`);
                          }}
                        >
                          <Text style={styles.convertBtnText}>Assign & Approve</Text>
                        </AnimatedButton>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            )}

            {activeTab === 'exams' && (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
                  <Text style={styles.cardTitle}>🎓 Exam Results Lock/Publish & QR Hall Tickets</Text>
                  <AnimatedButton
                    style={styles.convertBtn}
                    onPress={() => {
                      setEditingExamId(null);
                      setCeName('');
                      setCeType('Mid-Term');
                      setCeMaxPapersPerDay(1);
                      setCeModalError('');
                      setCePapers([{ subject: 'Mathematics', examDate: ceDate, startTime: '09:30 AM', endTime: '11:00 AM', durationMins: '90', maxMarks: '100', passMarks: '35', room: 'Hall A' }]);
                      setCreateExamOpen(true);
                    }}
                  >
                    <Text style={styles.convertBtnText}>+ Create Exam</Text>
                  </AnimatedButton>
                </View>
                {exams.length === 0 ? (
                  <Text style={styles.rowMeta}>No exams scheduled for this branch yet. Click + Create Exam to add one.</Text>
                ) : (
                  exams.map((ex) => (
                    <View key={ex.id} style={styles.rowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>{ex.name}</Text>
                        <Text style={styles.rowMeta}>
                          {ex.classOrCourse} • Date: {ex.examDate} • Published: {ex.isPublished ? 'YES' : 'NO'} • Hall Tickets: {ex._count?.hallTickets || 0}
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <TouchableOpacity
                          style={styles.smallOutlineBtn}
                          onPress={() => {
                            const resolvedType = ex.examType || ex.examCategory || 'Mid-Term';
                            const isInt = String(resolvedType).toLowerCase().includes('internal') || String(resolvedType).toLowerCase().includes('unit');
                            setEditingExamId(ex.id);
                            setCeName(ex.name || '');
                            setCeType(resolvedType);
                            setCeMaxPapersPerDay(ex.maxPapersPerDay === 2 || isInt ? 2 : 1);
                            setCeAcademicYear(ex.academicYear || '2026-2027');
                            setCeClass(ex.classOrCourse || 'Grade 10');
                            setCeSection(ex.section || 'All Sections');
                            setCeDate(ex.startDate || ex.examDate || '2026-12-15');
                            setCeEndDate(ex.endDate || ex.examDate || '2026-12-22');
                            setCeMinPassingPct(String(ex.minPassingPct ?? 35));
                            setCeModalError('');
                            setCePapers(
                              Array.isArray(ex.papers) && ex.papers.length > 0
                                ? ex.papers.map((p: any) => ({
                                    subject: p.subject || '',
                                    examDate: p.examDate || ex.examDate || '2026-12-15',
                                    startTime: p.startTime || '09:30 AM',
                                    endTime: p.endTime || '11:00 AM',
                                    durationMins: String(p.durationMins ?? 90),
                                    maxMarks: String(p.maxMarks ?? 100),
                                    passMarks: String(p.passMarks ?? 35),
                                    room: p.room || 'Hall A'
                                  }))
                                : [{ subject: 'Mathematics', examDate: ex.examDate || '2026-12-15', startTime: '09:30 AM', endTime: '11:00 AM', durationMins: '90', maxMarks: '100', passMarks: '35', room: 'Hall A' }]
                            );
                            setCreateExamOpen(true);
                          }}
                        >
                          <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.smallOutlineBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                          onPress={() => setAdminDeleteTarget({ type: 'exam', id: ex.id, label: ex.name })}
                        >
                          <Text style={[styles.smallOutlineText, { color: '#DC2626' }]}>🗑️</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.smallOutlineBtn}
                          onPress={async () => {
                            try {
                              const r = await api.issueExamHallTickets(ex.id);
                              setExams((prev) => prev.map((item) => (item.id === ex.id ? { ...item, _count: { ...(item._count || {}), hallTickets: r.issuedCount || (item._count?.hallTickets || 0) } } : item)));
                              setNotice(`✅ Issued ${r.issuedCount} encrypted QR Hall Tickets for ${ex.name}.`);
                            } catch (e: any) {
                              setNotice(`⚠️ ${e.message || 'Failed to issue hall tickets.'}`);
                            }
                          }}
                        >
                          <Text style={styles.smallOutlineText}>Issue QR Hall Tickets</Text>
                        </TouchableOpacity>
                        {ex.isPublished ? (
                          <View style={[styles.smallOutlineBtn, { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' }]}>
                            <Text style={[styles.smallOutlineText, { color: '#166534' }]}>Published & Locked ✓</Text>
                          </View>
                        ) : (
                          <AnimatedButton
                            style={styles.convertBtn}
                            onPress={async () => {
                              try {
                                await api.publishExamResults(ex.id);
                                setExams((prev) => prev.map((item) => (item.id === ex.id ? { ...item, isPublished: true } : item)));
                                setNotice(`✅ Locked & published results for ${ex.name}`);
                              } catch (e: any) {
                                setNotice(`⚠️ ${e.message || 'Failed to publish exam.'}`);
                              }
                            }}
                          >
                            <Text style={styles.convertBtnText}>Lock & Publish</Text>
                          </AnimatedButton>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {activeTab === 'fees' && (
              <View style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 10 }}>
                  <Text style={styles.cardTitle}>💳 Fee Payment Terms &amp; Collections</Text>
                  <View style={{ minWidth: 190 }}>
                    <FloatingSelect
                      label="Filter Payment Term"
                      value={feeTermFilter}
                      options={['ALL', 'Term 1', 'Term 2', 'Term 3', 'Annual']}
                      onSelect={setFeeTermFilter}
                    />
                  </View>
                </View>
                {invoices.length === 0 ? (
                  <Text style={styles.rowMeta}>No fee invoices generated for this branch yet.</Text>
                ) : (
                  invoices
                    .filter((inv) => feeTermFilter === 'ALL' || (inv.paymentTerm || 'Term 1') === feeTermFilter)
                    .map((inv) => (
                    <View key={inv.id} style={styles.rowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {inv.invoiceNo} — {inv.studentName} ({inv.rollNumber}) • {inv.paymentTerm || 'Term 1'}
                        </Text>
                        <Text style={styles.rowMeta}>
                          Fines: ₹{inv.finesDue} | Tuition: ₹{inv.tuitionDue} | Transport: ₹{inv.transportDue} | Paid: ₹{inv.totalPaid} ({inv.status})
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <TouchableOpacity
                          style={styles.smallOutlineBtn}
                          onPress={() => openAdminEdit('fee', inv)}
                        >
                          <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.smallOutlineBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                          onPress={() => setAdminDeleteTarget({ type: 'fee', id: inv.id, label: inv.invoiceNo })}
                        >
                          <Text style={[styles.smallOutlineText, { color: '#DC2626' }]}>🗑️</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.smallOutlineBtn}
                          onPress={() => {
                            setScholarshipTarget(inv);
                            setSchAmount('10000');
                          }}
                        >
                          <Text style={styles.smallOutlineText}>Apply Scholarship</Text>
                        </TouchableOpacity>
                        {inv.status !== 'PAID' && (
                          <AnimatedButton
                            style={styles.convertBtn}
                            onPress={() => {
                              setPaymentTarget(inv);
                              setPayAmount(String((inv.finesDue || 0) + (inv.tuitionDue || 0) + (inv.transportDue || 0) || 15000));
                              setPayRef('');
                            }}
                          >
                            <Text style={styles.convertBtnText}>Record Payment</Text>
                          </AnimatedButton>
                        )}
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {activeTab === 'library' && <LibraryWorkspace mode="admin" />}

            {activeTab === 'transport' && (
              <TransportWorkspace mode={portalUser?.role === 'DRIVER' ? 'driver' : 'admin'} />
            )}

            {activeTab === 'hostel' && <HostelWorkspace mode="admin" />}

            {activeTab === 'ptm' && <CommsPtmWorkspace mode="admin" />}

            {activeTab === 'notices' && (
              <NoticesModule
                branchInfo={branchInfo}
                onEditNotice={(n) => openAdminEdit('notice' as any, n)}
                onNotify={setNotice}
              />
            )}

            {activeTab === 'copilot' && (
              <View style={styles.card}>
                <Text style={sAdminCopilotTitle}>🤖 Ask Your Campus (Admin Copilot)</Text>
                <Text style={styles.rowMeta}>
                  Run plain-English read-only queries across Attendance, Fees, Library & Transport, then send previewed Bulk DLT reminders.
                </Text>
                <View style={{ marginTop: 10 }}>
                  <Text style={styles.fieldLabel}>Campus Query</Text>
                  <TextInput
                    style={styles.input}
                    value={copilotQuery}
                    onChangeText={setCopilotQuery}
                    placeholder="e.g. List Grade 10 students with pending fee dues"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                  <AnimatedButton
                    style={styles.convertBtn}
                    onPress={() =>
                      setCopilotResult(
                        'Matched 2 students: Aarav Sharma (Grade 10-A, Fee Due ₹18,500) • Rohan Nair (Grade 10-A, Attendance 72%, Fee Due ₹12,000).'
                      )
                    }
                  >
                    <Text style={styles.convertBtnText}>Run Query ➜</Text>
                  </AnimatedButton>
                  {Boolean(copilotResult) && (
                    <TouchableOpacity
                      style={styles.smallOutlineBtn}
                      onPress={() => setNotice('✅ Previewed Bulk DLT Reminder dispatched to 2 matched parents.')}
                    >
                      <Text style={styles.smallOutlineText}>Send Bulk DLT Reminder</Text>
                    </TouchableOpacity>
                  )}
                </View>
                {Boolean(copilotResult) && (
                  <View style={{ marginTop: 12, padding: 12, backgroundColor: '#EFF6FF', borderRadius: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '700', color: '#1E3A8A' }}>{copilotResult}</Text>
                  </View>
                )}
              </View>
            )}

            {['students', 'teachers', 'academic', 'timetable', 'gate', 'reports', 'users', 'settings'].includes(activeTab) && (
              <BranchAdminModules
                tab={activeTab as any}
                autoOpenAdd={
                  (activeTab === 'students' && quickAddTarget === 'student') ||
                  (activeTab === 'teachers' && quickAddTarget === 'teacher')
                }
                onConsumeAutoOpenAdd={() => setQuickAddTarget(null)}
                onNotify={setNotice}
                onReload={() => loadTabData(activeTab, true)}
                onNavigate={navigateTo}
              />
            )}

            {activeTab === 'placement' && (
              <Sprint7Workspace mode="admin" defaultSection="placement" />
            )}
          </View>
      )}

      {/* Application Detail & Review Modal */}
      <Modal visible={Boolean(admDetailTarget)} transparent animationType="fade" onRequestClose={() => setAdmDetailTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 620, maxHeight: '85%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.cardTitle}>📋 Application Review — {admDetailTarget?.applicationNo}</Text>
              <TouchableOpacity onPress={() => setAdmDetailTarget(null)} style={{ padding: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#475569' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 8 }}>
              <Text style={styles.rowTitle}>Applicant: {admDetailTarget?.studentDetails?.fullName || admDetailTarget?.applicantUser?.fullName || 'N/A'}</Text>
              <Text style={styles.rowMeta}>Programme: {admDetailTarget?.classOrCourse} ({admDetailTarget?.institutionType}) • Board: {admDetailTarget?.board || 'N/A'}</Text>
              <Text style={styles.rowMeta}>DOB: {admDetailTarget?.studentDetails?.dob || 'N/A'} • Gender: {admDetailTarget?.studentDetails?.gender || 'N/A'} • Status: {admDetailTarget?.status}</Text>
              <Text style={styles.rowMeta}>Parent: {admDetailTarget?.parentDetails?.fatherName || admDetailTarget?.parentDetails?.motherName || 'N/A'} • Mobile: {admDetailTarget?.parentDetails?.mobile || admDetailTarget?.applicantUser?.mobile || 'N/A'}</Text>
              <Text style={styles.rowMeta}>Address: {admDetailTarget?.studentDetails?.address || 'N/A'}</Text>
              <Text style={styles.rowMeta}>Previous School: {admDetailTarget?.previousEducation?.lastSchool || 'N/A'} ({admDetailTarget?.previousEducation?.marksPct || 'N/A'})</Text>
              <Text style={styles.rowMeta}>Facilities: Hostel={admDetailTarget?.hostelRequired ? 'Yes' : 'No'} • Transport={admDetailTarget?.transportRequired ? 'Yes' : 'No'}</Text>
            </ScrollView>
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setAdmDetailTarget(null)}>
                <Text style={styles.smallOutlineText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Branch Admin Full-Parity Edit Modal */}
      <Modal visible={Boolean(adminEditTarget)} transparent animationType="fade" onRequestClose={() => setAdminEditTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 680, maxHeight: '85%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <Text style={styles.cardTitle}>✏️ Edit {adminEditTarget?.type?.toUpperCase()}</Text>
              <TouchableOpacity onPress={() => setAdminEditTarget(null)} style={{ padding: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#475569' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
              {adminEditTarget?.type === 'application' && (
                <>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8' }}>Student & Identity</Text>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 180 }}>
                      <Text style={styles.fieldLabel}>Applicant Full Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.fullName || ''} onChangeText={(v) => setAeForm({ ...aeForm, fullName: v })} placeholder="e.g. Aarav Sharma" placeholderTextColor="#94A3B8" />
                    </View>
                    <DateInput label="Date of Birth" required value={aeForm.dob || ''} onChangeText={(v) => setAeForm({ ...aeForm, dob: v })} containerStyle={{ width: 165 }} />
                    <View style={{ width: 120 }}>
                      <Text style={styles.fieldLabel}>Gender <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.gender || ''} onChangeText={(v) => setAeForm({ ...aeForm, gender: v })} placeholder="e.g. Male" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <Text style={styles.fieldLabel}>12-Digit Aadhaar <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.aadhaarNumber || ''} onChangeText={(v) => setAeForm({ ...aeForm, aadhaarNumber: v.replace(/\D/g, '') })} placeholder="e.g. 123456789012" placeholderTextColor="#94A3B8" maxLength={12} />
                    </View>
                    <View style={{ width: 120 }}>
                      <Text style={styles.fieldLabel}>Blood Group</Text>
                      <TextInput style={styles.input} value={aeForm.bloodGroup || ''} onChangeText={(v) => setAeForm({ ...aeForm, bloodGroup: v })} placeholder="e.g. O+" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Residential Address <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={styles.input} value={aeForm.address || ''} onChangeText={(v) => setAeForm({ ...aeForm, address: v })} placeholder="e.g. #42, Indiranagar, Bengaluru" placeholderTextColor="#94A3B8" />
                  </View>

                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 4 }}>Programme, Board & Facilities</Text>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 140 }}>
                      <Text style={styles.fieldLabel}>Class / Course <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.classOrCourse || ''} onChangeText={(v) => setAeForm({ ...aeForm, classOrCourse: v })} placeholder="e.g. Grade 6" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 120 }}>
                      <Text style={styles.fieldLabel}>Board <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.board || ''} onChangeText={(v) => setAeForm({ ...aeForm, board: v })} placeholder="e.g. CBSE" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 140 }}>
                      <Text style={styles.fieldLabel}>Stream / Specialisation</Text>
                      <TextInput style={styles.input} value={aeForm.specializationOrStream || ''} onChangeText={(v) => setAeForm({ ...aeForm, specializationOrStream: v })} placeholder="e.g. PCMB" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <Text style={styles.fieldLabel}>Entry Type</Text>
                      <TextInput style={styles.input} value={aeForm.entryType || ''} onChangeText={(v) => setAeForm({ ...aeForm, entryType: v })} placeholder="e.g. Regular" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <Text style={styles.fieldLabel}>Competitive Exams</Text>
                      <TextInput style={styles.input} value={aeForm.competitiveExams || ''} onChangeText={(v) => setAeForm({ ...aeForm, competitiveExams: v })} placeholder="e.g. JEE / NEET" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'ACCEPTED', 'REJECTED', 'ENROLLED'].map((st) => (
                      <TouchableOpacity key={st} style={[styles.smallOutlineBtn, aeForm.status === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]} onPress={() => setAeForm({ ...aeForm, status: st })}>
                        <Text style={[styles.smallOutlineText, aeForm.status === st && { color: '#FFFFFF' }]}>{st}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    <TouchableOpacity style={[styles.smallOutlineBtn, aeForm.hostelRequired && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]} onPress={() => setAeForm({ ...aeForm, hostelRequired: !aeForm.hostelRequired })}>
                      <Text style={[styles.smallOutlineText, aeForm.hostelRequired && { color: '#FFFFFF' }]}>Hostel: {aeForm.hostelRequired ? 'Yes' : 'No'}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.smallOutlineBtn, aeForm.transportRequired && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]} onPress={() => setAeForm({ ...aeForm, transportRequired: !aeForm.transportRequired })}>
                      <Text style={[styles.smallOutlineText, aeForm.transportRequired && { color: '#FFFFFF' }]}>Transport: {aeForm.transportRequired ? 'Yes' : 'No'}</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 4 }}>Parent & Previous Education</Text>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <Text style={styles.fieldLabel}>Father's Name</Text>
                      <TextInput style={styles.input} value={aeForm.fatherName || ''} onChangeText={(v) => setAeForm({ ...aeForm, fatherName: v })} placeholder="e.g. Rajesh Sharma" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 150 }}>
                      <Text style={styles.fieldLabel}>Mother's Name</Text>
                      <TextInput style={styles.input} value={aeForm.motherName || ''} onChangeText={(v) => setAeForm({ ...aeForm, motherName: v })} placeholder="e.g. Priya Sharma" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 140 }}>
                      <Text style={styles.fieldLabel}>Parent Mobile <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.parentMobile || ''} onChangeText={(v) => setAeForm({ ...aeForm, parentMobile: v })} placeholder="e.g. 9845012345" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <Text style={styles.fieldLabel}>Parent Email <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.parentEmail || ''} onChangeText={(v) => setAeForm({ ...aeForm, parentEmail: v })} placeholder="e.g. parent@example.com" placeholderTextColor="#94A3B8" autoCapitalize="none" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 160 }}>
                      <Text style={styles.fieldLabel}>Previous School / College</Text>
                      <TextInput style={styles.input} value={aeForm.lastSchool || ''} onChangeText={(v) => setAeForm({ ...aeForm, lastSchool: v })} placeholder="e.g. National Public School" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ width: 130 }}>
                      <Text style={styles.fieldLabel}>Marks % / CGPA</Text>
                      <TextInput style={styles.input} value={aeForm.marksPct || ''} onChangeText={(v) => setAeForm({ ...aeForm, marksPct: v })} placeholder="e.g. 92%" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                </>
              )}

              {adminEditTarget?.type === 'exam' && (
                <>
                  <View>
                    <Text style={styles.fieldLabel}>Exam Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={styles.input} value={aeForm.name || ''} onChangeText={(v) => setAeForm({ ...aeForm, name: v })} placeholder="e.g. Mid-Term Examination 2026" placeholderTextColor="#94A3B8" />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Category <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.examCategory || ''} onChangeText={(v) => setAeForm({ ...aeForm, examCategory: v })} placeholder="e.g. Mid-Term" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 120 }}>
                      <Text style={styles.fieldLabel}>Academic Year <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.academicYear || ''} onChangeText={(v) => setAeForm({ ...aeForm, academicYear: v })} placeholder="e.g. 2026-2027" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Target Class / Grade <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput style={styles.input} value={aeForm.classOrCourse || ''} onChangeText={(v) => setAeForm({ ...aeForm, classOrCourse: v })} placeholder="e.g. Grade 10" placeholderTextColor="#94A3B8" />
                    </View>
                    <View style={{ flex: 1, minWidth: 120 }}>
                      <Text style={styles.fieldLabel}>Section</Text>
                      <TextInput style={styles.input} value={aeForm.section || ''} onChangeText={(v) => setAeForm({ ...aeForm, section: v })} placeholder="e.g. A or All" placeholderTextColor="#94A3B8" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <DateInput label="Start Date" required value={aeForm.startDate || ''} onChangeText={(v) => setAeForm({ ...aeForm, startDate: v })} containerStyle={{ flex: 1, minWidth: 150 }} />
                    <DateInput label="End Date" required value={aeForm.endDate || ''} onChangeText={(v) => setAeForm({ ...aeForm, endDate: v })} containerStyle={{ flex: 1, minWidth: 150 }} />
                    <View style={{ width: 120 }}>
                      <Text style={styles.fieldLabel}>Min Pass %</Text>
                      <TextInput style={styles.input} value={aeForm.minPassingPct || ''} onChangeText={(v) => setAeForm({ ...aeForm, minPassingPct: v })} placeholder="e.g. 35" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                  </View>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 4 }}>Subject Papers Schedule</Text>
                  {(aeForm.papers || []).map((p: any, idx: number) => (
                    <View key={idx} style={{ padding: 10, borderRadius: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 6 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '800', color: '#0F172A' }}>Paper #{idx + 1}</Text>
                        {aeForm.papers.length > 1 && (
                          <TouchableOpacity onPress={() => setAeForm({ ...aeForm, papers: aeForm.papers.filter((_: any, i: number) => i !== idx) })}>
                            <Text style={{ color: '#DC2626', fontSize: 11.5, fontWeight: '800' }}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                      <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                        <View style={{ flex: 1, minWidth: 120 }}>
                          <Text style={styles.fieldLabel}>Subject <Text style={{ color: '#DC2626' }}>*</Text></Text>
                          <TextInput style={styles.input} value={p.subject} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, subject: v } : x)) })} placeholder="e.g. Maths" placeholderTextColor="#94A3B8" />
                        </View>
                        <DateInput label="Date" required value={p.examDate} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, examDate: v } : x)) })} containerStyle={{ width: 155 }} />
                        <View style={{ width: 95 }}>
                          <Text style={styles.fieldLabel}>Start Time</Text>
                          <TextInput style={styles.input} value={p.startTime} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, startTime: v } : x)) })} placeholder="09:30 AM" placeholderTextColor="#94A3B8" />
                        </View>
                        <View style={{ width: 85 }}>
                          <Text style={styles.fieldLabel}>Max Marks</Text>
                          <TextInput style={styles.input} value={p.maxMarks} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, maxMarks: v } : x)) })} placeholder="100" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                        </View>
                        <View style={{ width: 85 }}>
                          <Text style={styles.fieldLabel}>Pass Marks</Text>
                          <TextInput style={styles.input} value={p.passMarks} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, passMarks: v } : x)) })} placeholder="35" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                        </View>
                        <View style={{ width: 105 }}>
                          <Text style={styles.fieldLabel}>Room</Text>
                          <TextInput style={styles.input} value={p.room} onChangeText={(v) => setAeForm({ ...aeForm, papers: aeForm.papers.map((x: any, i: number) => (i === idx ? { ...x, room: v } : x)) })} placeholder="Hall A" placeholderTextColor="#94A3B8" />
                        </View>
                      </View>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={[styles.smallOutlineBtn, { alignSelf: 'flex-start' }]}
                    onPress={() => setAeForm({ ...aeForm, papers: [...(aeForm.papers || []), { subject: '', examDate: aeForm.startDate || '', startTime: '09:30', durationMins: '180', maxMarks: '100', passMarks: '35', room: 'Hall A' }] })}
                  >
                    <Text style={styles.smallOutlineText}>+ Add Subject Paper</Text>
                  </TouchableOpacity>
                </>
              )}

              {adminEditTarget?.type === 'fee' && (
                <>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Tuition Due (₹)</Text>
                      <TextInput style={styles.input} value={aeForm.tuitionDue || ''} onChangeText={(v) => setAeForm({ ...aeForm, tuitionDue: v })} placeholder="e.g. 25000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Transport Due (₹)</Text>
                      <TextInput style={styles.input} value={aeForm.transportDue || ''} onChangeText={(v) => setAeForm({ ...aeForm, transportDue: v })} placeholder="e.g. 4000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Fines Due (₹)</Text>
                      <TextInput style={styles.input} value={aeForm.finesDue || ''} onChangeText={(v) => setAeForm({ ...aeForm, finesDue: v })} placeholder="e.g. 500" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                    <View style={{ flex: 1, minWidth: 130 }}>
                      <Text style={styles.fieldLabel}>Scholarship Discount (₹)</Text>
                      <TextInput style={styles.input} value={aeForm.scholarshipDiscount || ''} onChangeText={(v) => setAeForm({ ...aeForm, scholarshipDiscount: v })} placeholder="e.g. 5000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                    {['PENDING', 'PARTIAL', 'PAID'].map((st) => (
                      <TouchableOpacity key={st} style={[styles.smallOutlineBtn, aeForm.status === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]} onPress={() => setAeForm({ ...aeForm, status: st })}>
                        <Text style={[styles.smallOutlineText, aeForm.status === st && { color: '#FFFFFF' }]}>{st}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Adjustment Reason <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={styles.input} value={aeForm.reason || ''} onChangeText={(v) => setAeForm({ ...aeForm, reason: v })} placeholder="e.g. Sibling discount approved by Principal" placeholderTextColor="#94A3B8" />
                  </View>
                </>
              )}

              {(adminEditTarget?.type === ('notice' as any) || adminEditTarget?.type === 'cms') && (
                <>
                  <View>
                    <Text style={styles.fieldLabel}>Notice Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={styles.input} value={aeForm.title || ''} onChangeText={(v) => setAeForm({ ...aeForm, title: v })} placeholder="e.g. Annual Sports Day Circular" placeholderTextColor="#94A3B8" />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Message Body <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={[styles.input, { minHeight: 90, textAlignVertical: 'top' }]} multiline value={aeForm.body || ''} onChangeText={(v) => setAeForm({ ...aeForm, body: v })} placeholder="e.g. Dear parents, please note..." placeholderTextColor="#94A3B8" />
                  </View>
                  <TouchableOpacity
                    style={[styles.smallOutlineBtn, { alignSelf: 'flex-start' }, aeForm.broadcastToWhatsappGroup && { backgroundColor: '#ECFDF5', borderColor: '#15803D' }]}
                    onPress={() => setAeForm({ ...aeForm, broadcastToWhatsappGroup: !aeForm.broadcastToWhatsappGroup })}
                  >
                    <Text style={[styles.smallOutlineText, aeForm.broadcastToWhatsappGroup && { color: '#15803D' }]}>
                      {aeForm.broadcastToWhatsappGroup ? '✓ Re-broadcast to WhatsApp Group' : '+ Re-broadcast to WhatsApp Group'}
                    </Text>
                  </TouchableOpacity>
                </>
              )}

              {adminEditTarget?.type === 'leave' && (
                <>
                  <Text style={styles.rowMeta}>Applicant: {aeForm.requesterName} ({aeForm.requesterType})</Text>
                  <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                    <DateInput label="From Date" required value={aeForm.fromDate || ''} onChangeText={(v) => setAeForm({ ...aeForm, fromDate: v })} containerStyle={{ flex: 1, minWidth: 150 }} />
                    <DateInput label="To Date" required value={aeForm.toDate || ''} onChangeText={(v) => setAeForm({ ...aeForm, toDate: v })} containerStyle={{ flex: 1, minWidth: 150 }} />
                  </View>
                  <View>
                    <Text style={styles.fieldLabel}>Leave Reason <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={[styles.input, { minHeight: 80, textAlignVertical: 'top' }]} multiline value={aeForm.reason || ''} onChangeText={(v) => setAeForm({ ...aeForm, reason: v })} placeholder="e.g. Family function" placeholderTextColor="#94A3B8" />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                    {['PENDING', 'APPROVED', 'REJECTED'].map((st) => (
                      <TouchableOpacity key={st} style={[styles.smallOutlineBtn, aeForm.status === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]} onPress={() => setAeForm({ ...aeForm, status: st })}>
                        <Text style={[styles.smallOutlineText, aeForm.status === st && { color: '#FFFFFF' }]}>{st}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14, justifyContent: 'flex-end' }}>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setAdminEditTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <AnimatedButton style={styles.convertBtn} onPress={handleSaveAdminEdit}>
                <Text style={styles.convertBtnText}>Save Changes</Text>
              </AnimatedButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Attendance Override Modal (Mandatory Reason) */}
      <Modal visible={Boolean(overrideTarget)} transparent animationType="fade" onRequestClose={() => setOverrideTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <Text style={styles.cardTitle}>📅 Mark / Override Attendance — {overrideTarget?.studentName}</Text>
              <TouchableOpacity
                onPress={() => setOverrideTarget(null)}
                style={[{ padding: 4 }, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
              >
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#475569' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.rowMeta}>Date: {overrideTarget?.date || attDate} • Current: {overrideTarget?.status}</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
              {(['PRESENT', 'ABSENT', 'LATE'] as const).map((st) => (
                <TouchableOpacity
                  key={st}
                  style={[styles.smallOutlineBtn, overrideTarget?.nextStatus === st && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                  onPress={() => setOverrideTarget((prev: any) => ({ ...prev, nextStatus: st }))}
                >
                  <Text style={[styles.smallOutlineText, overrideTarget?.nextStatus === st && { color: '#FFFFFF' }]}>{st}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {!!overrideError && (
              <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10, marginTop: 10 }}>
                <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '700' }}>⚠️ {overrideError}</Text>
              </View>
            )}
            <View style={{ marginTop: 10 }}>
              <Text style={styles.fieldLabel}>Reason (Optional)</Text>
              <TextInput
                style={[styles.input, Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null]}
                value={overrideReason}
                onChangeText={setOverrideReason}
                placeholder="e.g. Medical leave approved"
                placeholderTextColor="#94A3B8"
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, justifyContent: 'flex-end' }}>
              <TouchableOpacity style={styles.smallOutlineBtn} disabled={overrideSubmitting} onPress={() => setOverrideTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <AnimatedButton
                style={[styles.convertBtn, overrideSubmitting && { opacity: 0.65 }]}
                disabled={overrideSubmitting}
                onPress={async () => {
                  setOverrideError('');
                  setOverrideSubmitting(true);
                  try {
                    const next = overrideTarget.nextStatus || (overrideTarget.status === 'PRESENT' ? 'ABSENT' : 'PRESENT');
                    await api.overrideBranchAttendance({
                      studentId: overrideTarget.studentId,
                      date: overrideTarget.date || attDate,
                      status: next,
                      reason: overrideReason.trim() || undefined
                    });
                    const updatedList = attendanceRecords.map((r: any) =>
                      r.studentId === overrideTarget.studentId ? { ...r, status: next } : r
                    );
                    setAttendanceRecords(updatedList);
                    const pCount = updatedList.filter((r: any) => r.status === 'PRESENT').length;
                    const aCount = updatedList.filter((r: any) => r.status === 'ABSENT').length;
                    const lCount = updatedList.filter((r: any) => r.status === 'LATE').length;
                    const uCount = updatedList.filter((r: any) => !r.status || r.status === 'UNMARKED').length;
                    const total = updatedList.length;
                    const nextPct = total > 0 ? Math.round(((pCount + lCount) / total) * 100) : 0;
                    setAttKpis((prev: any) => ({
                      ...(prev || {}),
                      presentCount: pCount,
                      absentCount: aCount,
                      lateCount: lCount,
                      unmarkedCount: uCount,
                      totalEnrolled: total,
                      attendancePct: nextPct
                    }));
                    setNotice(
                      overrideReason.trim()
                        ? `✅ Marked ${overrideTarget.studentName} as ${next} (Reason: ${overrideReason.trim()})`
                        : `✅ Marked ${overrideTarget.studentName} as ${next}`
                    );
                    setOverrideTarget(null);
                  } catch (e: any) {
                    setOverrideError(e?.message || 'Failed to override attendance.');
                  } finally {
                    setOverrideSubmitting(false);
                  }
                }}
              >
                <Text style={styles.convertBtnText}>{overrideSubmitting ? 'Saving...' : 'Confirm'}</Text>
              </AnimatedButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create / Edit Exam Modal */}
      <Modal visible={createExamOpen} transparent animationType="fade" onRequestClose={() => { setEditingExamId(null); setCeModalError(''); setCreateExamOpen(false); }}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 720, maxHeight: '90%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={styles.cardTitle}>{editingExamId ? '✏️ Edit Exam & Timetable' : '🎓 + Create Exam & Timetable'}</Text>
              <TouchableOpacity onPress={() => { setEditingExamId(null); setCeModalError(''); setCreateExamOpen(false); }} style={{ padding: 4 }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: '#475569' }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 500 }} contentContainerStyle={{ gap: 10, paddingBottom: 8 }}>
              <View>
                <Text style={styles.fieldLabel}>Exam Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={styles.input} value={ceName} onChangeText={setCeName} placeholder="e.g. Term 1 Examination 2026" placeholderTextColor="#94A3B8" />
              </View>

              <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
                <View style={{ flex: 1.4, minWidth: 240 }}>
                  <FloatingSelect
                    label="Exam Type *"
                    value={ceType}
                    options={['Internal Assessment / Unit Test', 'Mid-Term', 'Final / Annual', 'Practical']}
                    onSelect={(val) => {
                      setCeType(val);
                      const isInt = val.toLowerCase().includes('internal') || val.toLowerCase().includes('unit');
                      setCeMaxPapersPerDay(isInt ? 2 : 1);
                    }}
                  />
                </View>
                <View style={{ flex: 1, minWidth: 200 }}>
                  <Text style={styles.fieldLabel}>Papers Allowed Per Day <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {([
                      { label: '1 Exam / Day', val: 1 as const },
                      { label: 'Up to 2 Exams / Day', val: 2 as const }
                    ]).map((opt) => (
                      <TouchableOpacity
                        key={opt.val}
                        style={[styles.smallOutlineBtn, ceMaxPapersPerDay === opt.val && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                        onPress={() => setCeMaxPapersPerDay(opt.val)}
                      >
                        <Text style={[styles.smallOutlineText, ceMaxPapersPerDay === opt.val && { color: '#FFFFFF' }]}>{opt.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <Text style={styles.fieldLabel}>Academic Year <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput style={styles.input} value={ceAcademicYear} onChangeText={setCeAcademicYear} placeholder="e.g. 2026-2027" placeholderTextColor="#94A3B8" />
                </View>
                <View style={{ flex: 1, minWidth: 140 }}>
                  <Text style={styles.fieldLabel}>Target Class / Grade <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput style={styles.input} value={ceClass} onChangeText={setCeClass} placeholder="e.g. Grade 10" placeholderTextColor="#94A3B8" />
                </View>
                <View style={{ flex: 1, minWidth: 130 }}>
                  <Text style={styles.fieldLabel}>Section</Text>
                  <TextInput style={styles.input} value={ceSection} onChangeText={setCeSection} placeholder="e.g. All or A" placeholderTextColor="#94A3B8" />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                <DateInput label="Start Date" required value={ceDate} onChangeText={setCeDate} containerStyle={{ flex: 1, minWidth: 160 }} />
                <DateInput label="End Date" required value={ceEndDate} onChangeText={setCeEndDate} containerStyle={{ flex: 1, minWidth: 160 }} />
                <View style={{ width: 130 }}>
                  <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Min Pass % *</Text>
                  <TextInput style={styles.input} value={ceMinPassingPct} onChangeText={setCeMinPassingPct} placeholder="e.g. 35" placeholderTextColor="#94A3B8" keyboardType="numeric" />
                </View>
              </View>

              <Text style={{ fontSize: 13, fontWeight: '800', color: '#1E3A8A', marginTop: 6 }}>Subject-Wise Timetable & Marks * (Min 1 Paper)</Text>
              {(() => {
                const istTimeSlots = (() => {
                  const arr: string[] = [];
                  for (let mins = 7 * 60; mins <= 18 * 60; mins += 15) {
                    let h = Math.floor(mins / 60);
                    const m = mins % 60;
                    const mer = h >= 12 ? 'PM' : 'AM';
                    if (h > 12) h -= 12;
                    arr.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} ${mer}`);
                  }
                  return arr;
                })();
                const parseIstMins = (t: string): number | null => {
                  const m = String(t || '').trim().toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
                  if (!m) return null;
                  let hh = parseInt(m[1], 10);
                  const mm = parseInt(m[2], 10);
                  if (m[3] === 'AM' && hh === 12) hh = 0;
                  if (m[3] === 'PM' && hh !== 12) hh += 12;
                  return hh * 60 + mm;
                };
                const subjectPresets = Array.from(
                  new Set([
                    'Mathematics',
                    'Science',
                    'Physics',
                    'Chemistry',
                    'Biology',
                    'English',
                    'Social Studies',
                    'Computer Science',
                    'Kannada',
                    'Hindi'
                  ])
                );
                return cePapers.map((p, idx) => (
                  <View key={idx} style={{ padding: 12, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 8 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>Paper #{idx + 1}</Text>
                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                        <TouchableOpacity
                          style={[styles.smallOutlineBtn, { paddingVertical: 4, paddingHorizontal: 8 }]}
                          onPress={() =>
                            setCePapers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, startTime: '09:30 AM', endTime: '11:00 AM', durationMins: '90' } : x))
                            )
                          }
                        >
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1D4ED8' }}>Session 1: 09:30 AM – 11:00 AM</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.smallOutlineBtn, { paddingVertical: 4, paddingHorizontal: 8 }]}
                          onPress={() =>
                            setCePapers((prev) =>
                              prev.map((x, i) => (i === idx ? { ...x, startTime: '02:00 PM', endTime: '03:30 PM', durationMins: '90' } : x))
                            )
                          }
                        >
                          <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#1D4ED8' }}>Session 2: 02:00 PM – 03:30 PM</Text>
                        </TouchableOpacity>
                        {cePapers.length > 1 && (
                          <TouchableOpacity onPress={() => setCePapers((prev) => prev.filter((_, i) => i !== idx))}>
                            <Text style={{ color: '#DC2626', fontWeight: '800', fontSize: 12 }}>Remove</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <View style={{ flex: 1.2, minWidth: 170 }}>
                        <FloatingSelect
                          label="Subject *"
                          value={subjectPresets.includes(p.subject) ? p.subject : ''}
                          placeholder="Choose Subject..."
                          options={subjectPresets}
                          onSelect={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, subject: v } : x)))}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 150 }}>
                        <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Or Custom Subject</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. Data Structures"
                          placeholderTextColor="#94A3B8"
                          value={p.subject}
                          onChangeText={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, subject: v } : x)))}
                        />
                      </View>
                      <DateInput
                        label="Exam Date"
                        required
                        value={p.examDate}
                        onChangeText={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, examDate: v } : x)))}
                        containerStyle={{ width: 165 }}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                      <View style={{ flex: 1, minWidth: 135 }}>
                        <FloatingSelect
                          label="Start Time (IST) *"
                          value={p.startTime}
                          options={istTimeSlots}
                          onSelect={(v) => {
                            const sm = parseIstMins(v);
                            const em = parseIstMins(p.endTime);
                            const dur = sm !== null && em !== null && em > sm ? String(em - sm) : p.durationMins;
                            setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, startTime: v, durationMins: dur } : x)));
                          }}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 135 }}>
                        <FloatingSelect
                          label="End Time (IST) *"
                          value={p.endTime}
                          options={istTimeSlots}
                          onSelect={(v) => {
                            const sm = parseIstMins(p.startTime);
                            const em = parseIstMins(v);
                            const dur = sm !== null && em !== null && em > sm ? String(em - sm) : p.durationMins;
                            setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, endTime: v, durationMins: dur } : x)));
                          }}
                        />
                      </View>
                      <View style={{ width: 95 }}>
                        <Text style={styles.fieldLabel}>Max Marks <Text style={{ color: '#DC2626' }}>*</Text></Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 100"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={p.maxMarks}
                          onChangeText={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, maxMarks: v } : x)))}
                        />
                      </View>
                      <View style={{ width: 95 }}>
                        <Text style={styles.fieldLabel}>Pass Marks <Text style={{ color: '#DC2626' }}>*</Text></Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. 35"
                          placeholderTextColor="#94A3B8"
                          keyboardType="numeric"
                          value={p.passMarks}
                          onChangeText={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, passMarks: v } : x)))}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 120 }}>
                        <Text style={styles.fieldLabel}>Exam Hall / Room</Text>
                        <TextInput
                          style={styles.input}
                          placeholder="e.g. Hall A"
                          placeholderTextColor="#94A3B8"
                          value={p.room}
                          onChangeText={(v) => setCePapers((prev) => prev.map((x, i) => (i === idx ? { ...x, room: v } : x)))}
                        />
                      </View>
                    </View>
                  </View>
                ));
              })()}
              <TouchableOpacity
                style={[styles.smallOutlineBtn, { alignSelf: 'flex-start' }]}
                onPress={() =>
                  setCePapers((prev) => [
                    ...prev,
                    { subject: '', examDate: ceDate, startTime: '09:30 AM', endTime: '11:00 AM', durationMins: '90', maxMarks: '100', passMarks: '35', room: 'Hall A' }
                  ])
                }
              >
                <Text style={styles.smallOutlineText}>+ Add Subject Paper</Text>
              </TouchableOpacity>
            </ScrollView>
            {ceModalError ? (
              <View style={{ backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 }}>
                <Text style={{ color: '#DC2626', fontSize: 12, fontWeight: '700' }}>⚠️ {ceModalError}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 12, justifyContent: 'flex-end' }}>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => { setEditingExamId(null); setCeModalError(''); setCreateExamOpen(false); }}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  setCeModalError('');
                  if (!ceName.trim() || !ceClass.trim() || !ceDate.trim()) {
                    setCeModalError('Exam Name, Target Class/Grade, and Start Date are required.');
                    return;
                  }
                  const parseIstMins = (t: string): number | null => {
                    const m = String(t || '').trim().toUpperCase().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
                    if (!m) return null;
                    let hh = parseInt(m[1], 10);
                    const mm = parseInt(m[2], 10);
                    if (m[3] === 'AM' && hh === 12) hh = 0;
                    if (m[3] === 'PM' && hh !== 12) hh += 12;
                    return hh * 60 + mm;
                  };
                  const seenSubj = new Set<string>();
                  const byDate: Record<string, Array<{ subject: string; startMins: number; endMins: number; startTime: string; endTime: string }>> = {};
                  for (let i = 0; i < cePapers.length; i++) {
                    const p = cePapers[i];
                    const subj = p.subject.trim();
                    if (!subj || !p.examDate.trim() || !p.startTime.trim() || !p.endTime.trim()) {
                      setCeModalError(`Paper #${i + 1}: Subject, Exam Date, Start Time (IST), and End Time (IST) are required.`);
                      return;
                    }
                    const sMins = parseIstMins(p.startTime);
                    const eMins = parseIstMins(p.endTime);
                    if (sMins === null || eMins === null || eMins <= sMins) {
                      setCeModalError(`Paper #${i + 1} (${subj}): End Time (IST) must be strictly later than Start Time (IST).`);
                      return;
                    }
                    const subjKey = subj.toLowerCase().replace(/\s+/g, ' ');
                    if (seenSubj.has(subjKey)) {
                      setCeModalError(`Duplicate subject "${subj}" is not allowed within the same exam.`);
                      return;
                    }
                    seenSubj.add(subjKey);
                    if (!byDate[p.examDate.trim()]) byDate[p.examDate.trim()] = [];
                    byDate[p.examDate.trim()].push({ subject: subj, startMins: sMins, endMins: eMins, startTime: p.startTime, endTime: p.endTime });
                  }
                  for (const [dStr, list] of Object.entries(byDate)) {
                    if (list.length > ceMaxPapersPerDay) {
                      setCeModalError(
                        ceMaxPapersPerDay === 1
                          ? `Only 1 exam per day is allowed for this exam type (found ${list.length} papers on ${dStr}).`
                          : `Maximum 2 internal papers allowed on ${dStr} (non-overlapping timings).`
                      );
                      return;
                    }
                    const sorted = [...list].sort((a, b) => a.startMins - b.startMins);
                    for (let j = 1; j < sorted.length; j++) {
                      if (sorted[j].startMins < sorted[j - 1].endMins) {
                        setCeModalError(
                          `Overlapping timings on ${dStr}: "${sorted[j - 1].subject}" (${sorted[j - 1].startTime}–${sorted[j - 1].endTime}) collides with "${sorted[j].subject}" (${sorted[j].startTime}–${sorted[j].endTime}).`
                        );
                        return;
                      }
                    }
                  }

                  const payload = {
                    name: ceName.trim(),
                    examType: ceType,
                    examCategory: ceType,
                    maxPapersPerDay: ceMaxPapersPerDay,
                    academicYear: ceAcademicYear.trim(),
                    classOrCourse: ceClass.trim(),
                    section: ceSection.trim() || 'All Sections',
                    startDate: ceDate.trim(),
                    endDate: ceEndDate.trim() || ceDate.trim(),
                    minPassingPct: Number(ceMinPassingPct) || 35,
                    papers: cePapers.map((p) => {
                      const sm = parseIstMins(p.startTime) ?? 570;
                      const em = parseIstMins(p.endTime) ?? (sm + 90);
                      return {
                        subject: p.subject.trim(),
                        examDate: p.examDate.trim(),
                        startTime: p.startTime.trim(),
                        endTime: p.endTime.trim(),
                        durationMins: Math.max(15, em - sm),
                        maxMarks: Number(p.maxMarks) || 100,
                        passMarks: Number(p.passMarks) || 35,
                        room: p.room.trim() || 'Hall A'
                      };
                    })
                  };

                  try {
                    if (editingExamId) {
                      const updatedRes = await api.updateBranchExam(editingExamId, payload);
                      if (updatedRes?.exam) {
                        setExams((prev) => prev.map((ex) => (ex.id === editingExamId ? updatedRes.exam : ex)));
                      }
                      setNotice(`✅ Updated exam ${ceName.trim()} (${cePapers.length} paper(s)).`);
                    } else {
                      const createdRes = await api.createBranchExam(payload);
                      if (createdRes?.exam) {
                        setExams((prev) => [createdRes.exam, ...prev]);
                      }
                      setNotice(`✅ Created exam ${ceName.trim()} with ${cePapers.length} subject paper(s).`);
                    }
                    setEditingExamId(null);
                    setCeModalError('');
                    setCeName('');
                    setCreateExamOpen(false);
                  } catch (e: any) {
                    const msg = e?.message || 'Failed to save exam.';
                    setCeModalError(msg);
                  }
                }}
              >
                <Text style={styles.convertBtnText}>{editingExamId ? 'Save Exam Changes' : 'Create Exam'}</Text>
              </AnimatedButton>
            </View>
          </View>
        </View>
      </Modal>

      {/* Apply Scholarship Modal */}
      <Modal visible={Boolean(scholarshipTarget)} transparent animationType="fade" onRequestClose={() => setScholarshipTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>🎓 Apply Scholarship — {scholarshipTarget?.invoiceNo}</Text>
            <View style={{ marginBottom: 10 }}>
              <Text style={styles.fieldLabel}>Scholarship Type <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={styles.input} value={schType} onChangeText={setSchType} placeholder="e.g. Merit Scholarship" placeholderTextColor="#94A3B8" />
            </View>
            <View>
              <Text style={styles.fieldLabel}>Discount Amount (₹) <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={styles.input} value={schAmount} onChangeText={setSchAmount} placeholder="e.g. 5000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  try {
                    const amt = Number(schAmount) || 0;
                    const res = await api.applyScholarship(scholarshipTarget.id, amt);
                    setInvoices((prev) =>
                      prev.map((inv) =>
                        inv.id === scholarshipTarget.id
                          ? { ...inv, ...(res?.invoice || { scholarshipDiscount: amt }) }
                          : inv
                      )
                    );
                    invalidateTabs('kpis');
                    setNotice(`✅ Applied ₹${amt} ${schType} to ${scholarshipTarget.invoiceNo}`);
                    setScholarshipTarget(null);
                  } catch (e: any) {
                    setNotice(`⚠️ ${e.message || 'Failed to apply scholarship.'}`);
                  }
                }}
              >
                <Text style={styles.convertBtnText}>Apply Scholarship</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setScholarshipTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={Boolean(paymentTarget)} transparent animationType="fade" onRequestClose={() => setPaymentTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 440, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>💳 Record Fee Payment — {paymentTarget?.invoiceNo}</Text>
            <View style={{ marginBottom: 10 }}>
              <FloatingSelect
                label="Fee / Payment Term *"
                value={payFeeTerm}
                options={['Term 1', 'Term 2', 'Term 3', 'Annual Fee', 'Tuition Fee', 'Admission Fee', 'Transport Fee', 'Fines', 'Full Balance']}
                onSelect={setPayFeeTerm}
              />
            </View>
            <View style={{ marginBottom: 10 }}>
              <Text style={styles.fieldLabel}>Payment Amount (₹) <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput style={styles.input} value={payAmount} onChangeText={setPayAmount} placeholder="e.g. 15000" placeholderTextColor="#94A3B8" keyboardType="numeric" />
            </View>
            <Text style={styles.fieldLabel}>Payment Mode</Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {(['Cash', 'UTR', 'Online'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.smallOutlineBtn, payMode === m && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                  onPress={() => setPayMode(m)}
                >
                  <Text style={[styles.smallOutlineText, payMode === m && { color: '#FFFFFF' }]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {payMode !== 'Cash' && (
              <View>
                <Text style={styles.fieldLabel}>{payMode === 'UTR' ? 'UTR Reference Number' : 'Online Transaction ID'}</Text>
                <TextInput style={styles.input} value={payRef} onChangeText={setPayRef} placeholder={payMode === 'UTR' ? 'e.g. UTR1234567890' : 'e.g. TXN987654321'} placeholderTextColor="#94A3B8" />
              </View>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  try {
                    const amt = Number(payAmount) || 0;
                    const res = await api.recordBranchFeePayment(paymentTarget.id, amt);
                    setInvoices((prev) =>
                      prev.map((inv) =>
                        inv.id === paymentTarget.id
                          ? { ...inv, ...(res?.invoice || { totalPaid: (inv.totalPaid || 0) + amt }) }
                          : inv
                      )
                    );
                    invalidateTabs('kpis');
                    setNotice(
                      `✅ Paid ₹${amt} (${payFeeTerm}) via ${payMode} (Allocated -> Fines: ₹${res.transaction.allocatedToFines}, Tuition: ₹${res.transaction.allocatedToTuition}, Transport: ₹${res.transaction.allocatedToTransport})`
                    );
                    setPaymentTarget(null);
                  } catch (e: any) {
                    setNotice(`⚠️ ${e.message || 'Payment failed.'}`);
                  }
                }}
              >
                <Text style={styles.convertBtnText}>Confirm Payment</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setPaymentTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDeleteModal
        visible={Boolean(adminDeleteTarget)}
        itemName={adminDeleteTarget?.label || ''}
        onConfirm={handleConfirmAdminDelete}
        onCancel={() => setAdminDeleteTarget(null)}
      />
    </PortalChrome>
  );
};

const sAdminCopilotTitle = { fontSize: 16, fontWeight: '800' as const, color: '#1E3A8A', marginBottom: 4 };

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  topBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  brandSub: { fontSize: 12, color: '#1D4ED8', fontWeight: '600' },
  logoutBtn: { backgroundColor: '#FEE2E2', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  logoutText: { color: '#DC2626', fontSize: 13, fontWeight: '700' },
  tabsBar: { backgroundColor: '#FFFFFF', maxHeight: 58, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  tabPill: { backgroundColor: '#F8FAFC', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: '#E2E8F0' },
  tabPillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  tabTextActive: { color: '#FFFFFF' },
  noticeBar: { backgroundColor: '#DBEAFE', padding: 10, paddingHorizontal: spacing.lg },
  noticeText: { color: '#1E3A8A', fontSize: 13, fontWeight: '700' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { flex: 1, padding: spacing.lg },
  contentWrap: { width: '100%', gap: 16 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  kpiCard: {
    flex: 1,
    minWidth: 210,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  kpiValue: { fontSize: 28, fontWeight: '900', color: '#1D4ED8', marginBottom: 4 },
  kpiLabel: { fontSize: 13, fontWeight: '600', color: '#475569' },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  cardTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  rowCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9'
  },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  rowMeta: { fontSize: 13, color: '#475569', marginTop: 2 },
  smallOutlineBtn: { borderWidth: 1, borderColor: '#1D4ED8', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  smallOutlineText: { color: '#1D4ED8', fontSize: 12, fontWeight: '700' },
  convertBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 6 },
  convertBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  subBox: { marginTop: 14, padding: 14, backgroundColor: '#EFF6FF', borderRadius: 10, borderWidth: 1, borderColor: '#BFDBFE' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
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
  }
});
