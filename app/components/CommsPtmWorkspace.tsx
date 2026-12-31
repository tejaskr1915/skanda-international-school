import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Platform
} from 'react-native';
import api from '../services/api';
import { borderRadius, spacing, shadows } from '../theme/theme';
import { AnimatedHoverCard, AnimatedButton } from './AnimatedUI';
import { DateInput } from './DateInput';
import { FloatingSelect } from './FloatingSelect';
import { PtmAttendanceModal } from './PtmAttendanceModal';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setPtmEvents,
  upsertPtmEvent,
  setStudentsList,
  setTeachersList,
  setAcademicSetup
} from '../store/slices/branchAdminSlice';
import { setStudentPtmEvents } from '../store/slices/studentParentSlice';
import { getSectionsForClass, sortGradeNames } from '../constants/branchRules';
import {
  PTM_IST_TIME_OPTIONS,
  formatHHMMTo12h,
  parseTimeToMinutes,
  getTodayIstDate
} from '../utils/ptmHelpers';

interface CommsPtmWorkspaceProps {
  mode: 'admin' | 'teacher' | 'parent';
  studentId?: string;
  parentPhone?: string;
  whatsappOnly?: boolean;
}

type AdminSubTab = 'ptm' | 'campaigns' | 'whatsapp';

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none', boxSizing: 'border-box' } as any) : {};

