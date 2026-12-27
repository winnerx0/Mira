import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import ArrowRight from 'lucide-react-native/icons/arrow-right';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import GalleryVertical from 'lucide-react-native/icons/gallery-vertical';
import { useTranslation } from 'react-i18next';
import { useServices } from '../app/ServiceContext';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';
import { useReaderStore } from './readerStore';

export const modes = {
  ltr: { icon: ArrowRight, label: 'left_to_right_viewer' },
  rtl: { icon: ArrowLeft, label: 'right_to_left_viewer' },
  vertical: { icon: ArrowDown, label: 'vertical_mode' },
  webtoon: { icon: GalleryVertical, label: 'webtoon' },
} as const;

export function ReaderModes() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { keyValueStore } = useServices();
  const selected = useReaderStore(s => s.settings.mode);
  return (
    <View style={styles.row}>
      {(Object.keys(modes) as (keyof typeof modes)[]).map(mode => {
        const active = selected === mode;
        const { icon: Icon, label } = modes[mode];
        const color = active ? colors.onPrimary : colors.onSurfaceVariant;
        return (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              styles.choice,
              active && { backgroundColor: colors.primary },
            ]}
            onPress={() => {
              keyValueStore.setString('reader.mode', mode);
              useReaderStore.getState().updateSettings({ mode });
            }}
          >
            <Icon size={20} color={color} />
            <Text style={[styles.label, { color }]}>{t(label)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: Size.extraSmall },
  choice: {
    flex: 1,
    paddingVertical: Size.small,
    alignItems: 'center',
    borderRadius: Size.medium,
    gap: Size.extraSmall,
  },
  label: { fontSize: 11, textAlign: 'center' },
});
