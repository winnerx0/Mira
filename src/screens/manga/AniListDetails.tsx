import React, { useEffect, useState } from 'react';
import {
  Image,
  ScrollView,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import {
  loadAniListManga,
  type AniListManga,
  type AniListPerson,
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
        <>
          <Text
            accessibilityRole="header"
            style={[styles.heading, { color: colors.onSurface }]}
          >
            {t('manga_staff')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rows}
          >
            {details.staff.edges.map(({ node, role }) => (
              <PersonCard
                key={node.id + '-' + role}
                person={node}
                role={role}
              />
            ))}
          </ScrollView>
        </>
      ) : null}
      {details.characters.nodes.length ? (
        <>
          <Text
            accessibilityRole="header"
            style={[styles.heading, { color: colors.onSurface }]}
          >
            {t('manga_characters')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.rows}
          >
            {details.characters.nodes.map(person => (
              <PersonCard key={person.id} person={person} />
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

function PersonCard({
  person,
  role,
}: {
  person: AniListPerson;
  role?: string;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  const name = person.name.full || t('unknown');
  const uri = person.image?.medium;
  return (
    <View style={styles.card}>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={[styles.portrait, { backgroundColor: colors.surfaceVariant }]}
          onError={() => setFailed(true)}
          accessible={false}
        />
      ) : (
        <View
          accessible={false}
          style={[styles.portrait, { backgroundColor: colors.surfaceVariant }]}
        >
          <Text style={[styles.initial, { color: colors.primary }]}>
            {Array.from(name)[0]}
          </Text>
        </View>
      )}
      <View style={styles.copy}>
        <Text style={[styles.name, { color: colors.onSurface }]}>{name}</Text>
        {role ? (
          <Text style={[styles.role, { color: colors.onSurfaceVariant }]}>
            {role}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: Size.small },
  title: { fontSize: 16, fontWeight: '600' },
  rows: { gap: Size.smedium, paddingBottom: Size.small },
  heading: { fontSize: 15, fontWeight: '600', marginTop: Size.extraSmall },
  card: { width: 96, alignItems: 'center', gap: Size.small },
  portrait: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initial: { fontSize: 22, fontWeight: '600' },
  copy: { width: '100%', gap: Size.extraSmall },
  name: { textAlign: 'center', fontSize: 14, fontWeight: '500' },
  role: { textAlign: 'center', fontSize: 12 },
});
