import React, { useEffect, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  loadAniListManga,
  type AniListManga,
} from '../../data/trackers/aniList';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

export function AniListDetails({ id, title }: { id?: number; title: string }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [details, setDetails] = useState<AniListManga | null>(null);
  useEffect(() => {
    const job = new AbortController();
    loadAniListManga(id, title, job.signal)
      .then(value => {
        if (!job.signal.aborted) setDetails(value);
      })
      .catch(() => {});
    return () => job.abort();
  }, [id, title]);
  if (!details) return null;
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(details.siteUrl)}
      >
        <Text style={[styles.title, { color: colors.primary }]}>
          AniList
          {details.averageScore != null
            ? ' · ' + details.averageScore + '%'
            : ''}
        </Text>
      </Pressable>
      {details.staff.edges.length ? (
        <Text style={{ color: colors.onSurfaceVariant }}>
          {details.staff.edges
            .map(({ node, role }) => node.name.full + ' (' + role + ')')
            .join(' · ')}
        </Text>
      ) : null}
      {details.characters.nodes.length ? (
        <>
          <Text style={[styles.title, { color: colors.onSurface }]}>
            {t('manga_characters')}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }}>
            {details.characters.nodes
              .map(character => character.name.full)
              .join(' · ')}
          </Text>
        </>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  section: { gap: Size.small },
  title: { fontSize: 16, fontWeight: '600' },
});
