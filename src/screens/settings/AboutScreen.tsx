import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { SettingsButton } from './SettingsButton';
import {
  checkMiraRelease,
  miraRepository,
  type MiraRelease,
} from '../../data/updates/releases';
import {
  canInstallMiraUpdate,
  installMiraUpdate,
} from '../../data/updates/androidUpdate';

type UpdateState = 'checking' | 'available' | 'current' | 'check-error';
type InstallState =
  | 'idle'
  | 'working'
  | 'permission'
  | 'installer'
  | 'install-error';

export function AboutScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [update, setUpdate] = useState<UpdateState>('checking');
  const [release, setRelease] = useState<MiraRelease>();
  const [install, setInstall] = useState<InstallState>('idle');
  const [progress, setProgress] = useState(0);
  const request = useRef<AbortController | undefined>(undefined);
  const installPending = useRef(false);

  const check = useCallback(() => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setUpdate('checking');
    setRelease(undefined);
    setInstall('idle');
    const timeout = setTimeout(() => controller.abort(), 12000);
    checkMiraRelease(version, controller.signal)
      .then(next => {
        if (request.current !== controller) return;
        setRelease(next);
        setUpdate(next.newer ? 'available' : 'current');
      })
      .catch(() => {
        if (request.current === controller) setUpdate('check-error');
      })
      .finally(() => clearTimeout(timeout));
  }, []);

  useEffect(() => {
    check();
    return () => {
      const controller = request.current;
      request.current = undefined;
      controller?.abort();
    };
  }, [check]);

  async function downloadUpdate() {
    if (!release || installPending.current) return;
    installPending.current = true;
    setProgress(0);
    setInstall('working');
    try {
      setInstall(await installMiraUpdate(release, setProgress));
    } catch {
      setInstall('install-error');
    } finally {
      installPending.current = false;
    }
  }

  const updateLabel = {
    checking: 'searching_for_updates',
    available: 'mira_update_available_version',
    current: 'mira_update_current',
    'check-error': 'mira_update_check_failed',
  }[update];
  const installLabel = {
    idle: undefined,
    working: 'mira_update_progress',
    permission: 'mira_update_permission',
    installer: 'mira_update_confirm',
    'install-error': 'mira_update_install_failed',
  }[install];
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
          onPress={() => Linking.openURL(miraRepository)}
          style={styles.link}
        >
          <CodeXml size={21} color={colors.primary} />
          <Text style={{ color: colors.primary }}>GitHub</Text>
        </Pressable>
      </View>
      <View style={styles.updates}>
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: colors.onSurfaceVariant }}
        >
          {t(updateLabel, { version: release?.version })}
        </Text>
        <SettingsButton
          label={t('mira_check_updates')}
          disabled={update === 'checking' || install === 'working'}
          onPress={check}
        />
        {update === 'available' && release ? (
          <>
            {release.apk && canInstallMiraUpdate() ? (
              <SettingsButton
                label={t(
                  install === 'permission' || install === 'installer'
                    ? 'mira_install_update'
                    : 'mira_download_update',
                )}
                disabled={install === 'working'}
                onPress={downloadUpdate}
              />
            ) : null}
            <Pressable
              accessibilityRole="link"
              style={styles.link}
              onPress={() => Linking.openURL(release.url)}
            >
              <Text style={{ color: colors.primary }}>
                {t('mira_release_notes')}
              </Text>
            </Pressable>
          </>
        ) : null}
        {installLabel ? (
          <Text
            accessibilityLiveRegion="polite"
            style={{ color: colors.onSurfaceVariant }}
          >
            {t(installLabel, { progress })}
          </Text>
        ) : null}
      </View>
      {(['mira_releases', 'mira_issues', 'license'] as const).map(
        (label, index) => (
          <Pressable
            accessibilityRole="link"
            key={label}
            onPress={() =>
              Linking.openURL(
                miraRepository +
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
  updates: { paddingVertical: Size.medium, gap: Size.small },
  rowText: { fontSize: 16 },
  row: { padding: Size.medium, borderBottomWidth: StyleSheet.hairlineWidth },
});
