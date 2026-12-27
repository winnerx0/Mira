import React, { useCallback, useEffect } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useServices } from '../../app/ServiceContext';
import { CollectionHeader } from '../../components/CollectionHeader';
import Flame from 'lucide-react-native/icons/flame';
import Clock from 'lucide-react-native/icons/clock';
import Search from 'lucide-react-native/icons/search';
import { MangaCard } from '../../components/MangaCard';
import {
  EmptyState,
  ErrorBanner,
  LoadingView,
} from '../../components/StateViews';
import type { RootStackParamList } from '../../navigation/types';
import { getGridColumns, useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { type BrowseMode, useBrowseStore } from './browseStore';

const MODE_LABELS: Record<BrowseMode, string> = {
  popular: 'browse_popular',
  recent: 'browse_recent',
  search: 'search',
};

export function BrowseScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const columns = getGridColumns(width);
  const { mangaDexClient } = useServices();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const mode = useBrowseStore(state => state.mode);
  const query = useBrowseStore(state => state.query);
  const results = useBrowseStore(state => state.results);
  const isLoading = useBrowseStore(state => state.isLoading);
  const error = useBrowseStore(state => state.error);
  const setQuery = useBrowseStore(state => state.setQuery);
  const load = useBrowseStore(state => state.load);

  const loadCurrent = useCallback(
    (nextMode?: BrowseMode, nextQuery?: string) => {
      load(mangaDexClient, nextMode, nextQuery);
    },
    [load, mangaDexClient],
  );

  useEffect(() => {
    loadCurrent('popular');
  }, [loadCurrent]);

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <CollectionHeader
        title={t('browse')}
        query={query}
        onSearch={setQuery}
        placeholder={t('browse_search')}
        onSubmit={() => loadCurrent('search', query)}
      />
      <View style={styles.modeRow}>
        {(['popular', 'recent', 'search'] as const).map(item => {
          const active = mode === item;
          const Icon = { popular: Flame, recent: Clock, search: Search }[item];
          return (
            <Pressable
              key={item}
              accessibilityRole="button"
              onPress={() => loadCurrent(item)}
              style={[
                styles.modeChip,
                {
                  borderColor: colors.outline,
                  backgroundColor: active ? colors.primary : colors.surface,
                },
              ]}
            >
              <Icon
                size={16}
                color={active ? colors.onPrimary : colors.onSurface}
              />
              <Text
                style={[
                  styles.modeText,
                  { color: active ? colors.onPrimary : colors.onSurface },
                ]}
              >
                {t(MODE_LABELS[item])}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {error ? (
        <ErrorBanner message={error} onRetry={() => loadCurrent(mode, query)} />
      ) : null}

      {isLoading ? (
        <LoadingView label="Loading from MangaDex..." />
      ) : results.length === 0 ? (
        <EmptyState title="No results found" />
      ) : (
        <FlatList
          key={`browse-grid-${columns}`}
          data={results}
          numColumns={columns}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <View style={[styles.cell, { width: `${100 / columns}%` }]}>
              <MangaCard
                title={item.title}
                coverUrl={item.coverUrl}
                onPress={() =>
                  navigation.navigate('MangaDetail', {
                    mangaId: item.id,
                    title: item.title,
                  })
                }
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  cell: { flexDirection: 'row' },
  modeRow: {
    flexDirection: 'row',
    paddingHorizontal: Size.small,
    paddingBottom: Size.small,
    gap: Size.small,
  },
  modeChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Size.extraSmall,
    minHeight: 42,
    borderRadius: Size.large,
    paddingHorizontal: Size.extraSmall,
    paddingVertical: Size.extraSmall + 2,
  },
  modeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  grid: {
    padding: Size.extraSmall,
  },
});
