import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  ActivityIndicator
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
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
  | 'cms'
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
  { id: 'cms', label: 'Website CMS', icon: '🌐' },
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
  cms: 'cms',
  users: 'users',
  settings: 'settings'
};

export const BranchAdminScreen: React.FC<{ initialTab?: AdminTab }> = ({ initialTab }) => {
  const { portalUser, portalLogout, activeBranchId, navigateTo } = useAuth();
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
  const [copilotQuery, setCopilotQuery] = useState('Show students with attendance under 75% and pending fees');
  const [copilotResult, setCopilotResult] = useState<string>('');
  const [adminEditTarget, setAdminEditTarget] = useState<{ type: 'application' | 'exam' | 'fee' | 'cms'; item: any } | null>(null);
  const [aeField1, setAeField1] = useState('');
  const [aeField2, setAeField2] = useState('');
  const [aeReason, setAeReason] = useState('');
  const [adminDeleteTarget, setAdminDeleteTarget] = useState<{ type: 'application' | 'exam' | 'fee' | 'cms'; id: string; label: string } | null>(null);

  // Issue 6: Attendance 3-Level Drill-Down
  const [attLevel, setAttLevel] = useState<1 | 2 | 3>(1);
  const [attClass, setAttClass] = useState<string>('');
  const [attDate, setAttDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [overrideTarget, setOverrideTarget] = useState<any>(null);
  const [overrideReason, setOverrideReason] = useState('');

  // Issue 7: Create Exam Modal
  const [createExamOpen, setCreateExamOpen] = useState(false);
  const [ceName, setCeName] = useState('');
  const [ceType, setCeType] = useState('TERM');
  const [ceClass, setCeClass] = useState('Grade 10');
  const [ceDate, setCeDate] = useState('2026-12-15');
  const [ceMaxMarks, setCeMaxMarks] = useState('100');
  const [ceSubjects, setCeSubjects] = useState('Mathematics, Science, English');

  // Issue 8: Scholarship & Payment Modals
  const [scholarshipTarget, setScholarshipTarget] = useState<any>(null);
  const [schType, setSchType] = useState('Merit Scholarship');
  const [schAmount, setSchAmount] = useState('10000');
  const [paymentTarget, setPaymentTarget] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('15000');
  const [payMode, setPayMode] = useState<'Cash' | 'UPI' | 'Cheque'>('UPI');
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
      }
      setNotice(`✅ ${res?.message || 'Deleted successfully.'}`);
      setAdminDeleteTarget(null);
      loadDashboard();
    } catch (e: any) {
      setAdminDeleteTarget(null);
      setNotice(`⚠️ ${e.message || 'Cannot delete because active records depend on it.'}`);
    }
  };

  const openAdminEdit = (type: 'application' | 'exam' | 'fee' | 'cms', item: any) => {
    setAdminEditTarget({ type, item });
    setAeReason('');
    if (type === 'application') {
      setAeField1(item.classOrCourse || '');
      setAeField2(item.status || 'SUBMITTED');
    } else if (type === 'exam') {
      setAeField1(item.name || '');
      setAeField2(item.examDate || '');
    } else if (type === 'fee') {
      setAeField1(String(item.tuitionDue ?? 0));
      setAeField2(String(item.finesDue ?? 0));
    } else if (type === 'cms') {
      setAeField1(item.title || '');
      setAeField2(item.body || '');
    }
  };

  const handleSaveAdminEdit = async () => {
    if (!adminEditTarget) return;
    try {
      const { type, item } = adminEditTarget;
      if (type === 'application') {
        await api.updateBranchApplication(item.id, { classOrCourse: aeField1, status: aeField2 });
      } else if (type === 'exam') {
        await api.updateBranchExam(item.id, { title: aeField1, examDate: aeField2 });
      } else if (type === 'fee') {
        await api.adjustBranchFee(item.id, { tuitionDue: Number(aeField1) || 0, finesDue: Number(aeField2) || 0, reason: aeReason || 'Admin invoice adjustment' });
      } else if (type === 'cms') {
        await api.updateBranchCms(item.id, { title: aeField1, body: aeField2 });
      }
      setAdminEditTarget(null);
      setNotice('✅ Updated successfully.');
      loadDashboard();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message || 'Update failed.'}`);
    }
  };
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  const [branchInfo, setBranchInfo] = useState<any>(null);
  const [kpis, setKpis] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [attendanceRecords, setAttendanceRecords] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [subRecs, setSubRecs] = useState<{ leaveId: string; teachers: any[] } | null>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [cmsList, setCmsList] = useState<any[]>([]);
  const [cmsTitle, setCmsTitle] = useState('');
  const [cmsBody, setCmsBody] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const kpiRes = await api.getBranchKpis();
      setBranchInfo(kpiRes.branch);
      setKpis(kpiRes.kpis);

      const results = await Promise.allSettled([
        api.getBranchApplications(),
        api.getBranchAttendance(),
        api.getBranchLeaves(),
        api.getBranchExams(),
        api.getBranchFees(),
        api.getBranchCms()
      ]);

      if (results[0].status === 'fulfilled') setApplications(results[0].value.applications || []);
      if (results[1].status === 'fulfilled') setAttendanceRecords(results[1].value.records || []);
      if (results[2].status === 'fulfilled') setLeaves(results[2].value.leaves || []);
      if (results[3].status === 'fulfilled') setExams(results[3].value.exams || []);
      if (results[4].status === 'fulfilled') setInvoices(results[4].value.invoices || []);
      if (results[5].status === 'fulfilled') setCmsList(results[5].value.contents || []);
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [activeBranchId]);

  const handleConvert = async (appId: string) => {
    try {
      const res = await api.convertApplicationToStudent(appId, 'A');
      setNotice(
        `✅ ${res.message} | Student: ${res.provisioned.studentEmail} | Parent: ${res.provisioned.parentEmail} (Pwd: Password@123)`
      );
      loadDashboard();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const roleAllowedTabs: Record<string, AdminTab[]> = {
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
      portalTitle={branchInfo?.name || 'Branch Admin Portal'}
      sidebarItems={visibleSidebar}
      activeTab={activeTab}
      onSelectTab={(id) => {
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
          <TouchableOpacity style={[styles.logoutBtn, { borderColor: '#BFDBFE' }]} onPress={() => navigateTo('/kiosk/gate')}>
            <Text style={[styles.logoutText, { color: '#1D4ED8' }]}>Gate Kiosk ↗</Text>
          </TouchableOpacity>
        </View>
      }
    >
      {!!notice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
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
                    <AnimatedButton style={styles.convertBtn} onPress={() => { setActiveTab('students'); navigateTo('/admin/students'); }}>
                      <Text style={styles.convertBtnText}>+ Add Student</Text>
                    </AnimatedButton>
                    <AnimatedButton style={styles.convertBtn} onPress={() => { setActiveTab('teachers'); navigateTo('/admin/teachers'); }}>
                      <Text style={styles.convertBtnText}>+ Add Teacher</Text>
                    </AnimatedButton>
                    <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => { setActiveTab('notices'); navigateTo('/admin/notices'); }}>
                      <Text style={styles.smallOutlineText}>📢 Create Notice</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => { setActiveTab('fees'); navigateTo('/admin/fees'); }}>
                      <Text style={styles.smallOutlineText}>💳 Collect Fee</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Recent Applications & Leaves Summary */}
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>📝 Recent Admissions Activity ({applications.length})</Text>
                  {applications.length === 0 ? (
                    <Text style={styles.rowMeta}>No applications submitted for this branch yet.</Text>
                  ) : (
                    applications.slice(0, 5).map((app) => (
                      <View key={app.id} style={styles.rowCard}>
                        <Text style={styles.rowTitle}>{app.applicationNo} — {app.studentDetails?.fullName || app.applicantUser?.fullName}</Text>
                        <Text style={styles.rowMeta}>{app.classOrCourse} • {app.status}</Text>
                      </View>
                    ))
                  )}
                </View>
              </View>
            )}

            {activeTab === 'admissions' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>📝 Branch Admissions CRM & One-Click Conversion</Text>
                {applications.map((app) => (
                  <View key={app.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>
                        {app.applicationNo} — {app.studentDetails?.firstName
                          ? `${app.studentDetails.firstName} ${app.studentDetails.lastName}`
                          : app.studentDetails?.fullName || app.applicantUser?.fullName}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {app.classOrCourse} ({app.institutionType}) • Status: <Text style={{ fontWeight: '800', color: '#1D4ED8' }}>{app.status}</Text>
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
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
                                  setNotice(`✅ Marked ${app.applicationNo} as SHORTLISTED`);
                                  loadDashboard();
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
            )}

            {activeTab === 'attendance' && (() => {
              const presentTotal = attendanceRecords.filter((r) => r.status === 'PRESENT').length;
              const absentTotal = attendanceRecords.filter((r) => r.status === 'ABSENT').length;
              const pct = attendanceRecords.length > 0 ? Math.round((presentTotal / attendanceRecords.length) * 100) : (kpis?.attendancePct ?? 96);
              const classesMap: Record<string, any[]> = {};
              for (const rec of attendanceRecords) {
                const cls = rec.classOrCourse || 'General';
                if (!classesMap[cls]) classesMap[cls] = [];
                classesMap[cls].push(rec);
              }
              const classNames = Object.keys(classesMap);
              const classRows = attClass ? (classesMap[attClass] || []) : [];

              return (
                <View style={styles.card}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
                    <Text style={styles.cardTitle}>📅 Attendance Monitor (3-Level Drill-Down)</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <TouchableOpacity onPress={() => { setAttLevel(1); setAttClass(''); }}>
                        <Text style={{ fontSize: 12, fontWeight: attLevel === 1 ? '800' : '600', color: '#1D4ED8' }}>All Branches</Text>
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
                          <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>{attClass}</Text>
                        </>
                      )}
                    </View>
                  </View>

                  {attLevel === 1 && (
                    <TouchableOpacity
                      style={[styles.rowCard, { borderColor: '#BFDBFE', backgroundColor: '#EFF6FF' }]}
                      onPress={() => setAttLevel(2)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>🏫 {branchInfo?.name || 'Active Branch'} ({branchInfo?.code || 'BRANCH'})</Text>
                        <Text style={styles.rowMeta}>
                          Today's Attendance: {pct}% • Present: {presentTotal} • Absent: {absentTotal} • Classes Marked: {classNames.length}
                        </Text>
                      </View>
                      <Text style={{ fontSize: 13, fontWeight: '800', color: '#1D4ED8' }}>View Classes ➜</Text>
                    </TouchableOpacity>
                  )}

                  {attLevel === 2 && (
                    <View style={{ gap: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                        <Text style={styles.rowMeta}>Date:</Text>
                        <TextInput style={[styles.input, { maxWidth: 160 }]} value={attDate} onChangeText={setAttDate} placeholder="YYYY-MM-DD" />
                      </View>
                      {classNames.length === 0 ? (
                        <Text style={styles.rowMeta}>No attendance records marked for this branch yet.</Text>
                      ) : (
                        classNames.map((cls) => {
                          const list = classesMap[cls];
                          const pCount = list.filter((x) => x.status === 'PRESENT').length;
                          const aCount = list.length - pCount;
                          const clsPct = Math.round((pCount / list.length) * 100);
                          return (
                            <TouchableOpacity
                              key={cls}
                              style={styles.rowCard}
                              onPress={() => { setAttClass(cls); setAttLevel(3); }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text style={styles.rowTitle}>🎓 {cls}</Text>
                                <Text style={styles.rowMeta}>Status: Marked • Present: {clsPct}% ({pCount}/{list.length}) • Absent: {aCount}</Text>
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
                      {classRows.map((rec) => (
                        <View key={rec.id} style={styles.rowCard}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.rowTitle}>{rec.studentName} ({rec.rollNumber})</Text>
                            <Text style={styles.rowMeta}>
                              {rec.date} • Status: <Text style={{ fontWeight: '800', color: rec.status === 'PRESENT' ? '#15803D' : '#DC2626' }}>{rec.status}</Text>
                            </Text>
                          </View>
                          <TouchableOpacity
                            style={styles.smallOutlineBtn}
                            onPress={() => { setOverrideTarget(rec); setOverrideReason(''); }}
                          >
                            <Text style={styles.smallOutlineText}>Override</Text>
                          </TouchableOpacity>
                        </View>
                      ))}
                    </View>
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
                    {l.status === 'PENDING' && (
                      <View style={{ flexDirection: 'row', gap: 8 }}>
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
                            setNotice('✅ Leave approved.');
                            loadDashboard();
                          }}
                        >
                          <Text style={styles.convertBtnText}>Approve</Text>
                        </AnimatedButton>
                      </View>
                    )}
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
                            setSubRecs(null);
                            setNotice(`✅ Approved leave & assigned substitute: ${t.fullName}`);
                            loadDashboard();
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
                  <AnimatedButton style={styles.convertBtn} onPress={() => setCreateExamOpen(true)}>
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
                          onPress={() => openAdminEdit('exam', ex)}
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
                              setNotice(`✅ Issued ${r.issuedCount} encrypted QR Hall Tickets for ${ex.name}.`);
                              loadDashboard();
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
                                setNotice(`✅ Locked & published results for ${ex.name}`);
                                loadDashboard();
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
                <Text style={styles.cardTitle}>💳 Fee Invoices, Scholarships & Priority Allocation (Fines ➜ Tuition ➜ Transport)</Text>
                {invoices.length === 0 ? (
                  <Text style={styles.rowMeta}>No fee invoices generated for this branch yet.</Text>
                ) : (
                  invoices.map((inv) => (
                    <View key={inv.id} style={styles.rowCard}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rowTitle}>
                          {inv.invoiceNo} — {inv.studentName} ({inv.rollNumber})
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

            {activeTab === 'cms' && (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>📢 Branch Announcements & CMS Banners</Text>
                <TextInput
                  style={styles.input}
                  placeholder="Announcement Title..."
                  value={cmsTitle}
                  onChangeText={setCmsTitle}
                />
                <TextInput
                  style={[styles.input, { marginTop: 8, height: 70 }]}
                  placeholder="Announcement Details..."
                  multiline
                  value={cmsBody}
                  onChangeText={setCmsBody}
                />
                <AnimatedButton
                  style={[styles.convertBtn, { alignSelf: 'flex-start', marginTop: 10, marginBottom: 16 }]}
                  onPress={async () => {
                    if (!cmsTitle.trim() || !cmsBody.trim()) return;
                    await api.createBranchCms({ title: cmsTitle, body: cmsBody, category: 'ANNOUNCEMENT' });
                    setCmsTitle('');
                    setCmsBody('');
                    setNotice('✅ Published branch announcement.');
                    loadDashboard();
                  }}
                >
                  <Text style={styles.convertBtnText}>Publish Announcement ➜</Text>
                </AnimatedButton>

                {cmsList.map((c) => (
                  <View key={c.id} style={styles.rowCard}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{c.title}</Text>
                      <Text style={styles.rowMeta}>{c.body}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => openAdminEdit('cms', c)}>
                        <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.smallOutlineBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                        onPress={() => setAdminDeleteTarget({ type: 'cms', id: c.id, label: c.title })}
                      >
                        <Text style={[styles.smallOutlineText, { color: '#DC2626' }]}>🗑️</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {activeTab === 'library' && <LibraryWorkspace mode="admin" />}

            {activeTab === 'transport' && (
              <TransportWorkspace mode={portalUser?.role === 'DRIVER' ? 'driver' : 'admin'} />
            )}

            {activeTab === 'hostel' && <HostelWorkspace mode="admin" />}

            {activeTab === 'ptm' && <CommsPtmWorkspace mode="admin" />}

            {activeTab === 'notices' && <CommsPtmWorkspace mode="admin" />}

            {activeTab === 'copilot' && (
              <View style={styles.card}>
                <Text style={sAdminCopilotTitle}>🤖 Ask Your Campus (Admin Copilot)</Text>
                <Text style={styles.rowMeta}>
                  Run plain-English read-only queries across Attendance, Fees, Library & Transport, then send previewed Bulk DLT reminders.
                </Text>
                <TextInput
                  style={[styles.input, { marginTop: 10 }]}
                  value={copilotQuery}
                  onChangeText={setCopilotQuery}
                  placeholder="Ask a question..."
                />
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
                branchInfo={branchInfo}
                applications={applications}
                kpis={kpis}
                onNotify={setNotice}
                onReload={loadDashboard}
                onNavigate={navigateTo}
              />
            )}

            {activeTab === 'placement' && (
              <Sprint7Workspace mode="admin" defaultSection="placement" />
            )}
          </View>
      )}

      {/* Branch Admin Unified Edit Modal */}
      <Modal visible={Boolean(adminEditTarget)} transparent animationType="fade" onRequestClose={() => setAdminEditTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>✏️ Edit {adminEditTarget?.type?.toUpperCase()}</Text>
            <TextInput style={styles.input} value={aeField1} onChangeText={setAeField1} placeholder="Primary value..." />
            <TextInput style={[styles.input, { marginTop: 10 }]} value={aeField2} onChangeText={setAeField2} placeholder="Secondary value..." />
            {adminEditTarget?.type === 'fee' && (
              <TextInput style={[styles.input, { marginTop: 10 }]} value={aeReason} onChangeText={setAeReason} placeholder="Mandatory adjustment reason..." />
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton style={styles.convertBtn} onPress={handleSaveAdminEdit}>
                <Text style={styles.convertBtnText}>Save Changes</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setAdminEditTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Attendance Override Modal (Mandatory Reason) */}
      <Modal visible={Boolean(overrideTarget)} transparent animationType="fade" onRequestClose={() => setOverrideTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 440, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>📅 Override Attendance — {overrideTarget?.studentName}</Text>
            <Text style={styles.rowMeta}>Current: {overrideTarget?.status} → Switching to {overrideTarget?.status === 'PRESENT' ? 'ABSENT' : 'PRESENT'}</Text>
            <TextInput
              style={[styles.input, { marginTop: 10 }]}
              value={overrideReason}
              onChangeText={setOverrideReason}
              placeholder="Mandatory logged reason (e.g. Medical leave approved)..."
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  if (!overrideReason.trim()) {
                    setNotice('⚠️ Override reason is required.');
                    return;
                  }
                  const next = overrideTarget.status === 'PRESENT' ? 'ABSENT' : 'PRESENT';
                  await api.overrideAttendance(overrideTarget.id, next);
                  setNotice(`✅ Overrode ${overrideTarget.studentName} to ${next} (Reason: ${overrideReason.trim()})`);
                  setOverrideTarget(null);
                  loadDashboard();
                }}
              >
                <Text style={styles.convertBtnText}>Confirm Override</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setOverrideTarget(null)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Create Exam Modal */}
      <Modal visible={createExamOpen} transparent animationType="fade" onRequestClose={() => setCreateExamOpen(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 480, maxHeight: '85%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>🎓 + Create Exam</Text>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              <TextInput style={styles.input} value={ceName} onChangeText={setCeName} placeholder="Exam Name * (e.g. Term 2 Final Assessment)" />
              <TextInput style={styles.input} value={ceType} onChangeText={setCeType} placeholder="Exam Type (TERM / UNIT / MIDTERM)" />
              <TextInput style={styles.input} value={ceClass} onChangeText={setCeClass} placeholder="Class / Course * (e.g. Grade 10)" />
              <TextInput style={styles.input} value={ceDate} onChangeText={setCeDate} placeholder="Exam Date * (YYYY-MM-DD)" />
              <TextInput style={styles.input} value={ceMaxMarks} onChangeText={setCeMaxMarks} placeholder="Max Marks (e.g. 100)" keyboardType="numeric" />
              <TextInput style={styles.input} value={ceSubjects} onChangeText={setCeSubjects} placeholder="Subjects (comma-separated)" />
            </ScrollView>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  if (!ceName.trim() || !ceClass.trim() || !ceDate.trim()) {
                    setNotice('⚠️ Exam Name, Class/Course, and Exam Date are required.');
                    return;
                  }
                  try {
                    await api.createBranchExam({
                      name: ceName.trim(),
                      examType: ceType.trim() || 'TERM',
                      classOrCourse: ceClass.trim(),
                      examDate: ceDate.trim(),
                      maxMarks: Number(ceMaxMarks) || 100,
                      subjects: ceSubjects
                    });
                    setNotice(`✅ Created exam ${ceName.trim()}`);
                    setCeName('');
                    setCreateExamOpen(false);
                    loadDashboard();
                  } catch (e: any) {
                    setNotice(`⚠️ ${e.message || 'Failed to create exam.'}`);
                  }
                }}
              >
                <Text style={styles.convertBtnText}>Create Exam</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.smallOutlineBtn} onPress={() => setCreateExamOpen(false)}>
                <Text style={styles.smallOutlineText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Apply Scholarship Modal */}
      <Modal visible={Boolean(scholarshipTarget)} transparent animationType="fade" onRequestClose={() => setScholarshipTarget(null)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 }}>
          <View style={{ width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }}>
            <Text style={styles.cardTitle}>🎓 Apply Scholarship — {scholarshipTarget?.invoiceNo}</Text>
            <TextInput style={[styles.input, { marginBottom: 10 }]} value={schType} onChangeText={setSchType} placeholder="Scholarship Type" />
            <TextInput style={styles.input} value={schAmount} onChangeText={setSchAmount} placeholder="Amount (₹)" keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  try {
                    const amt = Number(schAmount) || 0;
                    await api.applyScholarship(scholarshipTarget.id, amt);
                    setNotice(`✅ Applied ₹${amt} ${schType} to ${scholarshipTarget.invoiceNo}`);
                    setScholarshipTarget(null);
                    loadDashboard();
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
            <TextInput style={[styles.input, { marginBottom: 10 }]} value={payAmount} onChangeText={setPayAmount} placeholder="Payment Amount (₹)" keyboardType="numeric" />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
              {(['Cash', 'UPI', 'Cheque'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.smallOutlineBtn, payMode === m && { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' }]}
                  onPress={() => setPayMode(m)}
                >
                  <Text style={[styles.smallOutlineText, payMode === m && { color: '#FFFFFF' }]}>{m}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput style={styles.input} value={payRef} onChangeText={setPayRef} placeholder="Reference / UTR / Cheque No." />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton
                style={styles.convertBtn}
                onPress={async () => {
                  try {
                    const amt = Number(payAmount) || 0;
                    const res = await api.recordBranchFeePayment(paymentTarget.id, amt);
                    setNotice(
                      `✅ Paid ₹${amt} via ${payMode} (Allocated -> Fines: ₹${res.transaction.allocatedToFines}, Tuition: ₹${res.transaction.allocatedToTuition}, Transport: ₹${res.transaction.allocatedToTransport})`
                    );
                    setPaymentTarget(null);
                    loadDashboard();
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
  contentWrap: { maxWidth: 1200, width: '100%', alignSelf: 'center', gap: 16 },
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
  input: { borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, fontSize: 13, backgroundColor: '#FFFFFF' }
});
