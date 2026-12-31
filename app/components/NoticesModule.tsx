import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from 'react-native';
import api from '../services/api';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  setAcademicSetup,
  setNoticesList as setReduxNoticesList,
  setStudentsList as setReduxStudentsList
} from '../store/slices/branchAdminSlice';
import { getSectionsForClass, sortGradeNames } from '../constants/branchRules';
import { AnimatedButton } from './AnimatedUI';
import { FloatingSelect } from './FloatingSelect';
import { CommsPtmWorkspace } from './CommsPtmWorkspace';
import { borderRadius, colors, spacing } from '../theme/theme';

interface NoticesModuleProps {
  branchInfo?: any;
  onEditNotice?: (noticeItem: any) => void;
  onNotify?: (msg: string) => void;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none', boxSizing: 'border-box' } as any) : {};

export const NoticesModule: React.FC<NoticesModuleProps> = ({
  branchInfo: branchInfoProp,
  onEditNotice,
  onNotify
}) => {
  const dispatch = useAppDispatch();

  // Unconditional Redux selectors at top level
  const reduxNotices = useAppSelector((s) =>
    Array.isArray(s.branchAdmin?.notices)
      ? s.branchAdmin.notices
      : (s.branchAdmin?.notices as any)?.list
  );
  const reduxStudents = useAppSelector((s) => s.branchAdmin?.students?.list);
  const reduxBranchInfo = useAppSelector((s) => s.branchAdmin?.academicSetup);

  const [localNotices, setLocalNotices] = useState<any[]>([]);
  const [localStudents, setLocalStudents] = useState<any[]>([]);
  const [localBranchInfo, setLocalBranchInfo] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Form state
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [noticeAudience, setNoticeAudience] = useState('Students & Parents');
  const [noticeClass, setNoticeClass] = useState('ALL');
  const [noticeSection, setNoticeSection] = useState('ALL');
  const [noticeStudentId, setNoticeStudentId] = useState('');
  const [noticeWhatsappGroup, setNoticeWhatsappGroup] = useState(false);
  const [noticeWaSentBadge, setNoticeWaSentBadge] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const effectiveBranchInfo = branchInfoProp || reduxBranchInfo || localBranchInfo;

  const noticeList = useMemo(() => {
    const raw = Array.isArray(reduxNotices) && reduxNotices.length > 0 ? reduxNotices : localNotices;
    return (Array.isArray(raw) ? raw : []).filter(Boolean);
  }, [reduxNotices, localNotices]);

  const studentList = useMemo(() => {
    const raw = Array.isArray(reduxStudents) && reduxStudents.length > 0 ? reduxStudents : localStudents;
    return (Array.isArray(raw) ? raw : []).filter((st) => Boolean(st && st.id));
  }, [reduxStudents, localStudents]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([
      api.getBranchNotices(),
      api.getBranchStudents(),
      !effectiveBranchInfo ? api.getBranchKpis() : Promise.resolve(null)
    ])
      .then(([nRes, sRes, kRes]) => {
        if (!active) return;
        if (nRes.status === 'fulfilled') {
          const val: any = nRes.value;
          const list = Array.isArray(val?.notices) ? val.notices : Array.isArray(val) ? val : [];
          setLocalNotices(list);
          dispatch(setReduxNoticesList(list));
        }
        if (sRes.status === 'fulfilled') {
          const val: any = sRes.value;
          const list = Array.isArray(val?.students) ? val.students : Array.isArray(val) ? val : [];
          setLocalStudents(list);
          dispatch(setReduxStudentsList(list));
        }
        if (kRes.status === 'fulfilled' && kRes.value?.branch) {
          setLocalBranchInfo(kRes.value.branch);
          dispatch(setAcademicSetup(kRes.value.branch));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [dispatch]);

  const classOptions = useMemo(() => {
    const rawGrades = Array.isArray(effectiveBranchInfo?.gradesOrCourses)
      ? effectiveBranchInfo.gradesOrCourses
      : [];
    const configuredClasses = sortGradeNames(
      Array.from(
        new Set(
          rawGrades
            .map((g: any) => String(g?.name || g?.gradeName || '').trim())
            .filter(Boolean)
        )
      )
    );
    const list =
      configuredClasses.length > 0
        ? configuredClasses
        : sortGradeNames([
            'Nursery', 'LKG', 'UKG',
            'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4', 'Grade 5',
            'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10',
            '1st PU', '2nd PU', 'B.Tech', 'B.E.', 'BCA', 'BBA', 'B.Com', 'B.Sc'
          ]);
    return ['ALL', ...list];
  }, [effectiveBranchInfo]);

  const sectionOptions = useMemo(() => {
    if (noticeClass && noticeClass !== 'ALL') {
      return ['ALL', ...getSectionsForClass(effectiveBranchInfo, noticeClass)];
    }
    const rawGrades = Array.isArray(effectiveBranchInfo?.gradesOrCourses)
      ? effectiveBranchInfo.gradesOrCourses
      : [];
    const allSecs = Array.from(
      new Set<string>(
        rawGrades
          .flatMap((g: any) => {
            if (Array.isArray(g?.sections)) return g.sections;
            if (typeof g?.sections === 'string') return g.sections.split(',');
            return ['A'];
          })
          .map((sec: any) => String(sec || '').trim())
          .filter(Boolean)
      )
    );
    return ['ALL', ...(allSecs.length > 0 ? allSecs : ['A'])];
  }, [effectiveBranchInfo, noticeClass]);

  const filteredStudents = useMemo(() => {
    return studentList.filter((st: any) => {
      const stClass = String(st?.classOrCourse ?? st?.className ?? '').trim();
      const stSec = String(st?.section ?? '').trim().toUpperCase();
      if (noticeClass && noticeClass !== 'ALL' && stClass !== noticeClass) return false;
      if (noticeSection && noticeSection !== 'ALL' && stSec !== noticeSection.toUpperCase()) return false;
      return true;
    });
  }, [studentList, noticeClass, noticeSection]);

  const studentSelectOptions = useMemo(() => {
    return filteredStudents.map((st: any) => ({
      label: `${String(st?.user?.fullName || st?.fullName || 'Student')} (${String(st?.admissionNo || st?.rollNumber || '—')})`,
      value: String(st.id)
    }));
  }, [filteredStudents]);

  const handlePublish = async () => {
    setStatusMsg('');
    if (!noticeTitle.trim() || !noticeBody.trim()) {
      const msg = '⚠️ Notice Title and Message Body are required.';
      setStatusMsg(msg);
      onNotify?.(msg);
      return;
    }
    if (noticeAudience === 'Particular Student' && !noticeStudentId) {
      const msg = '⚠️ Please select a target student for a Particular Student notice.';
      setStatusMsg(msg);
      onNotify?.(msg);
      return;
    }
    setSubmitting(true);
    try {
      setNoticeWaSentBadge(false);
      const res = await api.publishBranchNotice({
        title: noticeTitle.trim(),
        body: noticeBody.trim(),
        targetAudience: noticeAudience,
        targetClass: noticeAudience === 'Teachers' ? 'ALL' : noticeClass.trim() || 'ALL',
        targetSection: noticeAudience === 'Teachers' ? 'ALL' : noticeSection.trim() || 'ALL',
        targetStudentId: noticeAudience === 'Particular Student' ? noticeStudentId : null,
        broadcastToWhatsappGroup: noticeWhatsappGroup
      });
      if (res?.sentToWhatsappGroup) setNoticeWaSentBadge(true);
      const okMsg = res?.sentToWhatsappGroup
        ? '✅ Notice published & Sent to WhatsApp Group ✓'
        : '✅ Notice published to portal.';
      setStatusMsg(okMsg);
      onNotify?.(okMsg);
      setNoticeTitle('');
      setNoticeBody('');
      setNoticeStudentId('');
      const nRes = await api.getBranchNotices().catch(() => null);
      const nextList = Array.isArray(nRes?.notices)
        ? nRes.notices
        : res?.notice
        ? [res.notice, ...noticeList]
        : noticeList;
      setLocalNotices(nextList);
      dispatch(setReduxNoticesList(nextList));
    } catch (e: any) {
      const errMsg = `⚠️ ${String(e?.message || 'Failed to publish notice.')}`;
      setStatusMsg(errMsg);
      onNotify?.(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ gap: 14 }}>
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>📢 School Notices & Circulars</Text>
            <Text style={styles.rowMeta}>
              Publish official notices to the portal and optionally broadcast to the WhatsApp Group.
            </Text>
          </View>
          {noticeWaSentBadge ? (
            <View style={styles.waBadge}>
              <Text style={styles.waBadgeText}>Sent to WhatsApp Group ✓</Text>
            </View>
          ) : null}
        </View>

        {statusMsg ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusBannerText}>{statusMsg}</Text>
          </View>
        ) : null}

        <View style={{ marginBottom: 10 }}>
          <Text style={styles.fieldLabel}>
            Notice Title <Text style={{ color: '#DC2626' }}>*</Text>
          </Text>
          <TextInput
            style={[styles.input, webNoOutline]}
            placeholder="e.g. Annual Sports Day Circular"
            placeholderTextColor="#94A3B8"
            value={noticeTitle}
            onChangeText={setNoticeTitle}
          />
        </View>

        <View>
          <Text style={styles.fieldLabel}>
            Message Body <Text style={{ color: '#DC2626' }}>*</Text>
          </Text>
          <TextInput
            style={[styles.input, webNoOutline, { minHeight: 80, textAlignVertical: 'top' }]}
            placeholder="e.g. Dear parents, Annual Sports Day will be held on..."
            placeholderTextColor="#94A3B8"
            multiline
            value={noticeBody}
            onChangeText={setNoticeBody}
          />
        </View>

        <View style={styles.cascadeRow}>
          <View style={{ flex: 1, minWidth: 190 }}>
            <FloatingSelect
              label="Target Audience"
              value={noticeAudience}
              options={['All', 'Teachers', 'Students', 'Parents', 'Students & Parents', 'Particular Student']}
              onSelect={(v) => {
                setNoticeAudience(v);
                if (v !== 'Particular Student') setNoticeStudentId('');
              }}
            />
          </View>

          {noticeAudience !== 'Teachers' ? (
            <View style={{ flex: 1, minWidth: 190 }}>
              <FloatingSelect
                label={noticeAudience === 'Particular Student' ? 'Target Class / Grade *' : 'Target Class / Grade'}
                value={noticeClass || 'ALL'}
                options={classOptions}
                onSelect={(v) => {
                  setNoticeClass(v);
                  setNoticeSection('ALL');
                  setNoticeStudentId('');
                }}
              />
            </View>
          ) : null}

          {(noticeClass !== 'ALL' || noticeAudience === 'Particular Student') && noticeAudience !== 'Teachers' ? (
            <View style={{ flex: 1, minWidth: 140 }}>
              <FloatingSelect
                label={noticeAudience === 'Particular Student' ? 'Target Section *' : 'Target Section'}
                value={noticeSection || 'ALL'}
                options={sectionOptions}
                onSelect={(v) => {
                  setNoticeSection(v);
                  setNoticeStudentId('');
                }}
              />
            </View>
          ) : null}

          {noticeAudience === 'Particular Student' ? (
            <View style={{ flex: 1.5, minWidth: 240 }}>
              {studentSelectOptions.length === 0 ? (
                <View>
                  <Text style={styles.fieldLabel}>
                    Target Student <Text style={{ color: '#DC2626' }}>*</Text>
                  </Text>
                  <View style={styles.emptyStudentBox}>
                    <Text style={styles.emptyStudentText}>
                      {`No students enrolled in ${noticeClass === 'ALL' ? 'this branch' : noticeClass}${noticeSection !== 'ALL' ? ` - Sec ${noticeSection}` : ''} yet.`}
                    </Text>
                  </View>
                </View>
              ) : (
                <FloatingSelect
                  label="Target Student *"
                  value={noticeStudentId}
                  placeholder="Choose student..."
                  options={studentSelectOptions}
                  onSelect={setNoticeStudentId}
                />
              )}
            </View>
          ) : null}
        </View>

        <TouchableOpacity
          style={[
            styles.smallOutlineBtn,
            webNoOutline,
            { alignSelf: 'flex-start', marginTop: 10 },
            noticeWhatsappGroup && { backgroundColor: '#ECFDF5', borderColor: '#15803D' }
          ]}
          onPress={() => setNoticeWhatsappGroup((v) => !v)}
        >
          <Text style={[styles.smallOutlineText, noticeWhatsappGroup && { color: '#15803D' }]}>
            {noticeWhatsappGroup
              ? '✓ Broadcast to WhatsApp Group (Group Message)'
              : '+ Broadcast to WhatsApp Group (Group Message)'}
          </Text>
        </TouchableOpacity>

        <AnimatedButton
          style={[styles.primaryBtn, { alignSelf: 'flex-start', marginTop: 12, marginBottom: 14 }]}
          onPress={handlePublish}
          disabled={submitting}
        >
          <Text style={styles.primaryBtnText}>{submitting ? 'Publishing...' : 'Publish Notice'}</Text>
        </AnimatedButton>

        {loading && noticeList.length === 0 ? (
          <ActivityIndicator size="small" color="#1D4ED8" style={{ marginVertical: 12 }} />
        ) : noticeList.length === 0 ? (
          <Text style={styles.rowMeta}>No notices published yet.</Text>
        ) : (
          noticeList.map((n: any, idx: number) => {
            const audienceText = String(n?.targetAudience || 'All');
            const classText = n?.targetClass && n.targetClass !== 'ALL' ? ` • ${String(n.targetClass)}` : '';
            const sectionText = n?.targetSection && n.targetSection !== 'ALL' ? `-${String(n.targetSection)}` : '';
            return (
              <View key={String(n?.id || `notice-${idx}`)} style={styles.rowCard}>
                <View style={{ flex: 1 }}>
                  <View style={styles.noticeTitleRow}>
                    <Text style={styles.rowTitle}>{String(n?.title || 'Notice')}</Text>
                    <View style={styles.audiencePill}>
                      <Text style={styles.audiencePillText}>{`${audienceText}${classText}${sectionText}`}</Text>
                    </View>
                  </View>
                  <Text style={styles.rowMeta}>{String(n?.body || '')}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {onEditNotice ? (
                    <TouchableOpacity
                      style={[styles.smallOutlineBtn, webNoOutline]}
                      onPress={() => onEditNotice(n)}
                    >
                      <Text style={styles.smallOutlineText}>✏️ Edit</Text>
                    </TouchableOpacity>
                  ) : null}
                  <TouchableOpacity
                    style={[styles.smallOutlineBtn, webNoOutline, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                    onPress={async () => {
                      if (!n?.id) return;
                      try {
                        await api.deleteBranchNotice(String(n.id));
                        const next = noticeList.filter((x: any) => x?.id !== n.id);
                        setLocalNotices(next);
                        dispatch(setReduxNoticesList(next));
                      } catch (e: any) {
                        setStatusMsg(`⚠️ ${String(e?.message || 'Failed to delete notice.')}`);
                      }
                    }}
                  >
                    <Text style={[styles.smallOutlineText, { color: '#DC2626' }]}>🗑️</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })
        )}
      </View>

      <CommsPtmWorkspace mode="admin" whatsappOnly />
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  rowTitle: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  rowMeta: { fontSize: 12.5, color: '#64748B', marginTop: 2 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#FFFFFF'
  },
  cascadeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  emptyStudentBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  emptyStudentText: { fontSize: 12.5, color: '#64748B', fontWeight: '600' },
  smallOutlineBtn: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8
  },
  smallOutlineText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  primaryBtn: {
    backgroundColor: colors.brandPrimary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9'
  },
  noticeTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 4 },
  audiencePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE'
  },
  audiencePillText: { fontSize: 10, fontWeight: '800', color: '#1D4ED8' },
  waBadge: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5
  },
  waBadgeText: { color: '#047857', fontSize: 12, fontWeight: '800' },
  statusBanner: {
    backgroundColor: '#EFF6FF',
    borderColor: '#BFDBFE',
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 10
  },
  statusBannerText: { color: '#1E3A8A', fontSize: 12.5, fontWeight: '700' }
});

export default NoticesModule;
