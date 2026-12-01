import React, { useState, useEffect } from 'react';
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
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';
import { AnimatedHoverCard, AnimatedButton } from '../components/AnimatedUI';
import { PortalChrome, SidebarItem } from '../components/PortalChrome';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { SuperAdminWizardModal } from '../components/SuperAdminWizardModal';
import { GlobalSettingsPanel, AuditAnalyticsPanel } from '../components/SuperAdminGovernancePanels';

const SUPER_SIDEBAR: SidebarItem[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: '🏠' },
  { id: 'Branches', label: 'Branches', icon: '🏫' },
  { id: 'AdminAccounts', label: 'Admin Accounts', icon: '🛡️' },
  { id: 'GlobalSettings', label: 'Global Settings', icon: '⚙️' },
  { id: 'AuditLogs', label: 'Audit Logs', icon: '📜' }
];

const SUB_ADMIN_ROLES = [
  'ADMIN',
  'ACCOUNTANT',
  'ADMISSION_OFFICER',
  'EXAM_CONTROLLER',
  'LIBRARIAN',
  'TRANSPORT_MANAGER',
  'HOSTEL_WARDEN',
  'LAB_ASSISTANT',
  'SECURITY_GUARD',
  'DRIVER',
  'PLACEMENT_OFFICER',
  'TEACHER'
];

const ROLE_DEFAULT_PERMS: Record<string, string[]> = {
  ADMIN: ['fees', 'admissions', 'exams', 'library', 'transport', 'hostel', 'labs', 'gate'],
  ACCOUNTANT: ['fees'],
  ADMISSION_OFFICER: ['admissions'],
  EXAM_CONTROLLER: ['exams'],
  LIBRARIAN: ['library'],
  TRANSPORT_MANAGER: ['transport'],
  DRIVER: ['transport'],
  HOSTEL_WARDEN: ['hostel'],
  LAB_ASSISTANT: ['labs'],
  SECURITY_GUARD: ['gate'],
  PLACEMENT_OFFICER: ['placements'],
  TEACHER: ['exams']
};

const SUPER_TAB_TO_SLUG: Record<string, string> = {
  Dashboard: 'dashboard',
  Branches: 'branches',
  AdminAccounts: 'admins',
  GlobalSettings: 'settings',
  AuditLogs: 'audit-logs'
};

