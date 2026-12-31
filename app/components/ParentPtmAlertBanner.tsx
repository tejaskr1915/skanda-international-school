import React, { useEffect, useMemo } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchStudentPtmEvents } from '../store/slices/studentParentSlice';
import { formatHHMMTo12h, getTodayIstDate } from '../utils/ptmHelpers';

interface ParentPtmAlertBannerProps {
  studentId?: string;
  studentClass?: string;
  studentSection?: string;
  onOpenPtm?: () => void;
}

export const ParentPtmAlertBanner: React.FC<ParentPtmAlertBannerProps> = ({
  studentId,
  studentClass,
  studentSection,
  onOpenPtm
}) => {
  const dispatch = useAppDispatch();
  const ptmEvents = useAppSelector((s) => s.studentParent.ptmEvents);
  const profile = useAppSelector((s) => s.studentParent.profile);
  const portalUser = useAppSelector((s) => s.auth.portalUser);
  const activeChildId = useAppSelector((s) => s.studentParent.activeChildId);

  useEffect(() => {
    if (portalUser?.id && (!Array.isArray(ptmEvents) || ptmEvents.length === 0)) {
      void dispatch(fetchStudentPtmEvents());
    }
  }, [portalUser?.id, dispatch]);

  const effectiveStudentId = studentId || activeChildId || profile?.id || '';
  const effectiveClass = String(studentClass || profile?.classOrCourse || '').trim();
  const effectiveSec = String(studentSection || profile?.section || '').trim().toUpperCase();
  const todayIst = getTodayIstDate();

  const relevantEvents = useMemo(() => {
    return (Array.isArray(ptmEvents) ? ptmEvents : []).filter((ev: any) => {
      if (!ev?.id) return false;
      const tClass = String(ev.targetClass || 'ALL').trim();
      const tSec = String(ev.targetSection || 'ALL').trim().toUpperCase();
      const tStu = ev.targetStudentId ? String(ev.targetStudentId) : '';
      if (tStu && effectiveStudentId && tStu !== String(effectiveStudentId)) return false;
      if (tClass && tClass !== 'ALL' && effectiveClass && tClass !== effectiveClass) return false;
      if (tSec && tSec !== 'ALL' && effectiveSec && tSec !== effectiveSec) return false;
      return true;
    });
  }, [ptmEvents, effectiveStudentId, effectiveClass, effectiveSec]);

  const { todayPtms, upcomingPtms, missedPtms } = useMemo(() => {
    const today: any[] = [];
    const upcoming: any[] = [];
    const missed: any[] = [];

    for (const ev of relevantEvents) {
      const slots = Array.isArray(ev.slots) ? ev.slots : [];
      const attRecords = Array.isArray(ev.attendanceRecords) ? ev.attendanceRecords : [];
      const mySlot = slots.find(
        (sl: any) =>
          (effectiveStudentId && String(sl.studentId || '') === String(effectiveStudentId)) ||
          (portalUser?.id && String(sl.bookedByParentUserId || '') === String(portalUser.id))
      );
      const myAtt = attRecords.find(
        (a: any) => !effectiveStudentId || String(a.studentId || '') === String(effectiveStudentId)
      );
      const missedRec = myAtt && (myAtt.attendanceStatus === 'MISSED' || myAtt.attendanceStatus === 'RESCHEDULED')
        ? myAtt
        : (mySlot && (mySlot.attendanceStatus === 'MISSED' || mySlot.attendanceStatus === 'RESCHEDULED') ? mySlot : null);

      if (missedRec) {
        missed.push({ event: ev, slot: missedRec });
      }
      if (String(ev.eventDate || '') === todayIst) {
        today.push({ event: ev, mySlot: mySlot && (mySlot.status === 'BOOKED' || mySlot.status === 'ATTENDED') ? mySlot : null });
      } else if (String(ev.eventDate || '') > todayIst) {
        upcoming.push({ event: ev, mySlot: mySlot && (mySlot.status === 'BOOKED' || mySlot.status === 'ATTENDED') ? mySlot : null });
      }
    }
    return { todayPtms: today, upcomingPtms: upcoming, missedPtms: missed };
  }, [relevantEvents, todayIst, effectiveStudentId, portalUser?.id]);

  if (todayPtms.length === 0 && upcomingPtms.length === 0 && missedPtms.length === 0) {
    return null;
  }

  return (
    <View style={styles.wrap}>
      {todayPtms.map(({ event, mySlot }) => (
        <View key={`today-${event.id}`} style={styles.todayBanner}>
          <View style={{ flex: 1 }}>
            <Text style={styles.todayBadge}>TODAY'S PTM • {todayIst}</Text>
            <Text style={styles.todayTitle}>
              Today You Have a PTM: {String(event.title || 'PTM')} • {formatHHMMTo12h(event.startTime)} – {formatHHMMTo12h(event.endTime)} (IST) with {String(event.teacher?.fullName || 'Class Teacher')}
            </Text>
            {mySlot ? (
              <Text style={styles.todayBooked}>
                ✓ Your Booked Slot: {formatHHMMTo12h(mySlot.startTime)} – {formatHHMMTo12h(mySlot.endTime)} IST
              </Text>
            ) : (
              <Text style={styles.todaySub}>
                10-minute slots are open. Please book your slot before the meeting starts.
              </Text>
            )}
          </View>
          {onOpenPtm && (
            <TouchableOpacity style={styles.todayBtn} onPress={onOpenPtm}>
              <Text style={styles.todayBtnText}>
                {mySlot ? 'View / Change Slot →' : 'Book 10-Min Slot →'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {missedPtms.map(({ event, slot }) => (
        <View key={`missed-${event.id}`} style={styles.missedCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.missedTitle}>
              ⚠️ Missed PTM: {String(event.title || 'PTM')} ({String(event.eventDate || '')})
            </Text>
            {slot.teacherFeedback ? (
              <Text style={styles.missedText}>Teacher Feedback: {String(slot.teacherFeedback)}</Text>
            ) : (
              <Text style={styles.missedText}>
                You missed this PTM with {String(event.teacher?.fullName || 'Class Teacher')}. Please request a follow-up slot.
              </Text>
            )}
            {slot.followUpRequestedDate ? (
              <Text style={styles.missedStatus}>
                Follow-Up Requested for {String(slot.followUpRequestedDate)}
              </Text>
            ) : null}
          </View>
          {onOpenPtm && !slot.followUpRequestedDate && (
            <TouchableOpacity style={styles.missedBtn} onPress={onOpenPtm}>
              <Text style={styles.missedBtnText}>Request Follow-Up Slot →</Text>
            </TouchableOpacity>
          )}
        </View>
      ))}

      {upcomingPtms.slice(0, 2).map(({ event, mySlot }) => (
        <View key={`up-${event.id}`} style={styles.upcomingCard}>
          <View style={{ flex: 1 }}>
            <Text style={styles.upcomingTitle}>
              📅 Upcoming PTM: {String(event.title || 'PTM')} • {String(event.eventDate || '')}
            </Text>
            <Text style={styles.upcomingSub}>
              {formatHHMMTo12h(event.startTime)} – {formatHHMMTo12h(event.endTime)} IST • Teacher: {String(event.teacher?.fullName || 'Class Teacher')}
              {mySlot ? ` • Booked: ${formatHHMMTo12h(mySlot.startTime)} – ${formatHHMMTo12h(mySlot.endTime)}` : ''}
            </Text>
          </View>
          {onOpenPtm && (
            <TouchableOpacity style={styles.upcomingBtn} onPress={onOpenPtm}>
              <Text style={styles.upcomingBtnText}>
                {mySlot ? 'Manage Slot' : 'Book 10-Min Slot →'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      ))}
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { gap: 10, marginBottom: 12 },
  todayBanner: {
    backgroundColor: '#1D4ED8',
    borderRadius: 14,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12
  },
  todayBadge: {
    color: '#DBEAFE',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 4
  },
  todayTitle: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  todayBooked: { color: '#BBF7D0', fontSize: 13, fontWeight: '700', marginTop: 4 },
  todaySub: { color: '#DBEAFE', fontSize: 12.5, marginTop: 4 },
  todayBtn: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10
  },
  todayBtnText: { color: '#1D4ED8', fontSize: 13, fontWeight: '800' },
  missedCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10
  },
  missedTitle: { color: '#B91C1C', fontSize: 14, fontWeight: '800' },
  missedText: { color: '#7F1D1D', fontSize: 12.5, marginTop: 3 },
  missedStatus: { color: '#B45309', fontSize: 12, fontWeight: '700', marginTop: 4 },
  missedBtn: {
    backgroundColor: '#B45309',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  missedBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' },
  upcomingCard: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: 12,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10
  },
  upcomingTitle: { color: '#1E3A8A', fontSize: 14, fontWeight: '800' },
  upcomingSub: { color: '#1D4ED8', fontSize: 12.5, marginTop: 2 },
  upcomingBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  upcomingBtnText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700' }
});
