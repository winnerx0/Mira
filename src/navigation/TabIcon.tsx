import Library from 'lucide-react-native/icons/library';
import History from 'lucide-react-native/icons/history';
import Compass from 'lucide-react-native/icons/compass';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import type { MainTabParamList } from './types';

export function TabIcon({
  name,
  focused,
}: {
  name: keyof MainTabParamList;
  focused: boolean;
}) {
  const { colors } = useTheme();
  const ink = focused ? colors.onPrimary : colors.onSurfaceVariant;
  const Icon = { Library, Feed: History, Browse: Compass }[name];
  return (
    <View style={[styles.pill, focused && { backgroundColor: colors.primary }]}>
      <Icon size={22} color={ink} strokeWidth={focused ? 2.3 : 1.8} />
    </View>
  );
}
const styles = StyleSheet.create({
  pill: {
    height: 32,
    width: 62,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
