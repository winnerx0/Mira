import { RemoveLibrarySheet } from '../../components/RemoveLibrarySheet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import Share2 from 'lucide-react-native/icons/share-2';
import Search from 'lucide-react-native/icons/search';
import X from 'lucide-react-native/icons/x';
import ArrowDown from 'lucide-react-native/icons/arrow-down';
import ArrowUp from 'lucide-react-native/icons/arrow-up';
import ListFilter from 'lucide-react-native/icons/list-filter';
import Circle from 'lucide-react-native/icons/circle';
import CircleCheck from 'lucide-react-native/icons/circle-check';
import { useServices } from '../../app/ServiceContext';
import { SearchBar } from '../../components/SearchBar';
import {
  EmptyState,
  ErrorBanner,
  LoadingView,
} from '../../components/StateViews';
import { MdConstants } from '../../data/network/mangadex/constants';
import type { ChapterSummary } from '../../data/network/mangadex/mappers';
import type { RootStackParamList } from '../../navigation/types';
import { SurfaceTheme, useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { useRecents } from '../feed/recents';
import { MangaHeader } from './MangaHeader';
import { TrackingSheet } from './TrackingSheet';
import {
  selectChapters,
  quickReadChapter,
  type ChapterFilter,
} from './chapters';
import { useMangaDetailStore } from './mangaStore';

type Props = NativeStackScreenProps<RootStackParamList, 'MangaDetail'>;
export function MangaDetailScreen({ route, navigation }: Props) {
  const { mangaId } = route.params;
  const { t } = useTranslation();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const wide = width - left - right >= 840;
  const [removing, setRemoving] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [ascending, setAscending] = useState(false);
  const [filter, setFilter] = useState<ChapterFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const list = useRef<FlatList<ChapterSummary>>(null);
  const { mangaDexClient, mangaRepository, keyValueStore } = useServices();
  const [cover, setCover] = useState(() =>
    keyValueStore.getString('manga.cover.' + mangaId),
  );
  const palettes = theme.isDark
    ? ['#AACBFA', '#A8D6A5', '#F5BADE', '#F9C290']
    : ['#375D8D', '#3A6744', '#85466F', '#90511F'];
  const accent = cover
    ? palettes[
        Array.from(cover).reduce(
          (hash, char) => (hash * 31 + char.charCodeAt(0)) % 4294967296,
          0,
        ) % palettes.length
      ]
    : theme.colors.primary;
  const colors = {
    ...theme.colors,
    primary: accent,
    onPrimary: cover && theme.isDark ? '#172023' : theme.colors.onPrimary,
  };
  const {
    manga,
    chapters,
    readChapterIds,
    saving,
    saveError,
    isFavorite,
    isLoading,
    error,
    chaptersFailed,
    loadManga,
    toggleFavorite,
    toggleChapterRead,
  } = useMangaDetailStore();
  const read = useMemo(() => new Set(readChapterIds), [readChapterIds]);
  const visible = useMemo(
    () => selectChapters(chapters, read, filter, query, ascending),
    [chapters, read, filter, query, ascending],
  );
  const quick = useMemo(
    () => quickReadChapter(chapters, read),
    [chapters, read],
  );
  const reload = React.useCallback(() => {
    loadManga(
      mangaDexClient,
      mangaId,
      mangaRepository,
      undefined,
      keyValueStore,
    );
  }, [mangaDexClient, mangaId, mangaRepository, keyValueStore, loadManga]);
  useEffect(reload, [reload]);
  useEffect(() => {
    if (manga?.id === mangaId && !chaptersFailed)
      useRecents.getState().addChapters(manga, chapters);
  }, [manga, mangaId, chapters, chaptersFailed]);

  const cachedCover = cover || manga?.coverUrl;
  useEffect(() => {
    if (isFavorite && cachedCover) Image.prefetch(cachedCover).catch(() => {});
  }, [isFavorite, cachedCover]);

  const open = (chapter: ChapterSummary) =>
    navigation.navigate('Reader', {
      chapterId: chapter.id,
      mangaId,
      title: chapter.title,
    });
  const active = manga?.id === mangaId ? manga : null;
  const compact = collapsed || (!wide && searching) || !active;
  const SortIcon = ascending ? ArrowUp : ArrowDown;
  const SearchIcon = searching ? X : Search;
  const header = active ? (
    <MangaHeader
      key={mangaId}
      manga={active}
      cover={cover || active.coverUrl}
      onCover={url => {
        const key = 'manga.cover.' + mangaId;
        if (url === active.coverUrl) {
          keyValueStore.delete(key);
          setCover(undefined);
        } else {
          keyValueStore.setString(key, url);
          setCover(url);
        }
      }}
      wide={wide}
      favorite={isFavorite}
      saving={saving}
      saveError={saveError}
      quickRead={quick}
      onRead={() => {
        if (quick) open(quick.chapter);
      }}
      onFavorite={() =>
        isFavorite
          ? setRemoving(true)
          : toggleFavorite(mangaRepository, keyValueStore)
      }
      onTrack={() => setTracking(true)}
    />
  ) : null;
  const controls = (
    <View style={styles.controls}>
      {searching ? (
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder={t('search_chapter_hint')}
        />
      ) : null}
      <View style={styles.section}>
        <Text
          accessibilityRole="header"
          style={[styles.count, { color: colors.onSurface }]}
        >
          {t('chapters_plural', {
            count: visible.length,
            arg1: visible.length,
          })}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t(ascending ? 'newest_first' : 'oldest_first')}
          style={styles.icon}
          onPress={() => setAscending(!ascending)}
        >
          <SortIcon size={21} color={colors.primary} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('filter')}
          accessibilityState={{ expanded: filtersOpen }}
          style={[
            styles.icon,
            filter !== 'all' && { backgroundColor: colors.surfaceVariant },
          ]}
          onPress={() => setFiltersOpen(!filtersOpen)}
        >
          <ListFilter size={22} color={colors.primary} />
        </Pressable>
      </View>
      {filtersOpen ? (
        <View style={styles.filters}>
          {(['all', 'unread', 'read'] as const).map(option => (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: option === filter }}
              onPress={() => setFilter(option)}
              style={[
                styles.pill,
                {
                  backgroundColor:
                    option === filter ? colors.primary : colors.surfaceVariant,
                },
              ]}
            >
              <Text
                style={{
                  color:
                    option === filter ? colors.onPrimary : colors.onSurface,
                }}
              >
                {t(option)}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
  const toolbar = (
    <View
      style={[
        styles.bar,
        { paddingTop: top },
        compact && { backgroundColor: colors.surface },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('back')}
        style={[styles.icon, { backgroundColor: colors.surface }]}
        onPress={() => navigation.goBack()}
      >
        <ArrowLeft color={colors.onSurface} />
      </Pressable>
      <Text
        style={[styles.barTitle, { color: colors.onSurface }]}
        numberOfLines={1}
      >
        {compact ? route.params.title : ''}
      </Text>
      {active ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(searching ? 'close' : 'search_chapters')}
            style={[styles.icon, { backgroundColor: colors.surface }]}
            onPress={() => {
              setSearching(!searching);
              setQuery('');
              list.current?.scrollToOffset({ offset: 0, animated: false });
              if (!wide) setCollapsed(false);
            }}
          >
            <SearchIcon size={21} color={colors.onSurface} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('share')}
            style={[styles.icon, { backgroundColor: colors.surface }]}
            onPress={() =>
              Share.share({
                message: active.title + ' ' + MdConstants.baseUrl + active.url,
              })
            }
          >
            <Share2 size={21} color={colors.onSurface} />
          </Pressable>
        </>
      ) : null}
    </View>
  );
  const onScroll = (offset: number) => {
    const next = offset > 130;
    if (next !== collapsed) setCollapsed(next);
  };
  return (
    <SurfaceTheme colors={colors}>
      <View
        style={[
          styles.root,
          {
            backgroundColor: colors.surface,
            paddingLeft: left,
            paddingRight: right,
          },
        ]}
      >
        {removing && active ? (
          <RemoveLibrarySheet
            title={active.title}
            onClose={() => setRemoving(false)}
            onRemove={() => {
              setRemoving(false);
              toggleFavorite(mangaRepository, keyValueStore);
            }}
          />
        ) : null}
        {tracking && active ? (
          <TrackingSheet
            aniListId={active.aniListId}
            id={active.id}
            title={active.title}
            close={() => setTracking(false)}
          />
        ) : null}
        {wide || !active ? (
          <View style={[styles.pane, wide && styles.split]}>
            {!active || isLoading ? (
              <View style={[styles.pane, { paddingTop: top + 64 }]}>
                {error ? (
                  <ErrorBanner message={error} onRetry={reload} />
                ) : (
                  <LoadingView />
                )}
              </View>
            ) : wide ? (
              <ScrollView
                onScroll={e => onScroll(e.nativeEvent.contentOffset.y)}
                scrollEventThrottle={32}
                contentContainerStyle={{ paddingBottom: bottom }}
              >
                {header}
              </ScrollView>
            ) : null}
            {toolbar}
          </View>
        ) : null}
        {active && !isLoading ? (
          <View
            style={[
              styles.pane,
              wide && {
                borderLeftWidth: StyleSheet.hairlineWidth,
                borderLeftColor: colors.outline,
              },
              (wide || searching) && {
                paddingTop: top + (wide ? Size.small : 56),
              },
            ]}
          >
            {wide || searching ? controls : null}
            <FlatList
              ref={list}
              keyboardShouldPersistTaps="handled"
              data={visible}
              keyExtractor={item => item.id}
              onScroll={
                wide || searching
                  ? undefined
                  : e => onScroll(e.nativeEvent.contentOffset.y)
              }
              scrollEventThrottle={32}
              contentContainerStyle={{ paddingBottom: bottom + Size.large }}
              ListHeaderComponent={
                wide || searching ? undefined : (
                  <>
                    {header}
                    {controls}
                  </>
                )
              }
              ListEmptyComponent={
                chaptersFailed ? (
                  <ErrorBanner
                    message={t('chapter_list_error')}
                    onRetry={reload}
                  />
                ) : (
                  <EmptyState
                    title={t(
                      chapters.length
                        ? 'no_results_found'
                        : 'no_chapters_error',
                    )}
                  />
                )
              }
              renderItem={({ item, index }) => {
                const isRead = read.has(item.id);
                const Mark = isRead ? CircleCheck : Circle;
                const date = Date.parse(item.readableAt);
                return (
                  <View
                    style={[
                      styles.chapter,
                      {
                        backgroundColor: colors.surfaceVariant + '99',
                      },
                      index === 0 && styles.firstChapter,
                      index === visible.length - 1 && styles.lastChapter,
                    ]}
                  >
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => open(item)}
                      style={styles.chapterBody}
                    >
                      <Text
                        style={[
                          styles.chapterTitle,
                          {
                            color: isRead
                              ? colors.onSurfaceVariant
                              : colors.onSurface,
                          },
                          isRead && styles.read,
                        ]}
                      >
                        {item.title}
                      </Text>
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.meta,
                          { color: colors.onSurfaceVariant },
                        ]}
                      >
                        {[
                          Number.isFinite(date)
                            ? new Date(date).toLocaleDateString()
                            : null,
                          item.scanlator,
                        ]
                          .filter(Boolean)
                          .join('  ·  ')}
                      </Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={t(
                        isRead ? 'mark_as_unread' : 'mark_as_read',
                      )}
                      onPress={() => toggleChapterRead(item.id, keyValueStore)}
                      style={styles.icon}
                    >
                      <Mark size={21} color={colors.primary} />
                    </Pressable>
                  </View>
                );
              }}
            />
            {!wide ? toolbar : null}
          </View>
        ) : null}
      </View>
    </SurfaceTheme>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row' },
  pane: { flex: 1 },
  split: { maxWidth: 590 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Size.smedium,
    paddingBottom: Size.small,
    gap: Size.small,
  },
  barTitle: { flex: 1, fontSize: 17, fontWeight: '600' },
  icon: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  controls: { paddingBottom: Size.small },
  section: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: Size.medium,
    paddingRight: Size.smedium,
  },
  count: { fontSize: 18, fontWeight: '600', flex: 1 },
  filters: {
    flexDirection: 'row',
    gap: Size.small,
    paddingHorizontal: Size.medium,
    paddingVertical: Size.small,
  },
  pill: {
    alignItems: 'center',
    flex: 1,
    paddingVertical: Size.smedium,
    borderRadius: Size.large,
  },
  firstChapter: { borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  lastChapter: { borderBottomLeftRadius: 20, borderBottomRightRadius: 20 },
  chapter: {
    borderRadius: 5,
    marginHorizontal: Size.smedium,
    marginBottom: Size.tiny,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: Size.small,
  },
  chapterBody: {
    flex: 1,
    paddingHorizontal: Size.medium,
    paddingVertical: Size.medium,
    gap: Size.extraSmall,
  },
  chapterTitle: { fontSize: 15, fontWeight: '600' },
  read: { fontWeight: '400', opacity: 0.7 },
  meta: { fontSize: 12 },
});
