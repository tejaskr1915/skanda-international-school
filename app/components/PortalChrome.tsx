import React, { useState, useEffect, useLayoutEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  useWindowDimensions,
  Platform,
  NativeSyntheticEvent,
  NativeScrollEvent
} from 'react-native';

const sidebarScrollOffsets: Record<string, number> = {};

function getSavedSidebarOffset(key: string): number {
  if (typeof sidebarScrollOffsets[key] === 'number') return sidebarScrollOffsets[key];
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(`skanda_sidebar_scroll_${key}`);
      const parsed = raw ? Number(raw) : 0;
      if (!isNaN(parsed)) {
        sidebarScrollOffsets[key] = parsed;
        return parsed;
      }
    } catch {}
  }
  return 0;
}

function saveSidebarOffset(key: string, y: number) {
  sidebarScrollOffsets[key] = y;
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(`skanda_sidebar_scroll_${key}`, String(y));
    } catch {}
  }
}
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from './SchoolLogoBadge';

export interface SidebarItem {
  id: string;
  label: string;
  icon: string;
  badge?: string;
}

interface PortalChromeProps {
  portalTitle: string;
  sidebarItems: SidebarItem[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  branches?: any[];
  activeBranchId?: string | null;
  onSwitchBranch?: (branchId: string) => void;
  topBarExtra?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const PortalChrome: React.FC<PortalChromeProps> = ({
  portalTitle,
  sidebarItems,
  activeTab,
  onSelectTab,
  branches,
  activeBranchId,
  onSwitchBranch,
  topBarExtra,
  footer,
  children
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const {
    portalUser,
    portalLogout,
    logout,
    activeChildId,
    switchChild,
    navigateTo,
    currentRoute
  } = useAuth();

  const sidebarScrollRef = useRef<ScrollView>(null);
  const mainScrollRef = useRef<ScrollView>(null);
  const scrollKey = portalTitle || 'portal';

  useLayoutEffect(() => {
    const savedY = getSavedSidebarOffset(scrollKey);
    if (savedY > 0) {
      sidebarScrollRef.current?.scrollTo({ y: savedY, animated: false });
      if (Platform.OS === 'web' && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
          sidebarScrollRef.current?.scrollTo({ y: savedY, animated: false });
        });
      }
    }
  }, [scrollKey, activeTab, currentRoute]);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ y: 0, animated: false });
  }, [activeTab]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<any[]>([
    {
      id: 'n-def-1',
      title: 'Academic Term 2026–2027 Active',
      message: 'All attendance, timetable, and fee records are bound to the active academic session.',
      createdAt: new Date().toISOString(),
      isRead: false,
      targetTab: 'Dashboard'
    },
    {
      id: 'n-def-2',
      title: 'Term 1 Assessment Schedule Published',
      message: 'Mid-Year examinations begin 15 Dec 2026. Review schedule and hall ticket status.',
      createdAt: new Date().toISOString(),
      isRead: false,
      targetTab: 'Exams'
    }
  ]);

  useEffect(() => {
    if (!portalUser) return;
    api
      .getNotifications()
      .then((res) => {
        if (res?.notifications?.length > 0) setNotifications(res.notifications);
      })
      .catch(() => {});
  }, [portalUser?.id]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const handleMarkRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    try {
      await api.markNotificationRead(id);
    } catch {}
  };

  const handleLogout = () => {
    setProfileOpen(false);
    if (portalUser) portalLogout();
    else logout();
  };

  const filteredSidebar = searchQuery.trim()
    ? sidebarItems.filter((item) => item.label.toLowerCase().includes(searchQuery.toLowerCase()))
    : sidebarItems;

  const renderSidebarContent = (attachRef: boolean) => (
    <ScrollView
      ref={attachRef ? sidebarScrollRef : undefined}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={16}
      onScroll={
        attachRef
          ? (e: NativeSyntheticEvent<NativeScrollEvent>) => {
              saveSidebarOffset(scrollKey, e.nativeEvent.contentOffset.y);
            }
          : undefined
      }
      contentContainerStyle={{ paddingBottom: 24 }}
    >
      <View style={styles.sidebarBrandRow}>
        <Text style={styles.sidebarBrandTitle}>{portalTitle}</Text>
      </View>
      {filteredSidebar.map((item) => {
        const active = activeTab === item.id;
        return (
          <TouchableOpacity
            key={item.id}
            testID={`sidebar-${item.id.toLowerCase()}`}
            style={[styles.sidebarItem, active && styles.sidebarItemActive]}
            onPress={() => {
              onSelectTab(item.id);
              if (isMobile) setDrawerOpen(false);
            }}
          >
            <Text style={styles.sidebarIcon}>{item.icon}</Text>
            <Text style={[styles.sidebarText, active && styles.sidebarTextActive]} numberOfLines={1}>
              {item.label}
            </Text>
            {item.badge ? (
              <View style={styles.sidebarBadge}>
                <Text style={styles.sidebarBadgeText}>{item.badge}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  return (
    <View style={styles.container}>
      {/* TOP BAR (Wireframe p. 55) */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          {isMobile && (
            <TouchableOpacity style={styles.hamburgerBtn} onPress={() => setDrawerOpen(true)}>
              <Text style={styles.hamburgerText}>☰</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.logoWrap} onPress={() => onSelectTab('Dashboard')}>
            <SchoolLogoBadge size={34} />
            {!isMobile && (
              <View style={{ maxWidth: 180 }}>
                <Text style={styles.logoTitle}>Skanda</Text>
                <Text style={styles.logoSub} numberOfLines={1} ellipsizeMode="tail">{portalTitle}</Text>
              </View>
            )}
          </TouchableOpacity>

          {!isMobile && (
            <View style={styles.searchBox}>
              <Text style={{ fontSize: 13 }}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search modules, pages..."
                placeholderTextColor="#94A3B8"
              />
            </View>
          )}
        </View>

        <View style={styles.topRight}>
          {/* Parent Child Switcher */}
          {portalUser?.role === 'PARENT' && portalUser.children && portalUser.children.length > 0 && (
            <View style={styles.switcherRow}>
              <Text style={styles.switcherLabel}>Child:</Text>
              {portalUser.children.map((c: any) => {
                const isSel = activeChildId === c.studentId;
                return (
                  <TouchableOpacity
                    key={c.studentId}
                    style={[styles.chipBtn, isSel && styles.chipBtnActive]}
                    onPress={() => switchChild(c.studentId)}
                  >
                    <Text style={[styles.chipText, isSel && styles.chipTextActive]}>
                      {c.fullName.split(' ')[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          {/* Super Admin Branch Switcher */}
          {branches && branches.length > 0 && onSwitchBranch && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ maxWidth: 420, flexShrink: 1 }}
              contentContainerStyle={[styles.switcherRow, { paddingRight: 6 }]}
            >
              {branches.map((b: any) => {
                const isSel = activeBranchId === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chipBtn, isSel && styles.chipBtnActive]}
                    onPress={() => onSwitchBranch(b.id)}
                  >
                    <Text style={[styles.chipText, isSel && styles.chipTextActive]} numberOfLines={1}>
                      {b.code}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {topBarExtra}

          {/* Notifications Bell */}
          <TouchableOpacity style={styles.bellBtn} onPress={() => setNotifOpen(true)}>
            <Text style={{ fontSize: 16 }}>🔔</Text>
            {unreadCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>{unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>

          {/* Profile Dropdown */}
          <View style={{ position: 'relative' }}>
            <TouchableOpacity style={styles.profileBtn} onPress={() => setProfileOpen((v) => !v)}>
              <View style={styles.avatarCircle}>
                <Text style={styles.avatarText}>{(portalUser?.fullName || 'U').charAt(0).toUpperCase()}</Text>
              </View>
              {!isMobile && (
                <Text style={styles.profileBtnName} numberOfLines={1}>
                  {(portalUser?.fullName || 'Account').split(' ')[0]} ▾
                </Text>
              )}
            </TouchableOpacity>
            {profileOpen && (
              <View style={[styles.dropdownMenu, { right: 0, minWidth: 180 }]}>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => {
                    setProfileOpen(false);
                    onSelectTab('Profile');
                  }}
                >
                  <Text style={styles.dropdownText}>👤 My Profile</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.dropdownItem}
                  onPress={() => {
                    setProfileOpen(false);
                    navigateTo('/first-login-reset');
                  }}
                >
                  <Text style={styles.dropdownText}>🔑 Change Password</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.dropdownItem, { borderTopWidth: 1, borderTopColor: '#E2E8F0' }]} onPress={handleLogout}>
                  <Text style={[styles.dropdownText, { color: '#DC2626', fontWeight: '800' }]}>🚪 Logout</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </View>

      {/* BODY: SIDEBAR + MAIN CONTENT */}
      <View style={styles.body}>
        {!isMobile && <View style={styles.sidebar}>{renderSidebarContent(true)}</View>}
        <ScrollView ref={mainScrollRef} style={styles.mainScroll} contentContainerStyle={styles.mainContent}>
          <View style={styles.mainInner}>{children}</View>
          {footer ? <View style={styles.footerWrap}>{footer}</View> : null}
        </ScrollView>
      </View>

      {/* MOBILE DRAWER */}
      <Modal visible={isMobile && drawerOpen} transparent animationType="slide" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.drawerOverlay}>
          <View style={styles.drawerPanel}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={{ fontSize: 14, fontWeight: '800', color: colors.brandDark }}>{portalTitle}</Text>
              <TouchableOpacity onPress={() => setDrawerOpen(false)}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.textSecondary }}>✕</Text>
              </TouchableOpacity>
            </View>
            {renderSidebarContent(false)}
          </View>
          <TouchableOpacity style={{ flex: 1 }} onPress={() => setDrawerOpen(false)} />
        </View>
      </Modal>

      {/* NOTIFICATIONS MODAL (/notifications — Wireframe p. 55) */}
      <Modal visible={notifOpen} transparent animationType="fade" onRequestClose={() => setNotifOpen(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>🔔 Notifications</Text>
              <TouchableOpacity onPress={() => setNotifOpen(false)}>
                <Text style={{ fontSize: 18, fontWeight: '800', color: colors.textSecondary }}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {notifications.map((n) => (
                <View key={n.id} style={[styles.notifRow, !n.isRead && { backgroundColor: '#EFF6FF' }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 13, fontWeight: '800', color: colors.brandDark }}>{n.title}</Text>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginTop: 2 }}>{n.message}</Text>
                    <Text style={{ fontSize: 10, color: '#94A3B8', marginTop: 4 }}>
                      {new Date(n.createdAt).toLocaleString()}
                    </Text>
                  </View>
                  <View style={{ gap: 6, alignItems: 'flex-end' }}>
                    {!n.isRead ? (
                      <TouchableOpacity style={styles.markReadBtn} onPress={() => handleMarkRead(n.id)}>
                        <Text style={styles.markReadText}>Mark as read</Text>
                      </TouchableOpacity>
                    ) : (
                      <Text style={{ fontSize: 10, fontWeight: '700', color: '#16A34A' }}>✓ Read</Text>
                    )}
                    {n.targetTab && (
                      <TouchableOpacity
                        onPress={() => {
                          setNotifOpen(false);
                          onSelectTab(n.targetTab);
                        }}
                      >
                        <Text style={{ fontSize: 11, fontWeight: '700', color: colors.brandPrimary }}>Open ➜</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bgPage },
  topBar: {
    minHeight: 60,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    zIndex: 50
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  hamburgerBtn: {
    padding: 8,
    borderRadius: borderRadius.sm,
    backgroundColor: '#EFF6FF'
  },
  hamburgerText: { fontSize: 18, fontWeight: '800', color: colors.brandPrimary },
  logoWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoTitle: { fontSize: 15, fontWeight: '900', color: colors.brandDark },
  logoSub: { fontSize: 10, fontWeight: '700', color: colors.brandPrimary, textTransform: 'uppercase' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 10,
    height: 36,
    flex: 1,
    minWidth: 160,
    maxWidth: 260,
    marginLeft: 4,
    gap: 6
  },
  searchInput: { flex: 1, fontSize: 12, color: colors.textPrimary, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  switcherRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  switcherLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginRight: 2 },
  chipBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: '#FFFFFF',
    flexShrink: 0,
    ...(Platform.OS === 'web' ? ({ minWidth: 'auto', outlineStyle: 'none' } as any) : {})
  },
  chipBtnActive: { backgroundColor: colors.brandPrimary, borderColor: colors.brandPrimary },
  chipText: { fontSize: 11, fontWeight: '700', color: colors.textSecondary },
  chipTextActive: { color: '#FFFFFF' },
  iconPillBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: borderRadius.md,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.borderDefault,
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  iconPillText: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  bellBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#DC2626',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4
  },
  bellBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '900' },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: '#FFFFFF'
  },
  avatarCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.brandPrimary,
    alignItems: 'center',
    justifyContent: 'center'
  },
  avatarText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  profileBtnName: { fontSize: 12, fontWeight: '700', color: colors.brandDark, maxWidth: 90 },
  dropdownMenu: {
    position: 'absolute',
    top: 40,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    minWidth: 140,
    zIndex: 99,
    ...shadows.modal
  },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 10 },
  dropdownText: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
  body: { flex: 1, flexDirection: 'row' },
  sidebar: {
    width: 240,
    backgroundColor: '#FFFFFF',
    borderRightWidth: 1,
    borderRightColor: colors.borderDefault,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm
  },
  sidebarBrandRow: { paddingHorizontal: 10, marginBottom: 10 },
  sidebarBrandTitle: { fontSize: 10, fontWeight: '800', color: colors.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8 },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: borderRadius.md,
    marginBottom: 2,
    gap: 10
  },
  sidebarItemActive: { backgroundColor: '#EFF6FF' },
  sidebarIcon: { fontSize: 15 },
  sidebarText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: colors.textSecondary },
  sidebarTextActive: { color: colors.brandPrimary, fontWeight: '800' },
  sidebarBadge: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4
  },
  sidebarBadgeText: { fontSize: 9, fontWeight: '800', color: colors.brandPrimary },
  mainScroll: { flex: 1 },
  mainContent: { flexGrow: 1, justifyContent: 'space-between', width: '100%' },
  mainInner: { padding: Platform.OS === 'web' ? 24 : 14, flexShrink: 0, width: '100%' },
  footerWrap: { width: '100%', flexShrink: 0 },
  drawerOverlay: { flex: 1, flexDirection: 'row', backgroundColor: 'rgba(15, 23, 42, 0.5)' },
  drawerPanel: { width: 260, backgroundColor: '#FFFFFF', padding: spacing.md, height: '100%' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  modalCard: { width: '100%', maxWidth: 560, backgroundColor: '#FFFFFF', borderRadius: borderRadius.xl, padding: spacing.lg, ...shadows.modal },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 17, fontWeight: '900', color: colors.brandDark },
  notifRow: {
    flexDirection: 'row',
    gap: 12,
    padding: 12,
    borderRadius: borderRadius.md,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    marginBottom: 8
  },
  markReadBtn: {
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4
  },
  markReadText: { fontSize: 10, fontWeight: '800', color: colors.brandPrimary }
});
