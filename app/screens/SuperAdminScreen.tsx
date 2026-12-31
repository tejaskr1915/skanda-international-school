import React, { useState, useEffect, useRef } from 'react';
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
import { usePageSearch } from '../context/PageSearchContext';
import api from '../services/api';
import { validateIndianPhone, validateStrongPassword } from '../utils/validators';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchBranches } from '../store/slices/branchSlice';
import { fetchStaffUsers } from '../store/slices/superAdminSlice';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from '../components/SchoolLogoBadge';
import { AnimatedHoverCard, AnimatedButton } from '../components/AnimatedUI';
import { PortalChrome, SidebarItem } from '../components/PortalChrome';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { CREATE_BRANCH_DRAFT_KEY, SuperAdminWizardModal } from '../components/SuperAdminWizardModal';
import { HoverCard } from '../components/HoverCard';
import { EditBranchWorkspaceModal } from '../components/EditBranchWorkspaceModal';
import { BranchDetailWorkspace } from '../components/BranchDetailWorkspace';
import { GlobalSettingsPanel, AuditAnalyticsPanel } from '../components/SuperAdminGovernancePanels';
import { PasswordInput } from '../components/PasswordInput';
import { FloatingSelect } from '../components/FloatingSelect';

const SUPER_SIDEBAR: SidebarItem[] = [
  { id: 'Dashboard', label: 'Dashboard', icon: '🏠' },
  { id: 'Branches', label: 'Branches', icon: '🏫' },
  { id: 'AdminAccounts', label: 'Admin Accounts', icon: '🛡️' },
  { id: 'GlobalSettings', label: 'Global Settings', icon: '⚙️' },
  { id: 'AuditLogs', label: 'Audit Logs', icon: '📜' }
];

const SUB_ADMIN_ROLES = [
  'ADMIN',
  'PRINCIPAL',
  'TEACHER',
  'ACCOUNTANT',
  'ADMISSION_OFFICER',
  'EXAM_CONTROLLER',
  'LIBRARIAN',
  'TRANSPORT_MANAGER',
  'HOSTEL_WARDEN',
  'LAB_ASSISTANT',
  'RECEPTIONIST',
  'CLEANING_STAFF',
  'SECURITY_GUARD',
  'DRIVER',
  'PLACEMENT_OFFICER'
];

const ROLE_DEFAULT_PERMS: Record<string, string[]> = {
  ADMIN: ['fees', 'admissions', 'exams', 'library', 'transport', 'hostel', 'labs'],
  PRINCIPAL: ['admissions', 'exams', 'library', 'labs', 'fees'],
  TEACHER: ['labs', 'exams'],
  ACCOUNTANT: ['fees'],
  ADMISSION_OFFICER: ['admissions'],
  EXAM_CONTROLLER: ['exams'],
  LIBRARIAN: ['library'],
  TRANSPORT_MANAGER: ['transport'],
  DRIVER: ['transport'],
  HOSTEL_WARDEN: ['hostel'],
  LAB_ASSISTANT: ['labs'],
  RECEPTIONIST: ['admissions'],
  CLEANING_STAFF: [],
  SECURITY_GUARD: [],
  PLACEMENT_OFFICER: ['placements']
};

const SUPER_TAB_TO_SLUG: Record<string, string> = {
  Dashboard: 'dashboard',
  Branches: 'branches',
  AdminAccounts: 'admins',
  GlobalSettings: 'settings',
  AuditLogs: 'audit-logs'
};

const INTERNAL_PERM_KEYS = new Set([
  'assignedclass',
  'assignedsection',
  'subjects',
  'qualification',
  'joiningdate',
  'salary',
  'isclassteacher'
]);

function formatPermissionSummary(permissions: any): string {
  let list: string[] = [];
  if (typeof permissions === 'string') {
    try {
      permissions = JSON.parse(permissions);
    } catch {
      permissions = [];
    }
  }
  if (Array.isArray(permissions)) {
    list = permissions
      .map((p) => String(p || '').trim())
      .filter((p) => p && !/^\d+$/.test(p) && !INTERNAL_PERM_KEYS.has(p.toLowerCase()));
  } else if (permissions && typeof permissions === 'object') {
    list = Object.entries(permissions)
      .filter(([k, v]) => Boolean(v) && !/^\d+$/.test(k) && !INTERNAL_PERM_KEYS.has(k.toLowerCase()))
      .map(([k]) => k);
  }
  list = Array.from(new Set(list));
  if (list.length === 0) return 'Role Default';
  const pretty = list.map((m) => m.charAt(0).toUpperCase() + m.slice(1));
  if (pretty.length <= 2) return pretty.join(', ');
  return `${pretty.slice(0, 2).join(', ')} +${pretty.length - 2}`;
}

