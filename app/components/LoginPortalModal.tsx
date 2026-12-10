import React, { useEffect } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Platform, View } from 'react-native';
import { PortalLoginCard, PortalLoginTab } from './PortalLoginCard';

interface LoginPortalModalProps {
  visible: boolean;
  onClose: () => void;
  initialTab?: PortalLoginTab;
}

export const LoginPortalModal: React.FC<LoginPortalModalProps> = ({
  visible,
  onClose,
  initialTab
}) => {
  useEffect(() => {
    if (!visible || Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [visible, onClose]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <ScrollView
          contentContainerStyle={styles.scrollCenter}
          keyboardShouldPersistTaps="handled"
          style={{ width: '100%' }}
        >
          <View style={styles.cardWrap} onStartShouldSetResponder={() => true}>
            <Pressable onPress={(e) => e.stopPropagation()} style={{ width: '100%', alignItems: 'center' }}>
              <PortalLoginCard initialTab={initialTab} onClose={onClose} showBackToWebsite={true} />
            </Pressable>
          </View>
        </ScrollView>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16
  },
  scrollCenter: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20
  },
  cardWrap: {
    width: '100%',
    maxWidth: 480,
    alignItems: 'center'
  }
});

export default LoginPortalModal;
