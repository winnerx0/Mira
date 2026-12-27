import Search from 'lucide-react-native/icons/search';
import React from 'react';
import { StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';

export function SearchBar({
  value,
  onChangeText,
  placeholder,
  onSubmit,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  onSubmit?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: colors.surfaceVariant }]}>
      <Search color={colors.onSurfaceVariant} size={21} />
      <TextInput
        accessibilityLabel={placeholder}
        placeholder={placeholder}
        value={value}
        onChangeText={onChangeText}
        onSubmitEditing={onSubmit}
        placeholderTextColor={colors.onSurfaceVariant}
        style={[styles.field, { color: colors.onSurface }]}
        clearButtonMode="while-editing"
        returnKeyType="search"
      />
    </View>
  );
}
const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Size.medium,
    marginVertical: Size.small,
    borderRadius: Size.extraLarge,
    paddingHorizontal: Size.medium,
    gap: Size.medium,
  },
  field: { flex: 1, minHeight: Size.huge, fontSize: 16 },
});
