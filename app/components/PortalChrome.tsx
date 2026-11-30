import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Modal,
  useWindowDimensions,
  Platform
} from 'react-native';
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
    language,
    setLanguage,
    navigateTo
  } = useAuth();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [langOpen, setLangOpen] = useState(false);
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

  const renderSidebarContent = () => (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 24 }}>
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
              <View>
                <Text style={styles.logoTitle}>Skanda</Text>
                <Text style={styles.logoSub}>{portalTitle}</Text>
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
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxWidth: 320 }} contentContainerStyle={styles.switcherRow}>
              {branches.map((b: any) => {
                const isSel = activeBranchId === b.id;
                return (
                  <TouchableOpacity
                    key={b.id}
                    style={[styles.chipBtn, isSel && styles.chipBtnActive]}
                    onPress={() => onSwitchBranch(b.id)}
                  >
                    <Text style={[styles.chipText, isSel && styles.chipTextActive]}>{b.code}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}

          {topBarExtra}

          {/* Language Dropdown */}
          <View style={{ position: 'relative' }}>
            <TouchableOpacity style={styles.iconPillBtn} onPress={() => setLangOpen((v) => !v)}>
              <Text style={styles.iconPillText}>🌐 {isMobile ? '' : `${language} ▾`}</Text>
            </TouchableOpacity>
            {langOpen && (
              <View style={styles.dropdownMenu}>
                {['English', 'Hindi', 'Kannada'].map((lang) => (
                  <TouchableOpacity
                    key={lang}
                    style={styles.dropdownItem}
                    onPress={() => {
                      setLanguage(lang);
                      setLangOpen(false);
                    }}
                  >
                    <Text style={[styles.dropdownText, language === lang && { color: colors.brandPrimary, fontWeight: '800' }]}>
                      {lang}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>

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
        {!isMobile && <View style={styles.sidebar}>{renderSidebarContent()}</View>}
        <ScrollView style={styles.mainScroll} contentContainerStyle={styles.mainContent}>
          {children}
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
            {renderSidebarContent()}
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
    height: 60,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderDefault,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 50
  },
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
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
    width: 240,
    marginLeft: 12,
    gap: 6
  },
  searchInput: { flex: 1, fontSize: 12, color: colors.textPrimary, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  switcherRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  switcherLabel: { fontSize: 11, fontWeight: '700', color: colors.textSecondary, marginRight: 2 },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: borderRadius.sm,
    borderWidth: 1,
    borderColor: colors.borderDefault,
    backgroundColor: '#FFFFFF'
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
    borderColor: colors.borderDefault
  },
  iconPillText: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  bellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative'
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
  mainContent: { padding: spacing.lg, maxWidth: 1140, width: '100%', alignSelf: 'center' },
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
