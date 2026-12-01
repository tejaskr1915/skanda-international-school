import React from 'react';
import { View, Text, TouchableOpacity, Modal, StyleSheet } from 'react-native';
import { colors, borderRadius, spacing, shadows } from '../theme/theme';

interface ConfirmDeleteModalProps {
  visible: boolean;
  itemName: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  visible,
  itemName,
  onConfirm,
  onCancel
}) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Text style={styles.title}>🗑️ Confirm Delete</Text>
          <Text style={styles.desc}>
            Are you sure you want to delete <Text style={{ fontWeight: '800', color: colors.brandDark }}>{itemName}</Text>? This action cannot be undone.
          </Text>
          <View style={styles.btnRow}>
            <TouchableOpacity style={styles.deleteBtn} onPress={onConfirm}>
              <Text style={styles.deleteBtnText}>Delete</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.cancelBtn} onPress={onCancel}>
              <Text style={styles.cancelBtnText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.55)', justifyContent: 'center', alignItems: 'center', padding: spacing.md },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#FFFFFF',
    borderRadius: borderRadius.xl,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    ...shadows.modal
  },
  title: { fontSize: 17, fontWeight: '900', color: colors.brandDark, marginBottom: 8 },
  desc: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginBottom: 16 },
  btnRow: { flexDirection: 'row', gap: 10 },
  deleteBtn: { backgroundColor: '#DC2626', paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.md },
  deleteBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  cancelBtn: { borderWidth: 1, borderColor: colors.borderDefault, backgroundColor: '#FFFFFF', paddingHorizontal: 16, paddingVertical: 10, borderRadius: borderRadius.md },
  cancelBtnText: { color: colors.brandDark, fontSize: 13, fontWeight: '700' }
});
