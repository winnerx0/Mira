import React from 'react';
import { Button, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { ActionSheet } from './ActionSheet';

export function RemoveLibrarySheet({
  title,
  onClose,
  onRemove,
}: {
  title: string;
  onClose: () => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <ActionSheet onClose={onClose}>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        {t('remove_from_library')}
      </Text>
      <Text style={{ color: colors.onSurfaceVariant }}>{title}</Text>
      <Button title={t('remove')} color={colors.primary} onPress={onRemove} />
      <Button title={t('cancel')} color={colors.primary} onPress={onClose} />
    </ActionSheet>
  );
}

const styles = StyleSheet.create({ title: { fontSize: 22 } });
