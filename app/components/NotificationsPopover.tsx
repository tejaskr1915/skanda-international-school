import React from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

interface NotificationsPopoverProps {
  visible: boolean;
  notifications: any[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigateTab?: (tabKey: string) => void;
}

const webNoOutline = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : {};

function formatIst12Hour(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return d.toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }) + ' IST';
  } catch {
    return d.toLocaleString();
  }
}

export const NotificationsPopover: React.FC<NotificationsPopoverProps> = ({
  visible,
  notifications,
  onClose,
  onMarkRead,
  onMarkAllRead,
  onNavigateTab,
}) => {
  const unreadCount = (notifications || []).filter((n) => !n.isRead).length;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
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
                <TouchableOpacity style={[styles.markAllBtn, webNoOutline]} onPress={onMarkAllRead}>
                  <Text style={styles.markAllText}>Mark all as read</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={onClose} style={webNoOutline}>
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
                    if (!n.isRead) onMarkRead(n.id);
                    if (n.targetTab && onNavigateTab) {
                      onClose();
                      onNavigateTab(n.targetTab);
                    }
                  }}
                >
                  <View style={styles.iconCol}>
                    <Text style={{ fontSize: 16 }}>
                      {n.category === 'FEE' ? '💳' : n.category === 'ATTENDANCE' ? '📅' : n.category === 'LEAVE' ? '🗓️' : '📢'}
                    </Text>
                    {!n.isRead ? <View style={styles.dot} /> : null}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>{n.title}</Text>
                    <Text style={styles.rowMsg}>{n.message}</Text>
                    <Text style={styles.rowTime}>{formatIst12Hour(n.createdAt)}</Text>
                  </View>
                  {!n.isRead ? (
                    <TouchableOpacity
                      style={[styles.markReadBtn, webNoOutline]}
                      onPress={(e) => {
                        e.stopPropagation?.();
                        onMarkRead(n.id);
                      }}
                    >
                      <Text style={styles.markReadText}>Mark read</Text>
                    </TouchableOpacity>
                  ) : (
                    <Text style={styles.readCheck}>✓ Read</Text>
                  )}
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
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85vh' as any,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  title: { fontSize: 16, fontWeight: '800', color: '#1D4ED8' },
  badge: { backgroundColor: '#DBEAFE', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '800', color: '#1D4ED8' },
  markAllBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  markAllText: { fontSize: 11.5, fontWeight: '800', color: '#1D4ED8' },
  closeText: { fontSize: 18, fontWeight: '800', color: '#64748B', padding: 4 },
  emptyBox: { paddingVertical: 36, alignItems: 'center', gap: 8 },
  emptyText: { fontSize: 13.5, fontWeight: '600', color: '#64748B', textAlign: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  rowUnread: { backgroundColor: '#EFF6FF' },
  iconCol: { alignItems: 'center', gap: 6, paddingTop: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#1D4ED8' },
  rowTitle: { fontSize: 13, fontWeight: '800', color: '#0F172A' },
  rowMsg: { fontSize: 12, color: '#475569', marginTop: 2, lineHeight: 17 },
  rowTime: { fontSize: 10.5, color: '#94A3B8', marginTop: 4 },
  markReadBtn: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  markReadText: { fontSize: 11, fontWeight: '700', color: '#1D4ED8' },
  readCheck: { fontSize: 11, fontWeight: '700', color: '#16A34A' },
});

export default NotificationsPopover;
