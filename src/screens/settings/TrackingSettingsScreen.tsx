import React, { useEffect, useState } from 'react';
import {
  Button,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import { ANI_LIST_TOKEN, aniListRequest } from '../../data/trackers/aniList';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

const pin = 'https://anilist.co/api/v2/oauth/pin';

export function TrackingSettingsScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { keyValueStore, secureStore } = useServices();
  const [client, setClient] = useState(
    () => keyValueStore.getString('anilist.client') ?? '',
  );
  const [token, setToken] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    secureStore.getSecret(ANI_LIST_TOKEN).then(result => {
      if (active && result.isOk() && result.value)
        setName(keyValueStore.getString('anilist.viewer') ?? 'AniList');
    });
    return () => {
      active = false;
    };
  }, [secureStore, keyValueStore]);
  const connect = async () => {
    setBusy(true);
    setError(false);
    try {
      const result = await aniListRequest<{ Viewer: { name: string } }>(
        '{Viewer{name}}',
        {},
        { token: token.trim() },
      );
      const saved = await secureStore.setSecret(ANI_LIST_TOKEN, token.trim());
      if (saved.isErr()) throw saved.error;
      keyValueStore.setString('anilist.viewer', result.Viewer.name);
      setName(result.Viewer.name);
      setToken('');
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.page}
    >
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        AniList
      </Text>
      {name ? (
        <>
          <Text style={{ color: colors.onSurface }}>
            {t('anilist_connected', { name })}
          </Text>
          <Button
            title={t('logout')}
            onPress={async () => {
              const result = await secureStore.deleteSecret(ANI_LIST_TOKEN);
              if (result.isOk()) {
                keyValueStore.delete('anilist.viewer');
                setName('');
              } else setError(true);
            }}
          />
        </>
      ) : (
        <>
          <Text style={{ color: colors.onSurfaceVariant }}>
            {t('anilist_pin_help')}
          </Text>
          <Text selectable style={{ color: colors.onSurface }}>
            {pin}
          </Text>
          <TextInput
            accessibilityLabel={t('anilist_client_id')}
            placeholder={t('anilist_client_id')}
            placeholderTextColor={colors.onSurfaceVariant}
            keyboardType="number-pad"
            value={client}
            onChangeText={setClient}
            style={[
              styles.field,
              {
                color: colors.onSurface,
                backgroundColor: colors.surfaceVariant,
              },
            ]}
          />
          <Button
            disabled={!/^\d+$/.test(client.trim())}
            title={t('anilist_authorize')}
            onPress={() => {
              keyValueStore.setString('anilist.client', client.trim());
              Linking.openURL(
                'https://anilist.co/api/v2/oauth/authorize?response_type=token&client_id=' +
                  client.trim() +
                  '&redirect_uri=' +
                  encodeURIComponent(pin),
              ).catch(() => setError(true));
            }}
          />
          <TextInput
            accessibilityLabel={t('anilist_token')}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            placeholder={t('anilist_token')}
            placeholderTextColor={colors.onSurfaceVariant}
            value={token}
            onChangeText={setToken}
            style={[
              styles.field,
              {
                color: colors.onSurface,
                backgroundColor: colors.surfaceVariant,
              },
            ]}
          />
          <Button
            title={t('anilist_connect')}
            disabled={!token.trim() || busy}
            onPress={connect}
          />
        </>
      )}
      {error ? (
        <Text accessibilityRole="alert" style={{ color: colors.onSurface }}>
          {t('anilist_error')}
        </Text>
      ) : null}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  page: {
    padding: Size.medium,
    gap: Size.medium,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  title: { fontSize: 22, fontWeight: '700' },
  field: {
    minHeight: 48,
    borderRadius: Size.medium,
    paddingHorizontal: Size.medium,
  },
});
