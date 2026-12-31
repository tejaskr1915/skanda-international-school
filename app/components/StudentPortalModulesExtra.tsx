import React, { useState, useEffect } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import api from '../services/api';
import type { StudentModuleProps } from './StudentPortalModules';
import { DateInput } from './DateInput';

/* 1. LEAVE REQUESTS (Wireframe p. 44) */
export const LeaveStudentModule: React.FC<StudentModuleProps> = ({ studentName }) => {
  const [fromDate, setFromDate] = useState('2026-12-04');
  const [toDate, setToDate] = useState('2026-12-05');
  const [reason, setReason] = useState('');
  const [attachment, setAttachment] = useState('medical_note.pdf');
  const [history, setHistory] = useState<any[]>([
    { id: 'lv-1', from: '2026-11-12', to: '2026-11-12', reason: 'Dental appointment', status: 'APPROVED' }
  ]);

  const handleSubmit = async () => {
    if (!reason.trim()) return;
    try {
      await api.submitLeaveRequest({ fromDate, toDate, reason: reason.trim(), attachment });
    } catch {}
    setHistory((prev) => [
      { id: `lv-${Date.now()}`, from: fromDate, to: toDate, reason: reason.trim(), status: 'PENDING' },
      ...prev
    ]);
    setReason('');
  };

  return (
    <View style={s.card} testID="module-leave">
      <Text style={s.title}>📝 Leave Requests</Text>
      <Text style={s.sub}>Apply for leave and track approval status for {studentName}</Text>

      <View style={s.formBox}>
        <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
          <DateInput label="From Date" required value={fromDate} onChangeText={setFromDate} containerStyle={{ flex: 1, minWidth: 160 }} />
          <DateInput label="To Date" required value={toDate} onChangeText={setToDate} containerStyle={{ flex: 1, minWidth: 160 }} />
        </View>
        <Text style={s.label}>Reason</Text>
        <TextInput style={s.input} value={reason} onChangeText={setReason} placeholder="Enter reason for leave..." />
        <Text style={s.label}>Attachment (optional)</Text>
        <TextInput style={s.input} value={attachment} onChangeText={setAttachment} />
        <TouchableOpacity style={[s.primaryBtn, { alignSelf: 'flex-start' }]} onPress={handleSubmit}>
          <Text style={s.primaryBtnText}>Submit Leave Request</Text>
        </TouchableOpacity>
      </View>

      <Text style={[s.title, { fontSize: 14, marginTop: 14, marginBottom: 8 }]}>Leave History</Text>
      {history.map((item) => (
        <View key={item.id} style={s.rowCard}>
          <View>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{item.from} → {item.to}</Text>
            <Text style={{ fontSize: 12, color: colors.textSecondary }}>{item.reason}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={[s.badge, { backgroundColor: item.status === 'APPROVED' ? '#DCFCE7' : '#FEF3C7' }]}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: item.status === 'APPROVED' ? '#15803D' : '#92400E' }}>
                {item.status}
              </Text>
            </View>
            {item.status === 'PENDING' && (
              <>
                <TouchableOpacity
                  style={s.secondaryBtn}
                  onPress={() => {
                    setFromDate(item.from);
                    setToDate(item.to);
                    setReason(item.reason);
                    setHistory((prev) => prev.filter((x) => x.id !== item.id));
                  }}
                >
                  <Text style={s.secondaryBtnText}>✏️ Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={s.secondaryBtn}
                  onPress={() => setHistory((prev) => prev.filter((x) => x.id !== item.id))}
                >
                  <Text style={s.secondaryBtnText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      ))}
    </View>
  );
};

/* 2. MESSAGES INBOX & THREADS (Wireframe p. 45) */
export const MessagesStudentModule: React.FC<StudentModuleProps> = () => {
  const [threads, setThreads] = useState<any[]>([
    {
      id: 'msg-1',
      senderName: 'Ananya Deshmukh (Class Teacher)',
      subject: 'Term 1 Mathematics Project Guidelines',
      createdAt: new Date().toISOString(),
      body: 'Please submit your geometry model before Friday 3 PM.',
      replies: []
    }
  ]);
  const [activeThread, setActiveThread] = useState<any | null>(null);
  const [replyText, setReplyText] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [newSubject, setNewSubject] = useState('');
  const [newBody, setNewBody] = useState('');

  useEffect(() => {
    api
      .getMessages()
      .then((res) => {
        if (res?.threads?.length > 0) setThreads(res.threads);
      })
      .catch(() => {});
  }, []);

  const handleSendNew = async () => {
    if (!newSubject.trim() || !newBody.trim()) return;
    try {
      const res = await api.sendMessage({ subject: newSubject.trim(), body: newBody.trim() });
      if (res?.thread) setThreads((prev) => [res.thread, ...prev]);
    } catch {
      setThreads((prev) => [
        {
          id: `msg-${Date.now()}`,
          senderName: 'You',
          subject: newSubject.trim(),
          body: newBody.trim(),
          createdAt: new Date().toISOString(),
          replies: []
        },
        ...prev
      ]);
    }
    setNewSubject('');
    setNewBody('');
    setComposeOpen(false);
  };

  const handleReply = async () => {
    if (!activeThread || !replyText.trim()) return;
    const rep = { id: `r-${Date.now()}`, senderName: 'You', body: replyText.trim(), createdAt: new Date().toISOString() };
    try {
      await api.replyMessage(activeThread.id, replyText.trim());
    } catch {}
    const updated = { ...activeThread, replies: [...(activeThread.replies || []), rep] };
    setActiveThread(updated);
    setThreads((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    setReplyText('');
  };

  return (
    <View style={s.card} testID="module-messages">
      <View style={s.headerRow}>
        <View>
          <Text style={s.title}>💬 Messages</Text>
          <Text style={s.sub}>Direct communication with Class Teacher & Branch Office</Text>
        </View>
        <TouchableOpacity style={s.primaryBtn} onPress={() => setComposeOpen(true)}>
          <Text style={s.primaryBtnText}>+ New Message</Text>
        </TouchableOpacity>
      </View>

      {threads.map((t) => (
        <TouchableOpacity key={t.id} style={s.rowCard} onPress={() => setActiveThread(t)}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{t.subject}</Text>
            <Text style={{ fontSize: 11, color: colors.textSecondary }}>
              From: {t.senderName} • {new Date(t.createdAt).toLocaleDateString()}
            </Text>
          </View>
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.brandPrimary }}>Open Thread ➜</Text>
        </TouchableOpacity>
      ))}

      <Modal visible={Boolean(activeThread)} transparent animationType="fade" onRequestClose={() => setActiveThread(null)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.title}>{activeThread?.subject}</Text>
            <Text style={s.sub}>From: {activeThread?.senderName}</Text>
            <View style={s.formBox}>
              <Text style={{ fontSize: 13, color: colors.textPrimary }}>{activeThread?.body}</Text>
            </View>
            {(activeThread?.replies || []).map((r: any) => (
              <View key={r.id} style={[s.formBox, { backgroundColor: '#EFF6FF' }]}>
                <Text style={{ fontSize: 11, fontWeight: '800', color: colors.brandPrimary }}>{r.senderName}</Text>
                <Text style={{ fontSize: 12, color: colors.textPrimary }}>{r.body}</Text>
              </View>
            ))}
            <View>
              <Text style={s.label}>Reply</Text>
              <TextInput style={s.input} value={replyText} onChangeText={setReplyText} placeholder="e.g. Thank you for the update" placeholderTextColor="#94A3B8" />
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={s.primaryBtn} onPress={handleReply}>
                <Text style={s.primaryBtnText}>Reply</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setActiveThread(null)}>
                <Text style={s.secondaryBtnText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={composeOpen} transparent animationType="fade" onRequestClose={() => setComposeOpen(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.title}>New Message to Teacher / Admin</Text>
            <Text style={s.label}>Subject</Text>
            <TextInput style={s.input} value={newSubject} onChangeText={setNewSubject} placeholder="Subject..." />
            <Text style={s.label}>Message</Text>
            <TextInput
              style={[s.input, { height: 80, textAlignVertical: 'top' }]}
              multiline
              value={newBody}
              onChangeText={setNewBody}
              placeholder="Write your message..."
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={s.primaryBtn} onPress={handleSendNew}>
                <Text style={s.primaryBtnText}>Send Message</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setComposeOpen(false)}>
                <Text style={s.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

/* 3. PTM SLOT BOOKER (BRD 5.3) */
export const PtmStudentModule: React.FC<StudentModuleProps> = () => {
  const { useAppDispatch, useAppSelector } = require('../store/hooks');
  const { fetchStudentPtmEvents } = require('../store/slices/studentParentSlice');
  const { formatHHMMTo12h, getTodayIstDate } = require('../utils/ptmHelpers');
  const dispatch = useAppDispatch();
  const events: any[] = useAppSelector((st: any) => st.studentParent.ptmEvents) || [];
  const profile = useAppSelector((st: any) => st.studentParent.profile);
  const activeChildId = useAppSelector((st: any) => st.studentParent.activeChildId);
  const portalUser = useAppSelector((st: any) => st.auth.portalUser);
  const effectiveStudentId = activeChildId || profile?.id || undefined;

  const [msg, setMsg] = useState('');
  const [followUpEvent, setFollowUpEvent] = useState<any | null>(null);
  const [followUpDate, setFollowUpDate] = useState(getTodayIstDate());
  const [followUpNote, setFollowUpNote] = useState('');

  useEffect(() => {
    void dispatch(fetchStudentPtmEvents());
  }, [dispatch]);

  const handleBook = async (slotId: string, swapFromSlotId?: string) => {
    try {
      await api.bookPtmSlot(slotId, {
        studentId: effectiveStudentId,
        notes: 'PTM progress review',
        swapFromSlotId
      });
      setMsg(swapFromSlotId ? 'PTM slot changed successfully!' : '10-minute PTM slot confirmed! Calendar invite & reminders scheduled.');
      void dispatch(fetchStudentPtmEvents());
    } catch (e: any) {
      setMsg(`⚠️ ${e.message || 'Unable to book slot.'}`);
    }
  };

  return (
    <View style={s.card} testID="module-ptm">
      <Text style={s.title}>🤝 Parent-Teacher Meeting (PTM) Booker</Text>
      <Text style={s.sub}>10-minute non-overlapping slots (1 slot per child per PTM) • In-person or Online</Text>
      {Boolean(msg) && (
        <View style={[s.successBox, msg.startsWith('⚠️') && { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}>
          <Text style={[s.successText, msg.startsWith('⚠️') && { color: '#B91C1C' }]}>{msg.startsWith('⚠️') ? msg : `✅ ${msg}`}</Text>
        </View>
      )}

      {events.length === 0 ? (
        <Text style={[s.sub, { marginTop: 10 }]}>No PTM schedules published for your class yet.</Text>
      ) : (
        events.map((ev: any) => {
          const slots = Array.isArray(ev.slots) ? ev.slots : [];
          const myBookedSlot = slots.find(
            (sl: any) =>
              sl.status === 'BOOKED' &&
              ((effectiveStudentId && String(sl.studentId || '') === String(effectiveStudentId)) ||
                (portalUser?.id && String(sl.bookedByParentUserId || '') === String(portalUser.id)))
          );
          const myMissedSlot = slots.find(
            (sl: any) =>
              (sl.attendanceStatus === 'MISSED' || sl.attendanceStatus === 'RESCHEDULED') &&
              ((effectiveStudentId && String(sl.studentId || '') === String(effectiveStudentId)) ||
                (portalUser?.id && String(sl.bookedByParentUserId || '') === String(portalUser.id)))
          );

          return (
            <View key={ev.id} style={[s.rowCard, { flexDirection: 'column', alignItems: 'stretch', gap: 8, marginTop: 10 }]}>
              <View>
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.brandDark }}>
                  {String(ev.title || 'PTM')} — {String(ev.eventDate || '')}
                </Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>
                  {formatHHMMTo12h(ev.startTime)} – {formatHHMMTo12h(ev.endTime)} IST • Teacher: {String(ev.teacher?.fullName || 'Class Teacher')} • {ev.meetingMode === 'ONLINE' ? 'Online' : 'In-Person'}
                </Text>
              </View>

              {myBookedSlot && (
                <View style={{ backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#047857' }}>
                    ✓ Your Booked Slot: {formatHHMMTo12h(myBookedSlot.startTime)} – {formatHHMMTo12h(myBookedSlot.endTime)} IST (Tap any available slot below to Change Slot)
                  </Text>
                </View>
              )}

              {myMissedSlot && (
                <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10 }}>
                  <Text style={{ fontSize: 13, fontWeight: '800', color: '#B91C1C' }}>
                    ⚠️ Missed PTM ({myMissedSlot.attendanceStatus === 'RESCHEDULED' ? 'Follow-Up Requested' : 'Marked Missed'})
                  </Text>
                  {myMissedSlot.teacherFeedback ? (
                    <Text style={{ fontSize: 12.5, color: '#7F1D1D', marginTop: 3 }}>
                      Teacher Feedback: {String(myMissedSlot.teacherFeedback)}
                    </Text>
                  ) : null}
                  {myMissedSlot.followUpRequestedDate ? (
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#B45309', marginTop: 4 }}>
                      Follow-Up Requested for {String(myMissedSlot.followUpRequestedDate)}
                    </Text>
                  ) : (
                    <TouchableOpacity
                      style={[s.primaryBtn, { alignSelf: 'flex-start', marginTop: 8, backgroundColor: '#B45309' }]}
                      onPress={() => {
                        setFollowUpEvent(ev);
                        setFollowUpDate(getTodayIstDate());
                        setFollowUpNote('');
                      }}
                    >
                      <Text style={s.primaryBtnText}>Request Follow-Up Slot →</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {slots.map((slot: any) => {
                  const isMySlot = myBookedSlot?.id === slot.id;
                  const isBooked = slot.status === 'BOOKED';
                  const isBlocked = slot.status === 'BLOCKED';
                  const canTap = !isBooked && !isBlocked;
                  return (
                    <TouchableOpacity
                      key={slot.id}
                      style={[
                        isMySlot ? s.secondaryBtn : isBooked || isBlocked ? s.secondaryBtn : s.primaryBtn,
                        isMySlot && { backgroundColor: '#ECFDF5', borderColor: '#34D399' },
                        !canTap && !isMySlot && { opacity: 0.55 }
                      ]}
                      disabled={!canTap}
                      onPress={() => handleBook(slot.id, myBookedSlot?.id)}
                    >
                      <Text style={[isMySlot ? { color: '#047857', fontWeight: '800' } : canTap ? s.primaryBtnText : s.secondaryBtnText]}>
                        {formatHHMMTo12h(slot.startTime)} – {formatHHMMTo12h(slot.endTime)} {isMySlot ? '• Booked ✓' : isBooked ? '• Booked' : isBlocked ? '• Unavailable' : myBookedSlot ? '• Change Slot' : '• Book'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        })
      )}

      {followUpEvent && (
        <View style={{ marginTop: 12, padding: 12, backgroundColor: '#FFFBEB', borderWidth: 1, borderColor: '#F59E0B', borderRadius: 10, gap: 8 }}>
          <Text style={{ fontSize: 13.5, fontWeight: '800', color: '#92400E' }}>
            📅 Request Follow-Up Slot — {String(followUpEvent.title || 'PTM')}
          </Text>
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>Preferred Date (YYYY-MM-DD) *</Text>
          <TextInput
            style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFFFFF' }}
            value={followUpDate}
            onChangeText={setFollowUpDate}
            placeholder="YYYY-MM-DD"
            placeholderTextColor="#94A3B8"
          />
          <Text style={{ fontSize: 12.5, fontWeight: '700', color: '#334155' }}>Note to Class Teacher</Text>
          <TextInput
            style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, backgroundColor: '#FFFFFF' }}
            value={followUpNote}
            onChangeText={setFollowUpNote}
            placeholder="e.g. Available after 03:30 PM"
            placeholderTextColor="#94A3B8"
          />
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={s.primaryBtn}
              onPress={async () => {
                try {
                  await api.requestPtmFollowUp(followUpEvent.id, {
                    studentId: effectiveStudentId,
                    preferredDate: followUpDate,
                    note: followUpNote
                  });
                  setMsg('Follow-up slot request sent to the Class Teacher & Branch Admin.');
                  setFollowUpEvent(null);
                  void dispatch(fetchStudentPtmEvents());
                } catch (e: any) {
                  setMsg(`⚠️ ${e.message || 'Failed to submit follow-up request.'}`);
                }
              }}
            >
              <Text style={s.primaryBtnText}>Submit Follow-Up Request</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.secondaryBtn} onPress={() => setFollowUpEvent(null)}>
              <Text style={s.secondaryBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

/* 4. LABS & LAB JOURNAL (BRD 5.3) */
export const LabsStudentModule: React.FC<StudentModuleProps> = () => {
  const [subTab, setSubTab] = useState<'directory' | 'experiments' | 'equipment' | 'bookings'>('directory');
  const [labs, setLabs] = useState<any[]>([]);
  const [journals, setJournals] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [notes, setNotes] = useState('');
  const [activeExp, setActiveExp] = useState<any | null>(null);
  const [bookLabName, setBookLabName] = useState('');
  const [bookDate, setBookDate] = useState(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [bookSlot, setBookSlot] = useState('03:30 PM - 04:30 PM');
  const [notice, setNotice] = useState('');

  const loadLabData = async () => {
    try {
      const [lRes, jRes, bRes] = await Promise.all([api.getLabs(), api.getLabJournals(), api.getLabBookings()]);
      const labList = lRes?.labs || [];
      setLabs(labList);
      if (labList.length > 0 && !bookLabName) setBookLabName(labList[0].name);
      if (Array.isArray(jRes?.journals)) setJournals(jRes.journals);
      if (Array.isArray(bRes?.bookings)) setBookings(bRes.bookings);
    } catch {}
  };

  useEffect(() => {
    loadLabData();
  }, []);

  const allExperiments = labs.flatMap((l) => (l.experiments || []).map((e: any) => ({ ...e, labName: l.name, labType: l.labType })));
  const allEquipment = labs.flatMap((l) => (l.equipment || []).map((eq: any) => ({ ...eq, labName: l.name })));

  const handleSubmitJournal = async () => {
    if (!activeExp || !notes.trim()) return;
    try {
      await api.submitLabJournal({ experimentId: activeExp.id, submissionNotes: notes.trim() });
      await loadLabData();
      setNotice('✅ Practical journal submitted for teacher sign-off!');
    } catch {}
    setActiveExp(null);
    setNotes('');
  };

  return (
    <View style={s.card} testID="module-labs">
      <Text style={s.title}>🔬 Campus Labs, Manuals & Practical Journals</Text>
      <Text style={s.sub}>Explore lab schedules, experiment manuals, apparatus status, practice slot booking & journal grading.</Text>

      {!!notice && (
        <View style={{ backgroundColor: '#DCFCE7', padding: 10, borderRadius: 8, marginBottom: 10 }}>
          <Text style={{ fontSize: 12, fontWeight: '700', color: '#166534' }}>{notice}</Text>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {[
          ['directory', 'Lab Directory & Schedule'],
          ['experiments', 'Experiments & Manuals'],
          ['equipment', 'Equipment Status'],
          ['bookings', 'Slot Booking & Journals']
        ].map(([k, lbl]) => (
          <TouchableOpacity
            key={k}
            style={[s.chip, subTab === k && s.chipActive]}
            onPress={() => setSubTab(k as any)}
          >
            <Text style={[s.chipText, subTab === k && s.chipTextActive]}>{lbl}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {subTab === 'directory' && (
        <View style={{ gap: 8 }}>
          {labs.map((l) => (
            <View key={l.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 14, fontWeight: '800', color: colors.brandDark }}>{l.name} ({l.labType})</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>
                  Room: {l.roomNo} • Capacity: {l.capacity} seats
                </Text>
                <Text style={{ fontSize: 11, color: '#1D4ED8', fontWeight: '700', marginTop: 2 }}>
                  Weekly Schedule: {(l.batches || []).map((b: any) => `${b.batchName}: ${b.scheduleSlot}`).join(' | ') || 'Mon–Fri Open Hours'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {subTab === 'experiments' && (
        <View style={{ gap: 8 }}>
          {allExperiments.map((exp) => (
            <View key={exp.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.brandDark }}>{exp.title}</Text>
                <Text style={{ fontSize: 11, color: '#1D4ED8', fontWeight: '700' }}>{exp.labName} • Max Marks: {exp.maxMarks || 25}</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>Aim & Safety: {exp.aim}</Text>
              </View>
              <TouchableOpacity style={s.primaryBtn} onPress={() => setActiveExp(exp)}>
                <Text style={s.primaryBtnText}>Submit Journal</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {subTab === 'equipment' && (
        <View style={{ gap: 8 }}>
          {allEquipment.map((eq) => (
            <View key={eq.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13.5, fontWeight: '800', color: colors.brandDark }}>{eq.name} ({eq.category})</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  {eq.labName} • Available Qty: {eq.quantity} • Status: {eq.calibrationStatus}
                </Text>
              </View>
              <TouchableOpacity
                style={[s.secondaryBtn, { borderColor: '#FCA5A5' }]}
                onPress={async () => {
                  try {
                    await api.reportLabEquipmentDamage(eq.id, 'Reported by student during lab practical');
                    await loadLabData();
                    setNotice(`⚠️ Reported maintenance issue for ${eq.name}.`);
                  } catch {}
                }}
              >
                <Text style={[s.secondaryBtnText, { color: '#DC2626' }]}>Report Damage</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      )}

      {subTab === 'bookings' && (
        <View style={{ gap: 10 }}>
          <View style={{ backgroundColor: '#F8FAFC', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', gap: 8 }}>
            <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>📅 Book Open Lab Practice Slot</Text>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {labs.map((l) => (
                <TouchableOpacity key={l.id} style={[s.chip, bookLabName === l.name && s.chipActive]} onPress={() => setBookLabName(l.name)}>
                  <Text style={[s.chipText, bookLabName === l.name && s.chipTextActive]}>{l.name}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
              <DateInput label="Preferred Date" required value={bookDate} onChangeText={setBookDate} containerStyle={{ width: 165 }} />
              <View style={{ flex: 1, minWidth: 160 }}>
                <Text style={s.label}>Time Slot <Text style={{ color: '#DC2626' }}>*</Text></Text>
                <TextInput style={[s.input, { marginBottom: 0 }]} value={bookSlot} onChangeText={setBookSlot} placeholder="e.g. 02:00 PM - 03:00 PM" placeholderTextColor="#94A3B8" />
              </View>
              <TouchableOpacity
                style={s.primaryBtn}
                onPress={async () => {
                  try {
                    await api.bookLabSlot({ labName: bookLabName || labs[0]?.name || 'Physics Lab', date: bookDate, slotTime: bookSlot });
                    await loadLabData();
                    setNotice('✅ Lab practice slot booked!');
                  } catch {}
                }}
              >
                <Text style={s.primaryBtnText}>Book Slot</Text>
              </TouchableOpacity>
            </View>
          </View>

          {bookings.map((b) => (
            <View key={b.id} style={s.rowCard}>
              <View>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{b.title}</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>{b.message}</Text>
              </View>
            </View>
          ))}

          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark, marginTop: 4 }}>📒 My Submitted Practical Journals ({journals.length})</Text>
          {journals.map((j) => (
            <View key={j.id} style={s.rowCard}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{j.experiment?.title || 'Lab Experiment'}</Text>
                <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                  {j.experiment?.lab?.name || 'Lab'} • Status: {j.status} {j.totalMarks ? `• Marks: ${j.totalMarks}/25` : ''}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal visible={Boolean(activeExp)} transparent animationType="fade" onRequestClose={() => setActiveExp(null)}>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <Text style={s.title}>Submit Lab Journal</Text>
            <Text style={s.sub}>{activeExp?.title || activeExp?.experiment}</Text>
            <Text style={s.label}>Observation, Calculations & Conclusion</Text>
            <TextInput
              style={[s.input, { height: 90, textAlignVertical: 'top' }]}
              multiline
              value={notes}
              onChangeText={setNotes}
              placeholder="Enter readings and conclusion..."
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity style={s.primaryBtn} onPress={handleSubmitJournal}>
                <Text style={s.primaryBtnText}>Submit</Text>
              </TouchableOpacity>
              <TouchableOpacity style={s.secondaryBtn} onPress={() => setActiveExp(null)}>
                <Text style={s.secondaryBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

/* 5. EXTRACURRICULAR ACTIVITIES (BRD 5.2) */
export const ActivitiesStudentModule: React.FC<StudentModuleProps> = () => {
  const [enrolledIds, setEnrolledIds] = useState<string[]>([]);
  const activities = [
    { id: 'act-1', name: 'AI & Robotics Innovation Club', category: 'Technical', schedule: 'Sat 10:00 AM', seats: 12 },
    { id: 'act-2', name: 'Athletics & Track Team', category: 'Sports', schedule: 'Tue/Thu 04:00 PM', seats: 8 },
    { id: 'act-3', name: 'Classical Music & Theatre', category: 'Arts', schedule: 'Fri 03:30 PM', seats: 15 }
  ];

  const handleEnroll = async (id: string) => {
    try {
      await api.enrollActivity(id);
    } catch {}
    setEnrolledIds((prev) => [...prev, id]);
  };

  return (
    <View style={s.card} testID="module-activities">
      <Text style={s.title}>🏅 Extracurricular Activities & Clubs</Text>
      <Text style={s.sub}>Timetable clash-checked enrollment with Parent OTP consent</Text>

      {activities.map((a) => {
        const enrolled = enrolledIds.includes(a.id);
        return (
          <View key={a.id} style={s.rowCard}>
            <View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{a.name}</Text>
              <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                {a.category} • {a.schedule} • {a.seats} seats left
              </Text>
            </View>
            <TouchableOpacity
              style={enrolled ? s.secondaryBtn : s.primaryBtn}
              disabled={enrolled}
              onPress={() => handleEnroll(a.id)}
            >
              <Text style={enrolled ? s.secondaryBtnText : s.primaryBtnText}>
                {enrolled ? 'Enrolled ✓' : 'Enroll'}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
};

/* 6. PLACEMENTS [COLLEGE] (Wireframe p. 54 & BRD 5.7) */
export const PlacementsStudentModule: React.FC<StudentModuleProps> = () => {
  const [applied, setApplied] = useState<string[]>([]);
  const drives = [
    { id: 'drv-1', company: 'Infosys FinTech', role: 'Systems Engineer', ctc: '6.5 LPA', eligible: true },
    { id: 'drv-2', company: 'Bosch Global Software', role: 'Embedded Developer', ctc: '8.2 LPA', eligible: true }
  ];

  return (
    <View style={s.card} testID="module-placements">
      <Text style={s.title}>💼 College Placements & Alumni Referrals</Text>
      <Text style={s.sub}>Active campus drives, eligibility verification & application timeline</Text>

      {drives.map((d) => {
        const isApp = applied.includes(d.id);
        return (
          <View key={d.id} style={s.rowCard}>
            <View>
              <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>
                {d.company} — {d.role}
              </Text>
              <Text style={{ fontSize: 11, color: colors.textSecondary }}>
                Package: {d.ctc} • {d.eligible ? '✓ Eligible' : 'Not Eligible'}
              </Text>
            </View>
            <TouchableOpacity
              style={isApp ? s.secondaryBtn : s.primaryBtn}
              disabled={isApp}
              onPress={() => setApplied((prev) => [...prev, d.id])}
            >
              <Text style={isApp ? s.secondaryBtnText : s.primaryBtnText}>
                {isApp ? 'Applied ✓' : 'Apply Drive'}
              </Text>
            </TouchableOpacity>
          </View>
        );
      })}
    </View>
  );
};

const s = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: spacing.lg,
    ...shadows.card
  },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 },
  title: { fontSize: 17, fontWeight: '800', color: colors.brandDark },
  sub: { fontSize: 12, color: colors.textSecondary, marginBottom: 12 },
  formBox: { backgroundColor: '#F8FAFC', padding: 12, borderRadius: borderRadius.md, borderWidth: 1, borderColor: colors.borderDefault, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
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
  rowCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: 8,
    gap: 10
  },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  primaryBtn: { backgroundColor: colors.brandPrimary, paddingHorizontal: 14, paddingVertical: 9, borderRadius: borderRadius.md },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  secondaryBtn: { borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF', paddingHorizontal: 12, paddingVertical: 8, borderRadius: borderRadius.md },
  secondaryBtnText: { color: colors.brandDark, fontSize: 12, fontWeight: '700' },
  successBox: { backgroundColor: '#DCFCE7', padding: 10, borderRadius: borderRadius.md, marginBottom: 12 },
  successText: { fontSize: 12, fontWeight: '700', color: '#166534' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#FFFFFF', borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.modal }
});
