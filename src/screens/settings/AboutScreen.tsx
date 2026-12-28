import React from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import CodeXml from 'lucide-react-native/icons/code-xml';
import { useTranslation } from 'react-i18next';
import { AppConstants } from '../../core/constants';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { version } from '../../../package.json';

const repository = 'https://github.com/winnerx0/Mira';

export function AboutScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.hero, { backgroundColor: colors.surfaceVariant }]}>
        <Image
          source={require('../../assets/mira-logo.png')}
          style={styles.mark}
          accessible={false}
        />
        <Text
          accessibilityRole="header"
          style={[styles.title, { color: colors.onSurface }]}
        >
          {AppConstants.appName}
        </Text>
        <Text style={{ color: colors.onSurfaceVariant }}>
          {t('version')} {version}
        </Text>
        <Pressable
          accessibilityRole="link"
          onPress={() => Linking.openURL(repository)}
          style={styles.link}
        >
          <CodeXml size={21} color={colors.primary} />
          <Text style={{ color: colors.primary }}>GitHub</Text>
        </Pressable>
      </View>
      {(['mira_releases', 'mira_issues', 'license'] as const).map(
        (label, index) => (
          <Pressable
            accessibilityRole="link"
            key={label}
            onPress={() =>
              Linking.openURL(
                repository +
                  ['/releases', '/issues', '/blob/main/LICENSE'][index],
              )
            }
            style={[styles.row, { borderBottomColor: colors.surfaceVariant }]}
          >
            <Text style={[styles.rowText, { color: colors.onSurface }]}>
              {t(label)}
            </Text>
          </Pressable>
        ),
      )}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: {
    padding: Size.medium,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  hero: {
    padding: Size.large,
    borderRadius: Size.large,
    alignItems: 'center',
    gap: Size.small,
  },
  mark: {
    width: 96,
    height: 96,
    borderRadius: Size.large,
  },
  title: { fontSize: 27, fontWeight: '700' },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.small,
    padding: Size.small,
  },
  rowText: { fontSize: 16 },
  row: { padding: Size.medium, borderBottomWidth: StyleSheet.hairlineWidth },
});
