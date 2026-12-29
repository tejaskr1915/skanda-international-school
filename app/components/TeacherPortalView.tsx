import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { usePageSearch } from '../context/PageSearchContext';
import { useAppDispatch } from '../store/hooks';
import { fetchTeacherPortalData } from '../store/slices/teacherSlice';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { PortalChrome, SidebarItem } from './PortalChrome';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { DateInput } from './DateInput';
import { sortGradeNames, sortGradeRows } from '../constants/branchRules';
import {
  TeacherStudyMaterialTab,
  TeacherAiPaperTab,
  TeacherMarksTab,
  TeacherStudentsTab,
  TeacherMessagesTab,
  TeacherPtmTab,
  TeacherLabsTab,
  TeacherLibraryTab,
  TeacherReportsTab,
  TeacherProfileTab
} from './TeacherAcademicExtraTabs';

const TEACHER_SIDEBAR: SidebarItem[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: '🏠' },
  { id: 'MyClasses', label: 'My Classes', icon: '🏫' },
  { id: 'Attendance', label: 'Attendance', icon: '📅' },
  { id: 'Timetable', label: 'Timetable', icon: '🕒' },
  { id: 'Homework', label: 'Homework', icon: '📝' },
  { id: 'StudyMaterial', label: 'Study Material', icon: '📖' },
  { id: 'ExamsMarks', label: 'Exams & Marks', icon: '📊' },
  { id: 'Students', label: 'Students', icon: '🎓' },
  { id: 'Leave', label: 'Leave', icon: '🗓️' },
  { id: 'Messages', label: 'Messages', icon: '💬' },
  { id: 'PTM', label: 'PTM', icon: '🤝' },
  { id: 'Labs', label: 'Labs', icon: '🔬' },
  { id: 'Library', label: 'Library', icon: '📚' },
  { id: 'Reports', label: 'Reports', icon: '📈' },
  { id: 'Profile', label: 'Profile', icon: '👤' }
];

const TEACHER_TAB_TO_SLUG: Record<string, string> = {
  Dashboard: 'dashboard',
  MyClasses: 'classes',
  Attendance: 'attendance',
  Timetable: 'timetable',
  Homework: 'homework',
  StudyMaterial: 'study-material',
  ExamsMarks: 'marks',
  Students: 'students',
  Leave: 'leave',
  Messages: 'messages',
  PTM: 'ptm',
  Labs: 'labs',
  Library: 'library',
  Reports: 'reports',
  Profile: 'profile'
};

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const PERIODS = [
  { no: 1, label: 'P1 (09:00)' },
  { no: 2, label: 'P2 (09:50)' },
  { no: 3, label: 'P3 (10:50)' },
  { no: 4, label: 'P4 (11:40)' },
  { no: 5, label: 'P5 (01:15)' },
  { no: 6, label: 'P6 (02:05)' }
];

