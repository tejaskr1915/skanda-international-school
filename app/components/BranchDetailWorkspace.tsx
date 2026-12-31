import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { sortGradeRows } from '../constants/branchRules';

interface Props {
  branchConfig: any;
  onBack: () => void;
  backLabel?: string;
  showBackButton?: boolean;
  onOpenEditModal: (branch: any) => void;
  onDeleteBranch: (branch: any) => void;
  onOpenSubBranches?: () => void;
  onSaved?: (updatedBranch: any, message: string) => Promise<void> | void;
}

const INSTITUTION_LABELS: Record<string, string> = {
  SCHOOL: 'School (K-12)',
  PU_COLLEGE: 'Pre-University (PU / Junior College)',
  DEGREE_COLLEGE: 'Degree / Engineering College',
  MULTI_LEVEL: 'Multi-Level Campus',
  COLLEGE: 'College',
  BOTH: 'School & College'
};

export const BranchDetailWorkspace: React.FC<Props> = ({
  branchConfig,
  onBack,
  backLabel = '← Back to All Branches',
  showBackButton = true,
  onOpenEditModal,
  onDeleteBranch,
  onOpenSubBranches
}) => {
  const branch = branchConfig?.branch || {};
  const syllabi = Array.isArray(branchConfig?.syllabi) ? branchConfig.syllabi : [];
  const grades = sortGradeRows(Array.isArray(branchConfig?.gradesOrCourses) ? branchConfig.gradesOrCourses : []);
  const feeStructures = Array.isArray(branchConfig?.feeStructures) ? branchConfig.feeStructures : [];
  const users = Array.isArray(branchConfig?.users) ? branchConfig.users : [];
  const branchAdmins = Array.isArray(branchConfig?.branchAdmins)
    ? branchConfig.branchAdmins
    : Array.isArray(branchConfig?.assignedAdmins)
    ? branchConfig.assignedAdmins
    : users.filter((u: any) => u.role === 'ADMIN' || u.role === 'BRANCH_ADMIN');
  const teachers = Array.isArray(branchConfig?.teachers)
    ? branchConfig.teachers
    : users.filter((u: any) => u.role === 'TEACHER');
  const subAdmins = users.filter(
    (u: any) => u.role !== 'ADMIN' && u.role !== 'BRANCH_ADMIN' && u.role !== 'TEACHER'
  );
  const totalStaffCount =
    typeof branchConfig?.staffCount === 'number'
      ? branchConfig.staffCount
      : Math.max(users.length, branchAdmins.length + teachers.length);
  const ac = (branch.academicConfig && typeof branch.academicConfig === 'object') ? branch.academicConfig : {};
  const oc = (branch.operationalConfig && typeof branch.operationalConfig === 'object') ? branch.operationalConfig : {};
  const bellPeriods = Array.isArray(branchConfig?.bellSchedule)
    ? branchConfig.bellSchedule
    : Array.isArray(branch.bellSchedule)
    ? branch.bellSchedule
    : Array.isArray(ac.bellSchedule)
    ? ac.bellSchedule
    : Array.isArray(ac.periods)
    ? ac.periods
    : [];
  const hasExplicitDualSchedules =
    Array.isArray(branchConfig?.preSchoolPeriods) ||
    Array.isArray(ac.preSchoolPeriods) ||
    Array.isArray(branchConfig?.gradePeriods) ||
    Array.isArray(ac.gradePeriods);
  const preSchoolPeriods = Array.isArray(branchConfig?.preSchoolPeriods)
    ? branchConfig.preSchoolPeriods
    : Array.isArray(ac.preSchoolPeriods)
    ? ac.preSchoolPeriods
    : [];
  const gradePeriods = Array.isArray(branchConfig?.gradePeriods)
    ? branchConfig.gradePeriods
    : Array.isArray(ac.gradePeriods)
    ? ac.gradePeriods
    : hasExplicitDualSchedules
    ? []
    : bellPeriods;
  const gradeRangeLabel = (() => {
    if (branchConfig?.gradeRange) return String(branchConfig.gradeRange);
    if (ac.gradeRange) return String(ac.gradeRange);
    const nums = grades
      .map((g: any) => {
        const m = String(g.name || g.gradeName || '').match(/^Grade\s+(\d+)$/i);
        return m ? Number(m[1]) : null;
      })
      .filter((n: number | null): n is number => n !== null)
      .sort((a: number, b: number) => a - b);
    return nums.length > 0 ? `Grades ${nums[0]}–${nums[nums.length - 1]}` : 'Grades 1–12';
  })();
  const calendarEvents = Array.isArray(branch.academicCalendar)
    ? branch.academicCalendar
    : Array.isArray(ac.calendar)
    ? ac.calendar
    : [];
  const termDates = branch.termDates || ac.termDates || {};
  const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : undefined;

  const institutionLabel =
    INSTITUTION_LABELS[branch.institutionType || branch.institutionMode || 'SCHOOL'] ||
    branch.institutionMode ||
    'School';

  const feeByGrade = new Map<string, any>();
  for (const f of feeStructures) {
    if (f?.gradeOrCourse) feeByGrade.set(f.gradeOrCourse, f);
  }

  return (
    <View style={styles.container}>
      {showBackButton && (
        <TouchableOpacity style={[styles.backBtn, webNoOutline]} onPress={onBack}>
          <Text style={styles.backBtnText}>{backLabel}</Text>
        </TouchableOpacity>
      )}

      {/* Read-Only Branch Identity Card */}
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              🏫 {branch.name} ({branch.code})
            </Text>
            <Text style={styles.cardMeta}>
              City: {branch.city}
              {branch.state ? `, ${branch.state}` : ''} {branch.pincode || ''} • Active Session:{' '}
              {branch.activeAcademicYear || '2026-2027'} • Status: {branch.admissionStatus || 'OPEN'}
            </Text>
            <Text style={styles.cardMeta}>
              Timings (IST): {branch.campusTimings || '08:30 AM - 03:30 PM IST'} • Medium:{' '}
              {branch.mediumOfInstruction || 'English'} • Affiliation: {branch.affiliationNo || 'N/A'}
            </Text>
            <Text style={styles.cardMeta}>
              Phone: {branch.phone || 'N/A'} • Branch Email: {branch.email || 'N/A'}
            </Text>
          </View>
          <View style={styles.branchActions}>
            <View style={styles.headerActions}>
              <TouchableOpacity
                style={[styles.editBtn, webNoOutline]}
                onPress={() => onOpenEditModal(branch)}
              >
                <Text style={styles.editBtnText}>✏️ Edit Branch</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteBtn, webNoOutline]}
                onPress={() => onDeleteBranch(branch)}
              >
                <Text style={styles.deleteBtnText}>🗑️</Text>
              </TouchableOpacity>
            </View>
            {onOpenSubBranches && (
              <TouchableOpacity
                style={[styles.editBtn, webNoOutline]}
                onPress={onOpenSubBranches}
              >
                <Text style={styles.editBtnText}>Open Sub Branches ➜</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        <View style={styles.badgeRow}>
          <View style={styles.badgePrimary}>
            <Text style={styles.badgePrimaryText}>Institution: {institutionLabel}</Text>
          </View>
          <View style={styles.badgeNeutral}>
            <Text style={styles.badgeNeutralText}>
              {branch.isActive !== false ? '🟢 Active Campus' : '🔴 Inactive Campus'}
            </Text>
          </View>
          <View style={styles.badgeNeutral}>
            <Text style={styles.badgeNeutralText}>
              Fee Cycle: {branch.feeFrequency || 'TERM_WISE'}
            </Text>
          </View>
        </View>
      </View>

      {/* Read-Only Enabled Boards & Curricula */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>📚 Enabled Boards, Curricula & University Affiliation</Text>
        {(() => {
          const acBoards = Array.isArray(branch.boardsJson) && branch.boardsJson.length > 0
            ? branch.boardsJson
            : Array.isArray(ac.boards)
              ? ac.boards
              : [];
          const displayBoards =
            syllabi.length > 0
              ? syllabi.map((s: any) => {
                  const matched = acBoards.find(
                    (b: any) =>
                      typeof b === 'object' &&
                      (String(b.name || '').toLowerCase() === String(s.name || '').toLowerCase() ||
                        String(b.code || '').toLowerCase() === String(s.code || s.name || '').toLowerCase())
                  );
                  return {
                    key: s.id || s.name,
                    label: s.name || s.code,
                    licenceNumber: s.licenceNumber || matched?.licenceNumber || '',
                    fromGrade: matched?.fromGrade || '',
                    toGrade: matched?.toGrade || ''
                  };
                })
              : acBoards.map((b: any, i: number) => ({
                  key: typeof b === 'string' ? b : b.code || b.name || String(i),
                  label: typeof b === 'string' ? b : b.name || b.code,
                  licenceNumber: typeof b === 'object' ? b.licenceNumber || '' : '',
                  fromGrade: typeof b === 'object' ? b.fromGrade || '' : '',
                  toGrade: typeof b === 'object' ? b.toGrade || '' : ''
                }));

          if (displayBoards.length === 0) {
            return <Text style={styles.cardMeta}>No boards or curricula configured yet. Use Edit Branch to add.</Text>;
          }
          return (
            <View style={styles.badgeRow}>
              {displayBoards.map((b: any) => (
                <View key={b.key} style={styles.badgePrimary}>
                  <Text style={styles.badgePrimaryText}>
                    {b.label}
                    {b.licenceNumber ? ` • Lic: ${b.licenceNumber}` : ''}
                    {b.fromGrade && b.toGrade ? ` • ${b.fromGrade}–${b.toGrade}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          );
        })()}
      </View>

      {/* Read-Only Grade-by-Grade Academic & Fee Configuration */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          🎓 Grade-by-Grade Academic & Fee Configuration ({grades.length})
        </Text>
        {grades.length === 0 ? (
          <Text style={styles.cardMeta}>No grades/courses configured yet. Use Edit Branch to add.</Text>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator>
            <View style={styles.table}>
              <View style={styles.tableHeader}>
                <Text style={[styles.th, { width: 150 }]}>Grade / Course</Text>
                <Text style={[styles.th, { width: 110 }]}>Category</Text>
                <Text style={[styles.th, { width: 110 }]}>Sections</Text>
                <Text style={[styles.th, { width: 145 }]}>Max Intake / Sec</Text>
                <Text style={[styles.th, { width: 110 }]}>Tuition (₹)</Text>
                <Text style={[styles.th, { width: 110 }]}>Admission (₹)</Text>
                <Text style={[styles.th, { width: 110 }]}>Transport (₹)</Text>
                <Text style={[styles.th, { width: 110 }]}>Library (₹)</Text>
              </View>
              {grades.map((g: any, idx: number) => {
                const fee = feeByGrade.get(g.name) || {};
                const secs = Array.isArray(g.sections) ? g.sections.join(', ') : g.sections || 'A, B';
                const isCollegeCourse = /\b(bca|mca|b\.?com|bba|b\.?tech|b\.?sc|m\.?sc|m\.?com|mba|puc|pu|ba|ma)\b/i.test(String(g.name || ''));
                const displayCat = isCollegeCourse && (!g.category || g.category === 'SCHOOL') ? 'COLLEGE' : (g.category || 'SCHOOL');
                return (
                  <View key={g.id || `${g.name}-${idx}`} style={styles.tableRow}>
                    <Text style={[styles.tdBold, { width: 150 }]}>{g.name}</Text>
                    <Text style={[styles.td, { width: 110 }]}>{displayCat}</Text>
                    <Text style={[styles.td, { width: 110 }]}>{secs}</Text>
                    <Text style={[styles.td, { width: 145 }]}>
                      {(() => {
                        const perSec = Number(g.maxIntake ?? g.seatCapacity ?? 40);
                        const secCount = Array.isArray(g.sections) && g.sections.length > 0 ? g.sections.length : 1;
                        return `${perSec} / sec (${perSec * secCount} total)`;
                      })()}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      ₹{Number(fee.tuitionFee || 0).toLocaleString('en-IN')}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      ₹{Number(fee.admissionFee || 0).toLocaleString('en-IN')}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      ₹{Number(fee.transportFee || 0).toLocaleString('en-IN')}
                    </Text>
                    <Text style={[styles.td, { width: 110 }]}>
                      ₹{Number(fee.libraryFee || 0).toLocaleString('en-IN')}
                    </Text>
                  </View>
                );
              })}
            </View>
          </ScrollView>
        )}
      </View>

      {/* Read-Only Academic Calendar & Bell Schedule */}
      <View style={styles.gridRow}>
        <View style={styles.halfCard}>
          <Text style={styles.cardTitle}>📅 Academic Calendar & Terms</Text>
          <Text style={styles.cardMeta}>
            Term 1: {termDates.term1Start || 'Jun 2026'} – {termDates.term1End || 'Oct 2026'}
          </Text>
          <Text style={styles.cardMeta}>
            Term 2: {termDates.term2Start || 'Nov 2026'} – {termDates.term2End || 'Mar 2027'}
          </Text>
          {calendarEvents.length > 0 && (
            <View style={{ marginTop: 8, gap: 4 }}>
              {calendarEvents.map((ev: any, idx: number) => (
                <Text key={idx} style={styles.listItem}>
                  • {ev.date}: {ev.title} ({ev.type || 'EVENT'})
                </Text>
              ))}
            </View>
          )}
        </View>

        <View style={styles.halfCard}>
          <Text style={styles.cardTitle}>🔔 Bell Schedules</Text>
          <Text style={[styles.cardMeta, { marginBottom: 8 }]}>
            Standard timings: {branch.campusTimings || `${branch.startTime || '09:00'} – ${branch.endTime || '17:00'}`}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {/* Pre-School Bell Schedule */}
            <View style={{ flex: 1, minWidth: 210, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginBottom: 6 }}>
                Pre-School • Nursery, LKG, UKG ({preSchoolPeriods.length} Periods)
              </Text>
              {preSchoolPeriods.length === 0 ? (
                <Text style={styles.cardMeta}>No Pre-School periods configured</Text>
              ) : (
                <View style={{ gap: 4 }}>
                  {preSchoolPeriods.map((bp: any, idx: number) => {
                    const label = bp.label || bp.period || `Period ${bp.periodNumber || idx + 1}`;
                    const timeRange = bp.startTime && bp.endTime ? `${bp.startTime} – ${bp.endTime}` : (bp.time || '');
                    return (
                      <View key={bp.id || idx} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 6 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: bp.isBreak ? '#D97706' : '#0F172A', flex: 1 }}>
                          {label}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#475569', fontWeight: '600' }}>{timeRange}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Grades Bell Schedule */}
            <View style={{ flex: 1, minWidth: 210, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 10 }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginBottom: 6 }}>
                {gradeRangeLabel} ({gradePeriods.length} Periods)
              </Text>
              {gradePeriods.length === 0 ? (
                <Text style={styles.cardMeta}>No Grade periods configured</Text>
              ) : (
                <View style={{ gap: 4 }}>
                  {gradePeriods.map((bp: any, idx: number) => {
                    const label = bp.label || bp.period || `Period ${bp.periodNumber || idx + 1}`;
                    const timeRange = bp.startTime && bp.endTime ? `${bp.startTime} – ${bp.endTime}` : (bp.time || '');
                    return (
                      <View key={bp.id || idx} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 6 }}>
                        <Text style={{ fontSize: 11.5, fontWeight: '700', color: bp.isBreak ? '#D97706' : '#0F172A', flex: 1 }}>
                          {label}
                        </Text>
                        <Text style={{ fontSize: 11.5, color: '#475569', fontWeight: '600' }}>{timeRange}</Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          </View>
        </View>
      </View>

      {/* Read-Only Operational Defaults, Facilities & Branch Staff */}
      <View style={styles.gridRow}>
        <View style={styles.halfCard}>
          <Text style={styles.cardTitle}>⚙️ Operational & Billing Defaults</Text>
          <Text style={styles.listItem}>Receipt Prefix: {oc.receiptPrefix || branch.receiptPrefix || `${branch.code}-RCPT`}</Text>
          <Text style={styles.listItem}>Late Fee Rule: {oc.lateFeeRule || branch.lateFeeRule || '₹50 / day after due date'}</Text>
          <Text style={styles.listItem}>Hall Ticket Rules: {branch.examHallTicketRules || oc.examHallTicketRules || 'Clear Term Dues'}</Text>
          <Text style={styles.listItem}>WhatsApp Tag: {branch.whatsappBranchTag || oc.whatsappBranchTag || branch.code}</Text>
          <Text style={styles.listItem}>Email Signature: {branch.defaultEmailSignature || oc.emailTemplateDefaults || '—'}</Text>
          {Array.isArray(branch.facilities) && branch.facilities.length > 0 && (
            <View style={[styles.badgeRow, { marginTop: 8 }]}>
              {branch.facilities.map((fac: string) => (
                <View key={fac} style={styles.badgeNeutral}>
                  <Text style={styles.badgeNeutralText}>✓ {fac}</Text>
                </View>
              ))}
            </View>
          )}
          <View style={[styles.badgeRow, { marginTop: 10 }]}>
            <View style={styles.badgeNeutral}>
              <Text style={styles.badgeNeutralText}>
                Transport: {branch.transportEnabled !== false ? 'Enabled' : 'Disabled'}
              </Text>
            </View>
            <View style={styles.badgeNeutral}>
              <Text style={styles.badgeNeutralText}>
                Hostel: {branch.hostelEnabled !== false ? 'Enabled' : 'Disabled'}
              </Text>
            </View>
            <View style={styles.badgeNeutral}>
              <Text style={styles.badgeNeutralText}>
                Library: {branch.libraryEnabled !== false ? 'Enabled' : 'Disabled'}
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.halfCard}>
          <Text style={styles.cardTitle}>🛡️ Branch Admin & Staff Accounts ({totalStaffCount})</Text>
          {branchAdmins.length === 0 && teachers.length === 0 && users.length === 0 ? (
            <Text style={styles.cardMeta}>No staff accounts provisioned for this branch yet.</Text>
          ) : (
            <View style={{ gap: 8 }}>
              {branchAdmins.length > 0 && (
                <View style={{ gap: 6 }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: '#1D4ED8' }}>Branch Admin Account(s)</Text>
                  {branchAdmins.map((u: any) => (
                    <View key={u.id} style={{ padding: 8, borderRadius: 8, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', gap: 2 }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                        <Text style={{ fontSize: 13, fontWeight: '800', color: '#0F172A' }}>{u.fullName}</Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          <View style={{ backgroundColor: '#DBEAFE', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>BRANCH ADMIN</Text>
                          </View>
                          <View style={{ backgroundColor: u.isActive !== false ? '#DCFCE7' : '#FEE2E2', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                            <Text style={{ fontSize: 10, fontWeight: '800', color: u.isActive !== false ? '#166534' : '#DC2626' }}>
                              {u.isActive !== false ? 'ACTIVE' : 'DISABLED'}
                            </Text>
                          </View>
                        </View>
                      </View>
                      <Text style={{ fontSize: 11, color: '#475569' }}>
                        {u.email}{u.mobile ? ` • ${u.mobile}` : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <View style={styles.badgePrimary}>
                  <Text style={styles.badgePrimaryText}>Teachers: {teachers.length}</Text>
                </View>
                <View style={styles.badgeNeutral}>
                  <Text style={styles.badgeNeutralText}>Sub-Admins & Other Staff: {subAdmins.length}</Text>
                </View>
              </View>
            </View>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: 14 },
  backBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE'
  },
  backBtnText: { color: '#1D4ED8', fontWeight: '800', fontSize: 13 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    flexWrap: 'wrap'
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A' },
  cardMeta: { fontSize: 12, color: '#64748B', marginTop: 2 },
  branchActions: { alignItems: 'flex-end', gap: 8 },
  headerActions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  editBtn: {
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8
  },
  editBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  deleteBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8
  },
  deleteBtnText: { fontSize: 14 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  badgePrimary: {
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999
  },
  badgePrimaryText: { color: '#1D4ED8', fontWeight: '700', fontSize: 12 },
  badgeNeutral: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999
  },
  badgeNeutralText: { color: '#334155', fontWeight: '700', fontSize: 12 },
  table: { borderWidth: 1, borderColor: '#E2E8F0', borderRadius: 10, overflow: 'hidden' },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#EFF6FF',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#DBEAFE'
  },
  th: { fontSize: 11, fontWeight: '800', color: '#1E3A8A' },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    backgroundColor: '#FFFFFF'
  },
  tdBold: { fontSize: 12, fontWeight: '700', color: '#0F172A' },
  td: { fontSize: 12, color: '#475569' },
  gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  halfCard: {
    flex: 1,
    minWidth: 280,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 6
  },
  listItem: { fontSize: 12, color: '#334155', lineHeight: 18 }
});

export default BranchDetailWorkspace;
