import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';

export function ActionSheet({
  children,
  preview,
  onClose,
}: {
  children: React.ReactNode;
  preview?: React.ReactNode;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const { top, bottom } = useSafeAreaInsets();
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.overlay, !!preview && { paddingTop: top }]}>
        <Pressable
          accessible={false}
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        {preview}
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.surface,
              paddingBottom: bottom + Size.medium,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.outline }]} />
          {children}
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  sheet: {
    borderTopLeftRadius: Size.large,
    borderTopRightRadius: Size.large,
    maxHeight: '86%',
    padding: Size.medium,
    gap: Size.medium,
  },
  handle: { alignSelf: 'center', width: 32, height: 4, borderRadius: 2 },
});