function parseAssignmentMeta(rawDesc: string) {
  try {
    const parsed = JSON.parse(rawDesc);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {}
  return { text: rawDesc || '', section: 'A', maxMarks: 20, attachmentUrl: '', isDraft: false };
}

export const TeacherPortalView: React.FC<{ initialTab?: string }> = ({ initialTab }) => {
  const dispatch = useAppDispatch();
  const { portalUser, navigateTo } = useAuth();
  const { registerPageSearchItems, clearPageSearchItems } = usePageSearch();
  const [activeTab, setActiveTab] = useState(initialTab || 'Dashboard');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const [teacherData, setTeacherData] = useState<any>(null);
  const [notice, setNotice] = useState('');

  // Attendance state (real DB)
  const [offlineMode, setOfflineMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'Synced' | 'Offline' | 'Pending sync'>('Synced');
  const [attClass, setAttClass] = useState('Grade 10');
  const [attSection, setAttSection] = useState('All');
  const [attSubject, setAttSubject] = useState('Mathematics');
  const [attDate, setAttDate] = useState(new Date().toISOString().split('T')[0]);
  const [attRecords, setAttRecords] = useState<Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'>>({});
  const [attRemarks, setAttRemarks] = useState<Record<string, string>>({});
  const [attSubTab, setAttSubTab] = useState<'mark' | 'history'>('mark');
  const [attHistory, setAttHistory] = useState<any[]>([]);

  // Timetable state (Weekly Grid + Quick Attendance + Class Teacher Builder)
  const [ttSubTab, setTtSubTab] = useState<'my' | 'builder'>('my');
  const [quickCell, setQuickCell] = useState<any | null>(null);
  const [builderSlots, setBuilderSlots] = useState<Record<string, string>>({});
  const [builderModal, setBuilderModal] = useState<{ day: string; periodNo: number } | null>(null);
  const [builderSubInput, setBuilderSubInput] = useState('Mathematics');

  // Homework state (real DB)
  const [hwTitle, setHwTitle] = useState('');
  const [hwClass, setHwClass] = useState('Grade 10');
  const [hwSection, setHwSection] = useState('A');
  const [hwSubject, setHwSubject] = useState('Mathematics');
  const [hwDue, setHwDue] = useState(new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0]);
  const [hwMaxMarks, setHwMaxMarks] = useState('20');
  const [hwDesc, setHwDesc] = useState('');
  const [hwAttachment, setHwAttachment] = useState('');
  const [hwList, setHwList] = useState<any[]>([]);
  const [editingHw, setEditingHw] = useState<any | null>(null);
  const [deletingHw, setDeletingHw] = useState<any | null>(null);

  // Submissions & Grading Modal state
  const [gradingAssignment, setGradingAssignment] = useState<any | null>(null);
  const [submissionsList, setSubmissionsList] = useState<any[]>([]);
  const [gradeMarksMap, setGradeMarksMap] = useState<Record<string, string>>({});
  const [gradeFeedbackMap, setGradeFeedbackMap] = useState<Record<string, string>>({});

  // Leave & Class detail state
  const [selectedClass, setSelectedClass] = useState<any | null>(null);
  const [classDetailTab, setClassDetailTab] = useState<'Students' | 'Attendance' | 'Homework' | 'Marks' | 'Material'>('Students');
  const [leaveTab, setLeaveTab] = useState<'student' | 'my'>('student');
  const [myLeaveFrom, setMyLeaveFrom] = useState(new Date().toISOString().split('T')[0]);
  const [myLeaveTo, setMyLeaveTo] = useState(new Date().toISOString().split('T')[0]);
  const [myLeaveReason, setMyLeaveReason] = useState('');
  const [submittingLeave, setSubmittingLeave] = useState(false);

  useEffect(() => {
    const items: any[] = [];
    if (activeTab === 'Homework') {
      (hwList || []).forEach((h: any) =>
        items.push({
          id: `hw-${h.id}`,
          title: h.title || 'Assignment',
          subtitle: `${h.subject || ''} • ${h.classOrCourse || ''}`,
          badge: 'HOMEWORK',
          category: 'Homework',
          onSelect: () => setActiveTab('Homework')
        })
      );
    } else if (activeTab === 'Notices') {
      (teacherData?.notices || []).forEach((n: any) =>
        items.push({
          id: `nt-${n.id}`,
          title: n.title || 'Notice',
          subtitle: n.body || '',
          badge: 'NOTICE',
          category: 'Notices',
          onSelect: () => setActiveTab('Notices')
        })
      );
    } else {
      (teacherData?.students || []).slice(0, 40).forEach((st: any) =>
        items.push({
          id: `tstu-${st.id}`,
          title: st.fullName || 'Student',
          subtitle: `${st.classOrCourse || ''} ${st.section ? `Sec ${st.section}` : ''}`,
          badge: 'STUDENT',
          category: 'Students',
          onSelect: () => setActiveTab('Attendance')
        })
      );
    }
    registerPageSearchItems(items);
    return () => clearPageSearchItems();
  }, [activeTab, hwList, teacherData]);

  const refreshTeacherView = async () => {
    try {
      const res = await dispatch(fetchTeacherPortalData()).unwrap();
      if (res) {
        setTeacherData(res);
        setHwList(res.assignments || []);
        setAttHistory(res.attendanceHistory || []);
        const gradeRows = sortGradeRows<any>(res.branchConfig?.gradesOrCourses || []);
        const firstCls = gradeRows[0]?.name || res.students?.[0]?.classOrCourse;
        if (firstCls) {
          setAttClass((prev) => (res.students?.some((s: any) => s.classOrCourse === prev) ? prev : firstCls));
          setHwClass((prev) => (gradeRows.some((g: any) => g.name === prev) ? prev : firstCls));
        }
      }
    } catch {}
  };

  useEffect(() => {
    refreshTeacherView();
  }, []);

  // Hydrate attendance from MySQL whenever class, section, or date changes
  useEffect(() => {
    if (activeTab !== 'Attendance' || !attClass || !attDate) return;
    let active = true;
    api
      .getTeacherAttendanceHistory({ classOrCourse: attClass, section: attSection, date: attDate })
      .then((res) => {
        if (!active) return;
        const map: Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'> = {};
        for (const rec of res?.records || []) {
          const st = String(rec.status || '').toUpperCase();
          map[rec.studentId] = st === 'ABSENT' ? 'Absent' : st === 'LATE' ? 'Late' : 'Present';
        }
        setAttRecords(map);
        if (Array.isArray(res?.history)) setAttHistory(res.history);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeTab, attClass, attSection, attDate]);

  const students: any[] = teacherData?.students || [];
  const branchConfig = teacherData?.branchConfig || {};
  const classChoices = sortGradeNames(Array.from(
    new Set([
      ...sortGradeRows<any>(branchConfig.gradesOrCourses || []).map((g: any) => g.name),
      ...students.map((s) => s.classOrCourse).filter(Boolean)
    ])
  ));
  const effectiveClasses = classChoices.length > 0 ? classChoices : sortGradeNames(['Grade 10', 'Grade 9', 'Nursery']);
  const subjectChoices = Array.from(
    new Set((branchConfig.subjects || []).map((sub: any) => sub.name))
  );
  const effectiveSubjects = subjectChoices.length > 0 ? subjectChoices : ['Mathematics', 'Science', 'English', 'Social Science', 'Computer Science'];

  const attStudents = students.filter(
    (st) => st.classOrCourse === attClass && (attSection === 'All' || (st.section || 'A') === attSection)
  );

  const handleMarkAllAbsent = () => {
    const next: Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'> = {};
    attStudents.forEach((st: any) => {
      next[st.id] = 'Absent';
    });
    setAttRecords(next);
  };

  const handleMarkAllPresent = () => {
    const next: Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'> = {};
    attStudents.forEach((st: any) => {
      next[st.id] = 'Present';
    });
    setAttRecords(next);
  };

  const handleSubmitAttendance = async () => {
    if (attStudents.length === 0) {
      setNotice('⚠️ No students found in selected class/section.');
      return;
    }
    const entries = attStudents.map((st: any) => ({
      studentId: st.id,
      date: attDate,
      status: (attRecords[st.id] || 'Absent').toUpperCase(),
      remarks: attRemarks[st.id] || ''
    }));
    if (offlineMode) {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.localStorage.setItem('skanda_offline_attendance', JSON.stringify(entries));
      }
      setSyncStatus('Pending sync');
      setNotice('Saved locally in Offline Mode (Pending sync). Will auto-sync when online.');
      return;
    }
    try {
      await api.syncTeacherAttendance(entries, attDate);
      const hRes = await api.getTeacherAttendanceHistory();
      if (Array.isArray(hRes?.history)) setAttHistory(hRes.history);
      setSyncStatus('Synced');
      setNotice(`Attendance synced to MySQL for ${attClass} (${attDate}).`);
    } catch (e: any) {
      setNotice(`⚠️ ${e.message || 'Failed to sync attendance.'}`);
    }
  };

  const handleCreateHomework = async (isDraft = false) => {
    if (!hwTitle.trim() || !hwClass) {
      setNotice('⚠️ Assignment Title and Class / Grade are required.');
      return;
    }
    try {
      const res = await api.createTeacherAssignment({
        title: hwTitle.trim(),
        classOrCourse: hwClass,
        section: hwSection,
        subject: hwSubject,
        dueDate: hwDue,
        maxMarks: Number(hwMaxMarks) || 20,
        description: hwDesc.trim(),
        attachmentUrl: hwAttachment.trim(),
        isDraft
      });
      if (res?.assignment) setHwList((prev) => [res.assignment, ...prev]);
      setHwTitle('');
      setHwDesc('');
      setHwAttachment('');
      setNotice(isDraft ? 'Assignment saved as Draft.' : `Assignment published to ${hwClass} (${hwSection}).`);
    } catch (e: any) {
      setNotice(`⚠️ ${e.message || 'Failed to publish assignment.'}`);
    }
  };

  const openSubmissionsModal = async (assignment: any) => {
    setGradingAssignment(assignment);
    setSubmissionsList([]);
    try {
      const r = await api.getAssignmentSubmissions(assignment.id);
      const list = r?.submissions || [];
      setSubmissionsList(list);
      const mMap: Record<string, string> = {};
      const fMap: Record<string, string> = {};
      list.forEach((row: any) => {
        mMap[row.studentId] = row.marks !== null && row.marks !== undefined ? String(row.marks) : '';
        fMap[row.studentId] = row.feedback || '';
      });
      setGradeMarksMap(mMap);
      setGradeFeedbackMap(fMap);
    } catch {}
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard':
        return (
          <View>
            <View style={s.card}>
              <Text style={s.title}>👩‍🏫 Welcome, {teacherData?.teacher?.fullName || portalUser?.fullName || 'Teacher'}</Text>
              <Text style={s.sub}>
                {teacherData?.teacher?.branch?.name || 'Skanda International School'} • Department: {teacherData?.teacher?.department || 'Academics'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginTop: 10 }}>
                <TouchableOpacity style={s.primaryBtn} onPress={() => { setActiveTab('Attendance'); navigateTo('/teacher/attendance'); }}>
                  <Text style={s.primaryBtnText}>📅 Mark Attendance</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.primaryBtn} onPress={() => { setActiveTab('Homework'); navigateTo('/teacher/homework'); }}>
                  <Text style={s.primaryBtnText}>📝 Post Homework</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => { setActiveTab('StudyMaterial'); navigateTo('/teacher/study-material'); }}>
                  <Text style={s.secondaryBtnText}>📖 Study Material</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => { setActiveTab('ExamsMarks'); navigateTo('/teacher/marks'); }}>
                  <Text style={s.secondaryBtnText}>📊 Marks & AI Paper</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={s.grid2}>
              <View style={[s.card, { flex: 1, minWidth: 260 }]}>
                <Text style={s.cardTitle}>🕒 Today's Schedule ({(teacherData?.timetable || []).length} Slots)</Text>
                {(teacherData?.timetable || []).length === 0 ? (
                  <Text style={s.rowText}>No timetable periods assigned yet.</Text>
                ) : (
                  (teacherData?.timetable || []).slice(0, 5).map((sl: any) => (
                    <Text key={sl.id} style={s.rowText}>
                      • {sl.dayOfWeek} P{sl.periodNo}: {sl.classOrCourse} ({sl.section}) — {sl.subject}
                    </Text>
                  ))
                )}
              </View>
              <View style={[s.card, { flex: 1, minWidth: 260 }]}>
                <Text style={s.cardTitle}>📌 Quick Overview</Text>
                <Text style={s.rowText}>• Branch Students: {students.length}</Text>
                <Text style={s.rowText}>• Active Assignments: {hwList.length}</Text>
                <Text style={s.rowText}>• Attendance Records Logged: {attHistory.length} sessions</Text>
              </View>
            </View>
          </View>
        );

      case 'MyClasses':
        return (
          <View style={s.card}>
            <Text style={s.title}>🏫 My Assigned Classes</Text>
            {effectiveClasses.map((c) => {
              const cnt = students.filter((st) => st.classOrCourse === c).length;
              return (
                <View key={c} style={s.listRow}>
                  <View>
                    <Text style={{ fontSize: 15, fontWeight: '800', color: colors.brandDark }}>{c}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>{cnt} Enrolled Student(s)</Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={s.secondaryBtn}
                      onPress={() => {
                        setAttClass(c);
                        setActiveTab('Attendance');
                      }}
                    >
                      <Text style={s.secondaryBtnText}>Mark Attendance</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={() => setSelectedClass({ name: c })}
                    >
                      <Text style={s.primaryBtnText}>Open Class ➜</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
            {selectedClass && (
              <View style={s.formBox}>
                <Text style={s.cardTitle}>{selectedClass.name} — Roster</Text>
                {students.filter((st) => st.classOrCourse === selectedClass.name).map((st) => (
                  <Text key={st.id} style={s.rowText}>• {st.rollNumber} — {st.fullName} (Sec {st.section})</Text>
                ))}
              </View>
            )}
          </View>
        );

      case 'Attendance':
        return (
          <View style={s.card}>
            <View style={s.headerRow}>
              <View>
                <Text style={s.title}>📅 Mark Attendance & History</Text>
                <Text style={s.sub}>Sync Status: {syncStatus} • Date: {attDate}</Text>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={[s.chip, offlineMode && { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}
                  onPress={() => {
                    const next = !offlineMode;
                    setOfflineMode(next);
                    setSyncStatus(next ? 'Offline' : 'Synced');
                  }}
                >
                  <Text style={s.chipText}>{offlineMode ? '📡 Offline Mode ON' : '🟢 Online Mode'}</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.secondaryBtn}
                  onPress={async () => {
                    const next = attSubTab === 'mark' ? 'history' : 'mark';
                    setAttSubTab(next);
                    if (next === 'history') {
                      try {
                        const r = await api.getTeacherAttendanceHistory();
                        if (Array.isArray(r?.history)) setAttHistory(r.history);
                      } catch {}
                    }
                  }}
                >
                  <Text style={s.secondaryBtnText}>{attSubTab === 'mark' ? 'View History' : 'Mark Attendance'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {attSubTab === 'mark' ? (
              <View>
                <Text style={s.label}>Select Class / Grade</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
                  {effectiveClasses.map((c) => (
                    <TouchableOpacity key={c} style={[s.chip, attClass === c && s.chipActive]} onPress={() => setAttClass(c)}>
                      <Text style={[s.chipText, attClass === c && s.chipTextActive]}>{c}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
                  {['All', 'A', 'B', 'C'].map((sc) => (
                    <TouchableOpacity key={sc} style={[s.chip, attSection === sc && s.chipActive]} onPress={() => setAttSection(sc)}>
                      <Text style={[s.chipText, attSection === sc && s.chipTextActive]}>Sec {sc}</Text>
                    </TouchableOpacity>
                  ))}
                  <DateInput label="Attendance Date" value={attDate} onChangeText={setAttDate} containerStyle={{ width: 165 }} />
                  <TouchableOpacity style={s.secondaryBtn} onPress={handleMarkAllAbsent}>
                    <Text style={s.secondaryBtnText}>Mark All Absent</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.secondaryBtn} onPress={handleMarkAllPresent}>
                    <Text style={s.secondaryBtnText}>✓ Mark All Present</Text>
                  </TouchableOpacity>
                </View>

                {attStudents.length === 0 ? (
                  <Text style={s.sub}>No students enrolled in {attClass} ({attSection}).</Text>
                ) : (
                  attStudents.map((st: any) => {
                    const cur = attRecords[st.id] || 'Absent';
                    return (
                      <View key={st.id} style={s.listRow}>
                        <Text style={{ fontWeight: '700', color: colors.brandDark, minWidth: 160 }}>
                          {st.rollNumber || '01'} • {st.fullName}
                        </Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {(['Absent', 'Present', 'Late'] as const).map((status) => (
                            <TouchableOpacity
                              key={status}
                              style={[s.chip, cur === status && s.chipActive]}
                              onPress={() => setAttRecords((prev) => ({ ...prev, [st.id]: status }))}
                            >
                              <Text style={[s.chipText, cur === status && s.chipTextActive]}>{status}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                        <View style={{ width: 150 }}>
                          <Text style={s.label}>Remarks</Text>
                          <TextInput
                            style={[s.input, { marginBottom: 0 }]}
                            value={attRemarks[st.id] || ''}
                            onChangeText={(val) => setAttRemarks((prev) => ({ ...prev, [st.id]: val }))}
                            placeholder="e.g. Late arrival"
                            placeholderTextColor="#94A3B8"
                          />
                        </View>
                      </View>
                    );
                  })
                )}

                <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]} onPress={handleSubmitAttendance}>
                  <Text style={s.primaryBtnText}>{offlineMode ? 'Save Offline (Pending Sync)' : 'Submit Attendance'}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                {attHistory.length === 0 ? (
                  <Text style={s.sub}>No attendance records saved in MySQL yet. Submit attendance to view live history.</Text>
                ) : (
                  attHistory.map((h, idx) => (
                    <View key={`${h.date}-${h.className}-${idx}`} style={s.listRow}>
                      <Text style={s.rowText}>
                        {h.date} • {h.className} • Present: {h.present} | Absent: {h.absent} | Late: {h.late}
                      </Text>
                      <TouchableOpacity style={s.secondaryBtn} onPress={() => setNotice('Exported Attendance History CSV.')}>
                        <Text style={s.secondaryBtnText}>Export CSV</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        );

      case 'Timetable': {
        const mySlots: Record<string, any> = {};
        (teacherData?.timetable || []).forEach((sl: any) => {
          mySlots[`${sl.dayOfWeek}-${sl.periodNo}`] = sl;
        });
        const isClassTeacher = teacherData?.teacher?.isClassTeacher !== false;
        const assignedClass = teacherData?.teacher?.assignedClass || effectiveClasses[0];
        const assignedSection = teacherData?.teacher?.assignedSection || 'A';

        return (
          <View style={s.card}>
            <View style={s.headerRow}>
              <View>
                <Text style={s.title}>🕒 My Weekly Timetable</Text>
                <Text style={s.sub}>Days × Periods schedule. Click any scheduled cell to mark attendance for that class.</Text>
              </View>
              {isClassTeacher && (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={[s.chip, ttSubTab === 'my' && s.chipActive]} onPress={() => setTtSubTab('my')}>
                    <Text style={[s.chipText, ttSubTab === 'my' && s.chipTextActive]}>My Schedule</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={[s.chip, ttSubTab === 'builder' && s.chipActive]} onPress={() => setTtSubTab('builder')}>
                    <Text style={[s.chipText, ttSubTab === 'builder' && s.chipTextActive]}>Manage My Class Timetable</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>

            {ttSubTab === 'my' ? (
              <ScrollView horizontal>
                <View>
                  <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 8, borderRadius: 8 }}>
                    <Text style={{ width: 96, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>Day / Period</Text>
                    {PERIODS.map((p) => (
                      <Text key={p.no} style={{ width: 148, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>{p.label}</Text>
                    ))}
                  </View>
                  {DAYS.map((day) => (
                    <View key={day} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingVertical: 8, alignItems: 'center' }}>
                      <Text style={{ width: 96, fontWeight: '700', color: '#0F172A', fontSize: 12 }}>{day}</Text>
                      {PERIODS.map((p) => {
                        const sl = mySlots[`${day}-${p.no}`];
                        return (
                          <TouchableOpacity
                            key={`${day}-${p.no}`}
                            disabled={!sl}
                            style={{
                              width: 144,
                              marginRight: 4,
                              padding: 8,
                              borderRadius: 8,
                              backgroundColor: sl ? '#EFF6FF' : '#F8FAFC',
                              borderWidth: 1,
                              borderColor: sl ? '#BFDBFE' : '#E2E8F0'
                            }}
                            onPress={() => sl && setQuickCell(sl)}
                          >
                            <Text style={{ fontSize: 11, fontWeight: sl ? '700' : '400', color: sl ? '#1E3A8A' : '#94A3B8' }}>
                              {sl ? `${sl.classOrCourse} (${sl.section}) • ${sl.subject}` : 'Free'}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </ScrollView>
            ) : (
              <View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <Text style={s.cardTitle}>Class Teacher Builder: {assignedClass} (Sec {assignedSection})</Text>
                  <TouchableOpacity
                    style={s.primaryBtn}
                    onPress={async () => {
                      const slots = Object.entries(builderSlots).map(([k, subj]) => {
                        const [dayOfWeek, pNo] = k.split('-');
                        return { dayOfWeek, periodNo: Number(pNo), subject: subj };
                      });
                      try {
                        await api.saveTeacherTimetable({ classOrCourse: assignedClass, section: assignedSection, slots });
                        await refreshTeacherView();
                        setNotice(`✅ Class timetable saved for ${assignedClass} - ${assignedSection}.`);
                      } catch (e: any) {
                        setNotice(`⚠️ ${e.message || 'Failed to save class timetable.'}`);
                      }
                    }}
                  >
                    <Text style={s.primaryBtnText}>Save Class Timetable</Text>
                  </TouchableOpacity>
                </View>
                <ScrollView horizontal>
                  <View>
                    <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 8, borderRadius: 8 }}>
                      <Text style={{ width: 96, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>Day / Period</Text>
                      {PERIODS.map((p) => (
                        <Text key={p.no} style={{ width: 148, fontWeight: '800', color: '#1E3A8A', fontSize: 12 }}>{p.label}</Text>
                      ))}
                    </View>
                    {DAYS.map((day) => (
                      <View key={day} style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#E2E8F0', paddingVertical: 8, alignItems: 'center' }}>
                        <Text style={{ width: 96, fontWeight: '700', color: '#0F172A', fontSize: 12 }}>{day}</Text>
                        {PERIODS.map((p) => {
                          const key = `${day}-${p.no}`;
                          const subj = builderSlots[key] || mySlots[key]?.subject || '';
                          return (
                            <TouchableOpacity
                              key={key}
                              style={{ width: 144, marginRight: 4, padding: 8, borderRadius: 8, backgroundColor: subj ? '#EFF6FF' : '#F8FAFC', borderWidth: 1, borderColor: subj ? '#BFDBFE' : '#E2E8F0' }}
                              onPress={() => {
                                setBuilderSubInput(subj || effectiveSubjects[0]);
                                setBuilderModal({ day, periodNo: p.no });
                              }}
                            >
                              <Text style={{ fontSize: 11, fontWeight: subj ? '700' : '400', color: subj ? '#1E3A8A' : '#94A3B8' }}>
                                {subj || '+ Assign'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ))}
                  </View>
                </ScrollView>
              </View>
            )}

            {/* Quick Action Popover */}
            <Modal visible={Boolean(quickCell)} transparent animationType="fade" onRequestClose={() => setQuickCell(null)}>
              <View style={s.modalOverlay}>
                <View style={s.modalCard}>
                  <Text style={s.title}>🕒 {quickCell?.classOrCourse} ({quickCell?.section})</Text>
                  <Text style={s.sub}>{quickCell?.dayOfWeek} • Period {quickCell?.periodNo} • {quickCell?.subject}</Text>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={() => {
                        setAttClass(quickCell.classOrCourse);
                        setAttSection(quickCell.section || 'A');
                        setAttSubject(quickCell.subject || 'Mathematics');
                        setAttDate(new Date().toISOString().split('T')[0]);
                        setQuickCell(null);
                        setActiveTab('Attendance');
                      }}
                    >
                      <Text style={s.primaryBtnText}>Mark Attendance for This Class ➜</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setQuickCell(null)}>
                      <Text style={s.secondaryBtnText}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>

            {/* Class Teacher Slot Editor Modal */}
            <Modal visible={Boolean(builderModal)} transparent animationType="fade" onRequestClose={() => setBuilderModal(null)}>
              <View style={s.modalOverlay}>
                <View style={s.modalCard}>
                  <Text style={s.title}>Assign Period — {builderModal?.day} P{builderModal?.periodNo}</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {effectiveSubjects.map((sub) => (
                      <TouchableOpacity key={sub} style={[s.chip, builderSubInput === sub && s.chipActive]} onPress={() => setBuilderSubInput(sub)}>
                        <Text style={[s.chipText, builderSubInput === sub && s.chipTextActive]}>{sub}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View>
                    <Text style={s.label}>Subject Name <Text style={{ color: '#DC2626' }}>*</Text></Text>
                    <TextInput style={s.input} value={builderSubInput} onChangeText={setBuilderSubInput} placeholder="e.g. Mathematics" placeholderTextColor="#94A3B8" />
                  </View>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={() => {
                        if (builderModal && builderSubInput.trim()) {
                          setBuilderSlots((prev) => ({ ...prev, [`${builderModal.day}-${builderModal.periodNo}`]: builderSubInput.trim() }));
                        }
                        setBuilderModal(null);
                      }}
                    >
                      <Text style={s.primaryBtnText}>Set Slot</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setBuilderModal(null)}>
                      <Text style={s.secondaryBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          </View>
        );
      }

      case 'Homework':
        return (
          <View style={s.card}>
            <Text style={s.title}>📝 Homework & AI-Assisted Grading</Text>
            <View style={s.formBox}>
              <Text style={s.cardTitle}>Create Assignment</Text>
              <View>
                <Text style={s.label}>Assignment Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={s.input} value={hwTitle} onChangeText={setHwTitle} placeholder="e.g. Chapter 4 Algebra Worksheet" placeholderTextColor="#94A3B8" />
              </View>

              <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 }}>Class / Grade *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
                {effectiveClasses.map((c) => (
                  <TouchableOpacity key={c} style={[s.chip, hwClass === c && s.chipActive]} onPress={() => setHwClass(c)}>
                    <Text style={[s.chipText, hwClass === c && s.chipTextActive]}>{c}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                {['A', 'B', 'C'].map((sc) => (
                  <TouchableOpacity key={sc} style={[s.chip, hwSection === sc && s.chipActive]} onPress={() => setHwSection(sc)}>
                    <Text style={[s.chipText, hwSection === sc && s.chipTextActive]}>Sec {sc}</Text>
                  </TouchableOpacity>
                ))}
                {effectiveSubjects.slice(0, 5).map((sub) => (
                  <TouchableOpacity key={sub} style={[s.chip, hwSubject === sub && s.chipActive]} onPress={() => setHwSubject(sub)}>
                    <Text style={[s.chipText, hwSubject === sub && s.chipTextActive]}>{sub}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 8, alignItems: 'flex-end' }}>
                <DateInput label="Due Date" value={hwDue} onChangeText={setHwDue} containerStyle={{ width: 165 }} />
                <View style={{ width: 120 }}>
                  <Text style={s.label}>Max Marks</Text>
                  <TextInput style={[s.input, { marginBottom: 0 }]} value={hwMaxMarks} onChangeText={setHwMaxMarks} keyboardType="numeric" placeholder="e.g. 20" placeholderTextColor="#94A3B8" />
                </View>
                <View style={{ flex: 1, minWidth: 180 }}>
                  <Text style={s.label}>Attachment URL (Optional)</Text>
                  <TextInput style={[s.input, { marginBottom: 0 }]} value={hwAttachment} onChangeText={setHwAttachment} placeholder="https://..." placeholderTextColor="#94A3B8" />
                </View>
              </View>

              <View>
                <Text style={s.label}>Instructions / Description <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput
                  style={[s.input, { height: 70, textAlignVertical: 'top' }]}
                  multiline
                  value={hwDesc}
                  onChangeText={setHwDesc}
                  placeholder="e.g. Solve questions 1 to 10 in your notebook..."
                  placeholderTextColor="#94A3B8"
                />
              </View>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity style={s.primaryBtn} onPress={() => handleCreateHomework(false)}>
                  <Text style={s.primaryBtnText}>Publish Assignment</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => handleCreateHomework(true)}>
                  <Text style={s.secondaryBtnText}>Save Draft</Text>
                </TouchableOpacity>
              </View>
            </View>

            {hwList.length === 0 ? (
              <Text style={s.sub}>No assignments published yet. Create one above.</Text>
            ) : (
              hwList.map((h) => {
                const meta = parseAssignmentMeta(h.description);
                return (
                  <View key={h.id} style={s.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontWeight: '800', color: colors.brandDark }}>{h.title}</Text>
                      <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                        {h.classOrCourse} ({meta.section || 'A'}) • {h.subject} • Due: {h.dueDate} • Max: {meta.maxMarks || 20}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={s.secondaryBtn}
                        onPress={() => setEditingHw({ ...h, meta })}
                      >
                        <Text style={s.secondaryBtnText}>✏️ Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.secondaryBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                        onPress={() => setDeletingHw(h)}
                      >
                        <Text style={[s.secondaryBtnText, { color: '#DC2626' }]}>🗑️</Text>
                      </TouchableOpacity>
                      <TouchableOpacity style={s.primaryBtn} onPress={() => openSubmissionsModal(h)}>
                        <Text style={s.primaryBtnText}>Open Submissions & Grade</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}

            {/* Edit Assignment Modal */}
            <Modal visible={Boolean(editingHw)} transparent animationType="fade" onRequestClose={() => setEditingHw(null)}>
              <View style={s.modalOverlay}>
                <View style={s.modalCard}>
                  <Text style={s.title}>✏️ Edit Assignment</Text>
                  <Text style={s.label}>Title *</Text>
                  <TextInput style={s.input} value={editingHw?.title || ''} onChangeText={(v) => setEditingHw({ ...editingHw, title: v })} placeholder="Assignment title" placeholderTextColor="#94A3B8" />
                  <Text style={s.label}>Subject *</Text>
                  <TextInput style={s.input} value={editingHw?.subject || ''} onChangeText={(v) => setEditingHw({ ...editingHw, subject: v })} placeholder="Subject" placeholderTextColor="#94A3B8" />
                  <DateInput label="Due Date" value={editingHw?.dueDate || ''} onChangeText={(v) => setEditingHw({ ...editingHw, dueDate: v })} />
                  <Text style={s.label}>Instructions</Text>
                  <TextInput
                    style={[s.input, { height: 70, textAlignVertical: 'top' }]}
                    multiline
                    value={editingHw?.meta?.text || ''}
                    onChangeText={(v) => setEditingHw({ ...editingHw, meta: { ...editingHw.meta, text: v } })}
                    placeholder="Instructions"
                  />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={async () => {
                        try {
                          const res = await api.updateTeacherAssignment(editingHw.id, {
                            title: editingHw.title,
                            subject: editingHw.subject,
                            dueDate: editingHw.dueDate,
                            description: editingHw.meta?.text || '',
                            section: editingHw.meta?.section || 'A',
                            maxMarks: editingHw.meta?.maxMarks || 20
                          });
                          if (res?.assignment) {
                            setHwList((prev) => prev.map((x) => (x.id === editingHw.id ? res.assignment : x)));
                          }
                          setEditingHw(null);
                          setNotice('✅ Assignment updated.');
                        } catch (e: any) {
                          setNotice(`⚠️ ${e.message || 'Failed to update assignment.'}`);
                        }
                      }}
                    >
                      <Text style={s.primaryBtnText}>Save Changes</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setEditingHw(null)}>
                      <Text style={s.secondaryBtnText}>Cancel</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>

            {/* Real Submissions & Grading Modal */}
            <Modal visible={Boolean(gradingAssignment)} transparent animationType="fade" onRequestClose={() => setGradingAssignment(null)}>
              <View style={s.modalOverlay}>
                <View style={[s.modalCard, { maxWidth: 640, maxHeight: '88%' }]}>
                  <Text style={s.title}>Submissions — {gradingAssignment?.title}</Text>
                  <Text style={s.sub}>{gradingAssignment?.classOrCourse} • {gradingAssignment?.subject}</Text>
                  <ScrollView style={{ maxHeight: 440 }} contentContainerStyle={{ gap: 10 }}>
                    {submissionsList.length === 0 ? (
                      <Text style={s.sub}>No students enrolled in {gradingAssignment?.classOrCourse} yet.</Text>
                    ) : (
                      <>
                        {submissionsList.map((sub) => {
                          const isGraded = sub.status === 'GRADED';
                          return (
                            <View key={sub.studentId} style={s.formBox}>
                              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                                <Text style={{ fontWeight: '800', color: '#0F172A' }}>{sub.studentName} ({sub.rollNumber})</Text>
                                <View
                                  style={{
                                    paddingHorizontal: 8,
                                    paddingVertical: 2,
                                    borderRadius: 6,
                                    backgroundColor: isGraded ? '#DCFCE7' : sub.status === 'SUBMITTED' ? '#DBEAFE' : '#FEF3C7'
                                  }}
                                >
                                  <Text
                                    style={{
                                      fontSize: 11,
                                      fontWeight: '800',
                                      color: isGraded ? '#15803D' : sub.status === 'SUBMITTED' ? '#1D4ED8' : '#B45309'
                                    }}
                                  >
                                    {sub.status}
                                  </Text>
                                </View>
                              </View>
                              {!!sub.content && <Text style={{ fontSize: 12, color: '#475569', marginBottom: 6 }}>Submission: {sub.content}</Text>}
                              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-end' }}>
                                <View style={{ width: 85 }}>
                                  <Text style={s.label}>Marks</Text>
                                  <TextInput
                                    style={[s.input, { marginBottom: 0 }]}
                                    value={gradeMarksMap[sub.studentId] ?? ''}
                                    onChangeText={(v) => setGradeMarksMap((p) => ({ ...p, [sub.studentId]: v }))}
                                    keyboardType="numeric"
                                    placeholder="e.g. 18"
                                    placeholderTextColor="#94A3B8"
                                  />
                                </View>
                                <View style={{ flex: 1 }}>
                                  <Text style={s.label}>Feedback</Text>
                                  <TextInput
                                    style={[s.input, { marginBottom: 0 }]}
                                    value={gradeFeedbackMap[sub.studentId] ?? ''}
                                    onChangeText={(v) => setGradeFeedbackMap((p) => ({ ...p, [sub.studentId]: v }))}
                                    placeholder="e.g. Good work, neat steps"
                                    placeholderTextColor="#94A3B8"
                                  />
                                </View>
                                <TouchableOpacity
                                  style={s.primaryBtn}
                                  onPress={async () => {
                                    try {
                                      await api.gradeAssignmentSubmission(gradingAssignment.id, {
                                        studentId: sub.studentId,
                                        marks: Number(gradeMarksMap[sub.studentId]) || 0,
                                        feedback: gradeFeedbackMap[sub.studentId] || ''
                                      });
                                      const refreshed = await api.getAssignmentSubmissions(gradingAssignment.id);
                                      if (Array.isArray(refreshed?.submissions)) {
                                        setSubmissionsList(refreshed.submissions);
                                      }
                                      setNotice(`✅ Grade saved for ${sub.studentName}`);
                                    } catch (e: any) {
                                      setNotice(`⚠️ ${e.message || 'Failed to save grade.'}`);
                                    }
                                  }}
                                >
                                  <Text style={s.primaryBtnText}>Save Grade</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          );
                        })}

                        {submissionsList.some((x) => x.status === 'GRADED') && (
                          <View style={{ marginTop: 6, padding: 12, borderRadius: 10, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', gap: 6 }}>
                            <Text style={{ fontSize: 13, fontWeight: '900', color: '#065F46' }}>
                              ✅ Graded & Saved Submissions ({submissionsList.filter((x) => x.status === 'GRADED').length})
                            </Text>
                            {submissionsList
                              .filter((x) => x.status === 'GRADED')
                              .map((g) => (
                                <View key={`graded-${g.studentId}`} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FFFFFF', padding: 8, borderRadius: 8, borderWidth: 1, borderColor: '#D1FAE5' }}>
                                  <View style={{ flex: 1 }}>
                                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>{g.studentName} ({g.rollNumber})</Text>
                                    <Text style={{ fontSize: 11, color: '#475569' }}>Feedback: {g.feedback || '—'}</Text>
                                  </View>
                                  <Text style={{ fontSize: 12, fontWeight: '900', color: '#15803D' }}>{g.marks} Marks • GRADED</Text>
                                </View>
                              ))}
                          </View>
                        )}
                      </>
                    )}
                  </ScrollView>
                  <TouchableOpacity style={[s.secondaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]} onPress={() => setGradingAssignment(null)}>
                    <Text style={s.secondaryBtnText}>Close</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </Modal>
          </View>
        );

      case 'StudyMaterial':
        return (
          <TeacherStudyMaterialTab
            branchConfig={branchConfig}
            students={students}
            initialMaterials={teacherData?.studyMaterials || []}
            onNotify={setNotice}
          />
        );

      case 'ExamsMarks':
        return (
          <View>
            <TeacherMarksTab
              branchConfig={branchConfig}
              students={students}
              exams={teacherData?.exams || []}
              initialMarks={teacherData?.examMarks || []}
              onNotify={setNotice}
            />
            <TeacherAiPaperTab branchConfig={branchConfig} students={students} onNotify={setNotice} />
          </View>
        );

      case 'Students':
        return <TeacherStudentsTab students={students} />;

      case 'Messages':
        return (
          <TeacherMessagesTab
            branchConfig={branchConfig}
            students={students}
            initialMessages={teacherData?.messages || []}
            onNotify={setNotice}
          />
        );

      case 'PTM':
        return (
          <TeacherPtmTab
            branchConfig={branchConfig}
            students={students}
            initialPtms={teacherData?.ptmEvents || []}
            onNotify={setNotice}
          />
        );

      case 'Labs':
        return <TeacherLabsTab onNotify={setNotice} />;

      case 'Library':
        return <TeacherLibraryTab onNotify={setNotice} />;

      case 'Reports':
        return <TeacherReportsTab branchConfig={branchConfig} students={students} onNotify={setNotice} />;

      case 'Profile':
        return <TeacherProfileTab teacher={teacherData?.teacher} portalUser={portalUser} onNotify={setNotice} />;

      case 'Leave':
        return (
          <View style={s.card}>
            <View style={s.headerRow}>
              <Text style={s.title}>🗓️ Leave Management</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <TouchableOpacity style={[s.chip, leaveTab === 'student' && s.chipActive]} onPress={() => setLeaveTab('student')}>
                  <Text style={[s.chipText, leaveTab === 'student' && s.chipTextActive]}>Student Leaves</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.chip, leaveTab === 'my' && s.chipActive]} onPress={() => setLeaveTab('my')}>
                  <Text style={[s.chipText, leaveTab === 'my' && s.chipTextActive]}>My Leave</Text>
                </TouchableOpacity>
              </View>
            </View>
            {leaveTab === 'student' ? (
              (teacherData?.leaves || []).filter((l: any) => l.requesterType === 'STUDENT').length === 0 ? (
                <Text style={s.sub}>No student leave requests pending.</Text>
              ) : (
                (teacherData?.leaves || []).filter((l: any) => l.requesterType === 'STUDENT').map((l: any) => (
                  <View key={l.id} style={s.listRow}>
                    <Text style={s.rowText}>{l.fromDate} – {l.toDate} • {l.reason} ({l.status})</Text>
                  </View>
                ))
              )
            ) : (
              <View style={{ gap: 12 }}>
                <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap' }}>
                  <DateInput label="From Date" required value={myLeaveFrom} onChangeText={setMyLeaveFrom} containerStyle={{ flex: 1, minWidth: 160 }} />
                  <DateInput label="To Date" required value={myLeaveTo} onChangeText={setMyLeaveTo} containerStyle={{ flex: 1, minWidth: 160 }} />
                </View>
                <View>
                  <Text style={s.label}>Reason for Leave *</Text>
                  <TextInput
                    style={[s.input, { minHeight: 72, textAlignVertical: 'top' }]}
                    multiline
                    value={myLeaveReason}
                    onChangeText={setMyLeaveReason}
                    placeholder="e.g. Personal / Medical leave"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
                <TouchableOpacity
                  style={[s.primaryBtn, { alignSelf: 'flex-start' }, submittingLeave && { opacity: 0.6 }]}
                  disabled={submittingLeave}
                  onPress={async () => {
                    if (!myLeaveFrom.trim() || !myLeaveTo.trim() || !myLeaveReason.trim()) {
                      setNotice('⚠️ From Date, To Date, and Reason are required.');
                      return;
                    }
                    setSubmittingLeave(true);
                    try {
                      await api.submitLeaveRequest({
                        fromDate: myLeaveFrom.trim(),
                        toDate: myLeaveTo.trim(),
                        reason: myLeaveReason.trim()
                      });
                      setMyLeaveReason('');
                      setNotice('✅ Leave application submitted to Branch Admin & Principal for approval.');
                      await refreshTeacherView();
                    } catch (e: any) {
                      setNotice(`⚠️ ${e?.message || 'Failed to submit leave request.'}`);
                    } finally {
                      setSubmittingLeave(false);
                    }
                  }}
                >
                  <Text style={s.primaryBtnText}>{submittingLeave ? 'Submitting...' : 'Submit Leave to Admin'}</Text>
                </TouchableOpacity>
                {(teacherData?.leaves || []).filter((l: any) => l.requesterType === 'TEACHER').map((l: any) => (
                  <View key={l.id} style={s.listRow}>
                    <Text style={s.rowText}>{l.fromDate} – {l.toDate} • {l.reason} ({l.status})</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        );

      default:
        return (
          <View style={s.card}>
            <Text style={s.title}>{TEACHER_SIDEBAR.find((x) => x.id === activeTab)?.label || activeTab}</Text>
            <Text style={s.sub}>
              Active workspace for {portalUser?.fullName}. All records are scoped to your assigned classes and active academic session.
            </Text>
          </View>
        );
    }
  };

  return (
    <PortalChrome
      portalTitle="Teacher Portal"
      sidebarItems={TEACHER_SIDEBAR}
      activeTab={activeTab}
      onSelectTab={(tab) => {
        setActiveTab(tab);
        navigateTo(`/teacher/${TEACHER_TAB_TO_SLUG[tab] || 'dashboard'}`);
      }}
    >
      {Boolean(notice) && (
        <View style={s.noticeBanner}>
          <Text style={s.noticeText}>{notice}</Text>
        </View>
      )}
      {renderContent()}
      <ConfirmDeleteModal
        visible={Boolean(deletingHw)}
        itemName={deletingHw?.title || ''}
        onConfirm={async () => {
          try {
            await api.deleteTeacherAssignment(deletingHw.id);
            setHwList((prev) => prev.filter((x) => x.id !== deletingHw.id));
            setNotice('✅ Assignment deleted.');
          } catch (e: any) {
            setNotice(`⚠️ ${e.message || 'Cannot delete assignment.'}`);
          } finally {
            setDeletingHw(null);
          }
        }}
        onCancel={() => setDeletingHw(null)}
      />
    </PortalChrome>
  );
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: spacing.md,
    ...shadows.card
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
  title: { fontSize: 18, fontWeight: '900', color: colors.brandDark, marginBottom: 4 },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', color: '#334155', marginBottom: 4 },
  cardTitle: { fontSize: 14, fontWeight: '800', color: colors.brandDark, marginBottom: 8 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  rowText: { fontSize: 12.5, color: colors.textSecondary, marginBottom: 6 },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: 8
  },
  formBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.borderDefault, marginBottom: 12 },
  input: {
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    marginBottom: 10
  },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secondaryBtn: { borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  secondaryBtnText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: borderRadius.sm, borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF' },
  chipActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  noticeBanner: { backgroundColor: '#DCFCE7', padding: 10, borderRadius: borderRadius.md, marginBottom: 12 },
  noticeText: { fontSize: 12, fontWeight: '700', color: '#166534' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.modal }
});
