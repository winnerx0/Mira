import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import {
  decodeLibraryBackup,
  exportLibraryBackup,
  importLibraryBackup,
} from '../../data/backup/libraryBackup';
import { pickBackupFile, saveBackupFile } from '../../data/backup/backupFiles';
import {
  createMangaDexLibrarySync,
  type PersonalLogin,
} from '../../data/network/mangadex/librarySync';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { useRecents } from '../feed/recents';
import { SettingsButton } from './SettingsButton';

const blankLogin: PersonalLogin = {
  clientId: '',
  clientSecret: '',
  username: '',
  password: '',
};

export function LibraryDataScreen() {
  const services = useServices();
  const sync = useMemo(() => createMangaDexLibrarySync(services), [services]);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [login, setLogin] = useState(blankLogin);
  const pending = useRef(false);

  useEffect(() => {
    let active = true;
    sync
      .connected()
      .then(value => {
        if (active) setConnected(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [sync]);

  async function run(label: string, action: () => Promise<string | undefined>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(label);
    setNotice('');
    try {
      setNotice((await action()) ?? '');
    } catch {
      setNotice(t('mira_library_operation_failed', { operation: t(label) }));
    } finally {
      setConnected(await sync.connected().catch(() => false));
      setBusy('');
      pending.current = false;
    }
  }

  async function importBackup() {
    const bytes = await pickBackupFile();
    if (!bytes) return;
    const result = await importLibraryBackup(
      services,
      decodeLibraryBackup(bytes),
    );
    useRecents.setState(state => {
      const history = new Map(state.history.map(item => [item.id, item]));
      for (const item of result.history) {
        if ((history.get(item.id)?.time ?? 0) < item.time)
          history.set(item.id, item);
      }
      return {
        history: [...history.values()]
          .sort((a, b) => b.time - a.time)
          .slice(0, 100),
      };
    });
    return t('mira_backup_import_result', {
      added: result.added,
      skipped: result.skipped,
    });
  }

  const description = { color: colors.onSurfaceVariant };

  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={[styles.card, { backgroundColor: colors.surfaceVariant }]}>
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: colors.onSurface }]}
        >
          {t('mira_backups')}
        </Text>
        <Text style={description}>{t('mira_backup_summary')}</Text>
        <SettingsButton
          label={t('mira_backup_export')}
          disabled={!!busy}
          onPress={() =>
            run('mira_backup_export', async () => {
              const bytes = await exportLibraryBackup(
                services,
                useRecents.getState().history,
              );
              if (await saveBackupFile(bytes)) return t('mira_backup_exported');
            })
          }
        />
        <SettingsButton
          label={t('mira_backup_import')}
          disabled={!!busy}
          onPress={() => run('mira_backup_import', importBackup)}
        />
      </View>

      <View style={[styles.card, { backgroundColor: colors.surfaceVariant }]}>
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: colors.onSurface }]}
        >
          {t('mira_mangadex_sync')}
        </Text>
        <Text style={description}>
          {t(
            connected
              ? 'mira_mangadex_sync_summary'
              : 'mira_mangadex_connect_summary',
          )}
        </Text>
        {connected ? (
          <>
            <SettingsButton
              label={t('mira_mangadex_pull')}
              disabled={!!busy}
              onPress={() =>
                run('mira_mangadex_pull', async () =>
                  t('mira_mangadex_sync_result', { count: await sync.pull() }),
                )
              }
            />
            <SettingsButton
              label={t('mira_mangadex_push')}
              disabled={!!busy}
              onPress={() =>
                run('mira_mangadex_push', async () =>
                  t('mira_mangadex_sync_result', { count: await sync.push() }),
                )
              }
            />
            <SettingsButton
              label={t('logout')}
              disabled={!!busy}
              onPress={() =>
                run('logout', async () => {
                  await sync.signOut();
                  return undefined;
                })
              }
            />
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="link"
              style={styles.help}
              onPress={() =>
                Linking.openURL(
                  'https://api.mangadex.org/docs/02-authentication/personal-clients/',
                )
              }
            >
              <Text style={{ color: colors.primary }}>
                {t('mira_mangadex_client_help')}
              </Text>
            </Pressable>
            {(
              [
                { key: 'username', label: 'username', secret: false },
                { key: 'password', label: 'password', secret: true },
                {
                  key: 'clientId',
                  label: 'mira_mangadex_client_id',
                  secret: false,
                },
                {
                  key: 'clientSecret',
                  label: 'mira_mangadex_client_secret',
                  secret: true,
                },
              ] as const
            ).map(field => (
              <TextInput
                key={field.key}
                accessibilityLabel={t(field.label)}
                placeholder={t(field.label)}
                placeholderTextColor={colors.onSurfaceVariant}
                value={login[field.key]}
                onChangeText={value =>
                  setLogin(current => ({ ...current, [field.key]: value }))
                }
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
                secureTextEntry={field.secret}
                style={[
                  styles.input,
                  {
                    color: colors.onSurface,
                    backgroundColor: colors.surface,
                    borderColor: colors.outline,
                  },
                ]}
              />
            ))}
            <SettingsButton
              label={t('mira_mangadex_connect')}
              disabled={
                !!busy ||
                !Object.values(login).every(value => value.trim().length > 0)
              }
              onPress={() => {
                const submitted = login;
                setLogin(current => ({
                  ...current,
                  password: '',
                  clientSecret: '',
                }));
                run('mira_mangadex_connect', async () => {
                  await sync.signIn(submitted);
                  setLogin(blankLogin);
                  return t('mira_mangadex_connected');
                });
              }}
            />
          </>
        )}
      </View>
      {busy || notice ? (
        <Text
          accessibilityLiveRegion="polite"
          style={[styles.status, description]}
        >
          {busy ? t('mira_library_working', { operation: t(busy) }) : notice}
        </Text>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Size.medium,
    gap: Size.medium,
  },
  card: { padding: Size.medium, borderRadius: Size.large, gap: Size.small },
  heading: { fontSize: 17, fontWeight: '600' },
  help: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  input: {
    minHeight: 44,
    paddingHorizontal: Size.smedium,
    borderRadius: Size.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  status: { paddingHorizontal: Size.small },
});
