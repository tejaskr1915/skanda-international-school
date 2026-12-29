import React from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  markAllNotificationsRead,
  markNotificationRead,
  setNotificationsOpen
} from '../store/slices/uiSlice';

interface NotificationsPopoverProps {
  onNavigateTab?: (tabKey: string) => void;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

function formatIst12Hour(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return (
      d.toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }) + ' IST'
    );
  } catch {
    return d.toLocaleString();
  }
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({ onNavigateTab }) => {
  const dispatch = useAppDispatch();
  const { items: notifications, unreadCount, isOpen: visible } = useAppSelector(
    (s) => s.ui.notifications
  );

  const handleClose = () => dispatch(setNotificationsOpen(false));

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={styles.title}>🔔 Notifications</Text>
              {unreadCount > 0 ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{unreadCount} unread</Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              {unreadCount > 0 ? (
                <TouchableOpacity
                  style={[styles.markAllBtn, webNoOutline]}
                  onPress={() => dispatch(markAllNotificationsRead())}
                >
                  <Text style={styles.markAllText}>Mark all as read</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={handleClose} style={webNoOutline}>
                <Text style={styles.closeText}>✕</Text>
              </TouchableOpacity>
            </View>
          </View>

          <ScrollView style={{ maxHeight: 400 }} contentContainerStyle={{ paddingVertical: 6 }}>
            {!notifications || notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <Text style={{ fontSize: 28 }}>🎉</Text>
                <Text style={styles.emptyText}>You're all caught up — no notifications yet.</Text>
              </View>
            ) : (
              notifications.map((n) => (
                <TouchableOpacity
                  key={n.id}
                  activeOpacity={0.85}
                  style={[styles.row, !n.isRead && styles.rowUnread, webNoOutline]}
                  onPress={() => {
                    if (!n.isRead) dispatch(markNotificationRead(n.id));
                    if (n.targetTab && onNavigateTab) {
                      handleClose();
                      onNavigateTab(n.targetTab);
                    }
                  }}
                >
                  <View style={styles.iconCol}>
                    <Text style={{ fontSize: 16 }}>
                      {n.category === 'FEE'
                        ? '💳'
                        : n.category === 'ATTENDANCE'
                        ? '📅'
                        : n.category === 'LEAVE'
                        ? '🗓️'
                        : '📢'}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <Text style={[styles.rowTitle, !n.isRead && { color: '#1E3A8A' }]} numberOfLines={1}>
                        {n.title || 'Update'}
                      </Text>
                      {!n.isRead ? <View style={styles.dot} /> : null}
                    </View>
                    <Text style={styles.rowBody} numberOfLines={2}>
                      {n.body}
                    </Text>
                    <Text style={styles.rowTime}>{formatIst12Hour(n.createdAt)}</Text>
                  </View>
                </TouchableOpacity>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
    paddingTop: 64,
    paddingHorizontal: 16
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    ...(Platform.select({
      web: { boxShadow: '0px 8px 24px rgba(15, 23, 42, 0.12)' } as any,
      default: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 6
      }
    }) as any),
    overflow: 'hidden'
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#F8FAFC'
  },
  title: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
  badge: {
    backgroundColor: '#DBEAFE',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  markAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#EFF6FF'
  },
  markAllText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  closeText: { fontSize: 16, fontWeight: '800', color: '#64748B', paddingHorizontal: 4 },
  emptyBox: { padding: 32, alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 13, color: '#64748B', fontWeight: '600', textAlign: 'center' },
  row: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9'
  },
  rowUnread: { backgroundColor: '#F8FAFF' },
  iconCol: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center'
  },
  rowTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A', flex: 1 },
  rowBody: { fontSize: 12, color: '#475569', lineHeight: 17 },
  rowTime: { fontSize: 10.5, color: '#94A3B8', fontWeight: '600', marginTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1D4ED8' }
});
