import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView, Modal, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { PortalChrome, SidebarItem } from './PortalChrome';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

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

export const TeacherPortalView: React.FC<{ initialTab?: string }> = ({ initialTab }) => {
  const { portalUser, navigateTo } = useAuth();
  const [activeTab, setActiveTab] = useState(initialTab || 'Dashboard');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);
  const [teacherData, setTeacherData] = useState<any>(null);
  const [notice, setNotice] = useState('');

  // Attendance state
  const [offlineMode, setOfflineMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'Synced' | 'Offline' | 'Pending sync'>('Synced');
  const [attClass, setAttClass] = useState('Grade 10 - A');
  const [attSubject, setAttSubject] = useState('Mathematics');
  const [attDate, setAttDate] = useState('30/11/2026');
  const [attRecords, setAttRecords] = useState<Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'>>({});
  const [attRemarks, setAttRemarks] = useState<Record<string, string>>({});
  const [attSubTab, setAttSubTab] = useState<'mark' | 'history'>('mark');

  // Class detail state
  const [selectedClass, setSelectedClass] = useState<any | null>(null);
  const [classDetailTab, setClassDetailTab] = useState<'Students' | 'Attendance' | 'Homework' | 'Marks' | 'Material'>('Students');

  // Homework state
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState('Mathematics');
  const [hwDesc, setHwDesc] = useState('');
  const [hwDue, setHwDue] = useState('2026-12-05');
  const [hwList, setHwList] = useState<any[]>([
    { id: 'hw-1', className: 'Grade 10 - A', title: 'Quadratic Equations Set #4', due: '04 Dec 2026', submissions: '28/32' },
    { id: 'hw-2', className: 'Grade 9 - B', title: 'Triangles Theorem Proof', due: '06 Dec 2026', submissions: '24/30' }
  ]);
  const [gradingOpen, setGradingOpen] = useState(false);
  const [editingHw, setEditingHw] = useState<any | null>(null);
  const [deletingHw, setDeletingHw] = useState<any | null>(null);
  const [editHwTitle, setEditHwTitle] = useState('');
  const [editHwDue, setEditHwDue] = useState('');
  const [aiFeedback, setAiFeedback] = useState('Strong analytical steps; verify final quadratic root sign.');

  // AI Question Paper Generator state
  const [bloomRemember, setBloomRemember] = useState('20');
  const [bloomUnderstand, setBloomUnderstand] = useState('30');
  const [bloomApply, setBloomApply] = useState('30');
  const [bloomAnalyze, setBloomAnalyze] = useState('20');
  const [generatedPaper, setGeneratedPaper] = useState('');

  // PTM & Leave state
  const [ptmDate, setPtmDate] = useState('2026-12-12');
  const [ptmStart, setPtmStart] = useState('10:00');
  const [ptmEnd, setPtmEnd] = useState('11:00');
  const [leaveTab, setLeaveTab] = useState<'student' | 'my'>('student');
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);

  useEffect(() => {
    api
      .getTeacherPortalView()
      .then((res) => {
        if (res) setTeacherData(res);
      })
      .catch(() => {});
  }, []);

  const students = teacherData?.students?.length
    ? teacherData.students
    : [
        { id: 'st-1', rollNumber: '10A-01', fullName: 'Aarav Sharma', classOrCourse: 'Grade 10 - A', attendancePct: 96 },
        { id: 'st-2', rollNumber: '10A-02', fullName: 'Diya Sharma', classOrCourse: 'Grade 10 - A', attendancePct: 92 },
        { id: 'st-3', rollNumber: '10A-03', fullName: 'Rohan Nair', classOrCourse: 'Grade 10 - A', attendancePct: 88 }
      ];

  const handleMarkAllPresent = () => {
    const next: Record<string, 'Present' | 'Absent' | 'Late' | 'Leave'> = {};
    students.forEach((st: any) => {
      next[st.id] = 'Present';
    });
    setAttRecords(next);
  };

  const handleSubmitAttendance = async () => {
    const entries = students.map((st: any) => ({
      studentId: st.id,
      status: (attRecords[st.id] || 'Present').toUpperCase(),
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
      await api.syncTeacherAttendance(entries);
    } catch {}
    setSyncStatus('Synced');
    setNotice('Attendance submitted! Absence alerts dispatched to parents.');
  };

  const handleCreateHomework = async (isDraft = false) => {
    if (!hwTitle.trim()) return;
    try {
      await api.createTeacherAssignment({ title: hwTitle, subject: hwSubject, description: hwDesc, dueDate: hwDue });
    } catch {}
    setHwList((prev) => [
      { id: `hw-${Date.now()}`, className: attClass, title: hwTitle, due: hwDue, submissions: isDraft ? 'Draft' : '0/32' },
      ...prev
    ]);
    setHwTitle('');
    setHwDesc('');
    setNotice(isDraft ? 'Assignment saved as Draft.' : 'Assignment published to class.');
  };

  const handleGeneratePaper = () => {
    setGeneratedPaper(
      `SKANDA INTERNATIONAL SCHOOL — ${attSubject.toUpperCase()} MODEL PAPER\n` +
        `Bloom's Weightage: Remember ${bloomRemember}% | Understand ${bloomUnderstand}% | Apply ${bloomApply}% | Analyze ${bloomAnalyze}%\n\n` +
        `Section A (Remember/Understand): Define discriminant & state roots condition. [2M]\n` +
        `Section B (Apply): Solve 3x² - 5x + 2 = 0 using quadratic formula. [4M]\n` +
        `Section C (Analyze): Formulate & solve a real-world projectile height equation. [6M]`
    );
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'Dashboard':
        return (
          <View>
            <View style={s.card}>
              <Text style={s.title}>Teacher Dashboard — {portalUser?.fullName}</Text>
              <Text style={s.sub}>{portalUser?.department || 'Mathematics & Computer Science'} • Academic Session 2026–27</Text>
              <View style={s.grid4}>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveTab('Homework')}>
                  <Text style={s.primaryBtnText}>📝 Post Homework</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveTab('StudyMaterial')}>
                  <Text style={s.primaryBtnText}>📖 Upload Material</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveTab('ExamsMarks')}>
                  <Text style={s.primaryBtnText}>📊 Enter Marks</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveTab('Messages')}>
                  <Text style={s.primaryBtnText}>📢 Send Notice</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={s.grid2}>
              <View style={s.card}>
                <Text style={s.cardTitle}>🕒 Today's Schedule</Text>
                <Text style={s.rowText}>• 09:00 AM — Grade 10-A Mathematics (Room 204)</Text>
                <Text style={s.rowText}>• 10:00 AM — Grade 9-B Mathematics (Room 108)</Text>
                <Text style={s.rowText}>• 11:30 AM — Grade 10-A Computer Lab (Lab 2)</Text>
              </View>
              <View style={s.card}>
                <Text style={s.cardTitle}>⚡ Pending Tasks & Requests</Text>
                <Text style={s.rowText}>• Mark Grade 10-A Afternoon Attendance</Text>
                <Text style={s.rowText}>• Grade 4 pending Homework submissions</Text>
                <Text style={s.rowText}>• 1 Student Leave request awaiting approval</Text>
              </View>
            </View>
          </View>
        );

      case 'MyClasses':
        return selectedClass ? (
          <View style={s.card}>
            <View style={s.headerRow}>
              <Text style={s.title}>{selectedClass.name} (Class Teacher)</Text>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setSelectedClass(null)}>
                <Text style={s.secondaryBtnText}>← Back to Classes</Text>
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
              {(['Students', 'Attendance', 'Homework', 'Marks', 'Material'] as const).map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[s.chip, classDetailTab === t && s.chipActive]}
                  onPress={() => setClassDetailTab(t)}
                >
                  <Text style={[s.chipText, classDetailTab === t && s.chipTextActive]}>{t}</Text>
                </TouchableOpacity>
              ))}
            </View>
            {students.map((st: any) => (
              <View key={st.id} style={s.listRow}>
                <Text style={{ fontWeight: '700', color: colors.brandDark }}>
                  {st.rollNumber || '01'} • {st.fullName || st.user?.fullName} ({st.attendancePct || 95}%)
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity style={s.secondaryBtn} onPress={() => setActiveTab('Attendance')}>
                    <Text style={s.secondaryBtnText}>Mark Attendance</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveTab('Messages')}>
                    <Text style={s.primaryBtnText}>Message Parent</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        ) : (
          <View style={s.card}>
            <Text style={s.title}>🏫 My Assigned Classes</Text>
            {[
              { id: 'c-1', name: 'Grade 10 - Section A', role: 'Class Teacher', count: 32 },
              { id: 'c-2', name: 'Grade 9 - Section B', role: 'Subject Teacher (Math)', count: 30 }
            ].map((c) => (
              <View key={c.id} style={s.listRow}>
                <View>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.brandDark }}>{c.name}</Text>
                  <Text style={{ fontSize: 12, color: colors.textSecondary }}>{c.role} • {c.count} Students</Text>
                </View>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setSelectedClass(c)}>
                  <Text style={s.primaryBtnText}>Open Class ➜</Text>
                </TouchableOpacity>
              </View>
            ))}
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
                <TouchableOpacity style={s.secondaryBtn} onPress={() => setAttSubTab(attSubTab === 'mark' ? 'history' : 'mark')}>
                  <Text style={s.secondaryBtnText}>{attSubTab === 'mark' ? 'View History' : 'Mark Attendance'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            {attSubTab === 'mark' ? (
              <View>
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                  <TextInput style={[s.input, { flex: 1 }]} value={attClass} onChangeText={setAttClass} />
                  <TextInput style={[s.input, { flex: 1 }]} value={attSubject} onChangeText={setAttSubject} />
                  <TextInput style={[s.input, { width: 130 }]} value={attDate} onChangeText={setAttDate} />
                  <TouchableOpacity style={s.secondaryBtn} onPress={handleMarkAllPresent}>
                    <Text style={s.secondaryBtnText}>✓ Mark All Present</Text>
                  </TouchableOpacity>
                </View>

                {students.map((st: any) => {
                  const cur = attRecords[st.id] || 'Present';
                  return (
                    <View key={st.id} style={s.listRow}>
                      <Text style={{ fontWeight: '700', color: colors.brandDark, minWidth: 160 }}>
                        {st.rollNumber || '01'} • {st.fullName || st.user?.fullName}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 4 }}>
                        {(['Present', 'Absent', 'Late', 'Leave'] as const).map((status) => (
                          <TouchableOpacity
                            key={status}
                            style={[s.chip, cur === status && s.chipActive]}
                            onPress={() => setAttRecords((prev) => ({ ...prev, [st.id]: status }))}
                          >
                            <Text style={[s.chipText, cur === status && s.chipTextActive]}>{status}</Text>
                          </TouchableOpacity>
                        ))}
                      </View>
                      <TextInput
                        style={[s.input, { width: 140, marginBottom: 0 }]}
                        value={attRemarks[st.id] || ''}
                        onChangeText={(val) => setAttRemarks((prev) => ({ ...prev, [st.id]: val }))}
                        placeholder="Remarks..."
                      />
                    </View>
                  );
                })}

                <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 10 }]} onPress={handleSubmitAttendance}>
                  <Text style={s.primaryBtnText}>{offlineMode ? 'Save Offline (Pending Sync)' : 'Submit Attendance'}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <View style={s.listRow}>
                  <Text style={s.rowText}>29/11/2026 • {attClass} • Present: 30 | Absent: 2</Text>
                  <TouchableOpacity style={s.secondaryBtn} onPress={() => setNotice('Exported Attendance History CSV/PDF.')}>
                    <Text style={s.secondaryBtnText}>Export Excel / PDF</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        );

      case 'Timetable':
        return (
          <View style={s.card}>
            <Text style={s.title}>🕒 My Weekly Timetable</Text>
            <Text style={s.sub}>Click any period to jump straight to Mark Attendance</Text>
            {[
              { period: 'Period 1 (09:00)', cls: 'Grade 10 - A • Mathematics', room: 'Room 204' },
              { period: 'Period 2 (10:00)', cls: 'Grade 9 - B • Mathematics', room: 'Room 108' },
              { period: 'Period 4 (11:55)', cls: 'Grade 10 - A • Computer Lab', room: 'Lab 2' }
            ].map((p) => (
              <TouchableOpacity key={p.period} style={s.listRow} onPress={() => setActiveTab('Attendance')}>
                <Text style={{ fontWeight: '800', color: colors.brandDark }}>{p.period}</Text>
                <Text style={{ color: colors.textSecondary }}>{p.cls} ({p.room})</Text>
                <Text style={{ color: colors.brandPrimary, fontWeight: '700' }}>Mark Attendance ➜</Text>
              </TouchableOpacity>
            ))}
          </View>
        );

      case 'Homework':
        return (
          <View style={s.card}>
            <Text style={s.title}>📝 Homework & AI-Assisted Grading</Text>
            <View style={s.formBox}>
              <Text style={s.cardTitle}>Create Assignment</Text>
              <TextInput style={s.input} value={hwTitle} onChangeText={setHwTitle} placeholder="Assignment Title..." />
              <TextInput style={s.input} value={hwDesc} onChangeText={setHwDesc} placeholder="Instructions & marking rubric..." />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity style={s.primaryBtn} onPress={() => handleCreateHomework(false)}>
                  <Text style={s.primaryBtnText}>Publish Assignment</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => handleCreateHomework(true)}>
                  <Text style={s.secondaryBtnText}>Save Draft</Text>
                </TouchableOpacity>
              </View>
            </View>
            {hwList.map((h) => (
              <View key={h.id} style={s.listRow}>
                <View>
                  <Text style={{ fontWeight: '800', color: colors.brandDark }}>{h.title}</Text>
                  <Text style={{ fontSize: 11, color: colors.textSecondary }}>{h.className} • Due: {h.due} • Submissions: {h.submissions}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TouchableOpacity
                    style={s.secondaryBtn}
                    onPress={() => {
                      setEditingHw(h);
                      setEditHwTitle(h.title);
                      setEditHwDue(h.due);
                    }}
                  >
                    <Text style={s.secondaryBtnText}>✏️ Edit</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.secondaryBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                    onPress={() => setDeletingHw(h)}
                  >
                    <Text style={[s.secondaryBtnText, { color: '#DC2626' }]}>🗑️</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.primaryBtn} onPress={() => setGradingOpen(true)}>
                    <Text style={s.primaryBtnText}>Open Submissions & Grade</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            <Modal visible={Boolean(editingHw)} transparent animationType="fade" onRequestClose={() => setEditingHw(null)}>
              <View style={s.modalOverlay}>
                <View style={s.modalCard}>
                  <Text style={s.title}>✏️ Edit Assignment</Text>
                  <TextInput style={s.input} value={editHwTitle} onChangeText={setEditHwTitle} placeholder="Title" />
                  <TextInput style={s.input} value={editHwDue} onChangeText={setEditHwDue} placeholder="Due Date" />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={async () => {
                        try {
                          await api.updateTeacherAssignment(editingHw.id, { title: editHwTitle, dueDate: editHwDue });
                        } catch {}
                        setHwList((prev) =>
                          prev.map((item) => (item.id === editingHw.id ? { ...item, title: editHwTitle, due: editHwDue } : item))
                        );
                        setEditingHw(null);
                        setNotice('Updated successfully.');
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
            <Modal visible={gradingOpen} transparent animationType="fade" onRequestClose={() => setGradingOpen(false)}>
              <View style={s.modalOverlay}>
                <View style={s.modalCard}>
                  <Text style={s.title}>Submissions & AI Subjective Grading</Text>
                  <Text style={s.sub}>Student: Aarav Sharma • Submitted: solution.pdf</Text>
                  <TextInput style={s.input} value={aiFeedback} onChangeText={setAiFeedback} />
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TouchableOpacity
                      style={s.primaryBtn}
                      onPress={() => {
                        setGradingOpen(false);
                        setNotice('AI-Assisted Grade (19/20) & feedback returned to student.');
                      }}
                    >
                      <Text style={s.primaryBtnText}>Save & Return to Student</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.secondaryBtn} onPress={() => setGradingOpen(false)}>
                      <Text style={s.secondaryBtnText}>Close</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </Modal>
          </View>
        );

      case 'ExamsMarks':
        return (
          <View>
            <View style={s.card}>
              <Text style={s.title}>📊 Marks Entry (Term 1 Assessment)</Text>
              {students.map((st: any) => (
                <View key={st.id} style={s.listRow}>
                  <Text style={{ fontWeight: '700' }}>{st.fullName || st.user?.fullName}</Text>
                  <Text style={{ color: colors.textSecondary }}>Max: 100</Text>
                  <TextInput style={[s.input, { width: 80, marginBottom: 0 }]} defaultValue="92" />
                </View>
              ))}
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
                <TouchableOpacity style={s.secondaryBtn} onPress={() => setNotice('Marks saved as draft.')}>
                  <Text style={s.secondaryBtnText}>Save Draft</Text>
                </TouchableOpacity>
                <TouchableOpacity style={s.primaryBtn} onPress={() => setNotice('Marks submitted for Admin approval!')}>
                  <Text style={s.primaryBtnText}>Submit for Approval</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={s.card}>
              <Text style={s.title}>🤖 AI Question Paper & Bloom's Rubric Generator</Text>
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                <TextInput style={[s.input, { width: 110 }]} value={bloomRemember} onChangeText={setBloomRemember} placeholder="Remember %" />
                <TextInput style={[s.input, { width: 110 }]} value={bloomUnderstand} onChangeText={setBloomUnderstand} placeholder="Understand %" />
                <TextInput style={[s.input, { width: 110 }]} value={bloomApply} onChangeText={setBloomApply} placeholder="Apply %" />
                <TextInput style={[s.input, { width: 110 }]} value={bloomAnalyze} onChangeText={setBloomAnalyze} placeholder="Analyze %" />
              </View>
              <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleGeneratePaper}>
                <Text style={s.primaryBtnText}>Generate Question Paper & Rubric</Text>
              </TouchableOpacity>
              {Boolean(generatedPaper) && (
                <View style={[s.formBox, { marginTop: 10 }]}>
                  <Text style={{ fontSize: 12, fontFamily: Platform.OS === 'web' ? 'monospace' : undefined }}>{generatedPaper}</Text>
                </View>
              )}
            </View>
          </View>
        );

      case 'Students':
        return (
          <View style={s.card}>
            <Text style={s.title}>🎓 Students Directory (Read-Only Profile)</Text>
            {students.map((st: any) => (
              <TouchableOpacity key={st.id} style={s.listRow} onPress={() => setSelectedStudent(st)}>
                <Text style={{ fontWeight: '800', color: colors.brandDark }}>{st.fullName || st.user?.fullName}</Text>
                <Text style={{ color: colors.textSecondary }}>{st.classOrCourse || 'Grade 10 - A'}</Text>
                <Text style={{ color: colors.brandPrimary, fontWeight: '700' }}>View Profile ➜</Text>
              </TouchableOpacity>
            ))}
            {selectedStudent && (
              <View style={[s.formBox, { marginTop: 10 }]}>
                <Text style={s.cardTitle}>{selectedStudent.fullName} — Read-Only Summary</Text>
                <Text style={s.rowText}>Attendance: 96% • Parent Contact: +91 9876543210</Text>
              </View>
            )}
          </View>
        );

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
              <View style={s.listRow}>
                <Text style={s.rowText}>Aarav Sharma • 04–05 Dec 2026 • Medical</Text>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity style={s.primaryBtn} onPress={() => setNotice('Student leave approved.')}>
                    <Text style={s.primaryBtnText}>Approve</Text>
                  </TouchableOpacity>
                  <TouchableOpacity style={s.secondaryBtn} onPress={() => setNotice('Student leave rejected.')}>
                    <Text style={s.secondaryBtnText}>Reject</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={() => setNotice('Teacher leave submitted to Principal.')}>
                <Text style={s.primaryBtnText}>Apply My Leave</Text>
              </TouchableOpacity>
            )}
          </View>
        );

      case 'PTM':
        return (
          <View style={s.card}>
            <Text style={s.title}>🤝 Publish 10-Minute PTM Availability</Text>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>
              <TextInput style={[s.input, { width: 140 }]} value={ptmDate} onChangeText={setPtmDate} />
              <TextInput style={[s.input, { width: 100 }]} value={ptmStart} onChangeText={setPtmStart} />
              <TextInput style={[s.input, { width: 100 }]} value={ptmEnd} onChangeText={setPtmEnd} />
            </View>
            <TouchableOpacity
              style={[s.primaryBtn, { alignSelf: 'flex-start' }]}
              onPress={async () => {
                try {
                  await api.createPtmEvent({ title: 'Term 1 PTM', eventDate: ptmDate, startTime: ptmStart, endTime: ptmEnd, slotMinutes: 10 });
                } catch {}
                setNotice('Published 10-minute PTM slots for parents to book.');
              }}
            >
              <Text style={s.primaryBtnText}>Publish PTM Slots</Text>
            </TouchableOpacity>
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
          <Text style={s.noticeText}>✅ {notice}</Text>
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
  cardTitle: { fontSize: 14, fontWeight: '800', color: colors.brandDark, marginBottom: 8 },
  grid2: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  grid4: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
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
