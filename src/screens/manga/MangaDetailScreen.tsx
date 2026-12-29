import { dexLinkKey, isAniList } from '../../data/trackers/aniListCatalog';
import { formatDisplayDate } from '../../i18n/displayDate';
import { ActionSheet } from '../../components/ActionSheet';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  RefreshControl,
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
import Download from 'lucide-react-native/icons/download';
import EllipsisVertical from 'lucide-react-native/icons/ellipsis-vertical';
import Clock3 from 'lucide-react-native/icons/clock-3';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import { canDownloadChapter } from '../../reader/chapterPages';
import { useDownloadStore } from '../../data/downloads/downloadStore';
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
import {
  loadMergeSource,
  readMergeSources,
  sourceKey,
  type LinkedSource,
} from '../../data/sources/merged/mergeSources';
import { MERGE_TYPES } from '../../domain/models/enums';
import { MergeSourceSheet } from './MergeSourceSheet';
import { MangaHeader } from './MangaHeader';
import { TrackingSheet } from './TrackingSheet';
import { ChapterMenu, type ChapterSelection } from './ChapterMenu';
import {
  chapterSources,
  previousChapters,
  selectChapters,
  quickReadChapter,
  type ChapterFilter,
} from './chapters';
import { useMangaDetailStore } from './mangaStore';

type Props = NativeStackScreenProps<RootStackParamList, 'MangaDetail'>;
export function MangaDetailScreen({ route, navigation }: Props) {
  return (
    <MangaDetail
      key={route.params.mangaId}
      route={route}
      navigation={navigation}
    />
  );
}