export const CommsPtmWorkspace: React.FC<CommsPtmWorkspaceProps> = ({ mode, studentId, parentPhone, whatsappOnly }) => {
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((s) => s.auth.portalUser);
  const reduxAdminPtms = useAppSelector((s) => s.branchAdmin.ptm);
  const reduxParentPtms = useAppSelector((s) => s.studentParent.ptmEvents);
  const reduxStudents = useAppSelector((s) => s.branchAdmin.students.list);
  const reduxTeachers = useAppSelector((s) => s.branchAdmin.teachers.list);
  const reduxBranchInfo = useAppSelector((s) => s.branchAdmin.academicSetup);
  const selectedBranchDetail = useAppSelector((s) => s.branch.selectedBranchDetail);
  const effectiveBranchInfo = reduxBranchInfo || selectedBranchDetail;

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [subTab, setSubTab] = useState<AdminSubTab>('ptm');

  // PTM State
  const [localEvents, setLocalEvents] = useState<any[]>([]);
  const events = mode === 'admin'
    ? (Array.isArray(reduxAdminPtms) && reduxAdminPtms.length > 0 ? reduxAdminPtms : localEvents)
    : mode === 'parent'
      ? (Array.isArray(reduxParentPtms) && reduxParentPtms.length > 0 ? reduxParentPtms : localEvents)
      : localEvents;

  const [editingPtmId, setEditingPtmId] = useState<string | null>(null);
  const [ptmTitle, setPtmTitle] = useState('');
  const [ptmDate, setPtmDate] = useState(getTodayIstDate());
  const [ptmStart, setPtmStart] = useState('10:00');
  const [ptmEnd, setPtmEnd] = useState('11:00');
  const [ptmClass, setPtmClass] = useState('ALL');
  const [ptmSection, setPtmSection] = useState('ALL');
  const [ptmTeacherId, setPtmTeacherId] = useState('');
  const [ptmMode, setPtmMode] = useState<'IN_PERSON' | 'ONLINE'>('IN_PERSON');
  const [ptmMeetingLink, setPtmMeetingLink] = useState('');
  const [ptmSlotMinutes, setPtmSlotMinutes] = useState('10');
  const [savingPtm, setSavingPtm] = useState(false);

  // Edit-mode slot assignment state
  const [assigningSlotId, setAssigningSlotId] = useState<string | null>(null);
  const [attendanceModalEventId, setAttendanceModalEventId] = useState<string | null>(null);
  const [expandedEvents, setExpandedEvents] = useState<Record<string, boolean>>({});
  const [followUpTargetEvent, setFollowUpTargetEvent] = useState<any | null>(null);
  const [followUpDate, setFollowUpDate] = useState(getTodayIstDate());
  const [followUpNote, setFollowUpNote] = useState('');

  // DLT Campaigns State
  const [templates, setTemplates] = useState<any[]>([]);
  const [editingTplId, setEditingTplId] = useState<string | null>(null);
  const [logs, setLogs] = useState<any[]>([]);
  const [selectedTplId, setSelectedTplId] = useState('');
  const [varInputs, setVarInputs] = useState<Record<string, string>>({});
  const [newTplId, setNewTplId] = useState('');
  const [newSenderId, setNewSenderId] = useState('SKANDA');
  const [newChannel, setNewChannel] = useState<'SMS' | 'WHATSAPP'>('SMS');
  const [newTrigger, setNewTrigger] = useState('ABSENCE');
  const [newBody, setNewBody] = useState('');

  // WhatsApp Simulator State
  const [waPhone, setWaPhone] = useState(parentPhone || '9876543210');
  const [waInput, setWaInput] = useState('');
  const [waMessages, setWaMessages] = useState<{ from: 'user' | 'bot'; text: string }[]>([
    { from: 'bot', text: '👋 Welcome to the Skanda WhatsApp Parent Bot Simulator! Send "menu" or tap a quick command below.' }
  ]);

  const loadData = async () => {
    if (whatsappOnly) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const evRes = await api.getPtmEvents();
      const evList = Array.isArray(evRes?.events) ? evRes.events : [];
      setLocalEvents(evList);
      if (mode === 'admin') dispatch(setPtmEvents(evList));
      if (mode === 'parent') dispatch(setStudentPtmEvents(evList));

      if (mode === 'admin') {
        const jobs: Promise<any>[] = [api.getDltTemplates(), api.getCampaignLogs()];
        if (!Array.isArray(reduxStudents) || reduxStudents.length === 0) {
          jobs.push(api.getBranchStudents().then((r: any) => dispatch(setStudentsList(Array.isArray(r?.students) ? r.students : []))));
        }
        if (!Array.isArray(reduxTeachers) || reduxTeachers.length === 0) {
          jobs.push(api.getBranchTeachers().then((r: any) => dispatch(setTeachersList(Array.isArray(r?.teachers) ? r.teachers : []))));
        }
        if (!reduxBranchInfo) {
          jobs.push(api.getBranchKpis().then((r: any) => { if (r?.branch || r?.academicSetup) dispatch(setAcademicSetup(r.branch || r.academicSetup)); }));
        }
        const results = await Promise.allSettled(jobs);
        const tplRes = results[0];
        const logRes = results[1];
        if (tplRes.status === 'fulfilled') {
          const tList = tplRes.value?.templates || [];
          setTemplates(tList);
          if (tList.length > 0 && !selectedTplId) setSelectedTplId(tList[0].id);
        }
        if (logRes.status === 'fulfilled') setLogs(logRes.value?.logs || []);
      }
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [mode, studentId]);

  const classOptions = useMemo(() => {
    const configured = sortGradeNames(
      Array.from(
        new Set(
          (Array.isArray(effectiveBranchInfo?.gradesOrCourses) ? effectiveBranchInfo.gradesOrCourses : [])
            .map((g: any) => String(g?.name || g?.gradeName || '').trim())
            .filter(Boolean)
        )
      )
    );
    return ['ALL', ...(configured.length > 0 ? configured : ['Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', '1st PU', '2nd PU'])];
  }, [effectiveBranchInfo]);

  const parseSectionsValue = (raw: any): string[] => {
    if (Array.isArray(raw)) {
      return raw.flatMap((x) => String(x || '').split(',')).map((s) => s.trim()).filter(Boolean);
    }
    if (typeof raw === 'string') {
      return raw.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [];
  };

  const sectionOptions = useMemo(() => {
    const grades = Array.isArray(effectiveBranchInfo?.gradesOrCourses) ? effectiveBranchInfo.gradesOrCourses : [];
    const studentsList = Array.isArray(reduxStudents) ? reduxStudents : [];

    if (!ptmClass || ptmClass === 'ALL') {
      const fromConfig = grades.flatMap((g: any) => parseSectionsValue(g?.sections));
      const fromHelper = grades.flatMap((g: any) => {
        const gName = String(g?.name || g?.gradeName || '').trim();
        return gName ? getSectionsForClass(effectiveBranchInfo, gName) : [];
      });
      const fromStudents = studentsList.map((st: any) => String(st?.section || '').trim()).filter(Boolean);
      const uniqueAll = Array.from(new Set([...fromConfig, ...fromHelper, ...fromStudents])).sort();
      return ['ALL', ...(uniqueAll.length > 0 ? uniqueAll : ['A', 'B', 'C'])];
    }

    const matchedGrade = grades.find(
      (g: any) => String(g?.name || g?.gradeName || '').trim().toLowerCase() === ptmClass.trim().toLowerCase()
    );
    const fromGrade = matchedGrade ? parseSectionsValue(matchedGrade.sections) : [];
    const fromHelper = getSectionsForClass(effectiveBranchInfo, ptmClass);
    const fromStudents = studentsList
      .filter((st: any) => String(st?.classOrCourse || '').trim().toLowerCase() === ptmClass.trim().toLowerCase())
      .map((st: any) => String(st?.section || '').trim())
      .filter(Boolean);
    const uniqueClass = Array.from(new Set([...fromGrade, ...fromHelper, ...fromStudents])).sort();
    return ['ALL', ...(uniqueClass.length > 0 ? uniqueClass : ['A', 'B', 'C'])];
  }, [effectiveBranchInfo, ptmClass, reduxStudents]);

  const teacherOptions = useMemo(() => {
    return (Array.isArray(reduxTeachers) ? reduxTeachers : [])
      .filter((t: any) => t?.id || t?.userId)
      .map((t: any) => {
        const uid = String(t.userId || t.user?.id || t.id);
        const name = String(t.user?.fullName || t.fullName || 'Teacher');
        const code = String(t.staffCode || t.user?.staffCode || t.employeeId || '').trim();
        return {
          label: code ? `${name} (${code})` : name,
          value: uid
        };
      });
  }, [reduxTeachers]);

  const resetForm = () => {
    setEditingPtmId(null);
    setAssigningSlotId(null);
    setPtmTitle('');
    setPtmDate(getTodayIstDate());
    setPtmStart('10:00');
    setPtmEnd('11:00');
    setPtmClass('ALL');
    setPtmSection('ALL');
    setPtmTeacherId('');
    setPtmMode('IN_PERSON');
    setPtmMeetingLink('');
    setPtmSlotMinutes('10');
  };

  const handleCreatePtm = async () => {
    if (!ptmTitle.trim() || !ptmDate.trim() || !ptmStart.trim() || !ptmEnd.trim()) {
      setNotice('⚠️ Enter PTM title, date, start time, and end time.');
      return;
    }
    const sMins = parseTimeToMinutes(ptmStart);
    const eMins = parseTimeToMinutes(ptmEnd);
    if (Number.isNaN(sMins) || Number.isNaN(eMins) || eMins <= sMins) {
      setNotice('⚠️ End Time (IST) must be strictly after Start Time (IST).');
      return;
    }

    setSavingPtm(true);
    try {
      const payload = {
        title: ptmTitle.trim(),
        eventDate: ptmDate.trim(),
        startTime: ptmStart.trim(),
        endTime: ptmEnd.trim(),
        slotMinutes: Number(ptmSlotMinutes) || 10,
        meetingMode: ptmMode,
        meetingLink: ptmMode === 'ONLINE' ? ptmMeetingLink.trim() : null,
        targetClass: ptmClass || 'ALL',
        targetSection: ptmSection || 'ALL',
        teacherUserId: ptmTeacherId || undefined
      };

      if (editingPtmId) {
        const res = await api.updatePtmEvent(editingPtmId, payload);
        if (res?.event) {
          dispatch(upsertPtmEvent(res.event));
          setLocalEvents((prev) => prev.map((ev) => (ev.id === res.event.id ? res.event : ev)));
        }
        setNotice('✅ PTM Event updated & 10-minute slots regenerated.');
        resetForm();
      } else {
        const res = await api.createPtmEvent(payload);
        if (res?.event) {
          dispatch(upsertPtmEvent(res.event));
          setLocalEvents((prev) => [res.event, ...prev]);
        }
        setNotice('✅ PTM Event created, 10-minute slots generated & PTM Notice sent to parents.');
        resetForm();
      }
    } catch (e: any) {
      setNotice(`⚠️ ${e.message || 'Failed to save PTM event.'}`);
    } finally {
      setSavingPtm(false);
    }
  };

  const handleBookSlot = async (slotId: string, swapFromSlotId?: string) => {
    try {
      await api.bookPtmSlot(slotId, { studentId, swapFromSlotId });
      setNotice(swapFromSlotId ? '✅ 10-minute PTM slot changed successfully!' : '✅ 10-minute PTM slot booked!');
      await loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleToggleSlotBlock = async (ev: any, slot: any) => {
    try {
      const nextStatus = slot.status === 'BLOCKED' ? 'AVAILABLE' : 'BLOCKED';
      await api.managePtmSlot(slot.id, { status: nextStatus });
      setNotice(`✅ Slot ${formatHHMMTo12h(slot.startTime)} marked ${nextStatus}.`);
      await loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const handleAssignOrUnassignSlot = async (slot: any, targetStudentId: string | null) => {
    try {
      await api.managePtmSlot(slot.id, {
        studentId: targetStudentId,
        status: targetStudentId ? 'BOOKED' : 'AVAILABLE'
      });
      setAssigningSlotId(null);
      setNotice(targetStudentId ? '✅ Student assigned to PTM slot.' : '✅ Student unassigned from PTM slot.');
      await loadData();
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  const activeAttendanceEvent = useMemo(
    () => events.find((e) => e.id === attendanceModalEventId) || null,
    [events, attendanceModalEventId]
  );

  const activeTemplate = templates.find((t) => t.id === selectedTplId);
  const templatePlaceholders: string[] = activeTemplate
    ? Array.from(new Set((String(activeTemplate.bodyWithPlaceholders).match(/\{\{(\w+)\}\}/g) || []).map((m) => m.replace(/\{\{|\}\}/g, ''))))
    : [];

  const handleSendWa = async (textOverride?: string) => {
    const msg = (textOverride !== undefined ? textOverride : waInput).trim();
    if (!msg) return;
    setWaMessages((prev) => [...prev, { from: 'user', text: msg }]);
    if (textOverride === undefined) setWaInput('');
    try {
      const res = await api.sendWhatsAppBotMessage(waPhone, msg);
      setWaMessages((prev) => [...prev, { from: 'bot', text: res.reply || 'No reply.' }]);
    } catch (e: any) {
      setWaMessages((prev) => [...prev, { from: 'bot', text: `⚠️ ${e.message}` }]);
    }
  };

  const getAttendanceBadge = (attStatus?: string) => {
    const s = String(attStatus || 'SCHEDULED').toUpperCase();
    if (s === 'ATTENDED') return { label: 'Attended', bg: '#ECFDF5', border: '#A7F3D0', text: '#047857' };
    if (s === 'MISSED') return { label: 'Missed', bg: '#FEF2F2', border: '#FECACA', text: '#B91C1C' };
    if (s === 'RESCHEDULED') return { label: 'Rescheduled', bg: '#FFFBEB', border: '#FDE68A', text: '#B45309' };
    return { label: 'Scheduled', bg: '#EFF6FF', border: '#BFDBFE', text: '#1D4ED8' };
  };

  return (
    <View style={styles.wrapper}>
      {notice ? (
        <View style={[styles.noticeBanner, notice.startsWith('✅') && { backgroundColor: '#ECFDF5', borderColor: '#A7F3D0' }]}>
          <Text style={[styles.noticeText, notice.startsWith('✅') && { color: '#047857' }]}>{notice}</Text>
          <TouchableOpacity onPress={() => setNotice('')}>
            <Text style={styles.dismissText}>✕</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {!whatsappOnly && (
        <AnimatedHoverCard style={styles.heroBanner}>
          <Text style={styles.heroTitle}>💬 Smart PTM Slot Booker & DLT SMS / WhatsApp Campaigns</Text>
          <Text style={styles.heroSub}>
            {mode === 'admin'
              ? 'Schedule class-wise PTMs, manage 10-minute slots in Edit mode, and track PTM attendance & missed parent follow-ups.'
              : mode === 'teacher'
                ? 'Publish availability windows to auto-generate non-overlapping 10-minute PTM slots.'
                : 'Book 10-minute PTM slots (1 slot per child per PTM) or chat with the WhatsApp Parent Assistant.'}
          </Text>
        </AnimatedHoverCard>
      )}

      {mode === 'admin' && !whatsappOnly && (
        <View style={styles.subTabRow}>
          {(
            [
              { id: 'ptm', label: `1. Smart PTM Slot Booker (${events.length})` },
              { id: 'campaigns', label: `2. DLT SMS & WhatsApp Campaigns (${templates.length})` }
            ] as { id: AdminSubTab; label: string }[]
          ).map((t) => (
            <TouchableOpacity
              key={t.id}
              style={[styles.subTabPill, subTab === t.id && styles.subTabPillActive]}
              onPress={() => setSubTab(t.id)}
            >
              <Text style={[styles.subTabText, subTab === t.id && styles.subTabTextActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}

      {loading && <ActivityIndicator size="large" color="#1D4ED8" style={{ marginVertical: 20 }} />}

      {/* PTM BOOKER SECTION */}
      {!whatsappOnly && (mode !== 'admin' || subTab === 'ptm') && (
        <View style={styles.sectionStack}>
          {(mode === 'admin' || mode === 'teacher') && (
            <AnimatedHoverCard style={styles.card}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={[styles.cardTitle, { marginBottom: 0 }]}>
                  {editingPtmId ? '✏️ Edit PTM Event & Slots' : 'Publish PTM Availability Window (Auto-Generates 10-Min Slots)'}
                </Text>
                {editingPtmId && (
                  <View style={{ backgroundColor: '#EFF6FF', borderColor: '#BFDBFE', borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <Text style={{ color: '#1D4ED8', fontSize: 11, fontWeight: '800' }}>EDIT MODE ACTIVE</Text>
                  </View>
                )}
              </View>

              <View style={styles.formGrid}>
                <View style={{ flex: 1.5, minWidth: 220 }}>
                  <Text style={styles.fieldLabel}>PTM Title <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <TextInput
                    style={[styles.input, webNoOutline]}
                    placeholder="e.g. Term 1 Parent-Teacher Meeting"
                    placeholderTextColor="#94A3B8"
                    value={ptmTitle}
                    onChangeText={setPtmTitle}
                  />
                </View>

                <View style={{ flex: 1, minWidth: 165 }}>
                  <FloatingSelect
                    label="Target Class / Grade *"
                    value={ptmClass}
                    options={classOptions}
                    onSelect={(v) => {
                      setPtmClass(v);
                      setPtmSection('ALL');
                    }}
                  />
                </View>

                <View style={{ flex: 0.8, minWidth: 130 }}>
                  <FloatingSelect
                    label="Target Section"
                    value={ptmSection}
                    options={sectionOptions}
                    onSelect={setPtmSection}
                  />
                </View>

                {teacherOptions.length > 0 && (
                  <View style={{ flex: 1.3, minWidth: 200 }}>
                    <FloatingSelect
                      label="Class Teacher *"
                      value={ptmTeacherId}
                      placeholder="Select teacher..."
                      options={teacherOptions}
                      onSelect={setPtmTeacherId}
                    />
                  </View>
                )}
              </View>

              <View style={styles.formGrid}>
                <DateInput label="PTM Date" required value={ptmDate} onChangeText={setPtmDate} containerStyle={{ minWidth: 170, flex: 1 }} />
                <View style={{ minWidth: 150, flex: 1 }}>
                  <FloatingSelect
                    label="Start Time (IST) *"
                    value={ptmStart}
                    options={PTM_IST_TIME_OPTIONS}
                    onSelect={setPtmStart}
                  />
                </View>
                <View style={{ minWidth: 150, flex: 1 }}>
                  <FloatingSelect
                    label="End Time (IST) *"
                    value={ptmEnd}
                    options={PTM_IST_TIME_OPTIONS}
                    onSelect={setPtmEnd}
                  />
                </View>
                <View style={{ minWidth: 130, flex: 0.8 }}>
                  <FloatingSelect
                    label="Slot Duration"
                    value={ptmSlotMinutes}
                    options={[
                      { label: '10 mins', value: '10' },
                      { label: '15 mins', value: '15' },
                      { label: '20 mins', value: '20' },
                      { label: '30 mins', value: '30' }
                    ]}
                    onSelect={setPtmSlotMinutes}
                  />
                </View>
              </View>

              <View style={[styles.formGrid, { alignItems: 'flex-end' }]}>
                <View style={{ minWidth: 200 }}>
                  <Text style={styles.fieldLabel}>Mode <Text style={{ color: '#DC2626' }}>*</Text></Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['IN_PERSON', 'ONLINE'] as const).map((m) => (
                      <TouchableOpacity
                        key={m}
                        style={[styles.chip, ptmMode === m && styles.chipActive]}
                        onPress={() => setPtmMode(m)}
                      >
                        <Text style={[styles.chipText, ptmMode === m && styles.chipTextActive]}>
                          {m === 'IN_PERSON' ? '🏫 In-Person' : '💻 Online'}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                {ptmMode === 'ONLINE' && (
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={styles.fieldLabel}>Meeting Link (Optional)</Text>
                    <TextInput
                      style={[styles.input, webNoOutline]}
                      placeholder="https://meet.google.com/..."
                      placeholderTextColor="#94A3B8"
                      value={ptmMeetingLink}
                      onChangeText={setPtmMeetingLink}
                    />
                  </View>
                )}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginTop: 4 }}>
                <AnimatedButton style={styles.primaryBtn} onPress={handleCreatePtm} disabled={savingPtm}>
                  <Text style={styles.primaryBtnText}>
                    {savingPtm ? 'Saving...' : editingPtmId ? 'Update PTM Event' : `Publish & Generate ${ptmSlotMinutes}-Min Slots`}
                  </Text>
                </AnimatedButton>
                {editingPtmId && (
                  <TouchableOpacity style={styles.chip} onPress={resetForm}>
                    <Text style={styles.chipText}>Cancel Edit</Text>
                  </TouchableOpacity>
                )}
              </View>
            </AnimatedHoverCard>
          )}

          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Scheduled PTM Events & Time Slots ({events.length})</Text>
            {events.length === 0 ? (
              <Text style={styles.itemSub}>No PTM events scheduled yet.</Text>
            ) : (
              events.map((ev) => {
                const slots = Array.isArray(ev.slots) ? ev.slots : [];
                const attRecords = Array.isArray(ev.attendanceRecords) ? ev.attendanceRecords : [];
                const isEditingThis = editingPtmId === ev.id;
                const bookedCount = ev.bookedCount ?? slots.filter((s: any) => s.status === 'BOOKED' || s.status === 'ATTENDED').length;
                const availCount = ev.availableCount ?? slots.filter((s: any) => s.status === 'AVAILABLE').length;
                const attendedCount = ev.attendedCount ?? (attRecords.filter((a: any) => a.attendanceStatus === 'ATTENDED').length || slots.filter((s: any) => s.attendanceStatus === 'ATTENDED').length);
                const missedCount = ev.missedCount ?? attRecords.filter((a: any) => a.attendanceStatus === 'MISSED').length;
                const isExpanded = expandedEvents[ev.id] !== false;

                // Parent's own slot & missed record for this event
                const myBookedSlot = mode === 'parent'
                  ? slots.find(
                      (s: any) =>
                        (s.status === 'BOOKED' || s.status === 'ATTENDED') &&
                        (studentId
                          ? String(s.studentId || '') === String(studentId)
                          : String(s.bookedByParentUserId || '') === String(currentUser?.id || ''))
                    )
                  : null;
                const myMissedSlot = mode === 'parent'
                  ? (attRecords.find(
                      (a: any) =>
                        (a.attendanceStatus === 'MISSED' || a.attendanceStatus === 'RESCHEDULED') &&
                        (!studentId || String(a.studentId || '') === String(studentId))
                    ) ||
                    slots.find(
                      (s: any) =>
                        (s.attendanceStatus === 'MISSED' || s.attendanceStatus === 'RESCHEDULED') &&
                        (studentId
                          ? String(s.studentId || '') === String(studentId)
                          : String(s.bookedByParentUserId || '') === String(currentUser?.id || ''))
                    ))
                  : null;

                const classStudentsForAssign = (Array.isArray(reduxStudents) ? reduxStudents : [])
                  .filter((st: any) => {
                    if (!st?.id) return false;
                    if (ev.targetClass && ev.targetClass !== 'ALL' && st.classOrCourse !== ev.targetClass) return false;
                    if (ev.targetSection && ev.targetSection !== 'ALL' && String(st.section || '').toUpperCase() !== String(ev.targetSection).toUpperCase()) return false;
                    return true;
                  })
                  .map((st: any) => ({
                    label: `${String(st.user?.fullName || st.fullName || 'Student')} (${String(st.admissionNo || st.rollNumber || '—')})`,
                    value: String(st.id)
                  }));

                return (
                  <View key={ev.id} style={[styles.eventBlock, isEditingThis && styles.eventBlockEditing]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <View style={{ flex: 1, minWidth: 220 }}>
                        <Text style={styles.itemTitle}>
                          {String(ev.title || 'PTM')} — {String(ev.eventDate || '')} ({formatHHMMTo12h(ev.startTime)} – {formatHHMMTo12h(ev.endTime)} IST)
                        </Text>
                        <Text style={styles.itemSub}>
                          Teacher: {String(ev.teacher?.fullName || 'Faculty')}{ev.teacher?.staffCode ? ` (${ev.teacher.staffCode})` : ''} • Class: {String(ev.targetClass || 'ALL')} • {ev.targetSection && ev.targetSection !== 'ALL' ? `Sec ${ev.targetSection}` : 'All Sections'} • Mode: {ev.meetingMode === 'ONLINE' ? 'Online' : 'In-Person'}
                        </Text>
                        <Text style={[styles.itemSub, { color: '#1D4ED8', fontWeight: '700', marginTop: 3 }]}>
                          {ev.totalSlots ?? slots.length} Total Slots • {ev.slotsUsed ?? bookedCount} Slots Used • {ev.attendedCount ?? attendedCount} Attended • {ev.missedCount ?? missedCount} Missed
                        </Text>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        <TouchableOpacity
                          style={styles.chip}
                          onPress={() => setExpandedEvents((prev) => ({ ...prev, [ev.id]: !isExpanded }))}
                        >
                          <Text style={styles.chipText}>{isExpanded ? 'Hide Slots ▲' : `Show Slots (${slots.length}) ▼`}</Text>
                        </TouchableOpacity>
                        {(mode === 'admin' || mode === 'teacher') && (
                          <>
                            <TouchableOpacity
                              style={[styles.chip, isEditingThis && styles.chipActive]}
                              onPress={() => {
                                setEditingPtmId(ev.id);
                                setPtmTitle(ev.title || '');
                                setPtmDate(ev.eventDate || getTodayIstDate());
                                setPtmStart(ev.startTime || '10:00');
                                setPtmEnd(ev.endTime || '11:00');
                                setPtmClass(ev.targetClass || 'ALL');
                                setPtmSection(ev.targetSection || 'ALL');
                                setPtmTeacherId(ev.teacherUserId || '');
                                setPtmMode(ev.meetingMode === 'ONLINE' ? 'ONLINE' : 'IN_PERSON');
                                setPtmMeetingLink(ev.meetingLink || '');
                                setPtmSlotMinutes(String(ev.slotMinutes || 10));
                                setExpandedEvents((prev) => ({ ...prev, [ev.id]: true }));
                              }}
                            >
                              <Text style={[styles.chipText, isEditingThis && styles.chipTextActive]}>✏️ Edit</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.chip, { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' }]}
                              onPress={() => setAttendanceModalEventId(ev.id)}
                            >
                              <Text style={[styles.chipText, { color: '#92400E' }]}>📋 Attendance & Missed PTM</Text>
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    </View>

                    {mode === 'parent' && myBookedSlot && (
                      <View style={styles.mySlotBanner}>
                        <Text style={styles.mySlotBannerText}>
                          ✓ Your Booked Slot: {formatHHMMTo12h(myBookedSlot.startTime)} – {formatHHMMTo12h(myBookedSlot.endTime)} IST. Click any available slot below to Change Slot.
                        </Text>
                      </View>
                    )}

                    {mode === 'parent' && myMissedSlot && (
                      <View style={styles.missedAlertBox}>
                        <Text style={styles.missedAlertTitle}>
                          ⚠️ Missed PTM Notice ({myMissedSlot.attendanceStatus === 'RESCHEDULED' ? 'Follow-Up Requested' : 'Marked Missed'})
                        </Text>
                        {myMissedSlot.teacherFeedback ? (
                          <Text style={styles.missedAlertText}>Teacher Feedback: {String(myMissedSlot.teacherFeedback)}</Text>
                        ) : null}
                        {myMissedSlot.followUpRequestedDate ? (
                          <Text style={styles.missedAlertText}>
                            Follow-Up Requested For: {String(myMissedSlot.followUpRequestedDate)}
                          </Text>
                        ) : (
                          <TouchableOpacity
                            style={[styles.primaryBtn, { marginTop: 8, backgroundColor: '#B45309' }]}
                            onPress={() => {
                              setFollowUpTargetEvent(ev);
                              setFollowUpDate(getTodayIstDate());
                              setFollowUpNote('');
                            }}
                          >
                            <Text style={styles.primaryBtnText}>Request Follow-Up Slot →</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    )}

                    {isExpanded && (
                      <View style={styles.slotsGrid}>
                        {slots.map((s: any) => {
                          const attendees: any[] = Array.isArray(s.attendees) ? s.attendees : [];
                          const hasAttendees = attendees.length > 0;
                          const isBooked = hasAttendees || s.status === 'BOOKED' || s.status === 'ATTENDED' || Boolean(s.studentId);
                          const isBlocked = s.status === 'BLOCKED';
                          const isAttended = hasAttendees || s.status === 'ATTENDED' || s.attendanceStatus === 'ATTENDED';
                          const timeLabel = `${formatHHMMTo12h(s.startTime)} – ${formatHHMMTo12h(s.endTime)}`;
                          const sName = String(s.studentName || s.student?.fullName || '').trim();
                          const sAdm = String(s.admissionNumber || s.student?.admissionNo || '').trim();
                          const sClassSec = s.classOrCourse || s.student?.classOrCourse
                            ? `${String(s.classOrCourse || s.student?.classOrCourse)}${s.section || s.student?.section ? ` - ${String(s.section || s.student?.section)}` : ''}`
                            : '';
                          const studentLine = sName
                            ? `${sName}${sAdm ? ` (${sAdm})` : ''}${ev.targetClass === 'ALL' && sClassSec ? ` • ${sClassSec}` : ''}`
                            : '';
                          const badge = getAttendanceBadge(isAttended ? 'ATTENDED' : s.attendanceStatus);

                          // Admin / Teacher READ-ONLY view (NOT in Edit Mode)
                          if ((mode === 'admin' || mode === 'teacher') && !isEditingThis) {
                            return (
                              <View
                                key={s.id}
                                style={[
                                  styles.slotChip,
                                  isBooked ? (isAttended ? styles.slotMyBooked : styles.slotBooked) : isBlocked ? styles.slotBlocked : styles.slotAvail
                                ]}
                              >
                                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <Text style={isBooked ? (isAttended ? styles.slotMyBookedText : styles.slotBookedText) : isBlocked ? styles.slotBlockedText : styles.slotAvailText}>
                                    {timeLabel}{!isBooked ? (isBlocked ? ' • Blocked' : ' • Available') : ''}
                                  </Text>
                                  {isBooked && (
                                    <View style={{ paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: badge.bg, borderWidth: 1, borderColor: badge.border }}>
                                      <Text style={{ fontSize: 10, fontWeight: '800', color: badge.text }}>
                                        {isAttended ? `Attended (${hasAttendees ? attendees.length : 1})` : badge.label}
                                      </Text>
                                    </View>
                                  )}
                                </View>
                                {hasAttendees ? (
                                  <View style={{ marginTop: 4, gap: 2 }}>
                                    {attendees.map((att: any) => (
                                      <Text key={att.studentId} style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A' }}>
                                        {String(att.fullName || 'Student')}{att.admissionNumber ? ` (${String(att.admissionNumber)})` : ''}
                                        {ev.targetClass === 'ALL' && att.classOrCourse ? ` • ${String(att.classOrCourse)}${att.section ? `-${String(att.section)}` : ''}` : ''}
                                      </Text>
                                    ))}
                                  </View>
                                ) : isBooked && studentLine ? (
                                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A', marginTop: 4 }}>
                                    {studentLine}
                                  </Text>
                                ) : null}
                              </View>
                            );
                          }

                          // Admin / Teacher EDIT MODE slot manager
                          if ((mode === 'admin' || mode === 'teacher') && isEditingThis) {
                            return (
                              <View key={s.id} style={[styles.slotChip, isBooked ? styles.slotBooked : isBlocked ? styles.slotBlocked : styles.slotAvail, { minWidth: 210 }]}>
                                <Text style={isBooked ? styles.slotBookedText : isBlocked ? styles.slotBlockedText : styles.slotAvailText}>
                                  {timeLabel} • {isBooked ? (isAttended ? 'Attended' : 'Scheduled') : isBlocked ? 'Blocked' : 'Available'}
                                </Text>
                                {isBooked && studentLine ? (
                                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#0F172A', marginTop: 3 }}>
                                    {studentLine}
                                  </Text>
                                ) : null}
                                <View style={{ flexDirection: 'row', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                                  {!isBooked && (
                                    <TouchableOpacity
                                      style={styles.slotMiniBtn}
                                      onPress={() => handleToggleSlotBlock(ev, s)}
                                    >
                                      <Text style={styles.slotMiniBtnText}>{isBlocked ? 'Unblock' : 'Block'}</Text>
                                    </TouchableOpacity>
                                  )}
                                  {isBooked ? (
                                    <TouchableOpacity
                                      style={[styles.slotMiniBtn, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                                      onPress={() => handleAssignOrUnassignSlot(s, null)}
                                    >
                                      <Text style={[styles.slotMiniBtnText, { color: '#DC2626' }]}>Unassign</Text>
                                    </TouchableOpacity>
                                  ) : (
                                    classStudentsForAssign.length > 0 && !isBlocked && (
                                      <TouchableOpacity
                                        style={styles.slotMiniBtn}
                                        onPress={() => setAssigningSlotId(assigningSlotId === s.id ? null : s.id)}
                                      >
                                        <Text style={styles.slotMiniBtnText}>Assign Student</Text>
                                      </TouchableOpacity>
                                    )
                                  )}
                                </View>
                                {assigningSlotId === s.id && (
                                  <View style={{ marginTop: 6 }}>
                                    <FloatingSelect
                                      label="Select Student"
                                      value=""
                                      placeholder="Choose student..."
                                      options={classStudentsForAssign}
                                      onSelect={(stId) => handleAssignOrUnassignSlot(s, stId)}
                                    />
                                  </View>
                                )}
                              </View>
                            );
                          }

                          // Parent interactive slot booking (1 slot per child + Change Slot)
                          const isMySlot = myBookedSlot?.id === s.id;
                          const canBookOrSwap = !isBooked && !isBlocked;
                          return (
                            <TouchableOpacity
                              key={s.id}
                              disabled={!canBookOrSwap}
                              style={[
                                styles.slotChip,
                                isMySlot ? styles.slotMyBooked : isBooked ? styles.slotBooked : isBlocked ? styles.slotBlocked : styles.slotAvail
                              ]}
                              onPress={() => {
                                if (canBookOrSwap) {
                                  handleBookSlot(s.id, myBookedSlot?.id);
                                }
                              }}
                            >
                              <Text style={isMySlot ? styles.slotMyBookedText : isBooked ? styles.slotBookedText : isBlocked ? styles.slotBlockedText : styles.slotAvailText}>
                                {timeLabel} {isMySlot ? '• Your Slot ✓' : isBooked ? '• Booked' : isBlocked ? '• Unavailable' : myBookedSlot ? '• Change to This' : '• Book'}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </AnimatedHoverCard>

          {followUpTargetEvent && (
            <AnimatedHoverCard style={[styles.card, { borderColor: '#F59E0B', backgroundColor: '#FFFBEB' }]}>
              <Text style={styles.cardTitle}>📅 Request Follow-Up Slot — {followUpTargetEvent.title}</Text>
              <View style={styles.formGrid}>
                <DateInput label="Preferred Follow-Up Date" required value={followUpDate} onChangeText={setFollowUpDate} containerStyle={{ minWidth: 180, flex: 1 }} />
                <View style={{ flex: 2, minWidth: 220 }}>
                  <Text style={styles.fieldLabel}>Short Note to Class Teacher</Text>
                  <TextInput
                    style={[styles.input, { backgroundColor: '#FFFFFF' }, webNoOutline]}
                    placeholder="e.g. Available after 03:30 PM"
                    placeholderTextColor="#94A3B8"
                    value={followUpNote}
                    onChangeText={setFollowUpNote}
                  />
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={async () => {
                    try {
                      await api.requestPtmFollowUp(followUpTargetEvent.id, {
                        studentId,
                        preferredDate: followUpDate,
                        note: followUpNote
                      });
                      setNotice('✅ Follow-up slot request sent to the Class Teacher & Branch Admin.');
                      setFollowUpTargetEvent(null);
                      await loadData();
                    } catch (e: any) {
                      setNotice(`⚠️ ${e.message || 'Failed to send follow-up request.'}`);
                    }
                  }}
                >
                  <Text style={styles.primaryBtnText}>Submit Follow-Up Request</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.chip} onPress={() => setFollowUpTargetEvent(null)}>
                  <Text style={styles.chipText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </AnimatedHoverCard>
          )}
        </View>
      )}

      <PtmAttendanceModal
        visible={Boolean(attendanceModalEventId && activeAttendanceEvent)}
        event={activeAttendanceEvent}
        students={Array.isArray(reduxStudents) ? reduxStudents : []}
        onClose={() => setAttendanceModalEventId(null)}
        onUpdated={(updatedEvent?: any) => {
          if (updatedEvent?.id) {
            dispatch(upsertPtmEvent(updatedEvent));
            setLocalEvents((prev) => prev.map((ev) => (ev.id === updatedEvent.id ? updatedEvent : ev)));
          } else {
            loadData();
          }
        }}
        onNotify={setNotice}
      />

      {/* ADMIN: DLT CAMPAIGNS */}
      {mode === 'admin' && !whatsappOnly && subTab === 'campaigns' && (
        <View style={styles.sectionStack}>
          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Send DLT-Validated Bulk SMS / WhatsApp Campaign</Text>
            <View style={styles.chipRow}>
              {templates.map((t) => (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.chip, selectedTplId === t.id && styles.chipActive]}
                  onPress={() => {
                    setSelectedTplId(t.id);
                    setVarInputs({});
                  }}
                >
                  <Text style={[styles.chipText, selectedTplId === t.id && styles.chipTextActive]}>
                    {t.templateId} ({t.channel} • {t.eventTrigger})
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            {activeTemplate && (
              <>
                <Text style={styles.templatePreview}>{activeTemplate.bodyWithPlaceholders}</Text>
                <View style={styles.formGrid}>
                  {templatePlaceholders.map((ph) => (
                    <View key={ph} style={{ flex: 1, minWidth: 160 }}>
                      <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>{ph} <Text style={{ color: '#DC2626' }}>*</Text></Text>
                      <TextInput
                        style={styles.input}
                        placeholder={`e.g. ${ph}`}
                        placeholderTextColor="#94A3B8"
                        value={varInputs[ph] || ''}
                        onChangeText={(val) => setVarInputs((prev) => ({ ...prev, [ph]: val }))}
                      />
                    </View>
                  ))}
                </View>
                <AnimatedButton
                  style={styles.primaryBtn}
                  onPress={async () => {
                    try {
                      const res = await api.sendDltCampaign({
                        templateId: activeTemplate.id,
                        targetAudience: 'ALL_PARENTS',
                        variables: varInputs
                      });
                      setNotice(`✅ DLT Validated & Dispatched to ${res.dispatchedCount} parent(s)!`);
                      loadData();
                    } catch (e: any) {
                      setNotice(`⚠️ ${e.message}`);
                    }
                  }}
                >
                  <Text style={styles.primaryBtnText}>Validate DLT & Dispatch to Parents</Text>
                </AnimatedButton>
              </>
            )}
          </AnimatedHoverCard>

          <AnimatedHoverCard style={styles.card}>
            <Text style={styles.cardTitle}>Register New DLT Template</Text>
            <View style={styles.formGrid}>
              <View style={{ flex: 1, minWidth: 170 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>DLT Template ID <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={styles.input} placeholder="e.g. DLT-SKD-1003" placeholderTextColor="#94A3B8" value={newTplId} onChangeText={setNewTplId} />
              </View>
              <View style={{ flex: 1, minWidth: 140 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Sender ID <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={styles.input} placeholder="e.g. SKANDA" placeholderTextColor="#94A3B8" value={newSenderId} onChangeText={setNewSenderId} />
              </View>
              <View style={{ flex: 1, minWidth: 180 }}>
                <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Trigger Event <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={styles.input} placeholder="e.g. ABSENCE / FEE_DUE" placeholderTextColor="#94A3B8" value={newTrigger} onChangeText={setNewTrigger} />
              </View>
            </View>
            <View>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Template Body <Text style={{ color: '#DC2626' }}>*</Text></Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Dear parent, {{student}} is absent today."
                placeholderTextColor="#94A3B8"
                value={newBody}
                onChangeText={setNewBody}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <AnimatedButton
                style={styles.primaryBtn}
                onPress={async () => {
                  if (!newTplId.trim() || !newBody.trim()) return;
                  if (editingTplId) {
                    await api.updateDltTemplate(editingTplId, {
                      templateId: newTplId,
                      senderId: newSenderId,
                      channel: newChannel,
                      eventTrigger: newTrigger,
                      bodyWithPlaceholders: newBody
                    });
                    setEditingTplId(null);
                    setNotice('✅ DLT Template updated.');
                  } else {
                    await api.createDltTemplate({
                      templateId: newTplId,
                      senderId: newSenderId,
                      channel: newChannel,
                      eventTrigger: newTrigger,
                      bodyWithPlaceholders: newBody
                    });
                    setNotice('✅ DLT Template registered.');
                  }
                  setNewTplId('');
                  setNewBody('');
                  loadData();
                }}
              >
                <Text style={styles.primaryBtnText}>{editingTplId ? 'Update DLT Template' : 'Save DLT Template'}</Text>
              </AnimatedButton>
              {editingTplId && (
                <TouchableOpacity
                  style={styles.chip}
                  onPress={() => {
                    setEditingTplId(null);
                    setNewTplId('');
                    setNewBody('');
                  }}
                >
                  <Text style={styles.chipText}>Cancel Edit</Text>
                </TouchableOpacity>
              )}
              {activeTemplate && (
                <TouchableOpacity
                  style={styles.chip}
                  onPress={() => {
                    setEditingTplId(activeTemplate.id);
                    setNewTplId(activeTemplate.templateId || '');
                    setNewSenderId(activeTemplate.senderId || 'SKANDA');
                    setNewChannel((activeTemplate.channel as 'SMS' | 'WHATSAPP') || 'SMS');
                    setNewTrigger(activeTemplate.eventTrigger || 'ABSENCE');
                    setNewBody(activeTemplate.bodyWithPlaceholders || '');
                  }}
                >
                  <Text style={styles.chipText}>✏️ Edit Selected Template</Text>
                </TouchableOpacity>
              )}
            </View>
          </AnimatedHoverCard>

          {logs.length > 0 && (
            <AnimatedHoverCard style={styles.card}>
              <Text style={styles.cardTitle}>Recent Campaign Delivery Logs ({logs.length})</Text>
              {logs.slice(0, 8).map((l) => (
                <View key={l.id} style={styles.listRow}>
                  <Text style={styles.itemTitle}>
                    [{l.channel}] {l.recipientPhone} — {l.templateId} ({l.status})
                  </Text>
                  <Text style={styles.itemSub}>{l.renderedBody}</Text>
                </View>
              ))}
            </AnimatedHoverCard>
          )}
        </View>
      )}

      {/* WHATSAPP BOT SIMULATOR (ADMIN & PARENT) */}
      {(mode === 'parent' || (mode === 'admin' && (whatsappOnly || subTab === 'whatsapp'))) && (
        <AnimatedHoverCard style={styles.card}>
          <Text style={styles.cardTitle}>🤖 Interactive WhatsApp Parent Bot Simulator</Text>
          <View>
            <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Registered Parent Mobile <Text style={{ color: '#DC2626' }}>*</Text></Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 9876543210"
              placeholderTextColor="#94A3B8"
              value={waPhone}
              onChangeText={setWaPhone}
            />
          </View>
          <View style={styles.chipRow}>
            {[
              { label: 'Hi / Start', cmd: 'hi' },
              { label: '1. Attendance', cmd: '1' },
              { label: '2. Fee & UPI', cmd: '2' },
              { label: '3. Fee Receipt', cmd: '3' },
              { label: '4. Exams', cmd: '4' },
              { label: '5. Notices', cmd: '5' }
            ].map((q) => (
              <TouchableOpacity key={q.cmd} style={styles.chip} onPress={() => handleSendWa(q.cmd)}>
                <Text style={styles.chipText}>{q.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={styles.chatBox}>
            {waMessages.map((m, idx) => (
              <View key={idx} style={[styles.chatBubble, m.from === 'user' ? styles.chatUser : styles.chatBot]}>
                <Text style={m.from === 'user' ? styles.chatUserText : styles.chatBotText}>{m.text}</Text>
              </View>
            ))}
          </View>
          <View style={[styles.chatInputRow, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Bot Message</Text>
              <TextInput
                style={[styles.input, { marginBottom: 0 }]}
                placeholder="e.g. 1, 2, or 2026-12-05 | Fever"
                placeholderTextColor="#94A3B8"
                value={waInput}
                onChangeText={setWaInput}
              />
            </View>
            <AnimatedButton style={styles.primaryBtn} onPress={() => handleSendWa()}>
              <Text style={styles.primaryBtnText}>Send</Text>
            </AnimatedButton>
          </View>
        </AnimatedHoverCard>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: { gap: spacing.md },
  noticeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    padding: spacing.md,
    borderRadius: borderRadius.md
  },
  noticeText: { color: '#1E3A8A', fontWeight: '600', flex: 1 },
  dismissText: { color: '#1D4ED8', fontWeight: '800', fontSize: 16, paddingLeft: 12 },
  heroBanner: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  heroTitle: { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  heroSub: { fontSize: 13, color: '#64748B', marginTop: 4 },
  subTabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  subTabPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  subTabPillActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  subTabText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  subTabTextActive: { color: '#FFFFFF' },
  sectionStack: { gap: spacing.md },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: spacing.sm },
  formGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: borderRadius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    backgroundColor: '#F8FAFC',
    minWidth: 180,
    flex: 1,
    marginBottom: spacing.xs
  },
  primaryBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: borderRadius.md,
    alignItems: 'center',
    alignSelf: 'flex-start'
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
  eventBlock: { paddingTop: spacing.sm, marginTop: spacing.sm, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  eventBlockEditing: { backgroundColor: '#F8FAFF', borderRadius: borderRadius.md, padding: spacing.sm, borderWidth: 1, borderColor: '#93C5FD' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  slotsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  slotChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md, borderWidth: 1 },
  slotAvail: { backgroundColor: '#EFF6FF', borderColor: '#93C5FD' },
  slotBooked: { backgroundColor: '#F1F5F9', borderColor: '#CBD5E1' },
  slotBlocked: { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
  slotMyBooked: { backgroundColor: '#ECFDF5', borderColor: '#34D399' },
  slotAvailText: { color: '#1D4ED8', fontWeight: '700', fontSize: 12 },
  slotBookedText: { color: '#475569', fontWeight: '600', fontSize: 12 },
  slotBlockedText: { color: '#B91C1C', fontWeight: '700', fontSize: 12 },
  slotMyBookedText: { color: '#047857', fontWeight: '800', fontSize: 12 },
  slotMiniBtn: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 },
  slotMiniBtnText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  mySlotBanner: { marginTop: 8, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8 },
  mySlotBannerText: { fontSize: 12.5, fontWeight: '700', color: '#047857' },
  missedAlertBox: { marginTop: 8, backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 12 },
  missedAlertTitle: { fontSize: 13, fontWeight: '800', color: '#B91C1C' },
  missedAlertText: { fontSize: 12.5, color: '#7F1D1D', marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#CBD5E1' },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  templatePreview: {
    backgroundColor: '#F8FAFC',
    padding: spacing.md,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    fontSize: 13,
    color: '#1E293B',
    marginBottom: spacing.sm
  },
  listRow: { paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: '#F1F5F9' },
  itemTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  itemSub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  chatBox: { backgroundColor: '#F1F5F9', borderRadius: borderRadius.md, padding: spacing.md, gap: 8, marginBottom: spacing.sm },
  chatBubble: { maxWidth: '85%', padding: 10, borderRadius: borderRadius.md },
  chatUser: { alignSelf: 'flex-end', backgroundColor: '#1D4ED8' },
  chatBot: { alignSelf: 'flex-start', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0' },
  chatUserText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  chatBotText: { color: '#0F172A', fontSize: 13 },
  chatInputRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' }
});
