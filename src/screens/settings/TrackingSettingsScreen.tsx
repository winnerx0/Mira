import React, { useEffect, useState } from 'react';
import { Button, Linking, ScrollView, StyleSheet, Text } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import {
  cancelAniListLogin,
  getAniListScoreScale,
  getAniListViewer,
  logoutAniList,
  startAniListLogin,
} from '../../data/trackers/aniListAuth';
import type { RootStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

export function TrackingSettingsScreen({
  route,
}: NativeStackScreenProps<RootStackParamList, 'TrackingSettings'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const services = useServices();
  const [name, setName] = useState('');
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  useEffect(() => {
    let active = true;
    setError(route.params?.login === 'failed');
    getAniListViewer(services)
      .then(value => {
        if (active) setName(value);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [services, route.params]);

  async function toggleLogin() {
    setBusy(true);
    setError(false);
    try {
      if (name) {
        await logoutAniList(services);
        setName('');
      } else {
        await Linking.openURL(startAniListLogin(services));
      }
    } catch {
      cancelAniListLogin(services);
      setError(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <ScrollView
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.page}
    >
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        {t('anilist')}
      </Text>
      {name ? (
        <>
          <Text style={{ color: colors.onSurface }}>
            {t('anilist_connected', { name })}
          </Text>
          {services.keyValueStore.getString('anilist.scoreFormat') ? (
            <Text style={{ color: colors.onSurfaceVariant }}>
              {t('anilist_score_scale', {
                max: getAniListScoreScale(services),
              })}
            </Text>
          ) : null}
        </>
      ) : null}
      <Button
        disabled={busy}
        title={name ? t('logout') : t('anilist_authorize')}
        onPress={toggleLogin}
      />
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
});