function MangaDetail({ route, navigation }: Props) {
  const { mangaId } = route.params;
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const { width } = useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const wide = width - left - right >= 840;
  const [tracking, setTracking] = useState(false);
  const [ascending, setAscending] = useState(false);
  const [filter, setFilter] = useState<ChapterFilter>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [selection, setSelection] = useState<ChapterSelection>();
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const list = useRef<FlatList<ChapterSummary>>(null);
  const { mangaDexClient, mangaRepository, keyValueStore, offlineDownloads } =
    useServices();
  const downloads = useDownloadStore(state => state.queue);
  const mergeKey = 'manga.merge.sources.' + mangaId;
  const legacyMergeKey = 'manga.merge.weebcentral.' + mangaId;
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSources, setMergeSources] = useState(() =>
    readMergeSources(
      keyValueStore.getString(mergeKey),
      keyValueStore.getString(legacyMergeKey),
    ),
  );
  const [mergeResults, setMergeResults] = useState<
    Record<string, { chapters: ChapterSummary[]; failed: boolean }>
  >({});
  const [mergeRequest, setMergeRequest] = useState(0);
  function toggleMergeSource(source: LinkedSource) {
    const current = readMergeSources(
      keyValueStore.getString(mergeKey),
      keyValueStore.getString(legacyMergeKey),
    );
    const key = sourceKey(source);
    const next = current.some(item => sourceKey(item) === key)
      ? current.filter(item => sourceKey(item) !== key)
      : [...current, source];
    keyValueStore.setString(mergeKey, JSON.stringify(next));
    setMergeSources(next);
  }
  useEffect(() => {
    const controller = new AbortController();
    for (const source of mergeSources) {
      const key = sourceKey(source);
      loadMergeSource(source, controller.signal).then(
        chapters => {
          if (!controller.signal.aborted) {
            setMergeResults(results => ({
              ...results,
              [key]: { chapters, failed: false },
            }));
          }
        },
        () => {
          if (!controller.signal.aborted) {
            setMergeResults(results => ({
              ...results,
              [key]: { chapters: results[key]?.chapters ?? [], failed: true },
            }));
          }
        },
      );
    }
    return () => controller.abort();
  }, [mergeSources, mergeRequest]);
  const mergeChapters = useMemo(
    () => [
      ...new Map(
        mergeSources
          .flatMap(source => mergeResults[sourceKey(source)]?.chapters ?? [])
          .map(chapter => [chapter.id, chapter]),
      ).values(),
    ],
    [mergeResults, mergeSources],
  );
  const failedSources = mergeSources.filter(
    source => mergeResults[sourceKey(source)]?.failed,
  );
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
    refreshing,
    refreshFailed,
    error,
    chaptersFailed,
    loadManga,
    toggleFavorite,
    setChaptersRead,
  } = useMangaDetailStore();
  const allChapters = useMemo(() => {
    if (!mergeChapters.length) return chapters;
    return [...chapters, ...mergeChapters].sort((a, b) => {
      const first = a.chapter ? Number(a.chapter) : -Infinity;
      const second = b.chapter ? Number(b.chapter) : -Infinity;
      return first === second ? 0 : second - first;
    });
  }, [chapters, mergeChapters]);
  const [blocked, setBlocked] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const sources = new Set(allChapters.flatMap(chapterSources));
    setBlocked(
      new Set(
        [...sources].filter(name =>
          keyValueStore.getBoolean('scanlator.blocked.' + name),
        ),
      ),
    );
  }, [allChapters, keyValueStore]);
  function blockSource(name: string, block: boolean) {
    keyValueStore.setBoolean('scanlator.blocked.' + name, block);
    const next = new Set(blocked);
    if (block) next.add(name);
    else next.delete(name);
    setBlocked(next);
    setSelection(undefined);
  }
  const available = useMemo(
    () =>
      blocked.size
        ? allChapters.filter(
            chapter => !chapterSources(chapter).some(name => blocked.has(name)),
          )
        : allChapters,
    [allChapters, blocked],
  );
  const read = useMemo(
    () =>
      new Set([
        ...readChapterIds,
        ...mergeChapters
          .filter(chapter =>
            keyValueStore.getBoolean('chapter.read.' + chapter.id),
          )
          .map(chapter => chapter.id),
      ]),
    [keyValueStore, mergeChapters, readChapterIds],
  );
  const visible = useMemo(
    () => selectChapters(available, read, filter, query, ascending),
    [available, read, filter, query, ascending],
  );
  const quick = useMemo(
    () => quickReadChapter(available, read),
    [available, read],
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
  const refresh = () => {
    setMergeRequest(current => current + 1);
    loadManga(
      mangaDexClient,
      mangaId,
      mangaRepository,
      undefined,
      keyValueStore,
      true,
    );
  };
  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      progressViewOffset={top + 56}
      tintColor={colors.primary}
      colors={[colors.primary]}
    />
  );
  useEffect(() => {
    if (manga?.id === mangaId && (!chaptersFailed || allChapters.length))
      useRecents.getState().addChapters(manga, allChapters);
  }, [manga, mangaId, allChapters, chaptersFailed]);

  const cachedCover = cover || manga?.coverUrl;
  useEffect(() => {
    if (isFavorite && cachedCover) Image.prefetch(cachedCover).catch(() => {});
  }, [isFavorite, cachedCover]);

  const open = (chapter: ChapterSummary) => {
    navigation.navigate('Reader', {
      chapterId: chapter.id,
      mangaId,
      title: chapter.title,
    });
  };
  const active = manga?.id === mangaId ? manga : null;
  const downloadStatuses = useMemo(
    () =>
      new Map(
        downloads
          .filter(item => item.mangaId === mangaId)
          .map(item => [item.chapterId, item.status]),
      ),
    [downloads, mangaId],
  );
  function download(chapter: ChapterSummary) {
    if (!active) return;
    offlineDownloads?.enqueue({
      chapterId: chapter.id,
      mangaId,
      mangaTitle: active.title,
      chapterTitle: chapter.title,
    });
  }
  const canDownload = (chapter: ChapterSummary) =>
    !chapter.isUnavailable && canDownloadChapter(chapter.id);
  const [downloadsMenu, setDownloadsMenu] = useState(false);
  const allDownloads = offlineDownloads
    ? allChapters.filter(
        chapter =>
          canDownload(chapter) &&
          (!downloadStatuses.has(chapter.id) ||
            downloadStatuses.get(chapter.id) === 'error'),
      )
    : [];
  const unreadDownloads = allDownloads.filter(chapter => !read.has(chapter.id));
  function queueChapters(batch: readonly ChapterSummary[]) {
    setDownloadsMenu(false);
    batch.forEach(download);
    navigation.navigate('Downloads');
  }
  const selectedStatus =
    selection && downloadStatuses.get(selection.chapter.id);
  const downloadAction =
    selection && offlineDownloads && canDownload(selection.chapter)
      ? selectedStatus && selectedStatus !== 'error'
        ? {
            label: t('downloads'),
            run: () => {
              setSelection(undefined);
              navigation.navigate('Downloads');
            },
          }
        : {
            label: t(selectedStatus === 'error' ? 'retry' : 'download'),
            run: () => {
              download(selection.chapter);
              setSelection(undefined);
            },
          }
      : undefined;
  const compact = collapsed || (!wide && searching) || !active;
  const SortIcon = ascending ? ArrowUp : ArrowDown;
  const SearchIcon = searching ? X : Search;
  const header = active ? (
    <MangaHeader
      key={mangaId}
      onReload={reload}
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
      onFavorite={() => toggleFavorite(mangaRepository)}
      onTrack={() => setTracking(true)}
      merged={mergeSources.length > 0}
      onMerge={() => setMergeOpen(true)}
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
          onPress={() => setFiltersOpen(true)}
        >
          <ListFilter size={22} color={colors.primary} />
        </Pressable>
      </View>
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
                message:
                  active.title +
                  ' ' +
                  (mangaId.startsWith('anilist-')
                    ? 'https://anilist.co/manga/' + mangaId.slice(8)
                    : MdConstants.baseUrl + active.url),
              })
            }
          >
            <Share2 size={21} color={colors.onSurface} />
          </Pressable>
          {offlineDownloads ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('offline_download_options')}
              accessibilityState={{ expanded: downloadsMenu }}
              style={[styles.icon, { backgroundColor: colors.surface }]}
              onPress={() => setDownloadsMenu(true)}
            >
              <EllipsisVertical size={21} color={colors.onSurface} />
            </Pressable>
          ) : null}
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
        {downloadsMenu && active ? (
          <Modal
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setDownloadsMenu(false)}
          >
            <Pressable
              accessible={false}
              style={StyleSheet.absoluteFill}
              onPress={() => setDownloadsMenu(false)}
            />
            <View
              style={[
                styles.downloadMenu,
                {
                  top: top + 48,
                  right: right + Size.smedium,
                  backgroundColor: colors.surface,
                  borderColor: colors.outline,
                },
              ]}
            >
              {[
                { label: 'offline_download_all', batch: allDownloads },
                { label: 'download_unread', batch: unreadDownloads },
              ].map(({ label, batch }) => (
                <Pressable
                  key={label}
                  accessibilityRole="menuitem"
                  accessibilityState={{ disabled: !batch.length }}
                  disabled={!batch.length}
                  onPress={() => queueChapters(batch)}
                  style={styles.downloadMenuRow}
                >
                  <Text
                    style={{
                      color: batch.length
                        ? colors.onSurface
                        : colors.onSurfaceVariant,
                    }}
                  >
                    {t(label)}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="menuitem"
                style={styles.downloadMenuRow}
                onPress={() => queueChapters([])}
              >
                <Text style={{ color: colors.onSurface }}>
                  {t('downloads')}
                </Text>
              </Pressable>
            </View>
          </Modal>
        ) : null}
        {mergeOpen && active ? (
          <MergeSourceSheet
            title={active.title}
            alternateTitles={active.alternateTitles}
            sources={mergeSources}
            onToggle={toggleMergeSource}
            onClose={() => setMergeOpen(false)}
          />
        ) : null}
        {selection && active ? (
          <ChapterMenu
            selection={selection}
            downloadAction={downloadAction}
            onClose={() => setSelection(undefined)}
            onBlock={name => blockSource(name, true)}
            onMarkPrevious={value => {
              const previous = previousChapters(
                visible,
                selection.chapter.id,
                ascending,
              );
              setChaptersRead(
                previous.map(chapter => chapter.id),
                value,
                keyValueStore,
              );
              setSelection(undefined);
            }}
          />
        ) : null}
        {filtersOpen ? (
          <ActionSheet onClose={() => setFiltersOpen(false)}>
            <Text
              accessibilityRole="header"
              style={[styles.sheetTitle, { color: colors.onSurface }]}
            >
              {t('filter_chapters')}
            </Text>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.filters}
            >
              {(['all', 'unread', 'read'] as const).map(option => (
                <Pressable
                  key={option}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: option === filter }}
                  onPress={() => {
                    setFilter(option);
                    setFiltersOpen(false);
                  }}
                  style={[
                    styles.pill,
                    {
                      backgroundColor:
                        option === filter
                          ? colors.primary
                          : colors.surfaceVariant,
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
              {[...blocked].map(name => (
                <Pressable
                  key={name}
                  accessibilityRole="button"
                  style={styles.pill}
                  onPress={() => blockSource(name, false)}
                >
                  <Text style={{ color: colors.primary }}>
                    {t('unblock_scanlator_named', { name })}
                  </Text>
                </Pressable>
              ))}
              <Pressable
                accessibilityRole="button"
                style={styles.pill}
                onPress={() => setFiltersOpen(false)}
              >
                <Text style={{ color: colors.primary }}>{t('cancel')}</Text>
              </Pressable>
            </ScrollView>
          </ActionSheet>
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
                refreshControl={refreshControl}
                nestedScrollEnabled
                showsVerticalScrollIndicator={false}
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
              refreshControl={refreshControl}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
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
                <>
                  {failedSources.length ? (
                    <ErrorBanner
                      message={t('merge_sources_chapter_error', {
                        sources: [
                          ...new Set(
                            failedSources.map(
                              source => MERGE_TYPES[source.type].scanlatorName,
                            ),
                          ),
                        ].join(', '),
                      })}
                      onRetry={() => setMergeRequest(current => current + 1)}
                      retryLabel={t('retry')}
                    />
                  ) : null}
                  {refreshFailed && !chaptersFailed ? (
                    <View
                      style={!wide && !searching && { paddingTop: top + 56 }}
                    >
                      <ErrorBanner
                        message={t('manga_refresh_failed')}
                        onRetry={refresh}
                        retryLabel={t('retry')}
                      />
                    </View>
                  ) : null}
                  {wide || searching ? null : (
                    <>
                      {header}
                      {controls}
                    </>
                  )}
                </>
              }
              ListEmptyComponent={
                chaptersFailed ? (
                  <ErrorBanner
                    message={t('chapter_list_error')}
                    onRetry={refresh}
                  />
                ) : (
                  <EmptyState
                    title={t(
                      allChapters.length
                        ? 'no_results_found'
                        : isAniList(mangaId) &&
                          !mergeSources.length &&
                          !keyValueStore.getString(dexLinkKey(mangaId))
                        ? 'anilist_add_chapter_source'
                        : 'no_chapters_error',
                    )}
                  />
                )
              }
              renderItem={({ item, index }) => {
                const isRead = read.has(item.id);
                const Mark = isRead ? CircleCheck : Circle;
                const date = Date.parse(item.readableAt);
                const downloadStatus = downloadStatuses.get(item.id);
                const busy =
                  downloadStatus === 'queued' ||
                  downloadStatus === 'downloading';
                const DownloadIcon =
                  downloadStatus === 'completed'
                    ? CircleCheck
                    : downloadStatus === 'error'
                    ? RotateCcw
                    : busy
                    ? Clock3
                    : Download;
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
                      accessibilityHint={t('chapter_menu_hint')}
                      onLongPress={({ nativeEvent }) =>
                        setSelection({
                          chapter: item,
                          x: nativeEvent.pageX,
                          y: nativeEvent.pageY,
                        })
                      }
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
                            ? formatDisplayDate(date, i18n.language, t)
                            : null,
                          item.scanlator,
                          downloadStatuses.get(item.id) === 'completed'
                            ? t('downloaded')
                            : null,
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
                      onPress={() =>
                        setChaptersRead([item.id], !isRead, keyValueStore)
                      }
                      style={styles.icon}
                    >
                      <Mark size={21} color={colors.primary} />
                    </Pressable>
                    {offlineDownloads && canDownload(item) ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={
                          t(
                            downloadStatus === 'completed'
                              ? 'downloaded'
                              : downloadStatus === 'error'
                              ? 'retry'
                              : busy
                              ? 'downloading'
                              : 'download',
                          ) +
                          ', ' +
                          item.title
                        }
                        accessibilityState={{ busy }}
                        style={styles.icon}
                        onPress={() => {
                          if (busy || downloadStatus === 'completed')
                            navigation.navigate('Downloads');
                          else download(item);
                        }}
                      >
                        <DownloadIcon size={20} color={colors.primary} />
                      </Pressable>
                    ) : null}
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
  downloadMenu: {
    position: 'absolute',
    minWidth: 190,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Size.smedium,
    paddingVertical: Size.extraSmall,
    elevation: 4,
  },
  downloadMenuRow: {
    minHeight: Size.huge,
    justifyContent: 'center',
    paddingHorizontal: Size.medium,
  },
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
  sheetTitle: { fontSize: 22 },
  filters: { gap: Size.small },
  pill: {
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: Size.huge,
    padding: Size.small,
    borderRadius: Size.small,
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