export const SuperAdminScreen: React.FC<{
  initialTab?: 'Dashboard' | 'Branches' | 'AdminAccounts' | 'GlobalSettings' | 'AuditLogs';
}> = ({ initialTab }) => {
  const { portalUser, portalLogout, activeBranchId, switchBranch, navigateTo } = useAuth();
  const [superTab, setSuperTab] = useState<'Dashboard' | 'Branches' | 'AdminAccounts' | 'GlobalSettings' | 'AuditLogs'>(
    initialTab || 'Dashboard'
  );

  useEffect(() => {
    if (initialTab) {
      setSuperTab(initialTab);
      if (initialTab === 'AdminAccounts') setActiveSection('staff');
      else if (initialTab === 'Branches' || initialTab === 'Dashboard') setActiveSection('studio');
    }
  }, [initialTab]);
  const [reopenReason, setReopenReason] = useState('');
  const [branches, setBranches] = useState<any[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<string>(activeBranchId || '');
  const [branchConfig, setBranchConfig] = useState<any>(null);
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [activeSection, setActiveSection] = useState<'studio' | 'staff'>('studio');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string>('');

  // Create Branch Modal
  const [newBranchModal, setNewBranchModal] = useState(false);
  const [branchModalError, setBranchModalError] = useState('');
  const [nbCode, setNbCode] = useState('');
  const [nbName, setNbName] = useState('');

  // Unified Edit Modal
  const [editTarget, setEditTarget] = useState<{ type: 'branch' | 'syllabus' | 'grade' | 'subject' | 'fee' | 'user'; item: any } | null>(null);
  const [editField1, setEditField1] = useState('');
  const [editField2, setEditField2] = useState('');
  const [editField3, setEditField3] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [editError, setEditError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'branch' | 'syllabus' | 'grade' | 'subject' | 'fee' | 'user'; id: string; label: string } | null>(null);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { type, id } = deleteTarget;
      let res: any;
      if (type === 'branch') res = await api.deleteBranch(id);
      else if (type === 'syllabus') res = await api.deleteSyllabus(id);
      else if (type === 'grade') res = await api.deleteGrade(id);
      else if (type === 'subject') res = await api.deleteSubject(id);
      else if (type === 'fee') res = await api.deleteFeeStructure(id);
      else if (type === 'user') res = await api.deleteStaffUser(id);
      setNotice(`✅ ${res?.message || 'Deleted successfully.'}`);
      setDeleteTarget(null);
      loadAll(type === 'branch' ? '' : selectedBranchId);
    } catch (e: any) {
      setDeleteTarget(null);
      setNotice(`⚠️ ${e.message || 'Cannot delete because active records depend on it.'}`);
    }
  };

  const openEditModal = (type: 'branch' | 'syllabus' | 'grade' | 'subject' | 'fee' | 'user', item: any) => {
    setEditError('');
    setEditTarget({ type, item });
    if (type === 'branch') {
      setEditField1(item.name || '');
      setEditField2(item.code || '');
      setEditField3(item.city || '');
      setEditActive(item.isActive !== false);
    } else if (type === 'syllabus') {
      setEditField1(item.name || '');
      setEditField2(item.institutionType || 'SCHOOL');
      setEditActive(item.isEnabled !== false);
    } else if (type === 'grade') {
      setEditField1(item.name || '');
      setEditField2(String(item.seatCapacity ?? 40));
      setEditActive(item.isEnabled !== false);
    } else if (type === 'subject') {
      setEditField1(item.name || '');
      setEditField2(item.gradeOrCourse || 'Grade 10');
      setEditActive(item.isCompulsory !== false);
    } else if (type === 'fee') {
      setEditField1(item.gradeOrCourse || '');
      setEditField2(String(item.tuitionFee ?? 0));
      setEditField3(String(item.transportFee ?? 0));
    } else if (type === 'user') {
      setEditField1(item.fullName || '');
      setEditField2(item.role || 'ADMIN');
      setEditActive(item.isActive !== false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setEditError('');
    try {
      const { type, item } = editTarget;
      if (type === 'branch') {
        await api.updateBranch(item.id, { name: editField1, code: editField2, city: editField3, isActive: editActive });
      } else if (type === 'syllabus') {
        await api.updateSyllabus(item.id, { name: editField1, institutionType: editField2, isEnabled: editActive });
      } else if (type === 'grade') {
        await api.updateGrade(item.id, { name: editField1, seatCapacity: Number(editField2) || 40, isEnabled: editActive });
      } else if (type === 'subject') {
        await api.updateSubject(item.id, { name: editField1, gradeOrCourse: editField2, isCompulsory: editActive });
      } else if (type === 'fee') {
        await api.updateFeeStructure(item.id, { gradeOrCourse: editField1, tuitionFee: Number(editField2) || 0, transportFee: Number(editField3) || 0 });
      } else if (type === 'user') {
        await api.updateStaffUser(item.id, { fullName: editField1, role: editField2, isActive: editActive });
      }
      setEditTarget(null);
      setNotice('✅ Updated successfully.');
      loadAll(selectedBranchId);
    } catch (e: any) {
      setEditError(e.message || 'Update failed.');
    }
  };
  const [nbCity, setNbCity] = useState('');
  const [nbMode, setNbMode] = useState<'SCHOOL' | 'COLLEGE' | 'BOTH'>('BOTH');

  // Config Studio Quick-Add States
  const [newSyllabus, setNewSyllabus] = useState('');
  const [newGrade, setNewGrade] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newFeeGrade, setNewFeeGrade] = useState('');
  const [newTuitionFee, setNewTuitionFee] = useState('90000');

  // Provision Staff Form
  const [stName, setStName] = useState('');
  const [stEmail, setStEmail] = useState('');
  const [stPhone, setStPhone] = useState('');
  const [stPassword, setStPassword] = useState('');
  const [stShowPassword, setStShowPassword] = useState(false);
  const [stBranchId, setStBranchId] = useState<string>('');
  const [stRole, setStRole] = useState('ADMIN');
  const [stPerms, setStPerms] = useState<string[]>(ROLE_DEFAULT_PERMS.ADMIN);
  const [branchDrilldownId, setBranchDrilldownId] = useState<string | null>(null);
  const [branchModeFilter, setBranchModeFilter] = useState<'ALL' | 'SCHOOL' | 'COLLEGE' | 'BOTH'>('ALL');
  const [dashboardStats, setDashboardStats] = useState<{ metrics: any; events: any[] }>({ metrics: {}, events: [] });

  const loadAll = async (branchIdToUse?: string) => {
    setLoading(true);
    try {
      const bRes = await api.getBranches();
      const list = bRes.branches || [];
      setBranches(list);
      const targetId = branchIdToUse || selectedBranchId || (list[0]?.id ?? '');
      if (targetId) {
        setSelectedBranchId(targetId);
        switchBranch(targetId);
        const [cfgRes, usrRes] = await Promise.all([
          api.getBranchConfig(targetId),
          api.getStaffUsers(targetId)
        ]);
        setBranchConfig(cfgRes.config);
        setStaffUsers(usrRes.users || []);
      }
      api
        .getAuditAnalytics({})
        .then((aRes) => {
          if (aRes) setDashboardStats({ metrics: aRes.metrics || {}, events: aRes.events || [] });
        })
        .catch(() => {});
    } catch (e: any) {
      setNotice(e.message || 'Failed to load Super Admin data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectBranch = (id: string) => {
    setSelectedBranchId(id);
    switchBranch(id);
    loadAll(id);
  };

  const handleCreateBranch = async () => {
    setBranchModalError('');
    if (!nbCode.trim() || !nbName.trim() || !nbCity.trim()) {
      setBranchModalError('Branch code, name, and city are required.');
      return;
    }
    try {
      const res = await api.createBranch({
        code: nbCode.trim(),
        name: nbName.trim(),
        city: nbCity.trim(),
        institutionMode: nbMode
      });
      setNewBranchModal(false);
      setBranchModalError('');
      setNbCode('');
      setNbName('');
      setNbCity('');
      setNotice(`✅ Created branch ${res.branch.name} (${res.branch.code})`);
      await loadAll(res.branch.id);
    } catch (e: any) {
      setBranchModalError(e.message || 'Failed to create branch.');
    }
  };

  const handleProvisionStaff = async () => {
    const cleanPhone = stPhone.replace(/\D/g, '');
    if (!stName.trim() || !stEmail.trim()) {
      setNotice('⚠️ Full Name and Official Email are required.');
      return;
    }
    if (cleanPhone.length !== 10) {
      setNotice('⚠️ 10-Digit Phone Number is required.');
      return;
    }
    if (stPassword.length < 8) {
      setNotice('⚠️ Temporary Password must be at least 8 characters.');
      return;
    }
    const targetBranch = stBranchId || selectedBranchId;
    if (!targetBranch) {
      setNotice('⚠️ Please select an Assigned Campus Branch.');
      return;
    }
    const permissions: Record<string, string[]> = {};
    stPerms.forEach((mod) => {
      permissions[mod] = ['create', 'read', 'update'];
    });
    try {
      await api.provisionStaffUser({
        branchId: targetBranch,
        fullName: stName.trim(),
        email: stEmail.trim(),
        mobile: cleanPhone,
        password: stPassword,
        role: stRole,
        permissions
      });
      setStName('');
      setStEmail('');
      setStPhone('');
      setStPassword('');
      setNotice(`✅ Provisioned ${stRole} account successfully.`);
      loadAll(selectedBranchId);
    } catch (e: any) {
      setNotice(`⚠️ ${e.message}`);
    }
  };

  return (
    <PortalChrome
      portalTitle="Super Admin"
      sidebarItems={SUPER_SIDEBAR}
      activeTab={superTab}
      onSelectTab={(tab) => {
        setSuperTab(tab as any);
        if (tab === 'AdminAccounts') setActiveSection('staff');
        else if (tab === 'Branches') {
          setActiveSection('studio');
          setBranchDrilldownId(null);
        }
        navigateTo(`/super-admin/${SUPER_TAB_TO_SLUG[tab] || 'dashboard'}`);
      }}
      branches={branches}
      activeBranchId={selectedBranchId}
      onSwitchBranch={handleSelectBranch}
      topBarExtra={
        <TouchableOpacity
          style={[styles.newBranchBtn, { backgroundColor: '#1E3A8A' }]}
          onPress={() => {
            if (selectedBranchId) switchBranch(selectedBranchId);
            navigateTo('/branch-admin');
          }}
        >
          <Text style={styles.newBranchBtnText}>Open Branch Admin ➜</Text>
        </TouchableOpacity>
      }
    >
      {!!notice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {superTab === 'GlobalSettings' && (
        <GlobalSettingsPanel branches={branches} onNotify={setNotice} />
      )}

      {superTab === 'AuditLogs' && (
        <AuditAnalyticsPanel branches={branches} />
      )}

      {superTab === 'Dashboard' && (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 48 }}>
          <View style={styles.contentWrap}>
            {/* Top KPI Row (4 Cards) */}
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              <View style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}>
                <Text style={styles.cardMeta}>Total Campuses / Branches</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandDark }}>{branches.length}</Text>
              </View>
              <View style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}>
                <Text style={styles.cardMeta}>Total Enrolled Students (All)</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandPrimary }}>
                  {branches.reduce((acc, b) => acc + (b._count?.students || 0), 0)}
                </Text>
              </View>
              <View style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}>
                <Text style={styles.cardMeta}>Total Branch Admins & Staff</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandDark }}>
                  {branches.reduce((acc, b) => acc + (b._count?.users || 0), 0)}
                </Text>
              </View>
              <View style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}>
                <Text style={styles.cardMeta}>Global Governance Alerts</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: '#15803D' }}>0 Critical</Text>
              </View>
            </View>

            {/* Cross-Branch Comparative Performance Table */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>📊 Cross-Branch Comparative Performance</Text>
              <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 10, borderRadius: 8, marginBottom: 6 }}>
                <Text style={{ flex: 2, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Branch Name</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Mode</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Students</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Staff</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Attendance</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Fees Collected</Text>
              </View>
              {branches.map((b) => (
                <View key={b.id} style={{ flexDirection: 'row', paddingVertical: 10, paddingHorizontal: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', alignItems: 'center' }}>
                  <Text style={{ flex: 2, fontSize: 12, fontWeight: '700', color: '#0F172A' }}>{b.name} ({b.code})</Text>
                  <Text style={{ flex: 1, fontSize: 11, fontWeight: '700', color: '#1D4ED8' }}>{b.institutionMode}</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: '#334155' }}>{b._count?.students ?? 0}</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: '#334155' }}>{b._count?.users ?? 0}</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: '#15803D', fontWeight: '700' }}>{dashboardStats.metrics?.attendancePct ?? 96}%</Text>
                  <Text style={{ flex: 1, fontSize: 12, color: '#0F172A', fontWeight: '700' }}>
                    ₹{(dashboardStats.metrics?.feesCollected || 0).toLocaleString('en-IN')}
                  </Text>
                </View>
              ))}
            </View>

            {/* Recent Global Activity & Quick Actions */}
            <View style={styles.gridRow}>
              <View style={styles.halfCard}>
                <Text style={styles.cardTitle}>🕒 Recent Global Activity</Text>
                {(dashboardStats.events || []).slice(0, 5).map((ev: any) => (
                  <View key={ev.id} style={{ paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#0F172A' }}>{ev.action}</Text>
                    <Text style={{ fontSize: 10, color: '#64748B' }}>{ev.branch} • {ev.module} • {new Date(ev.timestamp).toLocaleDateString()}</Text>
                  </View>
                ))}
                {(dashboardStats.events || []).length === 0 && (
                  <Text style={styles.cardMeta}>All campus modules operating normally.</Text>
                )}
              </View>
              <View style={styles.halfCard}>
                <Text style={styles.cardTitle}>⚡ Quick Governance Actions</Text>
                <View style={{ gap: 10, marginTop: 4 }}>
                  <TouchableOpacity
                    style={styles.newBranchBtn}
                    onPress={() => {
                      setSuperTab('Branches');
                      setActiveSection('studio');
                      setBranchDrilldownId(null);
                      navigateTo('/super-admin/branches');
                    }}
                  >
                    <Text style={styles.newBranchBtnText}>🏫 Manage Branches ➜</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.newBranchBtn, { backgroundColor: '#1E3A8A' }]}
                    onPress={() => {
                      setSuperTab('AdminAccounts');
                      setActiveSection('staff');
                      navigateTo('/super-admin/admins');
                    }}
                  >
                    <Text style={styles.newBranchBtnText}>🛡️ Provision Admin ➜</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.modeChip, { borderColor: '#1D4ED8', paddingVertical: 10, alignItems: 'center' }]}
                    onPress={() => {
                      setSuperTab('AuditLogs');
                      navigateTo('/super-admin/audit-logs');
                    }}
                  >
                    <Text style={{ fontSize: 13, fontWeight: '800', color: '#1D4ED8' }}>📜 View Audit Logs ➜</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      )}

      {(superTab === 'Branches' || superTab === 'AdminAccounts') && (loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brandPrimary} />
        </View>
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 48 }}>
          {superTab === 'Branches' && !branchDrilldownId && (
            <View style={styles.contentWrap}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 4 }}>
                <Text style={styles.cardTitle}>🏫 All Campus Branches</Text>
                <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  {(['ALL', 'SCHOOL', 'COLLEGE', 'BOTH'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.modeChip, branchModeFilter === m && styles.modeChipActive]}
                      onPress={() => setBranchModeFilter(m)}
                    >
                      <Text style={[styles.modeChipText, branchModeFilter === m && styles.modeChipTextActive]}>{m === 'ALL' ? 'All' : m}</Text>
                    </TouchableOpacity>
                  ))}
                  <AnimatedButton style={styles.newBranchBtn} onPress={() => setNewBranchModal(true)}>
                    <Text style={styles.newBranchBtnText}>+ Create New Branch</Text>
                  </AnimatedButton>
                </View>
              </View>
              <View style={styles.gridRow}>
                {branches
                  .filter((b) => branchModeFilter === 'ALL' || b.institutionMode === branchModeFilter)
                  .map((b) => (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.halfCard, { minWidth: 300, borderColor: selectedBranchId === b.id ? '#1D4ED8' : '#E2E8F0', borderWidth: selectedBranchId === b.id ? 2 : 1 }]}
                    onPress={() => {
                      setBranchDrilldownId(b.id);
                      handleSelectBranch(b.id);
                    }}
                    activeOpacity={0.85}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', flex: 1 }}>
                        {b.name} ({b.code})
                      </Text>
                      <View style={{ backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                        <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>{b.institutionMode}</Text>
                      </View>
                    </View>
                    <Text style={styles.cardMeta}>
                      📍 {b.city}{b.address ? ` • ${b.address}` : ''} • {b.isActive !== false ? '🟢 Active' : '🔴 Inactive'}
                    </Text>
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155' }}>
                        📚 Boards/Depts: {b._count?.syllabi ?? 0}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#334155' }}>
                        🎓 Classes/Courses: {b._count?.gradesOrCourses ?? 0}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#1D4ED8' }}>
                        👥 Students: {b._count?.students ?? 0}
                      </Text>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#15803D' }}>
                        🛡️ Staff: {b._count?.users ?? 0}
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 10 }}>
                      Open Full Branch Workspace ➜
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          )}

          {superTab === 'Branches' && branchDrilldownId && branchConfig && (
            <View style={styles.contentWrap}>
              <TouchableOpacity
                style={[styles.modeChip, { alignSelf: 'flex-start', borderColor: '#1D4ED8', backgroundColor: '#EFF6FF' }]}
                onPress={() => setBranchDrilldownId(null)}
              >
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8' }}>← Back to All Branches</Text>
              </TouchableOpacity>
              {/* Branch Profile Card */}
              <AnimatedHoverCard style={styles.card}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.cardTitle}>
                    🏫 {branchConfig.branch.name} ({branchConfig.branch.code})
                  </Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    <TouchableOpacity
                      style={[styles.modeChip, { borderColor: '#1D4ED8' }]}
                      onPress={() => openEditModal('branch', branchConfig.branch)}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit Branch</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modeChip, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                      onPress={() => setDeleteTarget({ type: 'branch', id: branchConfig.branch.id, label: branchConfig.branch.name })}
                    >
                      <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
                <Text style={styles.cardMeta}>
                  City: {branchConfig.branch.city} • Mode: {branchConfig.branch.institutionMode} • Active Session: 2026-2027
                </Text>
                <View style={styles.modeRow}>
                  {(['SCHOOL', 'COLLEGE', 'BOTH'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[
                        styles.modeChip,
                        branchConfig.branch.institutionMode === m && styles.modeChipActive
                      ]}
                      onPress={async () => {
                        await api.updateBranch(selectedBranchId, { institutionMode: m });
                        setNotice(`✅ Updated branch mode to ${m}`);
                        loadAll(selectedBranchId);
                      }}
                    >
                      <Text
                        style={[
                          styles.modeChipText,
                          branchConfig.branch.institutionMode === m && styles.modeChipTextActive
                        ]}
                      >
                        {m}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </AnimatedHoverCard>

              {/* Syllabi / Departments & Grades / Courses */}
              <View style={styles.gridRow}>
                <View style={styles.halfCard}>
                  <Text style={styles.cardTitle}>📚 Enabled Syllabi / Departments</Text>
                  {branchConfig.syllabi.map((s: any) => (
                    <View key={s.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={styles.listItem}>
                        • {s.name} ({s.institutionType}) {!s.isEnabled ? '• Disabled' : ''}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity onPress={() => openEditModal('syllabus', s)}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => setDeleteTarget({ type: 'syllabus', id: s.id, label: s.name })}
                        >
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.input}
                      placeholder="Add Board or College Dept..."
                      value={newSyllabus}
                      onChangeText={setNewSyllabus}
                    />
                    <AnimatedButton
                      style={styles.addBtn}
                      onPress={async () => {
                        if (!newSyllabus.trim()) return;
                        await api.addBranchSyllabus(selectedBranchId, { name: newSyllabus.trim() });
                        setNewSyllabus('');
                        loadAll(selectedBranchId);
                      }}
                    >
                      <Text style={styles.addBtnText}>Add</Text>
                    </AnimatedButton>
                  </View>
                </View>

                <View style={styles.halfCard}>
                  <Text style={styles.cardTitle}>🎓 Dynamic Classes / Courses</Text>
                  {branchConfig.gradesOrCourses.map((g: any) => (
                    <View key={g.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={styles.listItem}>
                        • {g.name} (Capacity: {g.seatCapacity})
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity onPress={() => openEditModal('grade', g)}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDeleteTarget({ type: 'grade', id: g.id, label: g.name })}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. Grade 12 or BBA"
                      value={newGrade}
                      onChangeText={setNewGrade}
                    />
                    <AnimatedButton
                      style={styles.addBtn}
                      onPress={async () => {
                        if (!newGrade.trim()) return;
                        await api.addBranchGrade(selectedBranchId, { name: newGrade.trim(), seatCapacity: 40 });
                        setNewGrade('');
                        loadAll(selectedBranchId);
                      }}
                    >
                      <Text style={styles.addBtnText}>Add</Text>
                    </AnimatedButton>
                  </View>
                </View>
              </View>

              {/* Subjects & Fee Structures */}
              <View style={styles.gridRow}>
                <View style={styles.halfCard}>
                  <Text style={styles.cardTitle}>📖 Compulsory & Elective Subjects</Text>
                  {branchConfig.subjects.map((sub: any) => (
                    <View key={sub.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={styles.listItem}>
                        • {sub.gradeOrCourse}: {sub.name} ({sub.isCompulsory ? 'Compulsory' : 'Elective'})
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity onPress={() => openEditModal('subject', sub)}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDeleteTarget({ type: 'subject', id: sub.id, label: sub.name })}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.input}
                      placeholder="Add Subject for Grade 10..."
                      value={newSubject}
                      onChangeText={setNewSubject}
                    />
                    <AnimatedButton
                      style={styles.addBtn}
                      onPress={async () => {
                        if (!newSubject.trim()) return;
                        await api.addBranchSubject(selectedBranchId, {
                          gradeOrCourse: 'Grade 10',
                          name: newSubject.trim(),
                          isCompulsory: true
                        });
                        setNewSubject('');
                        loadAll(selectedBranchId);
                      }}
                    >
                      <Text style={styles.addBtnText}>Add</Text>
                    </AnimatedButton>
                  </View>
                </View>

                <View style={styles.halfCard}>
                  <Text style={styles.cardTitle}>💳 Branch Fee Structures</Text>
                  {branchConfig.feeStructures.map((f: any) => (
                    <View key={f.id} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <Text style={styles.listItem}>
                        • {f.gradeOrCourse}: Tuition ₹{f.tuitionFee} | Transport ₹{f.transportFee}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <TouchableOpacity onPress={() => openEditModal('fee', f)}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setDeleteTarget({ type: 'fee', id: f.id, label: f.gradeOrCourse })}>
                          <Text style={{ fontSize: 12, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ))}
                  <View style={styles.inlineForm}>
                    <TextInput
                      style={styles.input}
                      placeholder="Class/Course"
                      value={newFeeGrade}
                      onChangeText={setNewFeeGrade}
                    />
                    <TextInput
                      style={[styles.input, { maxWidth: 100 }]}
                      placeholder="Tuition"
                      keyboardType="numeric"
                      value={newTuitionFee}
                      onChangeText={setNewTuitionFee}
                    />
                    <AnimatedButton
                      style={styles.addBtn}
                      onPress={async () => {
                        if (!newFeeGrade.trim()) return;
                        await api.addBranchFeeStructure(selectedBranchId, {
                          gradeOrCourse: newFeeGrade.trim(),
                          tuitionFee: Number(newTuitionFee) || 90000
                        });
                        setNewFeeGrade('');
                        loadAll(selectedBranchId);
                      }}
                    >
                      <Text style={styles.addBtnText}>Save</Text>
                    </AnimatedButton>
                  </View>
                </View>
              </View>
            </View>
          )}

          {superTab === 'AdminAccounts' && (
            <View style={styles.contentWrap}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>➕ Provision Branch Admin / Scoped Sub-Admin</Text>
                <View style={styles.gridRow}>
                  <TextInput style={styles.input} placeholder="Full Name *" value={stName} onChangeText={setStName} />
                  <TextInput
                    style={styles.input}
                    placeholder="Official Email *"
                    autoCapitalize="none"
                    value={stEmail}
                    onChangeText={setStEmail}
                  />
                </View>
                <View style={[styles.gridRow, { marginTop: 10 }]}>
                  <TextInput
                    style={styles.input}
                    placeholder="10-Digit Phone Number *"
                    keyboardType="phone-pad"
                    maxLength={10}
                    value={stPhone}
                    onChangeText={(v) => setStPhone(v.replace(/\D/g, '').slice(0, 10))}
                  />
                  <View style={[styles.input, { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 }]}>
                    <TextInput
                      style={{ flex: 1, paddingVertical: 10, fontSize: 13 }}
                      placeholder="Temporary Password (min 8 chars) *"
                      secureTextEntry={!stShowPassword}
                      value={stPassword}
                      onChangeText={setStPassword}
                    />
                    <TouchableOpacity onPress={() => setStShowPassword((v) => !v)} style={{ paddingHorizontal: 8 }}>
                      <Text>{stShowPassword ? '🙈' : '👁️'}</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <Text style={[styles.cardMeta, { marginTop: 12 }]}>Assigned Campus Branch *:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 6 }}>
                  {branches.map((b) => {
                    const active = (stBranchId || selectedBranchId) === b.id;
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.modeChip, active && styles.modeChipActive]}
                        onPress={() => setStBranchId(b.id)}
                      >
                        <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{b.code} • {b.city}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.modeChip, stBranchId === 'ALL' && styles.modeChipActive]}
                    onPress={() => setStBranchId('ALL')}
                  >
                    <Text style={[styles.modeChipText, stBranchId === 'ALL' && styles.modeChipTextActive]}>All Branches (Super Admin)</Text>
                  </TouchableOpacity>
                </ScrollView>

                <Text style={[styles.cardMeta, { marginTop: 8 }]}>Assigned Role *:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginVertical: 8 }}>
                  {SUB_ADMIN_ROLES.map((r) => (
                    <TouchableOpacity
                      key={r}
                      style={[styles.modeChip, stRole === r && styles.modeChipActive]}
                      onPress={() => {
                        setStRole(r);
                        setStPerms(ROLE_DEFAULT_PERMS[r] || []);
                      }}
                    >
                      <Text style={[styles.modeChipText, stRole === r && styles.modeChipTextActive]}>{r}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.cardMeta}>Granular Module CRUD Permissions (auto-selected by role, customizable):</Text>
                <View style={styles.modeRow}>
                  {[
                    ['fees', 'Fees Module'],
                    ['admissions', 'Admissions CRM'],
                    ['exams', 'Exams & Results'],
                    ['library', 'Library'],
                    ['transport', 'Transport'],
                    ['hostel', 'Hostel'],
                    ['labs', 'Labs & Academics'],
                    ['gate', 'Gate Kiosk']
                  ].map(([modKey, label]) => {
                    const checked = stPerms.includes(modKey);
                    return (
                      <TouchableOpacity
                        key={modKey}
                        style={[styles.modeChip, checked && styles.modeChipActive]}
                        onPress={() =>
                          setStPerms((prev) => (prev.includes(modKey) ? prev.filter((x) => x !== modKey) : [...prev, modKey]))
                        }
                      >
                        <Text style={[styles.modeChipText, checked && styles.modeChipTextActive]}>
                          {checked ? '✓ ' : ''}{label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <AnimatedButton style={[styles.newBranchBtn, { alignSelf: 'flex-start', marginTop: 12 }]} onPress={handleProvisionStaff}>
                  <Text style={styles.newBranchBtnText}>Provision Account ➜</Text>
                </AnimatedButton>
              </View>

              <View style={styles.card}>
                <Text style={styles.cardTitle}>👥 Provisioned Branch Admins & Sub-Admins</Text>
                {staffUsers.map((u) => (
                  <View key={u.id} style={styles.staffRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.staffName}>{u.fullName}</Text>
                      <Text style={styles.cardMeta}>
                        {u.email} {u.mobile ? `• 📱 ${u.mobile}` : ''} • Role:{' '}
                        <Text style={{ fontWeight: '700', color: '#1D4ED8' }}>{u.role}</Text>
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <View style={[styles.permBadge, { backgroundColor: '#F1F5F9' }]}>
                        <Text style={[styles.permBadgeText, { color: '#0F172A' }]}>
                          🏫 {u.branch?.code || 'ALL'}
                        </Text>
                      </View>
                      <View style={styles.permBadge}>
                        <Text style={styles.permBadgeText}>
                          {Object.keys(u.permissions || {}).join(', ') || 'Role Default'}
                        </Text>
                      </View>
                      <TouchableOpacity
                        style={[styles.modeChip, { borderColor: '#1D4ED8' }]}
                        onPress={() => openEditModal('user', u)}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#1D4ED8' }}>✏️ Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.modeChip, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
                        onPress={() => setDeleteTarget({ type: 'user', id: u.id, label: u.fullName })}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#DC2626' }}>🗑️</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            </View>
          )}
        </ScrollView>
      ))}

      {/* 3-Step Create New Campus Branch Wizard */}
      <SuperAdminWizardModal
        visible={newBranchModal}
        onClose={() => setNewBranchModal(false)}
        onCreated={async (branch) => {
          setNewBranchModal(false);
          setNotice(`✅ Created complete campus branch ${branch.name} (${branch.code})`);
          setBranchDrilldownId(branch.id);
          await loadAll(branch.id);
        }}
      />

      {/* Unified Edit Modal */}
      <Modal visible={Boolean(editTarget)} transparent animationType="fade" onRequestClose={() => setEditTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.cardTitle}>
              ✏️ Edit {editTarget?.type?.toUpperCase()}
            </Text>
            {!!editError && (
              <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                <Text style={{ color: '#B91C1C', fontSize: 13, fontWeight: '700' }}>⚠️ {editError}</Text>
              </View>
            )}
            <TextInput style={styles.input} placeholder="Name / Title" value={editField1} onChangeText={setEditField1} />
            <TextInput style={[styles.input, { marginTop: 10 }]} placeholder="Code / Capacity / Fee / Role" value={editField2} onChangeText={setEditField2} />
            {(editTarget?.type === 'branch' || editTarget?.type === 'fee') && (
              <TextInput style={[styles.input, { marginTop: 10 }]} placeholder="City / Transport Fee" value={editField3} onChangeText={setEditField3} />
            )}
            {editTarget?.type !== 'fee' && (
              <TouchableOpacity
                style={[styles.modeChip, { marginTop: 10, alignSelf: 'flex-start' }, editActive && styles.modeChipActive]}
                onPress={() => setEditActive((v) => !v)}
              >
                <Text style={[styles.modeChipText, editActive && styles.modeChipTextActive]}>
                  {editActive ? '✓ Enabled / Active' : 'Disabled / Suspended'}
                </Text>
              </TouchableOpacity>
            )}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <AnimatedButton style={styles.newBranchBtn} onPress={handleSaveEdit}>
                <Text style={styles.newBranchBtnText}>Save Changes</Text>
              </AnimatedButton>
              <TouchableOpacity style={styles.logoutBtn} onPress={() => setEditTarget(null)}>
                <Text style={styles.logoutText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <ConfirmDeleteModal
        visible={Boolean(deleteTarget)}
        itemName={deleteTarget?.label || ''}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </PortalChrome>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F7FB' },
  topBar: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandTitle: { fontSize: 17, fontWeight: '800', color: '#0F172A' },
  brandSub: { fontSize: 12, color: '#1D4ED8', fontWeight: '600' },
  topActions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  branchPill: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1'
  },
  branchPillActive: { backgroundColor: '#EFF6FF', borderColor: '#1D4ED8' },
  branchPillText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  branchPillTextActive: { color: '#1D4ED8', fontWeight: '800' },
  newBranchBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  newBranchBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  logoutBtn: { backgroundColor: '#FEE2E2', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  logoutText: { color: '#DC2626', fontSize: 13, fontWeight: '700' },
  subNav: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: spacing.lg,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0'
  },
  subTab: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, backgroundColor: '#F8FAFC' },
  subTabActive: { backgroundColor: '#1D4ED8' },
  subTabText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  subTabTextActive: { color: '#FFFFFF' },
  noticeBar: { backgroundColor: '#DBEAFE', padding: 10, paddingHorizontal: spacing.lg },
  noticeText: { color: '#1E3A8A', fontSize: 13, fontWeight: '700' },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  body: { flex: 1, padding: spacing.lg },
  contentWrap: { maxWidth: 1200, width: '100%', alignSelf: 'center', gap: 16 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  gridRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  halfCard: {
    flex: 1,
    minWidth: 300,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...shadows.card
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: '#0F172A', marginBottom: 8 },
  cardMeta: { fontSize: 13, color: '#475569', marginBottom: 8 },
  listItem: { fontSize: 13, color: '#1E293B', marginBottom: 4 },
  modeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 },
  modeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: '#F8FAFC' },
  modeChipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  modeChipText: { fontSize: 12, fontWeight: '600', color: '#334155' },
  modeChipTextActive: { color: '#FFFFFF', fontWeight: '700' },
  inlineForm: { flexDirection: 'row', gap: 8, marginTop: 12 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 13,
    backgroundColor: '#FFFFFF'
  },
  addBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8 },
  addBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  staffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9'
  },
  staffName: { fontSize: 14, fontWeight: '700', color: '#0F172A' },
  permBadge: { backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  permBadgeText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 }
});
