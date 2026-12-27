import { RemoveLibrarySheet } from '../../components/RemoveLibrarySheet';
import type { MangaRecord } from '../../data/database/repositories/mangaRepository';
import React, { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useServices } from '../../app/ServiceContext';
import { CollectionHeader } from '../../components/CollectionHeader';
import { MangaCard } from '../../components/MangaCard';
import {
  EmptyState,
  ErrorBanner,
  LoadingView,
} from '../../components/StateViews';
import type { RootStackParamList } from '../../navigation/types';
import { getGridColumns, useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { filterAndSortLibrary, useLibraryStore } from './libraryStore';

export function LibraryScreen() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const columns = getGridColumns(width);
  const [removing, setRemoving] = useState<MangaRecord>();
  const services = useServices();
  const { mangaRepository, categoryRepository, keyValueStore } = services;
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const items = useLibraryStore(state => state.items);
  const categories = useLibraryStore(state => state.categories);
  const selectedCategoryId = useLibraryStore(state => state.selectedCategoryId);
  const searchQuery = useLibraryStore(state => state.searchQuery);
  const sortMode = useLibraryStore(state => state.sortMode);
  const isLoading = useLibraryStore(state => state.isLoading);
  const refreshing = useLibraryStore(state => state.refreshing);
  const failedUpdates = useLibraryStore(state => state.failedUpdates);
  const refreshLibrary = useLibraryStore(state => state.refreshLibrary);
  const updateAll = () => refreshLibrary(services);
  const error = useLibraryStore(state => state.error);
  const setSearchQuery = useLibraryStore(state => state.setSearchQuery);
  const setSelectedCategoryId = useLibraryStore(
    state => state.setSelectedCategoryId,
  );
  const setSortMode = useLibraryStore(state => state.setSortMode);
  const loadLibrary = useLibraryStore(state => state.loadLibrary);

  const refresh = useCallback(() => {
    loadLibrary(mangaRepository, categoryRepository);
  }, [categoryRepository, loadLibrary, mangaRepository]);

  useFocusEffect(refresh);

  function getCoverUrl(item: MangaRecord) {
    return (
      keyValueStore.getString(
        'manga.cover.' + item.url.replace('/title/', ''),
      ) ||
      item.userCover ||
      item.thumbnailUrl
    );
  }

  const visibleItems = useMemo(
    () =>
      filterAndSortLibrary(items, searchQuery, sortMode, selectedCategoryId),
    [items, searchQuery, sortMode, selectedCategoryId],
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      {removing ? (
        <RemoveLibrarySheet
          title={removing.userTitle || removing.title}
          coverUrl={getCoverUrl(removing)}
          onClose={() => setRemoving(undefined)}
          onRemove={async () => {
            setRemoving(undefined);
            const result = await mangaRepository.setFavorite(
              removing.id,
              false,
            );
            if (result.isErr())
              Alert.alert(t('storage_error'), result.error.message);
            else {
              keyValueStore.delete(
                'library.cache.' + removing.url.replace('/title/', ''),
              );
              refresh();
            }
          }}
        />
      ) : null}
      <CollectionHeader
        title={t('library')}
        actionLabel={t('categories')}
        onAction={() => navigation.navigate('Categories')}
        query={searchQuery}
        onSearch={setSearchQuery}
        placeholder={t('search_library')}
      />
      <View style={styles.toolbar}>
        <Text style={[styles.heading, { color: colors.onSurface }]}>
          {categories.find(c => c.id === selectedCategoryId)?.name ?? t('all')}{' '}
          · {visibleItems.length}
        </Text>
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => setSortMode(sortMode === 'title' ? 'recent' : 'title')}
        >
          <Text style={[styles.chipText, { color: colors.onSurfaceVariant }]}>
            {sortMode === 'title'
              ? t('title') + ' ↑'
              : t('recently_added') + ' ↓'}
          </Text>
        </Pressable>
      </View>
      {categories.length > 0 ? (
        <View style={styles.categoryRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => setSelectedCategoryId(null)}
            style={[
              styles.chip,
              {
                borderColor: colors.outline,
                backgroundColor:
                  selectedCategoryId === null ? colors.primary : colors.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color:
                    selectedCategoryId === null
                      ? colors.onPrimary
                      : colors.onSurface,
                },
              ]}
            >
              {t('all')}
            </Text>
          </Pressable>
          {categories.map(category => {
            const active = selectedCategoryId === category.id;
            return (
              <Pressable
                key={category.id}
                accessibilityRole="button"
                onPress={() => setSelectedCategoryId(category.id)}
                style={[
                  styles.chip,
                  {
                    borderColor: colors.outline,
                    backgroundColor: active ? colors.primary : colors.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.onPrimary : colors.onSurface },
                  ]}
                >
                  {category.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {error ? (
        <ErrorBanner message={error} onRetry={updateAll} />
      ) : failedUpdates ? (
        <ErrorBanner
          message={t('library_refresh_failed', { count: failedUpdates })}
          onRetry={updateAll}
          retryLabel={t('retry')}
        />
      ) : null}

      {isLoading && !items.length ? (
        <LoadingView />
      ) : (
        <FlatList
          key={`library-grid-${columns}`}
          data={visibleItems}
          numColumns={columns}
          refreshing={refreshing}
          onRefresh={updateAll}
          ListEmptyComponent={
            <EmptyState
              title={
                items.length
                  ? t('no_results_found')
                  : t('library_is_empty', {
                      defaultValue: 'Your library is empty',
                    })
              }
              subtitle={items.length ? undefined : t('browse_library_hint')}
            />
          }
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <View style={[styles.cell, { width: `${100 / columns}%` }]}>
              <MangaCard
                title={item.userTitle || item.title}
                coverUrl={getCoverUrl(item)}
                onLongPress={() => setRemoving(item)}
                onPress={() =>
                  navigation.navigate('MangaDetail', {
                    mangaId: item.url.replace('/title/', ''),
                    title: item.userTitle || item.title,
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
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Size.small,
    gap: Size.small,
  },
  heading: { flex: 1, fontSize: 17, fontWeight: '600', marginLeft: Size.small },
  categoryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Size.small,
    paddingBottom: Size.small,
    gap: Size.small,
  },
  chip: {
    borderWidth: 1,
    borderRadius: Size.large,
    paddingHorizontal: Size.smedium,
    paddingVertical: Size.extraSmall + 2,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  cell: { flexDirection: 'row' },
  grid: {
    flexGrow: 1,
    paddingHorizontal: Size.small,
  },
});
