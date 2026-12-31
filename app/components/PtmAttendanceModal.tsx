import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import api from '../services/api';
import { FloatingSelect } from './FloatingSelect';
import { formatHHMMTo12h, formatIstTimestamp } from '../utils/ptmHelpers';

interface PtmAttendanceModalProps {
  visible: boolean;
  event: any | null;
  students: any[];
  onClose: () => void;
  onUpdated: (updatedEvent?: any) => void;
  onNotify: (msg: string) => void;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none', boxSizing: 'border-box' } as any) : {};

export const PtmAttendanceModal: React.FC<PtmAttendanceModalProps> = ({
  visible,
  event,
  students,
  onClose,
  onUpdated,
  onNotify
}) => {
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});
  const [selectedSlotMap, setSelectedSlotMap] = useState<Record<string, string>>({});
  const [slotErrorMap, setSlotErrorMap] = useState<Record<string, string>>({});
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [batchSlotId, setBatchSlotId] = useState<string>('');
  const [batchSaving, setBatchSaving] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [bulkSending, setBulkSending] = useState(false);
  const [previewTarget, setPreviewTarget] = useState<{
    studentId: string;
    studentName: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!visible || !event) {
      setPreviewTarget(null);
      setSlotErrorMap({});
      setSelectedStudentIds([]);
      setBatchSlotId('');
      return;
    }
    const nextFb: Record<string, string> = {};
    const nextSlots: Record<string, string> = {};
    (Array.isArray(event.slots) ? event.slots : []).forEach((sl: any) => {
      if (sl?.studentId) {
        nextSlots[String(sl.studentId)] = String(sl.id);
        if (sl?.teacherFeedback) nextFb[String(sl.studentId)] = String(sl.teacherFeedback);
      }
    });
    (Array.isArray(event.attendanceRecords) ? event.attendanceRecords : []).forEach((att: any) => {
      if (att?.studentId) {
        if (att?.slotId) nextSlots[String(att.studentId)] = String(att.slotId);
        if (att?.teacherFeedback) nextFb[String(att.studentId)] = String(att.teacherFeedback);
      }
    });
    setFeedbackMap(nextFb);
    setSelectedSlotMap(nextSlots);
    setSlotErrorMap({});
    setSelectedStudentIds([]);
    const firstOpen = (Array.isArray(event.slots) ? event.slots : []).find((s: any) => s.status !== 'CANCELLED' && s.status !== 'BLOCKED');
    setBatchSlotId(firstOpen ? String(firstOpen.id) : '');
    setPreviewTarget(null);
  }, [visible, event?.id]);

  const roster = useMemo(() => {
    if (!event) return [];
    const tClass = String(event.targetClass || 'ALL').trim();
    const tSec = String(event.targetSection || 'ALL').trim().toUpperCase();
    const tStudentId = event.targetStudentId ? String(event.targetStudentId) : '';
    const slots = Array.isArray(event.slots) ? event.slots : [];
    const attRecords = Array.isArray(event.attendanceRecords) ? event.attendanceRecords : [];

    const filteredStudents = (Array.isArray(students) ? students : []).filter((st: any) => {
      if (!st?.id) return false;
      if (tStudentId) return String(st.id) === tStudentId;
      if (tClass && tClass !== 'ALL' && String(st.classOrCourse || '').trim() !== tClass) return false;
      if (tSec && tSec !== 'ALL' && String(st.section || '').trim().toUpperCase() !== tSec) return false;
      return true;
    });

    const seenIds = new Set(filteredStudents.map((s: any) => String(s.id)));
    const extraFromSlots = slots
      .filter((sl: any) => sl?.student?.id && !seenIds.has(String(sl.student.id)))
      .map((sl: any) => sl.student);

    return [...filteredStudents, ...extraFromSlots].map((st: any) => {
      const sid = String(st.id);
      const att = attRecords.find((a: any) => String(a?.studentId || '') === sid);
      const slot =
        (att?.slotId ? slots.find((sl: any) => String(sl.id) === String(att.slotId)) : null) ||
        slots.find((sl: any) => String(sl?.studentId || '') === sid);
      return {
        student: st,
        slot: slot || null,
        attendanceStatus: String(att?.attendanceStatus || slot?.attendanceStatus || 'SCHEDULED'),
        missedNoticeSentAt: att?.missedNoticeSentAt || slot?.missedNoticeSentAt || null
      };
    });
  }, [event, students]);

  const missedOrUnassignedIds = useMemo(() => {
    return roster
      .filter((r) => r.attendanceStatus === 'MISSED' || (!r.slot && r.attendanceStatus === 'SCHEDULED'))
      .map((r) => String(r.student.id));
  }, [roster]);

  const buildDefaultMissedMessage = (st: any) => {
    if (!event) return '';
    const studentName = String(st?.user?.fullName || st?.fullName || 'Student');
    const classLabel = `${String(st?.classOrCourse || '')}${st?.section ? ` - ${String(st.section)}` : ''}`.trim() || 'Class';
    const teacherName = String(event?.teacher?.fullName || 'Class Teacher');
    const fb = (feedbackMap[String(st.id)] || '').trim();
    const fbText = fb ? ` Feedback: ${fb}.` : '';
    return `Dear Parent, you missed today's PTM (${String(event.title || 'PTM')}) for ${studentName} (${classLabel}) on ${String(event.eventDate || '')} (${formatHHMMTo12h(event.startTime)} – ${formatHHMMTo12h(event.endTime)} IST).${fbText} Please connect with the class teacher or request a follow-up slot. Regards, ${teacherName} (Class Teacher).`;
  };

  const handleMarkStatus = async (
    studentId: string,
    currentSlotId: string | undefined,
    status: 'ATTENDED' | 'MISSED',
    explicitSlotId?: string
  ) => {
    if (!event?.id) return;
    const chosenSlotId = explicitSlotId || selectedSlotMap[studentId] || currentSlotId || '';

    if (status === 'ATTENDED' && !chosenSlotId) {
      setSlotErrorMap((prev) => ({
        ...prev,
        [studentId]: 'Select the time slot for this student to mark Attended.'
      }));
      return;
    }

    setSlotErrorMap((prev) => {
      const next = { ...prev };
      delete next[studentId];
      return next;
    });

    setSavingId(studentId);
    try {
      const res = await api.markPtmAttendance(event.id, {
        studentId,
        slotId: status === 'ATTENDED' ? chosenSlotId : undefined,
        attendanceStatus: status,
        teacherFeedback: feedbackMap[studentId] || ''
      });
      if (status === 'MISSED') {
        setSelectedSlotMap((prev) => {
          const next = { ...prev };
          delete next[studentId];
          return next;
        });
      }
      onNotify(
        status === 'ATTENDED'
          ? '✅ Marked Attended and bound time slot.'
          : '✅ Marked Missed and released any previously held slot.'
      );
      onUpdated(res?.event);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to update PTM attendance.'}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleSendSingleMissed = async () => {
    if (!event?.id || !previewTarget) return;
    setSavingId(previewTarget.studentId);
    try {
      const res = await api.notifyMissedPtm(event.id, {
        studentId: previewTarget.studentId,
        message: previewTarget.message.trim(),
        teacherFeedback: feedbackMap[previewTarget.studentId] || ''
      });
      setSelectedSlotMap((prev) => {
        const next = { ...prev };
        delete next[previewTarget.studentId];
        return next;
      });
      onNotify(`✅ Missed PTM notice sent to ${previewTarget.studentName}'s parent.`);
      setPreviewTarget(null);
      onUpdated(res?.event);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to send missed PTM notice.'}`);
    } finally {
      setSavingId(null);
    }
  };

  const handleBulkNotifyMissed = async () => {
    if (!event?.id || missedOrUnassignedIds.length === 0) return;
    setBulkSending(true);
    try {
      const res = await api.notifyMissedPtm(event.id, {
        studentIds: missedOrUnassignedIds
      });
      onNotify(`✅ Sent Missed PTM notice to ${res?.notifiedCount || missedOrUnassignedIds.length} parent(s).`);
      onUpdated(res?.event);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to notify missed parents.'}`);
    } finally {
      setBulkSending(false);
    }
  };

  const allSlots = Array.isArray(event?.slots) ? event.slots : [];

  const selectableSlots = useMemo(() => {
    return allSlots
      .filter((sl: any) => sl.status !== 'CANCELLED' && sl.status !== 'BLOCKED')
      .map((sl: any) => {
        const count = Array.isArray(sl.attendees) ? sl.attendees.length : (sl.attendedCount ?? 0);
        return {
          label: `${formatHHMMTo12h(sl.startTime)} – ${formatHHMMTo12h(sl.endTime)} (${count} attended)`,
          value: String(sl.id)
        };
      });
  }, [allSlots]);

  const handleBatchMarkAttended = async () => {
    if (!event?.id || !batchSlotId || selectedStudentIds.length === 0) {
      onNotify('⚠️ Select a time slot and check at least one student.');
      return;
    }
    setBatchSaving(true);
    try {
      const res = await api.markPtmAttendance(event.id, {
        studentIds: selectedStudentIds,
        slotId: batchSlotId,
        attendanceStatus: 'ATTENDED'
      });
      setSelectedSlotMap((prev) => {
        const next = { ...prev };
        selectedStudentIds.forEach((id) => {
          next[id] = batchSlotId;
        });
        return next;
      });
      onNotify(`✅ Marked ${selectedStudentIds.length} student(s) Attended in selected slot.`);
      setSelectedStudentIds([]);
      onUpdated(res?.event);
    } catch (e: any) {
      onNotify(`⚠️ ${e.message || 'Failed to mark selected students attended.'}`);
    } finally {
      setBatchSaving(false);
    }
  };

  const toggleStudentCheck = (sid: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid]
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          <View style={styles.headerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>📋 PTM Attendance & Missed Follow-Up</Text>
              {event && (
                <Text style={styles.subtitle}>
                  {String(event.title || 'PTM')} • {String(event.eventDate || '')} ({formatHHMMTo12h(event.startTime)} – {formatHHMMTo12h(event.endTime)} IST)
                </Text>
              )}
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.topActionBar}>
            <Text style={styles.rosterCount}>Class Roster ({roster.length} students)</Text>
            <TouchableOpacity
              style={[
                styles.bulkBtn,
                (missedOrUnassignedIds.length === 0 || bulkSending) && { opacity: 0.5 }
              ]}
              disabled={missedOrUnassignedIds.length === 0 || bulkSending}
              onPress={handleBulkNotifyMissed}
            >
              <Text style={styles.bulkBtnText}>
                {bulkSending ? 'Sending...' : `Notify All Missed Parents (${missedOrUnassignedIds.length})`}
              </Text>
            </TouchableOpacity>
          </View>

          {roster.length > 0 && selectableSlots.length > 0 && (
            <View style={styles.batchBar}>
              <View style={{ flex: 1, minWidth: 210 }}>
                <FloatingSelect
                  label="Quick Multi-Student Slot Assignment"
                  value={batchSlotId}
                  placeholder="Select time slot..."
                  options={selectableSlots}
                  onSelect={setBatchSlotId}
                />
              </View>
              <TouchableOpacity
                style={[
                  styles.batchConfirmBtn,
                  (selectedStudentIds.length === 0 || !batchSlotId || batchSaving) && { opacity: 0.5 }
                ]}
                disabled={selectedStudentIds.length === 0 || !batchSlotId || batchSaving}
                onPress={handleBatchMarkAttended}
              >
                <Text style={styles.batchConfirmBtnText}>
                  {batchSaving ? 'Saving...' : `Mark Selected Attended (${selectedStudentIds.length})`}
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {previewTarget && (
            <View style={styles.previewBox}>
              <Text style={styles.previewTitle}>
                ✉️ Preview Missed PTM Message for {previewTarget.studentName}
              </Text>
              <TextInput
                style={[styles.feedbackInput, { minHeight: 74, textAlignVertical: 'top' }, webNoOutline]}
                multiline
                value={previewTarget.message}
                onChangeText={(txt) => setPreviewTarget({ ...previewTarget, message: txt })}
                placeholder="Enter missed PTM message..."
                placeholderTextColor="#94A3B8"
              />
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
                <TouchableOpacity
                  style={styles.sendConfirmBtn}
                  disabled={savingId === previewTarget.studentId}
                  onPress={handleSendSingleMissed}
                >
                  <Text style={styles.sendConfirmBtnText}>
                    {savingId === previewTarget.studentId ? 'Sending...' : 'Confirm & Send Notice'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.cancelSmallBtn} onPress={() => setPreviewTarget(null)}>
                  <Text style={styles.cancelSmallBtnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <ScrollView style={styles.scrollBody} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
            {roster.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={styles.emptyText}>No students found for this PTM's target class/section.</Text>
              </View>
            ) : (
              roster.map((row) => {
                const st = row.student;
                const sid = String(st.id);
                const sName = String(st?.user?.fullName || st?.fullName || 'Student');
                const admNo = String(st?.admissionNo || st?.rollNumber || '—');
                const isAttended = row.attendanceStatus === 'ATTENDED';
                const isMissed = row.attendanceStatus === 'MISSED';
                const isRescheduled = row.attendanceStatus === 'RESCHEDULED';
                const slotLabel = row.slot
                  ? `${formatHHMMTo12h(row.slot.startTime)} – ${formatHHMMTo12h(row.slot.endTime)}${isAttended ? ' • Attended' : ''}`
                  : 'Not Assigned';
                const notifiedTime = formatIstTimestamp(row.missedNoticeSentAt);
                const slotError = slotErrorMap[sid] || '';

                const currentSelectedSlot = selectedSlotMap[sid] || (row.slot ? String(row.slot.id) : '');
                const isChecked = selectedStudentIds.includes(sid);

                return (
                  <View key={sid} style={styles.studentRow}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <TouchableOpacity
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 180 }}
                        onPress={() => toggleStudentCheck(sid)}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.checkboxBox, isChecked && styles.checkboxBoxChecked]}>
                          {isChecked && <Text style={styles.checkboxTick}>✓</Text>}
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.studentName}>{sName} ({admNo})</Text>
                          <Text style={[styles.studentMeta, isAttended && { color: '#047857', fontWeight: '700' }]}>
                            {String(st?.classOrCourse || '—')}{st?.section ? ` • Sec ${String(st.section)}` : ''} • Slot: {slotLabel}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {notifiedTime ? (
                          <View style={styles.notifiedBadge}>
                            <Text style={styles.notifiedBadgeText}>Notified ✓ {notifiedTime}</Text>
                          </View>
                        ) : null}
                        <TouchableOpacity
                          style={[styles.statusToggle, isAttended && styles.attendedActive]}
                          disabled={savingId === sid}
                          onPress={() => handleMarkStatus(sid, row.slot?.id, 'ATTENDED')}
                        >
                          <Text style={[styles.statusToggleText, isAttended && { color: '#047857' }]}>Attended</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.statusToggle, isMissed && styles.missedActive]}
                          disabled={savingId === sid}
                          onPress={() => handleMarkStatus(sid, row.slot?.id, 'MISSED')}
                        >
                          <Text style={[styles.statusToggleText, isMissed && { color: '#B91C1C' }]}>Missed</Text>
                        </TouchableOpacity>
                        {isRescheduled && (
                          <View style={styles.rescheduledBadge}>
                            <Text style={styles.rescheduledBadgeText}>Follow-Up Requested</Text>
                          </View>
                        )}
                      </View>
                    </View>

                    <View style={{ marginTop: 8 }}>
                      <View style={[slotError ? styles.slotPickerHighlight : undefined]}>
                        <FloatingSelect
                          label="Select Time Slot"
                          value={currentSelectedSlot}
                          placeholder={selectableSlots.length > 0 ? 'Choose 10-min slot...' : 'No open slots left'}
                          options={selectableSlots}
                          onSelect={(val) => {
                            setSelectedSlotMap((prev) => ({ ...prev, [sid]: val }));
                            setSlotErrorMap((prev) => {
                              const next = { ...prev };
                              delete next[sid];
                              return next;
                            });
                            if (isAttended && val !== row.slot?.id) {
                              handleMarkStatus(sid, row.slot?.id, 'ATTENDED', val);
                            }
                          }}
                        />
                      </View>
                      {slotError ? (
                        <Text style={styles.slotErrorText}>{slotError}</Text>
                      ) : null}
                    </View>

                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                      <TextInput
                        style={[styles.feedbackInput, { flex: 1, minWidth: 200 }, webNoOutline]}
                        value={feedbackMap[sid] || ''}
                        onChangeText={(txt) => setFeedbackMap((prev) => ({ ...prev, [sid]: txt }))}
                        placeholder="Teacher Feedback (optional remarks)..."
                        placeholderTextColor="#94A3B8"
                      />
                      <TouchableOpacity
                        style={styles.sendMissedBtn}
                        disabled={savingId === sid}
                        onPress={() =>
                          setPreviewTarget({
                            studentId: sid,
                            studentName: sName,
                            message: buildDefaultMissedMessage(st)
                          })
                        }
                      >
                        {savingId === sid ? (
                          <ActivityIndicator size="small" color="#B45309" />
                        ) : (
                          <Text style={styles.sendMissedBtnText}>Send Missed PTM Msg</Text>
                        )}
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          <View style={styles.footerRow}>
            <TouchableOpacity style={styles.closeFooterBtn} onPress={onClose}>
              <Text style={styles.closeFooterText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  modalCard: {
    width: '100%',
    maxWidth: 820,
    maxHeight: '85vh' as any,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 10
  },
  title: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  subtitle: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center'
  },
  closeBtnText: { fontSize: 15, fontWeight: '800', color: '#334155' },
  topActionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    marginBottom: 10
  },
  rosterCount: { fontSize: 13, fontWeight: '700', color: '#334155' },
  bulkBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  bulkBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  batchBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 10,
    padding: 10,
    marginBottom: 10
  },
  batchConfirmBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8
  },
  batchConfirmBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  checkboxBox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center'
  },
  checkboxBoxChecked: {
    backgroundColor: '#1D4ED8',
    borderColor: '#1D4ED8'
  },
  checkboxTick: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  previewBox: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FCD34D',
    borderRadius: 10,
    padding: 12,
    marginBottom: 10
  },
  previewTitle: { fontSize: 12.5, fontWeight: '800', color: '#92400E', marginBottom: 6 },
  sendConfirmBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  sendConfirmBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  cancelSmallBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  cancelSmallBtnText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  scrollBody: { flexGrow: 0 },
  emptyBox: {
    padding: 20,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    alignItems: 'center'
  },
  emptyText: { fontSize: 13, color: '#64748B', fontWeight: '600' },
  studentRow: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12
  },
  studentName: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  studentMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  statusToggle: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF'
  },
  attendedActive: { backgroundColor: '#ECFDF5', borderColor: '#34D399' },
  missedActive: { backgroundColor: '#FEF2F2', borderColor: '#F87171' },
  statusToggleText: { fontSize: 12, fontWeight: '700', color: '#475569' },
  notifiedBadge: {
    backgroundColor: '#EFF6FF',
    borderColor: '#93C5FD',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  notifiedBadgeText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  rescheduledBadge: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  rescheduledBadgeText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  slotPickerHighlight: {
    borderWidth: 1.5,
    borderColor: '#DC2626',
    borderRadius: 10,
    padding: 4,
    backgroundColor: '#FEF2F2'
  },
  slotErrorText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
    marginTop: 4
  },
  feedbackInput: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
    color: '#0F172A'
  },
  sendMissedBtn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  sendMissedBtnText: { fontSize: 12, fontWeight: '800', color: '#B45309' },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0'
  },
  closeFooterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF'
  },
  closeFooterText: { fontSize: 13, fontWeight: '700', color: '#334155' }
});
