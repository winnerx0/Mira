import React from 'react';
import { Image, Pressable, StyleSheet, Text } from 'react-native';
import { Size } from '../theme/tokens';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { ActionSheet } from './ActionSheet';

export function RemoveLibrarySheet({
  title,
  coverUrl,
  onClose,
  onRemove,
}: {
  title: string;
  coverUrl?: string | null;
  onClose: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <ActionSheet
      onClose={onClose}
      preview={
        coverUrl ? (
          <Image
            key={coverUrl}
            source={{ uri: coverUrl, cache: 'force-cache' }}
            style={styles.preview}
            resizeMode="contain"
            pointerEvents="none"
            accessible={false}
          />
        ) : null
      }
    >
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        {t('remove_from_library')}
      </Text>
      <Text numberOfLines={2} style={{ color: colors.onSurfaceVariant }}>
        {title}
      </Text>
      <Pressable
        accessibilityRole="button"
        onPress={onRemove}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
      >
        <Text style={{ color: colors.onPrimary }}>{t('remove')}</Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        onPress={onClose}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary },
          pressed && styles.pressed,
        ]}
      >
        <Text style={{ color: colors.onPrimary }}>{t('cancel')}</Text>
      </Pressable>
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  preview: {
    alignSelf: 'center',
    width: '80%',
    height: '52%',
    flexShrink: 1,
    marginVertical: Size.medium,
  },
  title: { fontSize: 22 },
  button: {
    minHeight: 48,
    padding: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.8 },
});
