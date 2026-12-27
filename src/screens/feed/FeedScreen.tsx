import { formatDisplayDate } from '../../i18n/displayDate';
import React, { useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { CollectionHeader } from '../../components/CollectionHeader';
import { EmptyState } from '../../components/StateViews';
import type { RootStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { selectRecents, useRecents } from './recents';

const tabs = ['grouped', 'all', 'history', 'updates'] as const;
export function FeedScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [tab, setTab] = useState<(typeof tabs)[number]>('all');
  const [query, setQuery] = useState('');
  const entries = selectRecents(useRecents(), tab, query);
  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <CollectionHeader
        title={t('recents')}
        query={query}
        onSearch={setQuery}
        placeholder={t('search_recents')}
      />
      <View style={styles.tabs}>
        {tabs.map(key => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: key === tab }}
            onPress={() => setTab(key)}
            style={[
              styles.tab,
              key === tab && { backgroundColor: colors.surfaceVariant },
            ]}
          >
            <Text
              style={{
                color: key === tab ? colors.primary : colors.onSurfaceVariant,
              }}
            >
              {t(key)}
            </Text>
          </Pressable>
        ))}
      </View>
      {entries.length ? (
        <FlatList
          data={entries}
          keyExtractor={item => item.id}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="button"
              style={[styles.row, { borderBottomColor: colors.surfaceVariant }]}
              onPress={() =>
                tab === 'grouped'
                  ? navigation.navigate('MangaDetail', {
                      mangaId: item.mangaId,
                      title: item.series,
                    })
                  : navigation.navigate('Reader', {
                      chapterId: item.id,
                      mangaId: item.mangaId,
                      title: item.title,
                    })
              }
            >
              <Image
                source={{ uri: item.cover, cache: 'force-cache' }}
                style={styles.cover}
              />
              <View style={styles.container}>
                <Text
                  numberOfLines={1}
                  style={[styles.title, { color: colors.onSurface }]}
                >
                  {item.title}
                </Text>
                <Text
                  numberOfLines={1}
                  style={{ color: colors.onSurfaceVariant }}
                >
                  {item.series}
                </Text>
                {item.time > 0 ? (
                  <Text
                    style={[styles.date, { color: colors.onSurfaceVariant }]}
                  >
                    {formatDisplayDate(item.time, i18n.language, t)}
                  </Text>
                ) : null}
              </View>
              <Text style={[styles.arrow, { color: colors.primary }]}>›</Text>
            </Pressable>
          )}
        />
      ) : (
        <EmptyState
          title={t(
            query.trim()
              ? 'no_results_found'
              : tab === 'history'
              ? 'no_recently_read_manga'
              : tab === 'updates'
              ? 'no_new_updates_available'
              : 'no_recent_chapters',
          )}
        />
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: Size.medium,
    marginBottom: Size.small,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: Size.smedium,
    borderRadius: Size.large,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.smedium,
    paddingHorizontal: Size.medium,
    paddingVertical: Size.small,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cover: { width: 48, height: 66, borderRadius: Size.small },
  title: { fontSize: 15, fontWeight: '600' },
  date: { fontSize: 12, marginTop: Size.extraSmall },
  arrow: { fontSize: 26 },
});
