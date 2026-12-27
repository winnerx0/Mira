import Settings from 'lucide-react-native/icons/settings';
import FolderOpen from 'lucide-react-native/icons/folder-open';
import { useTranslation } from 'react-i18next';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';
import { SearchBar } from './SearchBar';

interface Props {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  query: string;
  onSearch: (value: string) => void;
  placeholder: string;
  onSubmit?: () => void;
}
export function CollectionHeader({
  title,
  actionLabel,
  onAction,
  query,
  onSearch,
  placeholder,
  onSubmit,
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top }}>
      <View style={styles.toolbar}>
        {onAction ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={actionLabel}
            onPress={onAction}
            style={styles.action}
          >
            <FolderOpen color={colors.onSurface} size={22} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings')}
          onPress={() => navigation.navigate('Settings')}
          style={styles.action}
        >
          <Settings color={colors.onSurface} size={22} />
        </Pressable>
      </View>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        {title}
      </Text>
      <SearchBar
        value={query}
        onChangeText={onSearch}
        placeholder={placeholder}
        onSubmit={onSubmit}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  action: {
    width: Size.huge,
    height: Size.huge,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginRight: Size.extraSmall,
  },
  toolbar: { flexDirection: 'row', justifyContent: 'flex-end' },
  title: {
    fontSize: 32,
    fontWeight: '400',
    marginHorizontal: Size.medium,
    marginTop: Size.smedium,
    marginBottom: Size.extraSmall,
  },
});
