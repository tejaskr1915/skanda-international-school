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
import { useDebouncedValue } from '../hooks/useDebouncedValue';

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
import { usePageSearch } from '../context/PageSearchContext';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { fetchNotifications, setNotificationsOpen } from '../store/slices/uiSlice';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';
import { SchoolLogoBadge } from './SchoolLogoBadge';
import { NotificationsPopover } from './NotificationsPopover';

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

  const dispatch = useAppDispatch();
  const unreadCount = useAppSelector((s) => s.ui.notifications.unreadCount);
  const storeBranches = useAppSelector((s) => s.branch.branches);
  const storeSuperAdminBranchId = useAppSelector((s) => s.branch.activeSuperAdminBranchId);
  const effectiveBranches = branches && branches.length > 0 ? branches : (portalTitle === 'Super Admin' ? storeBranches : undefined);
  const effectiveBranchId = activeBranchId ?? (portalTitle === 'Super Admin' ? storeSuperAdminBranchId : null);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebouncedValue(searchQuery, 250);
  const [searchFocused, setSearchFocused] = useState(false);
  const searchWrapRef = useRef<any>(null);
  const { pageSearchItems } = usePageSearch();
  const [profileOpen, setProfileOpen] = useState(false);
  const [branchMenuOpen, setBranchMenuOpen] = useState(false);
  const [branchSearch, setBranchSearch] = useState('');
  const debouncedBranchSearch = useDebouncedValue(branchSearch, 250);
  const [branchMenuPos, setBranchMenuPos] = useState<{ top: number; left: number; width: number } | null>(null);
  const branchTriggerRef = useRef<any>(null);

  useEffect(() => {
    if (!branchMenuOpen || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBranchMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [branchMenuOpen]);

  const openBranchMenu = () => {
    if (branchMenuOpen) {
      setBranchMenuOpen(false);
      return;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && branchTriggerRef.current) {
      const el = branchTriggerRef.current as HTMLElement;
      if (typeof el.getBoundingClientRect === 'function') {
        const rect = el.getBoundingClientRect();
        const menuW = Math.min(340, Math.max(260, rect.width));
        const left = Math.min(window.innerWidth - menuW - 12, Math.max(12, rect.left));
        setBranchMenuPos({ top: rect.bottom + 6, left, width: menuW });
      }
    }
    setBranchSearch('');
    setBranchMenuOpen(true);
  };

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSearchFocused(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      if (searchWrapRef.current && typeof searchWrapRef.current.contains === 'function') {
        if (!searchWrapRef.current.contains(e.target as Node)) {
          setSearchFocused(false);
        }
      }
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, []);

  useEffect(() => {
    if (!portalUser) return;
    void dispatch(fetchNotifications());
  }, [portalUser?.id, dispatch]);

  const handleLogout = () => {
    setProfileOpen(false);
    if (portalUser) portalLogout();
    else logout();
  };

  const qLower = debouncedSearchQuery.trim().toLowerCase();
  const filteredSidebar = qLower
    ? sidebarItems.filter((item) => item.label.toLowerCase().includes(qLower))
    : sidebarItems;

  const matchingPageItems = qLower
    ? pageSearchItems
        .filter((it) => {
          const hay = `${it.title} ${it.subtitle || ''} ${it.category || ''} ${it.keywords || ''}`.toLowerCase();
          return hay.includes(qLower);
        })
        .slice(0, 8)
    : [];

  const matchingNavItems = qLower
    ? sidebarItems.filter((item) => item.label.toLowerCase().includes(qLower)).slice(0, 6)
    : [];

  const showSearchDropdown = searchFocused && qLower.length > 0;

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
      <View style={styles.topBar} {...(Platform.OS === 'web' ? ({ className: 'no-print' } as any) : {})}>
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

          <View ref={searchWrapRef} style={[styles.searchBoxWrap, isMobile && { maxWidth: 190, minWidth: 130 }]}>
            <View style={styles.searchBox}>
              <Text style={{ fontSize: 13 }}>🔍</Text>
              <TextInput
                style={styles.searchInput}
                value={searchQuery}
                onChangeText={(t) => {
                  setSearchQuery(t);
                  if (!searchFocused) setSearchFocused(true);
                }}
                onFocus={() => setSearchFocused(true)}
                placeholder="Search this page or module..."
                placeholderTextColor="#94A3B8"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery('');
                    setSearchFocused(false);
                  }}
                  style={styles.clearSearchBtn}
                >
                  <Text style={styles.clearSearchText}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            {showSearchDropdown && (
              <View style={styles.searchDropdown}>
                <ScrollView style={{ maxHeight: 340 }} keyboardShouldPersistTaps="handled">
                  <Text style={styles.searchGroupHeader}>On This Page ({matchingPageItems.length})</Text>
                  {matchingPageItems.length === 0 ? (
                    <Text style={styles.searchEmptyText}>No matching records on the current page.</Text>
                  ) : (
                    matchingPageItems.map((it) => (
                      <TouchableOpacity
                        key={it.id}
                        style={styles.searchResultRow}
                        onPress={() => {
                          setSearchFocused(false);
                          it.onSelect();
                        }}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={styles.searchResultTitle} numberOfLines={1}>{it.title}</Text>
                          {it.subtitle ? (
                            <Text style={styles.searchResultSub} numberOfLines={1}>{it.subtitle}</Text>
                          ) : null}
                        </View>
                        {it.badge ? (
                          <View style={styles.searchResultBadge}>
                            <Text style={styles.searchResultBadgeText}>{it.badge}</Text>
                          </View>
                        ) : null}
                      </TouchableOpacity>
                    ))
                  )}

                  <Text style={[styles.searchGroupHeader, { marginTop: 6, borderTopWidth: 1, borderTopColor: '#F1F5F9', paddingTop: 8 }]}>
                    Go to Page / Module ({matchingNavItems.length})
                  </Text>
                  {matchingNavItems.length === 0 ? (
                    <Text style={styles.searchEmptyText}>No matching portal modules.</Text>
                  ) : (
                    matchingNavItems.map((nav) => (
                      <TouchableOpacity
                        key={nav.id}
                        style={styles.searchResultRow}
                        onPress={() => {
                          onSelectTab(nav.id);
                          setSearchQuery('');
                          setSearchFocused(false);
                        }}
                      >
                        <Text style={{ fontSize: 13 }}>{nav.icon}</Text>
                        <Text style={styles.searchResultTitle}>{nav.label}</Text>
                      </TouchableOpacity>
                    ))
                  )}
                </ScrollView>
              </View>
            )}
          </View>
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

          {/* Super Admin Live Active Branch Switcher Dropdown */}
          {effectiveBranches && onSwitchBranch && (() => {
            const activeBranchObj =
              effectiveBranchId && effectiveBranchId !== 'ALL'
                ? effectiveBranches.find((b: any) => b.id === effectiveBranchId || b.code === effectiveBranchId)
                : null;
            const pillLabel = activeBranchObj
              ? `${activeBranchObj.name} (${activeBranchObj.code})`
              : 'All Branches';
            const filteredBranches = effectiveBranches.filter((b: any) => {
              const q = debouncedBranchSearch.trim().toLowerCase();
              if (!q) return true;
              return (
                String(b.name || '').toLowerCase().includes(q) ||
                String(b.code || '').toLowerCase().includes(q) ||
                String(b.city || '').toLowerCase().includes(q)
              );
            });

            const renderWebBranchPortal = () => {
              if (!branchMenuOpen || Platform.OS !== 'web' || typeof document === 'undefined' || !branchMenuPos) return null;
              // eslint-disable-next-line @typescript-eslint/no-var-requires
              const ReactDOM = require('react-dom');
              return ReactDOM.createPortal(
                <div
                  style={{ position: 'fixed', inset: 0, zIndex: 999998 }}
                  onClick={() => setBranchMenuOpen(false)}
                >
                  <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      position: 'fixed',
                      top: branchMenuPos.top,
                      left: branchMenuPos.left,
                      width: branchMenuPos.width,
                      maxHeight: 340,
                      display: 'flex',
                      flexDirection: 'column',
                      backgroundColor: '#FFFFFF',
                      border: '1.5px solid #BFDBFE',
                      borderRadius: 12,
                      boxShadow: '0 14px 32px rgba(15, 23, 42, 0.18)',
                      zIndex: 999999,
                      overflow: 'hidden',
                    }}
                  >
                    {effectiveBranches.length >= 6 && (
                      <div style={{ padding: 8, borderBottom: '1px solid #E2E8F0', backgroundColor: '#F8FAFC' }}>
                        <input
                          type="text"
                          value={branchSearch}
                          onChange={(e) => setBranchSearch(e.target.value)}
                          placeholder="Search branch name, code, city..."
                          style={{
                            width: '100%',
                            padding: '7px 10px',
                            borderRadius: 8,
                            border: '1px solid #CBD5E1',
                            fontSize: 12.5,
                            color: '#0F172A',
                            outline: 'none',
                            backgroundColor: '#FFFFFF',
                          }}
                        />
                      </div>
                    )}
                    <div style={{ overflowY: 'auto', maxHeight: 286, padding: 6 }}>
                      <button
                        className="skanda-branch-menu-button"
                        type="button"
                        onClick={() => {
                          onSwitchBranch('ALL');
                          setBranchMenuOpen(false);
                        }}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '9px 10px',
                          borderRadius: 8,
                          border: 'none',
                          backgroundColor: !activeBranchObj ? '#EFF6FF' : 'transparent',
                          cursor: 'pointer',
                          textAlign: 'left',
                          outline: 'none',
                        }}
                      >
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 800, color: !activeBranchObj ? '#1D4ED8' : '#0F172A' }}>
                            🌐 All Branches (Global View)
                          </div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>Aggregated across {effectiveBranches.length} campus(es)</div>
                        </div>
                        {!activeBranchObj ? <span style={{ color: '#1D4ED8', fontWeight: 900, fontSize: 14 }}>✓</span> : null}
                      </button>

                      {[...filteredBranches]
                        .sort((a: any, b: any) => {
                          const am = a.isMainBranch || a.branchType === 'MAIN' ? 1 : 0;
                          const bm = b.isMainBranch || b.branchType === 'MAIN' ? 1 : 0;
                          return bm - am;
                        })
                        .map((b: any) => {
                        const isSel = activeBranchObj?.id === b.id;
                        const badgeText = b.isMainBranch || b.branchType === 'MAIN' ? 'MAIN' : 'SUB';
                        return (
                          <button
                            className="skanda-branch-menu-button"
                            key={b.id}
                            type="button"
                            onClick={() => {
                              onSwitchBranch(b.id);
                              setBranchMenuOpen(false);
                            }}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              gap: 8,
                              padding: '9px 10px',
                              borderRadius: 8,
                              border: 'none',
                              marginTop: 2,
                              backgroundColor: isSel ? '#EFF6FF' : 'transparent',
                              cursor: 'pointer',
                              textAlign: 'left',
                              outline: 'none',
                            }}
                          >
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <span
                                  style={{
                                    fontSize: 13,
                                    fontWeight: isSel ? 800 : 700,
                                    color: isSel ? '#1D4ED8' : '#0F172A',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  {b.name}
                                </span>
                                <span
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 800,
                                    padding: '1px 6px',
                                    borderRadius: 999,
                                    backgroundColor: badgeText === 'MAIN' ? '#DBEAFE' : '#F1F5F9',
                                    color: badgeText === 'MAIN' ? '#1D4ED8' : '#475569',
                                    flexShrink: 0,
                                  }}
                                >
                                  {badgeText}
                                </span>
                              </div>
                              <div style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>
                                {b.code}{b.city ? ` • ${b.city}` : ''}
                              </div>
                            </div>
                            {isSel ? <span style={{ color: '#1D4ED8', fontWeight: 900, fontSize: 14 }}>✓</span> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>,
                document.body
              );
            };

            return (
              <>
                <TouchableOpacity
                  testID="skanda-branch-trigger"
                  ref={branchTriggerRef}
                  onPress={openBranchMenu}
                  activeOpacity={0.85}
                  style={[
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      backgroundColor: activeBranchObj ? '#EFF6FF' : '#F8FAFC',
                      borderWidth: 1,
                      borderColor: branchMenuOpen || activeBranchObj ? '#1D4ED8' : '#BFDBFE',
                      borderRadius: 999,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      maxWidth: isMobile ? 160 : 280,
                    },
                    Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}
                  ]}
                >
                  <Text style={{ fontSize: 13 }}>{activeBranchObj ? '🏫' : '🌐'}</Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      fontSize: 12.5,
                      fontWeight: '800',
                      color: activeBranchObj ? '#1D4ED8' : '#1E3A8A',
                      flexShrink: 1,
                    }}
                  >
                    {pillLabel}
                  </Text>
                  <Text style={{ fontSize: 10, fontWeight: '900', color: '#1D4ED8' }}>
                    {branchMenuOpen ? '▲' : '▼'}
                  </Text>
                </TouchableOpacity>
                {renderWebBranchPortal()}
                {Platform.OS !== 'web' && branchMenuOpen && (
                  <Modal transparent animationType="fade" visible={branchMenuOpen} onRequestClose={() => setBranchMenuOpen(false)}>
                    <TouchableOpacity
                      style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)', justifyContent: 'center', padding: 20 }}
                      activeOpacity={1}
                      onPress={() => setBranchMenuOpen(false)}
                    >
                      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 12, maxHeight: 360, padding: 8 }}>
                        <ScrollView>
                          <TouchableOpacity
                            style={{ padding: 10, borderRadius: 8, backgroundColor: !activeBranchObj ? '#EFF6FF' : 'transparent' }}
                            onPress={() => {
                              onSwitchBranch('ALL');
                              setBranchMenuOpen(false);
                            }}
                          >
                            <Text style={{ fontWeight: '800', color: !activeBranchObj ? '#1D4ED8' : '#0F172A' }}>
                              🌐 All Branches (Global View) {!activeBranchObj ? '✓' : ''}
                            </Text>
                          </TouchableOpacity>
                          {[...filteredBranches]
                        .sort((a: any, b: any) => {
                          const am = a.isMainBranch || a.branchType === 'MAIN' ? 1 : 0;
                          const bm = b.isMainBranch || b.branchType === 'MAIN' ? 1 : 0;
                          return bm - am;
                        })
                        .map((b: any) => {
                            const isSel = activeBranchObj?.id === b.id;
                            return (
                              <TouchableOpacity
                                key={b.id}
                                style={{ padding: 10, borderRadius: 8, backgroundColor: isSel ? '#EFF6FF' : 'transparent' }}
                                onPress={() => {
                                  onSwitchBranch(b.id);
                                  setBranchMenuOpen(false);
                                }}
                              >
                                <Text style={{ fontWeight: '700', color: isSel ? '#1D4ED8' : '#0F172A' }}>
                                  {b.name} ({b.code}) {isSel ? '✓' : ''}
                                </Text>
                                <Text style={{ fontSize: 11, color: '#64748B' }}>{b.city || ''}</Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    </TouchableOpacity>
                  </Modal>
                )}
              </>
            );
          })()}

          {topBarExtra}

          {/* Notifications Bell */}
          <TouchableOpacity style={styles.bellBtn} onPress={() => dispatch(setNotificationsOpen(true))}>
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
        {!isMobile && (
          <View style={styles.sidebar} {...(Platform.OS === 'web' ? ({ className: 'no-print' } as any) : {})}>
            {renderSidebarContent(true)}
          </View>
        )}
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

      <NotificationsPopover
        onNavigateTab={(tabKey) => {
          const match = sidebarItems.find(
            (n) => n.id.toLowerCase() === String(tabKey).toLowerCase() || n.label.toLowerCase() === String(tabKey).toLowerCase()
          );
          if (match) onSelectTab(match.id);
        }}
      />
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
  topLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 220, zIndex: 100 },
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
  searchBoxWrap: {
    position: 'relative',
    flex: 1,
    minWidth: 180,
    maxWidth: 320,
    marginLeft: 4,
    zIndex: 9999
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: colors.borderDefault,
    borderRadius: borderRadius.md,
    paddingHorizontal: 10,
    height: 36,
    gap: 6
  },
  searchInput: { flex: 1, fontSize: 12, color: colors.textPrimary, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {}) },
  clearSearchBtn: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {})
  },
  clearSearchText: { fontSize: 10, fontWeight: '800', color: '#475569' },
  searchDropdown: {
    position: 'absolute',
    top: 42,
    left: 0,
    minWidth: 320,
    width: '100%',
    maxWidth: 440,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 8,
    zIndex: 9999,
    ...shadows.modal
  },
  searchGroupHeader: { fontSize: 11, fontWeight: '800', color: '#1D4ED8', paddingHorizontal: 8, paddingVertical: 4, textTransform: 'uppercase' },
  searchEmptyText: { fontSize: 12, color: '#94A3B8', paddingHorizontal: 8, paddingVertical: 6 },
  searchResultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 6
  },
  searchResultTitle: { fontSize: 12.5, fontWeight: '700', color: '#0F172A' },
  searchResultSub: { fontSize: 11, color: '#64748B', marginTop: 1 },
  searchResultBadge: { backgroundColor: '#EFF6FF', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  searchResultBadgeText: { fontSize: 10, fontWeight: '700', color: '#1D4ED8' },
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
