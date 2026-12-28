import React, { useEffect, useState } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import { ActionSheet } from '../../components/ActionSheet';
import { SearchBar } from '../../components/SearchBar';
import {
  LoadingView,
  ErrorBanner,
  EmptyState,
} from '../../components/StateViews';
import {
  mapMangaDtoToSummary,
  type MangaSummary,
} from '../../data/network/mangadex/mappers';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

export function DexLinkSheet({
  manga,
  linked,
  select,
  close,
}: {
  manga: MangaSummary;
  linked?: string;
  select: (id?: string) => void;
  close: () => void;
}) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { mangaDexClient } = useServices();
  const [query, setQuery] = useState(manga.title);
  const [search, setSearch] = useState({ term: manga.title });
  const [items, setItems] = useState<MangaSummary[] | null>();
  function submit() {
    if (query.trim()) setSearch({ term: query.trim() });
  }
  useEffect(() => {
    const task = new AbortController();
    setItems(undefined);
    async function load() {
      const result = await mangaDexClient.searchManga(
        {
          title: search.term,
          limit: 50,
          contentRating: ['safe', 'suggestive'],
        },
        task.signal,
      );
      if (task.signal.aborted) return;
      if (result.isErr()) {
        setItems(null);
        return;
      }
      const matches = result.value.data
        .filter(row =>
          ['safe', 'suggestive'].includes(row.attributes.contentRating ?? ''),
        )
        .map(row => mapMangaDtoToSummary(row));
      setItems(
        matches.sort(
          (a, b) =>
            Number(b.aniListId === manga.aniListId) -
            Number(a.aniListId === manga.aniListId),
        ),
      );
    }
    load().catch(() => {
      if (!task.signal.aborted) setItems(null);
    });
    return () => task.abort();
  }, [mangaDexClient, manga.aniListId, search]);
  return (
    <ActionSheet onClose={close}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: colors.onSurface }]}
      >
        {t('link_dex')}
      </Text>
      <Text style={{ color: colors.onSurfaceVariant }}>
        {t('dex_merge_hint')}
      </Text>
      {linked ? (
        <Pressable accessibilityRole="button" onPress={() => select()}>
          <Text style={{ color: colors.primary }}>{t('unlink_dex')}</Text>
        </Pressable>
      ) : null}
      <SearchBar
        value={query}
        onChangeText={setQuery}
        onSubmit={submit}
        placeholder={t('dex_search_hint')}
      />
      <ScrollView keyboardShouldPersistTaps="handled">
        {items === undefined ? (
          <LoadingView />
        ) : items === null ? (
          <ErrorBanner message={t('dex_link_error')} onRetry={submit} />
        ) : !items.length ? (
          <EmptyState title={t('no_results_found')} />
        ) : (
          items.map(item => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityState={{ selected: item.id === linked }}
              style={styles.row}
              onPress={() => select(item.id)}
            >
              {item.coverUrl ? (
                <Image source={{ uri: item.coverUrl }} style={styles.cover} />
              ) : null}
              <View style={styles.copy}>
                <Text style={{ color: colors.onSurface }}>{item.title}</Text>
                <Text style={{ color: colors.onSurfaceVariant }}>
                  {[
                    item.year,
                    ...item.authors,
                    item.id === linked ? t('merged') : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
            </Pressable>
          ))
        )}
      </ScrollView>
    </ActionSheet>
  );
}
const styles = StyleSheet.create({
  heading: { fontSize: 20, fontWeight: '600' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.medium,
    paddingVertical: Size.small,
  },
  cover: { width: 44, height: 62, borderRadius: Size.small },
  copy: { flex: 1, gap: Size.extraSmall },
});
