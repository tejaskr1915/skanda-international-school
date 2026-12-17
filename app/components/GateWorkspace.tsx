import React, { useEffect, useState } from 'react';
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
import { DateInput } from './DateInput';
import {
  checkoutGateVisitor,
  createGatePickup,
  createGateVisitor,
  getGatePickups,
  getGateVisitors,
  notifyBranchResourceChanged,
  sendVisitorOtp,
  subscribeBranchResourceChanged,
  updateGatePickupStatus,
  updateGateVisitor,
  verifyVisitorOtp
} from '../services/api';
import { borderRadius, spacing } from '../theme/theme';

interface GateWorkspaceProps {
  branchId?: string | null;
  branchName?: string;
  onNavigate: (route: string) => void;
  onNotify: (msg: string) => void;
}

const ID_PROOF_TYPES = ['Driving License', 'Voter ID', 'Passport', 'PAN Card', 'School/Staff ID', 'Other'];

function safeFormatDateTime(raw?: string | Date | null): string {
  if (!raw) return '—';
  const d = new Date(raw);
  if (isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleString([], {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '—';
  }
}

export const GateWorkspace: React.FC<GateWorkspaceProps> = ({
  branchId,
  branchName,
  onNavigate,
  onNotify
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'visitors' | 'pickups'>('visitors');
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');

  // Visitors state
  const [visitors, setVisitors] = useState<any[]>([]);
  const [summary, setSummary] = useState({
    insideCount: 0,
    todayTotal: 0,
    checkedOutToday: 0,
    pendingPickups: 0
  });
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'CHECKED_IN' | 'CHECKED_OUT'>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  // Pickups state
  const [pickups, setPickups] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [pickupsLoaded, setPickupsLoaded] = useState(false);

  // Register / Edit Visitor modal state
  const [visitorModalOpen, setVisitorModalOpen] = useState(false);
  const [editingVisitor, setEditingVisitor] = useState<any>(null);
  const [vName, setVName] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vPurpose, setVPurpose] = useState('');
  const [vMeet, setVMeet] = useState('');
  const [vIdType, setVIdType] = useState('Driving License');
  const [vIdNo, setVIdNo] = useState('');
  const [vVehicle, setVVehicle] = useState('');
  const [vStatus, setVStatus] = useState<'CHECKED_IN' | 'CHECKED_OUT'>('CHECKED_IN');
  const [vNotes, setVNotes] = useState('');
  const [vUseOtp, setVUseOtp] = useState(false);
  const [vOtpSent, setVOtpSent] = useState(false);
  const [vOtpInput, setVOtpInput] = useState('');
  const [vOtpDemo, setVOtpDemo] = useState('');
  const [vOtpVerified, setVOtpVerified] = useState(false);
  const [vModalError, setVModalError] = useState('');
  const [vSaving, setVSaving] = useState(false);

  // Early Pickup modal state
  const [pickupModalOpen, setPickupModalOpen] = useState(false);
  const [pStudentId, setPStudentId] = useState('');
  const [pPersonName, setPPersonName] = useState('');
  const [pPersonPhone, setPPersonPhone] = useState('');
  const [pRelation, setPRelation] = useState('Father');
  const [pReason, setPReason] = useState('');
  const [pWhatsapp, setPWhatsapp] = useState(true);
  const [pModalError, setPModalError] = useState('');
  const [pSaving, setPSaving] = useState(false);

  const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : undefined;

  const fetchVisitors = async () => {
    if (!branchId) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await getGateVisitors({
        status: statusFilter,
        date: dateFilter.trim() || undefined,
        search: searchText.trim() || undefined
      });
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.visitors)
        ? res.visitors
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setVisitors(list);
      if (res?.summary) {
        setSummary({
          insideCount: Number(res.summary.insideCount || 0),
          todayTotal: Number(res.summary.todayTotal || 0),
          checkedOutToday: Number(res.summary.checkedOutToday || 0),
          pendingPickups: Number(res.summary.pendingPickups || 0)
        });
      }
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load visitor logs.');
      setVisitors([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchPickups = async () => {
    if (!branchId) return;
    setLoading(true);
    setLoadError('');
    try {
      const res = await getGatePickups();
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.pickups)
        ? res.pickups
        : Array.isArray(res?.data)
        ? res.data
        : [];
      setPickups(list);
      const stuList = Array.isArray(res?.students) ? res.students : [];
      setStudents(stuList);
      if (!pStudentId && stuList[0]?.id) setPStudentId(stuList[0].id);
      setPickupsLoaded(true);
    } catch (err: any) {
      setLoadError(err?.message || 'Unable to load early pickup passes.');
      setPickups([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!branchId) return;
    if (activeSubTab === 'visitors') {
      fetchVisitors();
    } else {
      fetchPickups();
    }
  }, [branchId, activeSubTab, statusFilter]);

  useEffect(() => {
    if (!branchId) return;
    const refreshActive = () => {
      if (activeSubTab === 'visitors') fetchVisitors();
      else fetchPickups();
    };
    const unsub = subscribeBranchResourceChanged('gate', branchId, refreshActive);
    const onVis = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        refreshActive();
      }
    };
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVis);
    }
    return () => {
      unsub();
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVis);
      }
    };
  }, [branchId, activeSubTab]);

  // Hydrate Edit Visitor form cleanly via useEffect
  useEffect(() => {
    if (editingVisitor) {
      setVName(editingVisitor.visitorName || '');
      setVPhone(editingVisitor.visitorPhone || '');
      setVPurpose(editingVisitor.purpose || '');
      setVMeet(editingVisitor.personToMeet || '');
      setVIdType(editingVisitor.idProofType || 'Driving License');
      setVIdNo(editingVisitor.idProofNumber || '');
      setVVehicle(editingVisitor.vehicleNumber || '');
      setVStatus((editingVisitor.status as any) || 'CHECKED_IN');
      setVNotes(editingVisitor.notes || '');
      setVUseOtp(false);
      setVOtpSent(false);
      setVOtpInput('');
      setVOtpDemo('');
      setVOtpVerified(Boolean(editingVisitor.otpVerified));
      setVModalError('');
    } else if (!visitorModalOpen) {
      setVName('');
      setVPhone('');
      setVPurpose('');
      setVMeet('');
      setVIdType('Driving License');
      setVIdNo('');
      setVVehicle('');
      setVStatus('CHECKED_IN');
      setVNotes('');
      setVUseOtp(false);
      setVOtpSent(false);
      setVOtpInput('');
      setVOtpDemo('');
      setVOtpVerified(false);
      setVModalError('');
    }
  }, [editingVisitor, visitorModalOpen]);

  const handleSaveVisitor = async () => {
    setVModalError('');
    const cleanPhone = vPhone.replace(/\D/g, '').slice(-10);
    if (!vName.trim()) {
      setVModalError('Visitor Name is required.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setVModalError('Valid 10-digit Phone Number is required.');
      return;
    }
    if (!vPurpose.trim()) {
      setVModalError('Purpose of visit is required.');
      return;
    }
    if (!vMeet.trim()) {
      setVModalError('Person / Student to Meet is required.');
      return;
    }
    if (!editingVisitor && vUseOtp && !vOtpVerified) {
      setVModalError('Please verify the 6-digit visitor OTP before registering.');
      return;
    }

    setVSaving(true);
    try {
      if (editingVisitor) {
        const res = await updateGateVisitor(editingVisitor.id, {
          visitorName: vName.trim(),
          phone: cleanPhone,
          purpose: vPurpose.trim(),
          personToMeet: vMeet.trim(),
          idProofType: vIdType,
          idProofNumber: vIdNo.trim(),
          vehicleNumber: vVehicle.trim().toUpperCase(),
          status: vStatus,
          notes: vNotes.trim()
        });
        if (res?.visitor) {
          setVisitors((prev) => prev.map((v) => (v.id === editingVisitor.id ? res.visitor : v)));
        }
        onNotify(`✅ Updated visitor ${vName.trim()}.`);
      } else {
        const res = await createGateVisitor({
          visitorName: vName.trim(),
          phone: cleanPhone,
          purpose: vPurpose.trim(),
          personToMeet: vMeet.trim(),
          idProofType: vIdType,
          idProofNumber: vIdNo.trim(),
          vehicleNumber: vVehicle.trim().toUpperCase(),
          otpVerified: vOtpVerified,
          notes: vNotes.trim()
        });
        if (res?.visitor) {
          setVisitors((prev) => [res.visitor, ...prev]);
          setSummary((prev) => ({
            ...prev,
            insideCount: prev.insideCount + 1,
            todayTotal: prev.todayTotal + 1
          }));
        }
        onNotify(`✅ Registered & checked in ${vName.trim()}.`);
      }
      notifyBranchResourceChanged('gate', branchId);
      setEditingVisitor(null);
      setVisitorModalOpen(false);
    } catch (err: any) {
      setVModalError(err?.message || 'Failed to save visitor record.');
    } finally {
      setVSaving(false);
    }
  };

  const handleCheckout = async (visitor: any) => {
    try {
      const res = await checkoutGateVisitor(visitor.id);
      if (res?.visitor) {
        setVisitors((prev) => prev.map((v) => (v.id === visitor.id ? res.visitor : v)));
        setSummary((prev) => ({
          ...prev,
          insideCount: Math.max(0, prev.insideCount - 1),
          checkedOutToday: prev.checkedOutToday + 1
        }));
      }
      notifyBranchResourceChanged('gate', branchId);
      onNotify(`✅ Checked out ${visitor.visitorName}.`);
    } catch (err: any) {
      onNotify(`⚠️ ${err?.message || 'Failed to check out visitor.'}`);
    }
  };

  const handleCreatePickup = async () => {
    setPModalError('');
    const cleanPhone = pPersonPhone.replace(/\D/g, '').slice(-10);
    if (!pStudentId) {
      setPModalError('Please select a student.');
      return;
    }
    if (!pPersonName.trim()) {
      setPModalError('Pickup Person Name is required.');
      return;
    }
    if (!/^\d{10}$/.test(cleanPhone)) {
      setPModalError('Valid 10-digit Pickup Person Phone is required.');
      return;
    }
    if (!pRelation.trim()) {
      setPModalError('Relation is required.');
      return;
    }
    if (!pReason.trim()) {
      setPModalError('Reason for early pickup is required.');
      return;
    }

    setPSaving(true);
    try {
      const res = await createGatePickup({
        studentId: pStudentId,
        pickupPersonName: pPersonName.trim(),
        pickupPersonPhone: cleanPhone,
        relation: pRelation.trim(),
        reason: pReason.trim(),
        sendWhatsappConsent: pWhatsapp
      });
      if (res?.pickup) {
        setPickups((prev) => [res.pickup, ...prev]);
        setSummary((prev) => ({ ...prev, pendingPickups: prev.pendingPickups + 1 }));
      }
      notifyBranchResourceChanged('gate', branchId);
      onNotify('✅ Early Pickup Pass created.');
      setPPersonName('');
      setPPersonPhone('');
      setPReason('');
      setPickupModalOpen(false);
    } catch (err: any) {
      setPModalError(err?.message || 'Failed to create early pickup pass.');
    } finally {
      setPSaving(false);
    }
  };

  const handlePickupStatus = async (
    pickup: any,
    status: 'APPROVED' | 'REJECTED' | 'EXITED',
    rejectionReason?: string
  ) => {
    try {
      const res = await updateGatePickupStatus(pickup.id, { status, rejectionReason });
      if (res?.pickup) {
        setPickups((prev) => prev.map((p) => (p.id === pickup.id ? res.pickup : p)));
      }
      notifyBranchResourceChanged('gate', branchId);
      onNotify(`✅ Gate pass updated to ${status}.`);
    } catch (err: any) {
      onNotify(`⚠️ ${err?.message || 'Failed to update gate pass status.'}`);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header Bar */}
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1, minWidth: 220 }}>
            <Text style={styles.title}>🛂 Gate & Visitors</Text>
            <Text style={styles.sub}>
              Branch: {branchName || 'Active Campus'} • Visitor Check-Ins & Early Student Pickups
            </Text>
          </View>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.outlineBtn, webNoOutline]}
              onPress={() => onNavigate('/kiosk/gate')}
            >
              <Text style={styles.outlineBtnText}>Open Gate Kiosk ↗</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.secondaryBtn, webNoOutline]}
              onPress={() => {
                setPModalError('');
                if (!pickupsLoaded) fetchPickups();
                setPickupModalOpen(true);
              }}
            >
              <Text style={styles.secondaryBtnText}>+ Early Pickup Pass</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.primaryBtn, webNoOutline]}
              onPress={() => {
                setEditingVisitor(null);
                setVisitorModalOpen(true);
              }}
            >
              <Text style={styles.primaryBtnText}>+ Register Visitor</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 4 KPI Summary Cards */}
        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Currently Inside Campus</Text>
            <Text style={[styles.kpiValue, { color: '#15803D' }]}>{summary.insideCount}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Visitors Today</Text>
            <Text style={[styles.kpiValue, { color: '#1D4ED8' }]}>{summary.todayTotal}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Pending Pickup Approvals</Text>
            <Text style={[styles.kpiValue, { color: '#D97706' }]}>{summary.pendingPickups}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Checked Out Today</Text>
            <Text style={[styles.kpiValue, { color: '#475569' }]}>{summary.checkedOutToday}</Text>
          </View>
        </View>

        {/* Tabs */}
        <View style={styles.tabRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeSubTab === 'visitors' && styles.tabBtnActive, webNoOutline]}
            onPress={() => setActiveSubTab('visitors')}
          >
            <Text style={[styles.tabText, activeSubTab === 'visitors' && styles.tabTextActive]}>
              👥 Visitor Log ({visitors.length})
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tabBtn, activeSubTab === 'pickups' && styles.tabBtnActive, webNoOutline]}
            onPress={() => setActiveSubTab('pickups')}
          >
            <Text style={[styles.tabText, activeSubTab === 'pickups' && styles.tabTextActive]}>
              🎫 Early Student Pickups & QR Gate Passes ({pickups.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Inline Error Banner */}
      {loadError ? (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>⚠️ {loadError}</Text>
          <TouchableOpacity
            style={styles.retryBtn}
            onPress={() => (activeSubTab === 'visitors' ? fetchVisitors() : fetchPickups())}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {/* Tab 1: Visitor Log */}
      {activeSubTab === 'visitors' && (
        <View style={styles.card}>
          <View style={[styles.filterRow, { alignItems: 'flex-end' }]}>
            <View style={{ flex: 1, minWidth: 200 }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: '#334155', marginBottom: 6 }}>Search Visitors</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Name, phone, person to meet, vehicle..."
                placeholderTextColor="#94A3B8"
                onSubmitEditing={fetchVisitors}
              />
            </View>
            <DateInput label="Filter Date" value={dateFilter} onChangeText={setDateFilter} containerStyle={{ width: 165 }} />
            <TouchableOpacity style={[styles.secondaryBtn, webNoOutline]} onPress={fetchVisitors}>
              <Text style={styles.secondaryBtnText}>Apply</Text>
            </TouchableOpacity>
            {(['ALL', 'CHECKED_IN', 'CHECKED_OUT'] as const).map((st) => (
              <TouchableOpacity
                key={st}
                style={[styles.chip, statusFilter === st && styles.chipActive, webNoOutline]}
                onPress={() => setStatusFilter(st)}
              >
                <Text style={[styles.chipText, statusFilter === st && styles.chipTextActive]}>
                  {st === 'ALL' ? 'All' : st === 'CHECKED_IN' ? 'Checked In' : 'Checked Out'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {loading ? (
            <ActivityIndicator size="small" color="#1D4ED8" style={{ marginVertical: 20 }} />
          ) : visitors.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No visitor entries found</Text>
              <Text style={styles.emptySub}>
                Click + Register Visitor to log walk-in parents, vendors, or guests for this campus.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {visitors.map((v, idx) => {
                const isInside = (v?.status || 'CHECKED_IN') === 'CHECKED_IN';
                return (
                  <View key={v?.id || idx} style={styles.listRow}>
                    <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={styles.rowTitle}>
                          {v?.visitorName || 'Visitor'} • {v?.visitorPhone || '—'}
                        </Text>
                        <View
                          style={[
                            styles.badge,
                            { backgroundColor: isInside ? '#DCFCE7' : '#F1F5F9' }
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              { color: isInside ? '#166534' : '#475569' }
                            ]}
                          >
                            {isInside ? 'CHECKED_IN' : 'CHECKED_OUT'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.rowMeta}>
                        Purpose: {v?.purpose || 'Campus Visit'} • Meeting: {v?.personToMeet || '—'}
                      </Text>
                      <Text style={styles.rowMeta}>
                        ID: {v?.idProofType || '—'} {v?.idProofNumber ? `(${v.idProofNumber})` : ''} • Vehicle:{' '}
                        {v?.vehicleNumber || '—'}
                      </Text>
                      <Text style={styles.rowMeta}>
                        In: {safeFormatDateTime(v?.checkedInAt || v?.createdAt)} • Out:{' '}
                        {safeFormatDateTime(v?.checkedOutAt)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <TouchableOpacity
                        style={[styles.outlineBtn, webNoOutline]}
                        onPress={() => {
                          setEditingVisitor(v);
                          setVisitorModalOpen(true);
                        }}
                      >
                        <Text style={styles.outlineBtnText}>✏️ Edit</Text>
                      </TouchableOpacity>
                      {isInside && (
                        <TouchableOpacity
                          style={[styles.primaryBtn, webNoOutline]}
                          onPress={() => handleCheckout(v)}
                        >
                          <Text style={styles.primaryBtnText}>Check Out</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Tab 2: Early Student Pickups & QR Gate Passes */}
      {activeSubTab === 'pickups' && (
        <View style={styles.card}>
          {loading ? (
            <ActivityIndicator size="small" color="#1D4ED8" style={{ marginVertical: 20 }} />
          ) : pickups.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No early pickup or gate passes found</Text>
              <Text style={styles.emptySub}>
                Click + Early Pickup Pass to issue a parent-verified QR exit pass.
              </Text>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              {pickups.map((p, idx) => {
                const stName = p?.student?.user?.fullName || p?.student?.admissionNo || 'Student';
                const stClass = p?.student?.classOrCourse
                  ? `${p.student.classOrCourse}${p.student.section ? `-${p.student.section}` : ''}`
                  : '';
                const stStatus = p?.status || 'PENDING_PARENT';
                return (
                  <View key={p?.id || idx} style={styles.listRow}>
                    <View style={{ flex: 1, minWidth: 220, gap: 3 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <Text style={styles.rowTitle}>
                          {stName} {stClass ? `(${stClass})` : ''}
                        </Text>
                        <View
                          style={[
                            styles.badge,
                            {
                              backgroundColor:
                                stStatus === 'APPROVED'
                                  ? '#DCFCE7'
                                  : stStatus === 'EXITED'
                                  ? '#DBEAFE'
                                  : stStatus === 'REJECTED'
                                  ? '#FEE2E2'
                                  : '#FEF3C7'
                            }
                          ]}
                        >
                          <Text
                            style={[
                              styles.badgeText,
                              {
                                color:
                                  stStatus === 'APPROVED'
                                    ? '#166534'
                                    : stStatus === 'EXITED'
                                    ? '#1D4ED8'
                                    : stStatus === 'REJECTED'
                                    ? '#DC2626'
                                    : '#92400E'
                              }
                            ]}
                          >
                            {stStatus}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.rowMeta}>
                        Pickup Person: {p?.pickupPersonName || '—'} ({p?.relation || 'Guardian'}) •{' '}
                        {p?.pickupPersonPhone || '—'}
                      </Text>
                      <Text style={styles.rowMeta}>Reason: {p?.reason || '—'}</Text>
                      <Text style={[styles.rowMeta, { color: '#1D4ED8', fontWeight: '700' }]}>
                        QR Pass: {p?.qrPayload || '—'} • Exited: {safeFormatDateTime(p?.exitScannedAt)}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                      {(stStatus === 'PENDING_PARENT' || stStatus === 'PENDING_WARDEN') && (
                        <>
                          <TouchableOpacity
                            style={[styles.primaryBtn, webNoOutline]}
                            onPress={() => handlePickupStatus(p, 'APPROVED')}
                          >
                            <Text style={styles.primaryBtnText}>Approve & Issue QR</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[styles.dangerBtn, webNoOutline]}
                            onPress={() => handlePickupStatus(p, 'REJECTED', 'Declined by Gate Admin')}
                          >
                            <Text style={styles.dangerBtnText}>Reject</Text>
                          </TouchableOpacity>
                        </>
                      )}
                      {stStatus === 'APPROVED' && (
                        <TouchableOpacity
                          style={[styles.primaryBtn, webNoOutline]}
                          onPress={() => handlePickupStatus(p, 'EXITED')}
                        >
                          <Text style={styles.primaryBtnText}>Verify QR / Mark Exited</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Register / Edit Visitor Modal */}
      <Modal
        visible={visitorModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          setEditingVisitor(null);
          setVisitorModalOpen(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingVisitor ? '✏️ Edit Visitor Record' : '🛂 + Register Visitor'}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setEditingVisitor(null);
                  setVisitorModalOpen(false);
                }}
                style={[{ padding: 4 }, webNoOutline]}
              >
                <Text style={{ fontSize: 18, fontWeight: '700', color: '#64748B' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 430 }} contentContainerStyle={{ gap: 10 }}>
              <Text style={styles.fieldLabel}>Visitor Name *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={vName}
                onChangeText={setVName}
                placeholder="Full Name *"
              />

              <Text style={styles.fieldLabel}>10-Digit Phone *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={vPhone}
                onChangeText={(t) => setVPhone(t.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-Digit Mobile *"
                keyboardType="phone-pad"
                maxLength={10}
              />

              <Text style={styles.fieldLabel}>Purpose of Visit *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={vPurpose}
                onChangeText={setVPurpose}
                placeholder="e.g., Admission Enquiry / Fee Payment / Parent Meeting *"
              />

              <Text style={styles.fieldLabel}>Person / Student to Meet *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={vMeet}
                onChangeText={setVMeet}
                placeholder="e.g., Principal / Grade 8 - Aarav *"
              />

              <Text style={styles.fieldLabel}>ID Proof Type</Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {ID_PROOF_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, vIdType === t && styles.chipActive, webNoOutline]}
                    onPress={() => setVIdType(t)}
                  >
                    <Text style={[styles.chipText, vIdType === t && styles.chipTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
                <View style={{ flex: 1, minWidth: 150 }}>
                  <Text style={styles.fieldLabel}>ID Proof Number</Text>
                  <TextInput
                    style={[styles.input, webNoOutline]}
                    value={vIdNo}
                    onChangeText={setVIdNo}
                    placeholder="ID Number"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 150 }}>
                  <Text style={styles.fieldLabel}>Vehicle Number</Text>
                  <TextInput
                    style={[styles.input, webNoOutline]}
                    value={vVehicle}
                    onChangeText={setVVehicle}
                    placeholder="e.g. KA-01-AB-1234"
                    autoCapitalize="characters"
                  />
                </View>
              </View>

              {editingVisitor ? (
                <View>
                  <Text style={styles.fieldLabel}>Status</Text>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {(['CHECKED_IN', 'CHECKED_OUT'] as const).map((st) => (
                      <TouchableOpacity
                        key={st}
                        style={[styles.chip, vStatus === st && styles.chipActive, webNoOutline]}
                        onPress={() => setVStatus(st)}
                      >
                        <Text style={[styles.chipText, vStatus === st && styles.chipTextActive]}>{st}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : (
                <View style={{ gap: 8 }}>
                  <TouchableOpacity
                    style={[styles.chip, { alignSelf: 'flex-start' }, vUseOtp && styles.chipActive, webNoOutline]}
                    onPress={() => setVUseOtp((prev) => !prev)}
                  >
                    <Text style={[styles.chipText, vUseOtp && styles.chipTextActive]}>
                      {vUseOtp ? '✓ WhatsApp OTP Verification ON' : '+ Require WhatsApp OTP Verification'}
                    </Text>
                  </TouchableOpacity>
                  {vUseOtp && (
                    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <TouchableOpacity
                        style={[styles.secondaryBtn, webNoOutline]}
                        onPress={async () => {
                          try {
                            const r = await sendVisitorOtp(vPhone);
                            setVOtpSent(true);
                            setVOtpDemo(r?.otp || '');
                            setVModalError('');
                          } catch (e: any) {
                            setVModalError(e?.message || 'Failed to send OTP.');
                          }
                        }}
                      >
                        <Text style={styles.secondaryBtnText}>Send OTP</Text>
                      </TouchableOpacity>
                      {vOtpSent && (
                        <>
                          <View style={{ width: 130 }}>
                            <Text style={styles.fieldLabel}>6-Digit OTP <Text style={{ color: '#DC2626' }}>*</Text></Text>
                            <TextInput
                              style={[styles.input, webNoOutline]}
                              value={vOtpInput}
                              onChangeText={(t) => setVOtpInput(t.replace(/\D/g, '').slice(0, 6))}
                              placeholder="e.g. 482910"
                              placeholderTextColor="#94A3B8"
                              keyboardType="numeric"
                            />
                          </View>
                          <TouchableOpacity
                            style={[styles.primaryBtn, webNoOutline]}
                            onPress={async () => {
                              try {
                                await verifyVisitorOtp(vPhone, vOtpInput);
                                setVOtpVerified(true);
                                setVModalError('');
                              } catch (e: any) {
                                setVModalError(e?.message || 'Invalid OTP.');
                              }
                            }}
                          >
                            <Text style={styles.primaryBtnText}>{vOtpVerified ? 'Verified ✓' : 'Verify'}</Text>
                          </TouchableOpacity>
                          {vOtpDemo ? <Text style={{ fontSize: 11, color: '#1D4ED8' }}>OTP: {vOtpDemo}</Text> : null}
                        </>
                      )}
                    </View>
                  )}
                </View>
              )}

              <Text style={styles.fieldLabel}>Notes (Optional)</Text>
              <TextInput
                style={[styles.input, { minHeight: 60, textAlignVertical: 'top' }, webNoOutline]}
                multiline
                value={vNotes}
                onChangeText={setVNotes}
                placeholder="Additional security remarks..."
              />
            </ScrollView>

            {vModalError ? (
              <View style={styles.modalErrBox}>
                <Text style={styles.modalErrText}>⚠️ {vModalError}</Text>
              </View>
            ) : null}

            <View style={styles.modalFooter}>
              <TouchableOpacity
                style={[styles.outlineBtn, webNoOutline]}
                onPress={() => {
                  setEditingVisitor(null);
                  setVisitorModalOpen(false);
                }}
              >
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={vSaving}
                style={[styles.primaryBtn, webNoOutline]}
                onPress={handleSaveVisitor}
              >
                <Text style={styles.primaryBtnText}>
                  {vSaving ? 'Saving...' : editingVisitor ? 'Save Changes' : 'Register Visitor'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Early Pickup Pass Modal */}
      <Modal
        visible={pickupModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setPickupModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🎫 + Early Student Pickup Pass</Text>
              <TouchableOpacity onPress={() => setPickupModalOpen(false)} style={[{ padding: 4 }, webNoOutline]}>
                <Text style={{ fontSize: 18, fontWeight: '700', color: '#64748B' }}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ gap: 10 }}>
              <Text style={styles.fieldLabel}>Select Student *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {students.map((st) => (
                    <TouchableOpacity
                      key={st.id}
                      style={[styles.chip, pStudentId === st.id && styles.chipActive, webNoOutline]}
                      onPress={() => setPStudentId(st.id)}
                    >
                      <Text style={[styles.chipText, pStudentId === st.id && styles.chipTextActive]}>
                        {st.user?.fullName || st.admissionNo} ({st.classOrCourse})
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </ScrollView>

              <Text style={styles.fieldLabel}>Pickup Person Name *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={pPersonName}
                onChangeText={setPPersonName}
                placeholder="Parent / Guardian Name *"
              />

              <Text style={styles.fieldLabel}>Pickup Person 10-Digit Phone *</Text>
              <TextInput
                style={[styles.input, webNoOutline]}
                value={pPersonPhone}
                onChangeText={(t) => setPPersonPhone(t.replace(/\D/g, '').slice(0, 10))}
                placeholder="10-Digit Mobile *"
                keyboardType="phone-pad"
                maxLength={10}
              />

              <Text style={styles.fieldLabel}>Relation *</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                {['Father', 'Mother', 'Guardian', 'Sibling'].map((rel) => (
                  <TouchableOpacity
                    key={rel}
                    style={[styles.chip, pRelation === rel && styles.chipActive, webNoOutline]}
                    onPress={() => setPRelation(rel)}
                  >
                    <Text style={[styles.chipText, pRelation === rel && styles.chipTextActive]}>{rel}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.fieldLabel}>Reason *</Text>
              <TextInput
                style={[styles.input, { minHeight: 70, textAlignVertical: 'top' }, webNoOutline]}
                multiline
                value={pReason}
                onChangeText={setPReason}
                placeholder="e.g., Medical appointment / Family emergency *"
              />

              <TouchableOpacity
                style={[styles.chip, { alignSelf: 'flex-start' }, pWhatsapp && styles.chipActive, webNoOutline]}
                onPress={() => setPWhatsapp((v) => !v)}
              >
                <Text style={[styles.chipText, pWhatsapp && styles.chipTextActive]}>
                  {pWhatsapp ? '✓ Send WhatsApp Parent Consent Notification' : '+ Send WhatsApp Parent Notification'}
                </Text>
              </TouchableOpacity>
            </ScrollView>

            {pModalError ? (
              <View style={styles.modalErrBox}>
                <Text style={styles.modalErrText}>⚠️ {pModalError}</Text>
              </View>
            ) : null}

            <View style={styles.modalFooter}>
              <TouchableOpacity style={[styles.outlineBtn, webNoOutline]} onPress={() => setPickupModalOpen(false)}>
                <Text style={styles.outlineBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                disabled={pSaving}
                style={[styles.primaryBtn, webNoOutline]}
                onPress={handleCreatePickup}
              >
                <Text style={styles.primaryBtnText}>{pSaving ? 'Creating...' : 'Create Pickup Pass'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 12
  },
  backBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    marginBottom: 8
  },
  backBtnText: { color: '#1D4ED8', fontSize: 12, fontWeight: '800' },
  title: { fontSize: 20, fontWeight: '900', color: '#0F172A' },
  sub: { fontSize: 12, color: '#64748B', marginTop: 2 },
  headerActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 12
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: '#64748B' },
  kpiValue: { fontSize: 22, fontWeight: '900', marginTop: 4 },
  tabRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  tabBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1'
  },
  tabBtnActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  tabText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  tabTextActive: { color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    backgroundColor: '#FFFFFF',
    color: '#0F172A'
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF'
  },
  chipActive: { backgroundColor: '#1D4ED8', borderColor: '#1D4ED8' },
  chipText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  chipTextActive: { color: '#FFFFFF' },
  primaryBtn: { backgroundColor: '#1D4ED8', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  secondaryBtn: { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
  secondaryBtnText: { color: '#1D4ED8', fontSize: 12, fontWeight: '800' },
  outlineBtn: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#CBD5E1', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  outlineBtnText: { color: '#334155', fontSize: 12, fontWeight: '700' },
  dangerBtn: { backgroundColor: '#FEF2F2', borderWidth: 1, borderColor: '#FECACA', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8 },
  dangerBtnText: { color: '#DC2626', fontSize: 12, fontWeight: '800' },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC'
  },
  rowTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  rowMeta: { fontSize: 12, color: '#475569' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 10, fontWeight: '800' },
  emptyBox: { padding: 24, borderRadius: 10, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center', gap: 6 },
  emptyTitle: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  emptySub: { fontSize: 12, color: '#64748B', textAlign: 'center' },
  errorBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12
  },
  errorText: { color: '#DC2626', fontSize: 12, fontWeight: '700', flex: 1 },
  retryBtn: { backgroundColor: '#DC2626', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
  retryText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: 16 },
  modalCard: { width: '100%', maxWidth: 540, maxHeight: '85%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 16, fontWeight: '900', color: '#1E3A8A' },
  fieldLabel: { fontSize: 11, fontWeight: '800', color: '#334155' },
  modalErrBox: { backgroundColor: '#FEF2F2', borderColor: '#FECACA', borderWidth: 1, borderRadius: 8, padding: 10, marginTop: 8 },
  modalErrText: { color: '#DC2626', fontSize: 12, fontWeight: '700' },
  modalFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#E2E8F0' }
});

export default GateWorkspace;