export const SuperAdminScreen: React.FC<{
  initialTab?: 'Dashboard' | 'Branches' | 'AdminAccounts' | 'GlobalSettings' | 'AuditLogs';
}> = ({ initialTab }) => {
  const dispatch = useAppDispatch();
  const storeBranches = useAppSelector((s) => s.branch.branches);
  const storeStaffUsers = useAppSelector((s) => s.superAdmin.staffUsers);
  const { portalUser, portalLogout, activeBranchId, activeSuperAdminBranchId, switchBranch, switchSuperAdminBranch, navigateTo } = useAuth();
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
  const [mainBranchConfig, setMainBranchConfig] = useState<any>(null);
  const [mainBranchConfigLoading, setMainBranchConfigLoading] = useState(false);
  const [staffUsers, setStaffUsers] = useState<any[]>([]);
  const [activeSection, setActiveSection] = useState<'studio' | 'staff'>('studio');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string>('');

  // Create Branch Modal
  const [newBranchModal, setNewBranchModal] = useState(false);
  const [wizardInitialStep, setWizardInitialStep] = useState<1 | 2 | 3>(1);
  const [editInitialTab, setEditInitialTab] = useState<'IDENTITY' | 'ACADEMICS' | 'OPERATIONS'>('IDENTITY');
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
  const [editUserForm, setEditUserForm] = useState<{
    fullName: string;
    email: string;
    mobile: string;
    branchId: string;
    role: string;
    permissions: string[];
    password: string;
    confirmPassword: string;
    isActive: boolean;
  }>({
    fullName: '',
    email: '',
    mobile: '',
    branchId: 'ALL',
    role: 'ADMIN',
    permissions: [],
    password: '',
    confirmPassword: '',
    isActive: true
  });
  const [editBranchWorkspace, setEditBranchWorkspace] = useState<any | null>(null);
  const [editBranchForm, setEditBranchForm] = useState<any>({
    code: '',
    name: '',
    institutionMode: 'BOTH',
    affiliationNo: '',
    activeAcademicYear: '2026-2027',
    admissionStatus: 'Open',
    principalName: '',
    phone: '',
    email: '',
    address: '',
    city: '',
    state: 'Karnataka',
    pincode: '',
    campusTimings: '8:30 AM - 3:30 PM',
    fromStd: 'Nursery',
    toStd: 'Grade 10',
    defaultSections: 'A, B, C',
    mediumOfInstruction: 'English',
    facilities: [] as string[],
    isActive: true
  });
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
    if (type === 'branch') {
      setEditBranchWorkspace(item);
      return;
    }
    setEditTarget({ type, item });
    if (type === 'syllabus') {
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
      const rawPerms = Array.isArray(item.permissions)
        ? item.permissions
        : item.permissions && typeof item.permissions === 'object'
        ? Object.keys(item.permissions).filter((k) => item.permissions[k])
        : ROLE_DEFAULT_PERMS[item.role] || [];
      setEditUserForm({
        fullName: item.fullName || '',
        email: item.email || '',
        mobile: item.mobile || item.phone || '',
        branchId: item.branchId || 'ALL',
        role: item.role || 'ADMIN',
        permissions: rawPerms,
        password: '',
        confirmPassword: '',
        isActive: item.isActive !== false
      });
    }
  };

  const handleSaveEdit = async () => {
    if (!editTarget) return;
    setEditError('');
    try {
      const { type, item } = editTarget;
      if (type === 'branch') {
        await api.updateBranch(item.id, {
          code: editBranchForm.code,
          name: editBranchForm.name,
          institutionMode: editBranchForm.institutionMode,
          affiliationNo: editBranchForm.affiliationNo,
          activeAcademicYear: editBranchForm.activeAcademicYear,
          admissionStatus: editBranchForm.admissionStatus,
          principalName: editBranchForm.principalName,
          phone: editBranchForm.phone,
          email: editBranchForm.email,
          address: editBranchForm.address,
          city: editBranchForm.city,
          state: editBranchForm.state,
          pincode: editBranchForm.pincode,
          campusTimings: editBranchForm.campusTimings,
          mediumOfInstruction: editBranchForm.mediumOfInstruction,
          facilities: editBranchForm.facilities,
          isActive: editBranchForm.isActive
        });
      } else if (type === 'syllabus') {
        await api.updateSyllabus(item.id, { name: editField1, institutionType: editField2, isEnabled: editActive });
      } else if (type === 'grade') {
        await api.updateGrade(item.id, { name: editField1, seatCapacity: Number(editField2) || 40, isEnabled: editActive });
      } else if (type === 'subject') {
        await api.updateSubject(item.id, { name: editField1, gradeOrCourse: editField2, isCompulsory: editActive });
      } else if (type === 'fee') {
        await api.updateFeeStructure(item.id, { gradeOrCourse: editField1, tuitionFee: Number(editField2) || 0, transportFee: Number(editField3) || 0 });
      } else if (type === 'user') {
        if (editUserForm.fullName.trim().length < 2) {
          setEditError('Full Name must be at least 2 characters.');
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editUserForm.email.trim())) {
          setEditError('Please enter a valid Official Email address.');
          return;
        }
        const editPhCheck = validateIndianPhone(editUserForm.mobile);
        if (!editPhCheck.valid) {
          setEditError(editPhCheck.error);
          return;
        }
        if (editUserForm.password) {
          const editPwdCheck = validateStrongPassword(editUserForm.password);
          if (!editPwdCheck.valid) {
            setEditError(editPwdCheck.error);
            return;
          }
        }
        if (editUserForm.password && editUserForm.password !== editUserForm.confirmPassword) {
          setEditError('New Password and Confirm Password do not match.');
          return;
        }
        const payload: any = {
          fullName: editUserForm.fullName.trim(),
          email: editUserForm.email.trim().toLowerCase(),
          mobile: editUserForm.mobile.trim(),
          branchId: editUserForm.branchId === 'ALL' ? null : editUserForm.branchId,
          role: editUserForm.role,
          permissions: editUserForm.permissions,
          isActive: editUserForm.isActive
        };
        if (editUserForm.password.trim()) {
          payload.password = editUserForm.password;
        }
        await api.updateStaffUser(item.id, payload);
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
  const [provisioning, setProvisioning] = useState(false);
  const [provisionError, setProvisionError] = useState('');
  const [provisionHover, setProvisionHover] = useState(false);
  const [branchDrilldownId, setBranchDrilldownId] = useState<string | null>(null);
  const [selectedMainBranchId, setSelectedMainBranchId] = useState<string | null>(null);
  const [branchModeFilter, setBranchModeFilter] = useState<'ALL' | 'SCHOOL' | 'COLLEGE' | 'BOTH'>('ALL');
  const mainBranches = branches.filter((b) => b.isMainBranch || b.branchType === 'MAIN');
  const primaryMainBranchId = mainBranches[0]?.id || null;
  const mainBranch = mainBranches[0] || branches[0] || null;
  const selectedMainBranch = mainBranches.find((b) => b.id === selectedMainBranchId) || null;
  const allSubBranches = branches.filter((b) => b.id !== primaryMainBranchId && !b.isMainBranch && b.branchType !== 'MAIN');
  const subBranches = selectedMainBranch
    ? branches.filter((b) => b.id !== selectedMainBranch.id && (b.parentBranchId === selectedMainBranch.id || !b.parentBranchId))
    : allSubBranches;
  const visibleSubBranchCards = subBranches.filter((b) => branchModeFilter === 'ALL' || b.institutionMode === branchModeFilter);
  const visibleBranchCards = selectedMainBranch
    ? visibleSubBranchCards
    : mainBranches;
  useEffect(() => {
    let active = true;
    if (!primaryMainBranchId) {
      setMainBranchConfig(null);
      setMainBranchConfigLoading(false);
      return;
    }

    setMainBranchConfig(null);
    setMainBranchConfigLoading(true);
    api.getBranchConfig(primaryMainBranchId)
      .then((response) => {
        if (active) setMainBranchConfig(response?.config || null);
      })
      .catch((error: any) => {
        if (active) setNotice(`⚠️ ${error?.message || 'Failed to load MAIN branch details.'}`);
      })
      .finally(() => {
        if (active) setMainBranchConfigLoading(false);
      });

    return () => {
      active = false;
    };
  }, [primaryMainBranchId]);
  const [dashboardStats, setDashboardStats] = useState<{ metrics: any; events: any[] }>({ metrics: {}, events: [] });
  const { registerPageSearchItems, clearPageSearchItems } = usePageSearch();

  useEffect(() => {
    if (superTab === 'Branches' || superTab === 'Dashboard') {
      registerPageSearchItems(
        (branches || []).map((b: any) => ({
          id: `branch-${b.id}`,
          title: `${b.name} (${b.code})`,
          subtitle: `${b.city || ''}${b.state ? `, ${b.state}` : ''} • ${b.institutionMode || 'SCHOOL'}`,
          badge: b.isMainBranch || b.branchType === 'MAIN' ? 'MAIN' : 'SUB',
          category: 'Branches',
          keywords: `${b.name} ${b.code} ${b.city || ''} ${b.institutionMode || ''} ${b.branchType || ''}`,
          onSelect: () => {
            setSuperTab('Branches');
            setSelectedMainBranchId(null);
            setBranchDrilldownId(b.id);
            handleSelectBranch(b.id);
          }
        }))
      );
    } else if (superTab === 'AdminAccounts') {
      registerPageSearchItems(
        (staffUsers || []).map((u: any) => ({
          id: `staff-${u.id}`,
          title: u.fullName || u.email,
          subtitle: `${u.email} • ${u.mobile || '—'} • ${u.branch?.code || 'ALL'}`,
          badge: u.role,
          category: 'Admin Accounts',
          keywords: `${u.fullName || ''} ${u.email || ''} ${u.mobile || ''} ${u.role || ''} ${u.branch?.code || ''}`,
          onSelect: () => {
            openEditModal('user', u);
          }
        }))
      );
    } else if (superTab === 'AuditLogs') {
      registerPageSearchItems(
        (dashboardStats?.events || []).map((ev: any, idx: number) => ({
          id: `audit-${ev.id || idx}`,
          title: ev.action || 'Audit Event',
          subtitle: `${ev.actor || 'System'} • ${ev.module || ''}`,
          badge: ev.status || 'LOG',
          category: 'Audit Logs',
          onSelect: () => {
            setSuperTab('AuditLogs');
          }
        }))
      );
    } else {
      clearPageSearchItems();
    }
    return () => clearPageSearchItems();
  }, [superTab, branches, staffUsers, dashboardStats]);

  const dashboardAnalyticsLoadedRef = useRef(false);
  const dashboardAnalyticsInFlightRef = useRef(false);

  useEffect(() => {
    if (storeBranches.length > 0) setBranches(storeBranches);
  }, [storeBranches]);

  useEffect(() => {
    setStaffUsers(storeStaffUsers);
  }, [storeStaffUsers]);

  const loadAll = async (branchIdToUse?: string) => {
    setLoading(true);
    setNotice((prev) => (prev && !prev.startsWith('✅') ? '' : prev));
    try {
      const list = await dispatch(fetchBranches(undefined)).unwrap();
      setBranches(list);
      const effectiveScope = branchIdToUse || activeSuperAdminBranchId || 'ALL';
      if (effectiveScope && effectiveScope !== 'ALL') {
        setSelectedBranchId(effectiveScope);
        switchBranch(effectiveScope);
        const [cfgRes, usrList] = await Promise.all([
          api.getBranchConfig(effectiveScope),
          dispatch(fetchStaffUsers(effectiveScope)).unwrap()
        ]);
        setBranchConfig(cfgRes.config);
        setStaffUsers(usrList || []);
      } else {
        setSelectedBranchId('');
        const usrList = await dispatch(fetchStaffUsers('ALL')).unwrap();
        setStaffUsers(usrList || []);
      }
    } catch (e: any) {
      setNotice(e?.message || (typeof e === 'string' ? e : 'Failed to load Super Admin data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (superTab !== 'Dashboard') return;
    if (dashboardAnalyticsLoadedRef.current || dashboardAnalyticsInFlightRef.current) return;
    dashboardAnalyticsInFlightRef.current = true;
    api
      .getAuditAnalytics({ branchId: activeSuperAdminBranchId || 'ALL', institutionType: 'ALL', category: 'All', actionCategory: 'All' })
      .then((aRes) => {
        dashboardAnalyticsLoadedRef.current = true;
        if (aRes) setDashboardStats({ metrics: aRes.metrics || {}, events: aRes.events || [] });
      })
      .catch(() => {})
      .finally(() => {
        dashboardAnalyticsInFlightRef.current = false;
      });
  }, [superTab, activeSuperAdminBranchId]);

  const handleHeaderBranchSwitch = async (branchId: string) => {
    const nextScope = branchId && branchId !== 'ALL' ? branchId : 'ALL';
    switchSuperAdminBranch(nextScope);
    if (nextScope === 'ALL') {
      setSelectedBranchId('');
      setBranchDrilldownId(null);
      setSelectedMainBranchId(null);
      setStBranchId(branches[0]?.id || '');
    } else {
      setSelectedBranchId(nextScope);
      setSelectedMainBranchId(null);
      setStBranchId(nextScope);
    }
    try {
      const usrRes = await api.getStaffUsers(nextScope);
      setStaffUsers(usrRes.users || []);
      setNotice((prev) => (prev && !prev.startsWith('✅') ? '' : prev));
      if (nextScope !== 'ALL') {
        const cfgRes = await api.getBranchConfig(nextScope);
        setBranchConfig(cfgRes.config);
      }
      if (superTab === 'Dashboard') {
        dashboardAnalyticsLoadedRef.current = false;
        const aRes = await api.getAuditAnalytics({
          branchId: nextScope,
          institutionType: 'ALL',
          category: 'All',
          actionCategory: 'All'
        });
        dashboardAnalyticsLoadedRef.current = true;
        if (aRes) setDashboardStats({ metrics: aRes.metrics || {}, events: aRes.events || [] });
      }
    } catch {}
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSelectBranch = (id: string) => {
    setSelectedBranchId(id);
    switchBranch(id);
    switchSuperAdminBranch(id);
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
    setProvisionError('');
    const cleanPhone = stPhone.replace(/\D/g, '');
    if (stName.trim().length < 2) {
      setProvisionError('Full Name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(stEmail.trim())) {
      setProvisionError('Please enter a valid Official Email address.');
      return;
    }
    const provPhCheck = validateIndianPhone(cleanPhone);
    if (!provPhCheck.valid) {
      setProvisionError(provPhCheck.error);
      return;
    }
    const provPwdCheck = validateStrongPassword(stPassword);
    if (!provPwdCheck.valid) {
      setProvisionError(provPwdCheck.error);
      return;
    }
    const targetBranch = stBranchId || selectedBranchId;
    if (!targetBranch) {
      setProvisionError('Please select an Assigned Campus Branch.');
      return;
    }
    const permissions: Record<string, string[]> = {};
    stPerms.forEach((mod) => {
      permissions[mod] = ['create', 'read', 'update'];
    });
    setProvisioning(true);
    try {
      await api.provisionStaffUser({
        branchId: targetBranch,
        fullName: stName.trim(),
        email: stEmail.trim().toLowerCase(),
        mobile: cleanPhone,
        password: stPassword,
        role: stRole,
        permissions
      });
      setStName('');
      setStEmail('');
      setStPhone('');
      setStPassword('');
      setProvisionError('');
      setNotice(`✅ Provisioned ${stRole} account successfully.`);
      loadAll(selectedBranchId);
    } catch (e: any) {
      setProvisionError(e.message || 'Failed to provision account.');
    } finally {
      setProvisioning(false);
    }
  };

  // Restore Create Branch / Edit Branch modal state across browser refresh
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search || '');
    const cbParam = params.get('createBranch');
    const stepParam = Number(params.get('step'));
    let hasSavedDraft = false;
    let savedStep: 1 | 2 | 3 = 1;
    try {
      const raw = window.sessionStorage?.getItem(CREATE_BRANCH_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          hasSavedDraft = true;
          if (parsed.step === 1 || parsed.step === 2 || parsed.step === 3) savedStep = parsed.step;
        }
      }
    } catch {}

    if (cbParam === '1' || hasSavedDraft) {
      const resolvedStep: 1 | 2 | 3 =
        stepParam === 1 || stepParam === 2 || stepParam === 3 ? stepParam : savedStep;
      setWizardInitialStep(resolvedStep);
      setNewBranchModal(true);
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || branches.length === 0 || editBranchWorkspace) return;
    const params = new URLSearchParams(window.location.search || '');
    const ebId = params.get('editBranch');
    if (ebId) {
      const found = branches.find((b: any) => b.id === ebId);
      if (found) {
        const tabParam = params.get('tab');
        const resolvedTab =
          tabParam === '2' ? 'ACADEMICS' : tabParam === '3' ? 'OPERATIONS' : 'IDENTITY';
        setEditInitialTab(resolvedTab);
        setEditBranchWorkspace(found);
      }
    }
  }, [branches]);

  const updateBranchModalUrl = (query: Record<string, string | null>) => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    Object.entries(query).forEach(([k, v]) => {
      if (v === null) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    });
    window.history.replaceState({}, '', `${url.pathname}${url.search}`);
  };

  return (
    <PortalChrome
      portalTitle="Super Admin"
      sidebarItems={SUPER_SIDEBAR}
      activeTab={superTab}
      branches={branches}
      activeBranchId={activeSuperAdminBranchId}
      onSwitchBranch={handleHeaderBranchSwitch}
      onSelectTab={(tab) => {
        setSuperTab(tab as any);
        if (tab === 'AdminAccounts') setActiveSection('staff');
        else if (tab === 'Branches') {
          setActiveSection('studio');
          setBranchDrilldownId(null);
          setSelectedMainBranchId(null);
        }
        navigateTo(`/super-admin/${SUPER_TAB_TO_SLUG[tab] || 'dashboard'}`);
      }}
      topBarExtra={
        superTab === 'Branches' && branchDrilldownId ? (
          <TouchableOpacity
            style={[styles.newBranchBtn, { backgroundColor: '#1E3A8A' }]}
            onPress={() => {
              if (selectedBranchId) switchBranch(selectedBranchId);
              navigateTo('/branch-admin');
            }}
          >
            <Text style={styles.newBranchBtnText}>Open Branch Admin ➜</Text>
          </TouchableOpacity>
        ) : undefined
      }
    >
      {!!notice && (
        <View style={styles.noticeBar}>
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      )}

      {superTab === 'GlobalSettings' && (
        <GlobalSettingsPanel onNotify={setNotice} />
      )}

      {superTab === 'AuditLogs' && (
        <AuditAnalyticsPanel />
      )}

      {superTab === 'Dashboard' && (() => {
        const scopedBranches =
          activeSuperAdminBranchId && activeSuperAdminBranchId !== 'ALL'
            ? branches.filter((b) => b.id === activeSuperAdminBranchId)
            : branches;
        const activeBranchObj =
          activeSuperAdminBranchId && activeSuperAdminBranchId !== 'ALL'
            ? branches.find((b) => b.id === activeSuperAdminBranchId)
            : null;
        return (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 48 }}>
          <View style={styles.contentWrap}>
            {activeBranchObj && (
              <View style={{ backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <Text style={{ fontSize: 12.5, fontWeight: '800', color: '#1E3A8A' }}>
                  🏫 Scoped to Branch: {activeBranchObj.name} ({activeBranchObj.code})
                </Text>
                <TouchableOpacity
                  onPress={() => handleHeaderBranchSwitch('ALL')}
                  style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#93C5FD' }}
                >
                  <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1D4ED8' }}>Switch to All Branches</Text>
                </TouchableOpacity>
              </View>
            )}
            {/* Top KPI Row (4 Cards) */}
            <View style={{ flexDirection: 'row', gap: 12, flexWrap: 'wrap' }}>
              <HoverCard
                style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}
                onPress={() => {
                  setSuperTab('Branches');
                  navigateTo('/super-admin/branches');
                }}
              >
                <Text style={styles.cardMeta}>{activeBranchObj ? 'Selected Campus' : 'Total Campuses / Branches'}</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandDark }}>{scopedBranches.length}</Text>
              </HoverCard>
              <HoverCard style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}>
                <Text style={styles.cardMeta}>{activeBranchObj ? 'Enrolled Students (Branch)' : 'Total Enrolled Students (All)'}</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandPrimary }}>
                  {scopedBranches.reduce((acc, b) => acc + (b._count?.students || 0), 0)}
                </Text>
              </HoverCard>
              <HoverCard
                style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}
                onPress={() => {
                  setSuperTab('AdminAccounts');
                  navigateTo('/super-admin/admins');
                }}
              >
                <Text style={styles.cardMeta}>{activeBranchObj ? 'Branch Admins & Staff' : 'Total Branch Admins & Staff'}</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: colors.brandDark }}>
                  {scopedBranches.reduce((acc, b) => acc + (b._count?.users || 0), 0)}
                </Text>
              </HoverCard>
              <HoverCard
                style={[styles.card, { flex: 1, minWidth: 180, marginBottom: 0 }]}
                onPress={() => {
                  setSuperTab('AuditLogs');
                  navigateTo('/super-admin/audit-logs');
                }}
              >
                <Text style={styles.cardMeta}>Global Governance Alerts</Text>
                <Text style={{ fontSize: 24, fontWeight: '900', color: '#15803D' }}>0 Critical</Text>
              </HoverCard>
            </View>

            {/* Cross-Branch Comparative Performance Table */}
            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                {activeBranchObj ? `📊 Branch Performance — ${activeBranchObj.name}` : '📊 Cross-Branch Comparative Performance'}
              </Text>
              <View style={{ flexDirection: 'row', backgroundColor: '#EFF6FF', padding: 10, borderRadius: 8, marginBottom: 6 }}>
                <Text style={{ flex: 2, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Branch Name</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Mode</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Students</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Staff</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Attendance</Text>
                <Text style={{ flex: 1, fontSize: 12, fontWeight: '800', color: '#1E3A8A' }}>Fees Collected</Text>
              </View>
              {scopedBranches.map((b) => (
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
        );
      })()}

      {(superTab === 'Branches' || superTab === 'AdminAccounts') && (loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brandPrimary} />
        </View>
      ) : (
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 48 }}>
          {superTab === 'Branches' && !branchDrilldownId && (
            <View style={styles.contentWrap}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  {selectedMainBranch && (
                    <TouchableOpacity
                      onPress={() => setSelectedMainBranchId(null)}
                      style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#93C5FD' }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1D4ED8' }}>← Main Branch</Text>
                    </TouchableOpacity>
                  )}
                  <Text style={styles.cardTitle}>
                    {selectedMainBranch
                      ? `🏫 Sub Branches under ${selectedMainBranch.name}`
                      : '🏫 Main Branch'}
                  </Text>
                  {!selectedMainBranch && activeSuperAdminBranchId && activeSuperAdminBranchId !== 'ALL' && (
                    <TouchableOpacity
                      onPress={() => handleHeaderBranchSwitch('ALL')}
                      style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#93C5FD' }}
                    >
                      <Text style={{ fontSize: 11.5, fontWeight: '700', color: '#1D4ED8' }}>Show All Branches</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  {selectedMainBranch && (
                    <>
                      <View style={styles.segmentedFilterBar}>
                        <Text style={styles.segmentedFilterLabel}>Filter:</Text>
                        {(['ALL', 'SCHOOL', 'COLLEGE'] as const).map((m) => {
                          const active = branchModeFilter === m;
                          const label = m === 'ALL' ? 'Both' : m === 'SCHOOL' ? 'School' : 'College';
                          return (
                            <TouchableOpacity
                              key={m}
                              style={[styles.segmentedFilterItem, active && styles.segmentedFilterItemActive]}
                              onPress={() => setBranchModeFilter(m)}
                            >
                              <Text style={[styles.segmentedFilterText, active && styles.segmentedFilterTextActive]}>
                                {label}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                      <AnimatedButton style={styles.newBranchBtn} onPress={() => setNewBranchModal(true)}>
                        <Text style={styles.newBranchBtnText}>+ Create Sub Branch</Text>
                      </AnimatedButton>
                    </>
                  )}
                  {!selectedMainBranch && mainBranches.length === 0 && branches.length > 0 && (
                    <AnimatedButton style={styles.newBranchBtn} onPress={() => setNewBranchModal(true)}>
                      <Text style={styles.newBranchBtnText}>+ Create Main Branch</Text>
                    </AnimatedButton>
                  )}
                </View>
              </View>

              {branches.length === 0 ? (
                <View
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                    minHeight: Platform.OS === 'web' ? ('60vh' as any) : 360,
                    paddingVertical: 32
                  }}
                >
                  <View
                    style={{
                      backgroundColor: '#FFFFFF',
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: '#E2E8F0',
                      padding: 32,
                      maxWidth: 480,
                      width: '100%',
                      alignItems: 'center',
                      gap: 10
                    }}
                  >
                    <Text style={{ fontSize: 40 }}>🏫</Text>
                    <Text style={{ fontSize: 18, fontWeight: '900', color: '#0F172A', textAlign: 'center' }}>
                      No main branch added yet
                    </Text>
                    <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', lineHeight: 20 }}>
                      Create the main branch first. You can add its sub branches after setup.
                    </Text>
                    <AnimatedButton
                      style={[styles.newBranchBtn, { marginTop: 8, paddingHorizontal: 22, paddingVertical: 11 }]}
                      onPress={() => setNewBranchModal(true)}
                    >
                      <Text style={styles.newBranchBtnText}>+ Create Main Branch</Text>
                    </AnimatedButton>
                  </View>
                </View>
              ) : (
                <View style={styles.gridRow}>
                  {!selectedMainBranch && mainBranches.length === 0 && (
                    <View style={[styles.halfCard, { minWidth: 300 }]}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>
                        No main branch configured yet.
                      </Text>
                      <Text style={styles.cardMeta}>
                        Create the MAIN branch first. Sub branches will appear under it.
                      </Text>
                    </View>
                  )}
                  {selectedMainBranch && visibleBranchCards.length === 0 && (
                    <View style={[styles.halfCard, { minWidth: 300 }]}>
                      <Text style={{ fontSize: 14, fontWeight: '800', color: '#0F172A' }}>
                        {subBranches.length ? 'No sub branches match this filter.' : 'No sub branches yet.'}
                      </Text>
                      <Text style={styles.cardMeta}>Create a sub branch under {selectedMainBranch.name} to get started.</Text>
                    </View>
                  )}
                  {visibleBranchCards.map((b) => {
                    const isMainBranch = b.isMainBranch || b.branchType === 'MAIN';
                    if (isMainBranch) {
                      return (
                        <View
                          key={b.id}
                          style={[styles.halfCard, { minWidth: 300, borderColor: '#E2E8F0', borderWidth: 1 }]}
                        >
                          {mainBranchConfig?.branch?.id === b.id ? (
                            <BranchDetailWorkspace
                              branchConfig={mainBranchConfig}
                              showBackButton={false}
                              onBack={() => {}}
                              onOpenEditModal={(branch) => openEditModal('branch', branch)}
                              onDeleteBranch={(branch) => setDeleteTarget({ type: 'branch', id: branch.id, label: branch.name })}
                              onOpenSubBranches={() => {
                                setBranchDrilldownId(null);
                                setSelectedMainBranchId(b.id);
                              }}
                              onSaved={async (_updatedBranch, message) => {
                                setNotice(message);
                                await loadAll('ALL');
                              }}
                            />
                          ) : (
                            <Text style={[styles.cardMeta, { marginTop: 12 }]}>
                              {mainBranchConfigLoading ? 'Loading MAIN branch details…' : 'MAIN branch details could not be loaded.'}
                            </Text>
                          )}
                          <View style={{ backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', padding: 12, marginTop: 12 }}>
                            <Text style={{ fontSize: 12, fontWeight: '800', color: '#0F172A' }}>
                              {branches.filter((child) => child.parentBranchId === b.id).length} Sub Branches
                            </Text>
                            {branches.filter((child) => child.parentBranchId === b.id).length ? (
                              <View style={{ gap: 5, marginTop: 6 }}>
                                {branches.filter((child) => child.parentBranchId === b.id).map((child) => (
                                  <TouchableOpacity
                                    key={child.id}
                                    onPress={() => {
                                      setSelectedMainBranchId(b.id);
                                      setBranchDrilldownId(child.id);
                                      handleSelectBranch(child.id);
                                    }}
                                    style={{ paddingVertical: 2 }}
                                  >
                                    <Text style={{ fontSize: 12, color: '#1D4ED8', fontWeight: '700', lineHeight: 19 }}>
                                      • {child.name} ({child.code}){child.city ? ` — ${child.city}` : ''} ↗
                                    </Text>
                                  </TouchableOpacity>
                                ))}
                              </View>
                            ) : (
                              <Text style={{ fontSize: 12, color: '#475569', marginTop: 5, lineHeight: 19 }}>
                                No sub branches yet.
                              </Text>
                            )}
                            <TouchableOpacity
                              style={[styles.newBranchBtn, { marginTop: 10, alignItems: 'center' }]}
                              onPress={() => {
                                setBranchDrilldownId(null);
                                setSelectedMainBranchId(b.id);
                              }}
                            >
                              <Text style={styles.newBranchBtnText}>Open Sub Branches ➜</Text>
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    }

                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.halfCard, { minWidth: 300, borderColor: '#E2E8F0', borderWidth: 1 }]}
                        onPress={() => {
                          setBranchDrilldownId(b.id);
                          handleSelectBranch(b.id);
                        }}
                        activeOpacity={0.85}
                      >
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
                          <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', flex: 1 }}>
                            {b.name} ({b.code})
                          </Text>
                          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                            <View style={{ backgroundColor: '#E2E8F0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#334155' }}>SUB BRANCH</Text>
                            </View>
                            <View style={{ backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                              <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>{b.institutionMode}</Text>
                            </View>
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
                    );
                  })}
                </View>
              )}
              {!selectedMainBranch && mainBranches.length > 0 && (
                <View style={{ marginTop: 22, gap: 12 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <View>
                      <Text style={{ fontSize: 16, fontWeight: '900', color: '#0F172A' }}>
                        🏫 Sub Branches ({visibleSubBranchCards.length})
                      </Text>
                      <Text style={styles.cardMeta}>
                        All sub branches linked under {mainBranch?.name || 'Main Branch'}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {(['ALL', 'SCHOOL', 'COLLEGE', 'BOTH'] as const).map((m) => (
                        <TouchableOpacity
                          key={m}
                          style={[styles.segmentedFilterItem, branchModeFilter === m && styles.segmentedFilterItemActive]}
                          onPress={() => setBranchModeFilter(m)}
                        >
                          <Text style={[styles.segmentedFilterText, branchModeFilter === m && styles.segmentedFilterTextActive]}>{m}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  {visibleSubBranchCards.length === 0 ? (
                    <View style={[styles.card, { paddingVertical: 22, alignItems: 'center' }]}>
                      <Text style={styles.cardMeta}>
                        {allSubBranches.length ? 'No sub branches match this filter.' : 'No sub branches added yet.'}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.gridRow}>
                      {visibleSubBranchCards.map((b) => (
                        <TouchableOpacity
                          key={b.id}
                          style={[styles.halfCard, { minWidth: 300, borderColor: '#E2E8F0', borderWidth: 1 }]}
                          onPress={() => {
                            setBranchDrilldownId(b.id);
                            handleSelectBranch(b.id);
                          }}
                          activeOpacity={0.85}
                        >
                          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6, flexWrap: 'wrap' }}>
                            <Text style={{ fontSize: 15, fontWeight: '900', color: '#0F172A', flex: 1 }}>
                              {b.name} ({b.code})
                            </Text>
                            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                              <View style={{ backgroundColor: '#E2E8F0', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#334155' }}>SUB BRANCH</Text>
                              </View>
                              <View style={{ backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 }}>
                                <Text style={{ fontSize: 10, fontWeight: '800', color: '#1D4ED8' }}>{b.institutionMode}</Text>
                              </View>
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
                  )}
                </View>
              )}
            </View>
          )}

          {superTab === 'Branches' && branchDrilldownId && (
            <View style={styles.contentWrap}>
              {branchConfig?.branch?.id === branchDrilldownId ? (
                <BranchDetailWorkspace
                  branchConfig={branchConfig}
                  backLabel={selectedMainBranchId ? '← Back to Sub Branches' : '← Back to Main Branch'}
                  onBack={() => setBranchDrilldownId(null)}
                  onOpenEditModal={(b) => openEditModal('branch', b)}
                  onDeleteBranch={(b) => setDeleteTarget({ type: 'branch', id: b.id, label: b.name })}
                  onSaved={async (_updatedBranch, msg) => {
                    setNotice(msg);
                    await loadAll(selectedBranchId);
                  }}
                />
              ) : (
                <View style={{ padding: 32, alignItems: 'center', gap: 10 }}>
                  <ActivityIndicator size="large" color="#1D4ED8" />
                  <Text style={{ fontSize: 13, color: '#64748B', fontWeight: '600' }}>Loading sub-branch workspace...</Text>
                </View>
              )}
            </View>
          )}

          {superTab === 'AdminAccounts' && (
            <View style={styles.contentWrap}>
              <View style={styles.card}>
                <Text style={styles.cardTitle}>➕ Provision Branch Admin / Scoped Sub-Admin</Text>
                {!!provisionError && (
                  <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10, marginBottom: 12 }}>
                    <Text style={{ color: '#B91C1C', fontSize: 12, fontWeight: '700' }}>⚠️ {provisionError}</Text>
                  </View>
                )}
                <View style={styles.gridRow}>
                  <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>Full Name *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g., Rajesh Kulkarni"
                      placeholderTextColor="#94A3B8"
                      autoComplete="off"
                      value={stName}
                      onChangeText={setStName}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>Official Email *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="admin.campus@skanda.edu.in"
                      placeholderTextColor="#94A3B8"
                      autoCapitalize="none"
                      autoComplete="off"
                      value={stEmail}
                      onChangeText={setStEmail}
                    />
                  </View>
                </View>
                <View style={[styles.gridRow, { marginTop: 12 }]}>
                  <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>10-Digit Phone *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="10-digit mobile number"
                      placeholderTextColor="#94A3B8"
                      keyboardType="phone-pad"
                      autoComplete="off"
                      maxLength={10}
                      value={stPhone}
                      onChangeText={(v) => setStPhone(v.replace(/\D/g, '').slice(0, 10))}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 220, gap: 4 }}>
                    <Text style={{ fontSize: 12, fontWeight: '700', color: '#334155' }}>Temporary Password *</Text>
                    <PasswordInput
                      placeholder="Min 8 characters"
                      placeholderTextColor="#94A3B8"
                      autoComplete="new-password"
                      textContentType="newPassword"
                      value={stPassword}
                      onChangeText={setStPassword}
                    />
                  </View>
                </View>

                <View style={[styles.gridRow, { marginTop: 14 }]}>
                  <View style={{ flex: 1, minWidth: 240 }}>
                    <FloatingSelect
                      label="Assigned Campus Branch"
                      required
                      value={stBranchId || selectedBranchId || ''}
                      options={[
                        ...(branches || []).map((b) => ({
                          label: `${b.code} • ${b.city || b.name}`,
                          value: b.id
                        })),
                        { label: 'All Branches (Super Admin)', value: 'ALL' }
                      ]}
                      placeholder={branches.length === 0 ? 'All Branches (Super Admin)' : 'Select Campus Branch'}
                      onSelect={(val) => setStBranchId(val)}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 240 }}>
                    <FloatingSelect
                      label="Assigned Role"
                      required
                      value={stRole}
                      options={SUB_ADMIN_ROLES.map((r) => ({ label: r, value: r }))}
                      placeholder="Select Role"
                      onSelect={(r) => {
                        setStRole(r);
                        setStPerms(ROLE_DEFAULT_PERMS[r] || []);
                      }}
                    />
                  </View>
                </View>

                <Text style={[styles.cardMeta, { marginTop: 6 }]}>Granular Module CRUD Permissions (auto-selected by role, customizable):</Text>
                <View style={styles.modeRow}>
                  {[
                    ['fees', 'Fees Module'],
                    ['admissions', 'Admissions CRM'],
                    ['exams', 'Exams & Results'],
                    ['library', 'Library'],
                    ['transport', 'Transport'],
                    ['hostel', 'Hostel'],
                    ['labs', 'Labs & Academics']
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

                <View
                  style={{
                    marginTop: 20,
                    paddingTop: 16,
                    borderTopWidth: 1,
                    borderTopColor: '#E2E8F0',
                    flexDirection: 'row',
                    justifyContent: 'flex-end'
                  }}
                >
                  <TouchableOpacity
                    disabled={provisioning}
                    onPress={handleProvisionStaff}
                    {...(Platform.OS === 'web'
                      ? ({
                          onMouseEnter: () => setProvisionHover(true),
                          onMouseLeave: () => setProvisionHover(false)
                        } as any)
                      : {})}
                    style={[
                      {
                        backgroundColor: provisionHover ? '#1E40AF' : '#1D4ED8',
                        paddingVertical: 12,
                        paddingHorizontal: 24,
                        borderRadius: 10,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                        shadowColor: '#1D4ED8',
                        shadowOpacity: 0.18,
                        shadowRadius: 8,
                        shadowOffset: { width: 0, height: 4 },
                        opacity: provisioning ? 0.7 : 1
                      },
                      Platform.OS === 'web' ? ({ minWidth: 180, outlineStyle: 'none' } as any) : { width: '100%' }
                    ]}
                  >
                    {provisioning ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : Platform.OS === 'web' ? (
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="8.5" cy="7" r="4" />
                        <line x1="20" y1="8" x2="20" y2="14" />
                        <line x1="23" y1="11" x2="17" y2="11" />
                      </svg>
                    ) : null}
                    <Text style={{ fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>
                      {provisioning ? 'Provisioning...' : 'Provision Account'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {(() => {
                const activeAdminBranch = stBranchId || selectedBranchId;
                const filteredAdmins = staffUsers.filter((u) => {
                  if (activeAdminBranch === 'ALL') return u.role === 'SUPER_ADMIN';
                  if (activeAdminBranch) return u.branchId === activeAdminBranch;
                  return true;
                });
                if (filteredAdmins.length === 0) return null;
                const branchLabel =
                  activeAdminBranch === 'ALL'
                    ? 'ALL (SUPER_ADMIN)'
                    : branches.find((b) => b.id === activeAdminBranch)?.code || 'Selected Branch';
                return (
                  <View style={styles.card}>
                    <Text style={styles.cardTitle}>
                      👥 Provisioned Branch Admins & Sub-Admins — {branchLabel} ({filteredAdmins.length})
                    </Text>
                    <ScrollView nestedScrollEnabled style={{ maxHeight: 320 }}>
                      {filteredAdmins.map((u) => (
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
                                {formatPermissionSummary(u.permissions)}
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
                    </ScrollView>
                  </View>
                );
              })()}
            </View>
          )}
        </ScrollView>
      ))}

      {/* Step 1: Create New Campus Branch Modal -> opens Edit Branch Workspace */}
      <SuperAdminWizardModal
        visible={newBranchModal}
        isFirstBranch={branches.length === 0}
        createAsMainBranch={mainBranches.length === 0}
        mainBranches={mainBranches}
        initialParentBranchId={selectedMainBranchId || undefined}
        initialStep={wizardInitialStep}
        onStepChange={(s) => updateBranchModalUrl({ createBranch: '1', step: String(s) })}
        onClose={() => {
          setNewBranchModal(false);
          updateBranchModalUrl({ createBranch: null, step: null });
          void loadAll(selectedBranchId || 'ALL');
        }}
        onCreated={async (branch) => {
          setNewBranchModal(false);
          updateBranchModalUrl({ createBranch: null, step: null });
          setNotice(`✅ Completed 3-step setup for ${branch.name} (${branch.code}).`);
          const createdMain = branch.isMainBranch || branch.branchType === 'MAIN' || branches.length === 0;
          if (createdMain) {
            setSelectedMainBranchId(null);
            setBranchDrilldownId(null);
            setBranchConfig(null);
            await loadAll('ALL');
          } else {
            setSelectedMainBranchId(branch.parentBranchId || selectedMainBranchId || mainBranch?.id || null);
            setBranchDrilldownId(branch.id);
            await loadAll(branch.id);
          }
        }}
      />

      {/* Step 2: 3-Tab Edit Branch & Configuration Workspace */}
      <EditBranchWorkspaceModal
        visible={Boolean(editBranchWorkspace)}
        branch={editBranchWorkspace}
        initialTab={editInitialTab}
        onTabChange={(t) => {
          if (!editBranchWorkspace?.id) return;
          const tabNum = t === 'ACADEMICS' ? '2' : t === 'OPERATIONS' ? '3' : '1';
          updateBranchModalUrl({ editBranch: editBranchWorkspace.id, tab: tabNum });
        }}
        onClose={() => {
          setEditBranchWorkspace(null);
          updateBranchModalUrl({ editBranch: null, tab: null });
        }}
        onSaved={async (updatedBranch) => {
          setEditBranchWorkspace(null);
          updateBranchModalUrl({ editBranch: null, tab: null });
          setNotice(`✅ Saved configuration for ${updatedBranch.name} (${updatedBranch.code})`);
          setBranchDrilldownId(updatedBranch.id);
          await loadAll(updatedBranch.id);
        }}
      />

      {/* Unified Edit Modal */}
      <Modal visible={Boolean(editTarget)} transparent animationType="fade" onRequestClose={() => setEditTarget(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, (editTarget?.type === 'branch' || editTarget?.type === 'user') && { maxWidth: 660, maxHeight: '85%' }]}>
            <Text style={styles.cardTitle}>
              ✏️ Edit {editTarget?.type?.toUpperCase()}
            </Text>
            {!!editError && (
              <View style={{ backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', borderRadius: 8, padding: 10, marginBottom: 10 }}>
                <Text style={{ color: '#B91C1C', fontSize: 13, fontWeight: '700' }}>⚠️ {editError}</Text>
              </View>
            )}

            {editTarget?.type === 'branch' ? (
              <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8' }}>1. Campus Identity</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Branch Code *</Text>
                    <TextInput style={styles.input} value={editBranchForm.code} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, code: v })} placeholder="Branch Code" />
                  </View>
                  <View style={{ flex: 2 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Branch Name *</Text>
                    <TextInput style={styles.input} value={editBranchForm.name} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, name: v })} placeholder="Branch Name" />
                  </View>
                </View>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Affiliation / UDISE / AISHE No.</Text>
                    <TextInput style={styles.input} value={editBranchForm.affiliationNo} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, affiliationNo: v })} placeholder="Affiliation No." />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Active Academic Session</Text>
                    <TextInput style={styles.input} value={editBranchForm.activeAcademicYear} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, activeAcademicYear: v })} placeholder="2026-2027" />
                  </View>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>Institution Mode</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {(['SCHOOL', 'COLLEGE', 'BOTH'] as const).map((m) => (
                    <TouchableOpacity
                      key={m}
                      style={[styles.modeChip, editBranchForm.institutionMode === m && styles.modeChipActive]}
                      onPress={() => setEditBranchForm({ ...editBranchForm, institutionMode: m })}
                    >
                      <Text style={[styles.modeChipText, editBranchForm.institutionMode === m && styles.modeChipTextActive]}>{m}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569' }}>Admission Status</Text>
                <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                  {(['Open', 'Closed'] as const).map((st) => (
                    <TouchableOpacity
                      key={st}
                      style={[styles.modeChip, editBranchForm.admissionStatus === st && styles.modeChipActive]}
                      onPress={() => setEditBranchForm({ ...editBranchForm, admissionStatus: st })}
                    >
                      <Text style={[styles.modeChipText, editBranchForm.admissionStatus === st && styles.modeChipTextActive]}>{st}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 6 }}>2. Leadership & Contact</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Principal / Campus Head</Text>
                    <TextInput style={styles.input} value={editBranchForm.principalName} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, principalName: v })} placeholder="Principal Name" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Official Phone</Text>
                    <TextInput style={styles.input} value={editBranchForm.phone} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, phone: v })} placeholder="Phone" />
                  </View>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Admissions Email</Text>
                <TextInput style={styles.input} value={editBranchForm.email} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, email: v })} placeholder="admissions@skanda.edu.in" autoCapitalize="none" />

                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 6 }}>3. Location & Timings</Text>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Full Campus Address</Text>
                <TextInput style={styles.input} value={editBranchForm.address} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, address: v })} placeholder="Full Address" />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>City *</Text>
                    <TextInput style={styles.input} value={editBranchForm.city} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, city: v })} placeholder="City" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>State</Text>
                    <TextInput style={styles.input} value={editBranchForm.state} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, state: v })} placeholder="State" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Pincode</Text>
                    <TextInput style={styles.input} value={editBranchForm.pincode} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, pincode: v })} placeholder="Pincode" />
                  </View>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Campus Timings</Text>
                <TextInput style={styles.input} value={editBranchForm.campusTimings} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, campusTimings: v })} placeholder="8:30 AM - 3:30 PM" />

                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 6 }}>4. Academic Scope & Medium</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {editBranchForm.institutionMode !== 'COLLEGE' && (
                    <>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>From Standard</Text>
                        <TextInput style={styles.input} value={editBranchForm.fromStd} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, fromStd: v })} placeholder="Nursery" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>To Standard</Text>
                        <TextInput style={styles.input} value={editBranchForm.toStd} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, toStd: v })} placeholder="Grade 12" />
                      </View>
                    </>
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Default Sections</Text>
                    <TextInput style={styles.input} value={editBranchForm.defaultSections} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, defaultSections: v })} placeholder="A, B, C" />
                  </View>
                </View>
                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 3 }}>Medium of Instruction</Text>
                <TextInput style={styles.input} value={editBranchForm.mediumOfInstruction} onChangeText={(v) => setEditBranchForm({ ...editBranchForm, mediumOfInstruction: v })} placeholder="English" />

                <Text style={{ fontSize: 12, fontWeight: '800', color: '#1D4ED8', marginTop: 6 }}>5. Campus Facilities</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    'Transport / Bus Fleet',
                    'Hostel Accommodation',
                    'Library',
                    'Science & Computer Labs',
                    'Sports & Extracurriculars',
                    'Smart Classrooms'
                  ].map((fac) => {
                    const active = (editBranchForm.facilities || []).includes(fac);
                    return (
                      <TouchableOpacity
                        key={fac}
                        style={[styles.modeChip, active && styles.modeChipActive]}
                        onPress={() => {
                          const cur: string[] = editBranchForm.facilities || [];
                          setEditBranchForm({
                            ...editBranchForm,
                            facilities: active ? cur.filter((x) => x !== fac) : [...cur, fac]
                          });
                        }}
                      >
                        <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{active ? '✓ ' : '+ '}{fac}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            ) : editTarget?.type === 'user' ? (
              <ScrollView style={{ maxHeight: 480 }} contentContainerStyle={{ gap: 10, paddingBottom: 10 }}>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>Full Name *</Text>
                    <TextInput
                      style={styles.input}
                      value={editUserForm.fullName}
                      onChangeText={(v) => setEditUserForm({ ...editUserForm, fullName: v })}
                      placeholder="Full Name *"
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>Official Email *</Text>
                    <TextInput
                      style={styles.input}
                      value={editUserForm.email}
                      onChangeText={(v) => setEditUserForm({ ...editUserForm, email: v })}
                      placeholder="Official Email *"
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                  </View>
                </View>

                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>10-Digit Phone Number *</Text>
                    <TextInput
                      style={styles.input}
                      value={editUserForm.mobile}
                      onChangeText={(v) => setEditUserForm({ ...editUserForm, mobile: v.replace(/\D/g, '').slice(0, 10) })}
                      placeholder="10-Digit Phone Number *"
                      keyboardType="phone-pad"
                      maxLength={10}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>
                      New Password (optional — leave blank to keep current)
                    </Text>
                    <PasswordInput
                      value={editUserForm.password}
                      onChangeText={(v) => setEditUserForm({ ...editUserForm, password: v })}
                      placeholder="Leave blank to keep current"
                      placeholderTextColor="#94A3B8"
                      autoComplete="new-password"
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 220 }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginBottom: 4 }}>
                      Confirm New Password
                    </Text>
                    <PasswordInput
                      value={editUserForm.confirmPassword}
                      onChangeText={(v) => setEditUserForm({ ...editUserForm, confirmPassword: v })}
                      placeholder="Re-enter new password"
                      placeholderTextColor="#94A3B8"
                      autoComplete="new-password"
                    />
                  </View>
                </View>

                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 }}>Assigned Campus Branch *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={true}
                  style={Platform.OS === 'web' ? ({ overflowX: 'auto' } as any) : undefined}
                  contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
                >
                  {branches.map((b) => {
                    const active = editUserForm.branchId === b.id;
                    return (
                      <TouchableOpacity
                        key={b.id}
                        style={[styles.modeChip, active && styles.modeChipActive]}
                        onPress={() => setEditUserForm({ ...editUserForm, branchId: b.id })}
                      >
                        <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{b.code} • {b.city}</Text>
                      </TouchableOpacity>
                    );
                  })}
                  <TouchableOpacity
                    style={[styles.modeChip, editUserForm.branchId === 'ALL' && styles.modeChipActive]}
                    onPress={() => setEditUserForm({ ...editUserForm, branchId: 'ALL' })}
                  >
                    <Text style={[styles.modeChipText, editUserForm.branchId === 'ALL' && styles.modeChipTextActive]}>
                      All Branches (Super Admin)
                    </Text>
                  </TouchableOpacity>
                </ScrollView>

                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 }}>Assigned Role *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={true}
                  style={Platform.OS === 'web' ? ({ overflowX: 'auto' } as any) : undefined}
                  contentContainerStyle={{ gap: 6, paddingBottom: 8 }}
                >
                  {['SUPER_ADMIN', ...SUB_ADMIN_ROLES].map((r) => {
                    const active = editUserForm.role === r;
                    return (
                      <TouchableOpacity
                        key={r}
                        style={[styles.modeChip, active && styles.modeChipActive]}
                        onPress={() =>
                          setEditUserForm({
                            ...editUserForm,
                            role: r,
                            permissions: ROLE_DEFAULT_PERMS[r] || editUserForm.permissions
                          })
                        }
                      >
                        <Text style={[styles.modeChipText, active && styles.modeChipTextActive]}>{r}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>

                <Text style={{ fontSize: 11, fontWeight: '700', color: '#475569', marginTop: 2 }}>
                  Granular Module CRUD Permissions
                </Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {[
                    ['fees', 'Fees Module'],
                    ['admissions', 'Admissions CRM'],
                    ['exams', 'Exams & Results'],
                    ['library', 'Library'],
                    ['transport', 'Transport'],
                    ['hostel', 'Hostel'],
                    ['labs', 'Labs & Academics']
                  ].map(([modKey, label]) => {
                    const checked = (editUserForm.permissions || []).includes(modKey);
                    return (
                      <TouchableOpacity
                        key={modKey}
                        style={[styles.modeChip, checked && styles.modeChipActive]}
                        onPress={() =>
                          setEditUserForm((prev) => ({
                            ...prev,
                            permissions: checked
                              ? prev.permissions.filter((x) => x !== modKey)
                              : [...prev.permissions, modKey]
                          }))
                        }
                      >
                        <Text style={[styles.modeChipText, checked && styles.modeChipTextActive]}>
                          {checked ? '✓ ' : '+ '}{label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <TouchableOpacity
                  style={[styles.modeChip, { marginTop: 4, alignSelf: 'flex-start' }, editUserForm.isActive && styles.modeChipActive]}
                  onPress={() => setEditUserForm((prev) => ({ ...prev, isActive: !prev.isActive }))}
                >
                  <Text style={[styles.modeChipText, editUserForm.isActive && styles.modeChipTextActive]}>
                    {editUserForm.isActive ? '✓ Enabled / Active' : 'Disabled / Suspended'}
                  </Text>
                </TouchableOpacity>
              </ScrollView>
            ) : (
              <>
                <TextInput style={styles.input} placeholder="Name / Title" value={editField1} onChangeText={setEditField1} />
                <TextInput style={[styles.input, { marginTop: 10 }]} placeholder="Code / Capacity / Fee / Role" value={editField2} onChangeText={setEditField2} />
                {editTarget?.type === 'fee' && (
                  <TextInput style={[styles.input, { marginTop: 10 }]} placeholder="Transport Fee" value={editField3} onChangeText={setEditField3} />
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
              </>
            )}

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, borderTopWidth: 1, borderTopColor: '#E2E8F0', paddingTop: 12 }}>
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
  contentWrap: { width: '100%', gap: 16 },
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
  modalCard: { width: '100%', maxWidth: 460, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 },
  segmentedFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    gap: 2,
    borderWidth: 1,
    borderColor: '#E2E8F0'
  },
  segmentedFilterLabel: { fontSize: 11, fontWeight: '700', color: '#64748B', paddingHorizontal: 8 },
  segmentedFilterItem: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 7 },
  segmentedFilterItemActive: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1' },
  segmentedFilterText: { fontSize: 11, fontWeight: '600', color: '#64748B' },
  segmentedFilterTextActive: { color: '#1D4ED8', fontWeight: '800' }
});
