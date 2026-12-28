import React, { useCallback, useEffect } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMangaDetailStore } from '../screens/manga/mangaStore';
import { useRecents } from '../screens/feed/recents';
import { useServices } from '../app/ServiceContext';
import { EmptyState, ErrorBanner, LoadingView } from '../components/StateViews';
import type { RootStackParamList } from '../navigation/types';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';
import { getDimmingOverlayOpacity } from './colorFilter';
import { useReaderStore } from './readerStore';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import { useTranslation } from 'react-i18next';
import { ReaderModes } from './ReaderModes';
import type { ReaderUiItem } from './types';
import { mergedChapterLocation } from '../data/sources/merged/reader';
import { MergeType } from '../domain/models/enums';
import { SourceReader } from './SourceReader';

export function ReaderScreen() {
  const { params } = useRoute<RouteProp<RootStackParamList, 'Reader'>>();
  const source = mergedChapterLocation(params.chapterId);
  if (
    source &&
    (source.type === MergeType.Comix || source.type === MergeType.Kagane)
  ) {
    return (
      <SourceReader
        key={params.chapterId}
        location={source}
        chapterId={params.chapterId}
        mangaId={params.mangaId}
        title={params.title}
      />
    );
  }
  return <PageReader referer={source && source.base + '/'} />;
}

function PageReader({ referer }: { referer?: string }) {
  const imageSource = (uri: string) =>
    referer ? { uri, headers: { Referer: referer } } : { uri };
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const { t } = useTranslation();
  const scroll = React.useRef<FlatList<ReaderUiItem>>(null);
  const [trackWidth, setTrackWidth] = React.useState(0);
  const { atHomeClient, keyValueStore } = useServices();
  const navigation = useNavigation();
  const route = useRoute<RouteProp<RootStackParamList, 'Reader'>>();
  const { chapterId, mangaId, title } = route.params;

  const items = useReaderStore(state => state.items);
  const currentIndex = useReaderStore(state => state.currentIndex);
  const showOverlay = useReaderStore(state => state.showOverlay);
  const settings = useReaderStore(state => state.settings);
  const isLoading = useReaderStore(state => state.isLoading);
  const error = useReaderStore(state => state.error);
  const loadChapter = useReaderStore(state => state.loadChapter);
  const setCurrentIndex = useReaderStore(state => state.setCurrentIndex);
  const nextPage = useReaderStore(state => state.nextPage);
  const prevPage = useReaderStore(state => state.prevPage);
  const toggleOverlay = useReaderStore(s => s.toggleOverlay);
  const handleTap = useReaderStore(state => state.handleTap);
  const reset = useReaderStore(state => state.reset);

  useEffect(() => {
    loadChapter(atHomeClient, chapterId, title);
    return () => {
      reset();
    };
  }, [atHomeClient, chapterId, loadChapter, reset, title]);

  const onCanvasPress = useCallback(
    (event: GestureResponderEvent) => {
      const x = width > 0 ? event.nativeEvent.locationX / width : 0.5;
      const y = height > 0 ? event.nativeEvent.locationY / height : 0.5;
      handleTap(x, y);
    },
    [handleTap, height, width],
  );

  const pageCount = items.filter(i => i.type === 'page').length;
  const activeItem = items[currentIndex];
  const finished =
    activeItem?.type === 'transition' &&
    activeItem.fromChapterId === chapterId &&
    activeItem.toChapterId === null;
  useEffect(() => {
    if (!finished) return;
    const detail = useMangaDetailStore.getState();
    if (!detail.readChapterIds.includes(chapterId))
      detail.toggleChapterRead(chapterId, keyValueStore);
  }, [chapterId, finished, keyValueStore]);
  const { bottom, top } = useSafeAreaInsets();
  const webtoon = settings.mode === 'webtoon';
  const pageHeight = height * 0.85;
  const jump = (index: number) => {
    const target = Math.max(0, Math.min(index, pageCount - 1));
    if (webtoon)
      scroll.current?.scrollToOffset({
        offset: target * pageHeight,
        animated: false,
      });
    setCurrentIndex(target);
  };
  const loaded = items[0]?.type === 'page' && items[0].chapterId === chapterId;
  useEffect(() => {
    if (loaded) useRecents.getState().open(chapterId, mangaId);
  }, [loaded, chapterId, mangaId]);
  const dimmingOpacity = getDimmingOverlayOpacity(settings.brightnessOffset);

  const renderWebtoonItem = ({ item }: { readonly item: ReaderUiItem }) => {
    if (item.type === 'transition') {
      return (
        <View style={[styles.transitionCard, { width }]}>
          <Text style={styles.transitionText}>{item.label}</Text>
        </View>
      );
    }
    return (
      <Pressable accessibilityRole="button" onPress={toggleOverlay}>
        <Image
          source={imageSource(item.page.imageUrl)}
          resizeMode="contain"
          style={{ width, height: pageHeight }}
        />
      </Pressable>
    );
  };

  return (
    <View style={styles.root}>
      {isLoading ? (
        <LoadingView label="Loading chapter pages..." />
      ) : error ? (
        <View style={styles.errorContainer}>
          <ErrorBanner
            message={error}
            onRetry={() => loadChapter(atHomeClient, chapterId, title)}
          />
        </View>
      ) : items.length === 0 ? (
        <EmptyState title="No pages available" />
      ) : webtoon ? (
        <FlatList
          ref={scroll}
          initialScrollIndex={currentIndex}
          getItemLayout={(_, index) => ({
            length: pageHeight,
            offset: pageHeight * index,
            index,
          })}
          data={items}
          keyExtractor={item => item.key}
          renderItem={renderWebtoonItem}
          onViewableItemsChanged={({ viewableItems }) => {
            const first = viewableItems[0]?.index;
            if (typeof first === 'number') {
              setCurrentIndex(first);
            }
          }}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Reader canvas"
          onPress={onCanvasPress}
          style={styles.pagerCanvas}
        >
          {activeItem?.type === 'page' ? (
            <Image
              source={imageSource(activeItem.page.imageUrl)}
              resizeMode="contain"
              style={styles.pageImage}
            />
          ) : activeItem?.type === 'transition' ? (
            <Text style={styles.transitionText}>{activeItem.label}</Text>
          ) : null}
        </Pressable>
      )}

      {dimmingOpacity > 0 ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: `rgba(0,0,0,${dimmingOpacity})` },
          ]}
        />
      ) : null}

      {keyValueStore.getBoolean('reader.numbers') !== false &&
      !showOverlay &&
      activeItem?.type === 'page' ? (
        <View
          pointerEvents="none"
          style={[styles.pageBadge, { bottom: bottom + Size.small }]}
        >
          <Text style={styles.counterText}>
            {activeItem.page.index + 1}/{pageCount}
          </Text>
        </View>
      ) : null}
      {showOverlay || error || (!items.length && !isLoading) ? (
        <>
          <View
            style={[
              styles.topBar,
              { paddingTop: top + Size.small, backgroundColor: colors.surface },
            ]}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('back')}
              onPress={() => navigation.goBack()}
              style={styles.barButton}
            >
              <ArrowLeft color={colors.primary} />
            </Pressable>
            <Text
              numberOfLines={1}
              style={[styles.barTitle, { color: colors.onSurface }]}
            >
              {title}
            </Text>
          </View>

          <View
            style={[
              styles.bottomBar,
              {
                paddingBottom: bottom + Size.small,
                backgroundColor: colors.surface,
              },
            ]}
          >
            <View style={styles.controlsRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('previous')}
                hitSlop={10}
                onPress={webtoon ? () => jump(currentIndex - 1) : prevPage}
              >
                <ChevronLeft color={colors.primary} />
              </Pressable>
              <Pressable
                accessibilityRole="adjustable"
                accessibilityLabel={t('page_number')}
                accessibilityValue={{
                  min: 1,
                  max: Math.max(1, pageCount),
                  now: Math.min(currentIndex + 1, Math.max(1, pageCount)),
                }}
                accessibilityActions={[
                  { name: 'increment' },
                  { name: 'decrement' },
                ]}
                onAccessibilityAction={e =>
                  jump(
                    currentIndex +
                      (e.nativeEvent.actionName === 'increment' ? 1 : -1),
                  )
                }
                onLayout={e => setTrackWidth(e.nativeEvent.layout.width)}
                onPress={e => {
                  if (trackWidth)
                    jump(
                      Math.floor(
                        (pageCount * e.nativeEvent.locationX) / trackWidth,
                      ),
                    );
                }}
                style={styles.track}
              >
                <View
                  pointerEvents="none"
                  style={[
                    styles.line,
                    { backgroundColor: colors.surfaceVariant },
                  ]}
                >
                  <View
                    style={[
                      styles.line,
                      {
                        backgroundColor: colors.primary,
                        width: `${
                          100 *
                          Math.min(
                            1,
                            (currentIndex + 1) / Math.max(pageCount, 1),
                          )
                        }%`,
                      },
                    ]}
                  />
                </View>
              </Pressable>
              <Text style={[styles.counter, { color: colors.onSurface }]}>
                {Math.min(currentIndex + 1, pageCount)} / {pageCount}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('next')}
                hitSlop={10}
                onPress={webtoon ? () => jump(currentIndex + 1) : nextPage}
              >
                <ChevronRight color={colors.primary} />
              </Pressable>
            </View>
            <ReaderModes />
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  pageBadge: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: '#000000A8',
    borderRadius: Size.medium,
    paddingHorizontal: Size.small,
    paddingVertical: Size.tiny,
  },
  counterText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  pagerCanvas: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pageImage: {
    width: '100%',
    height: '100%',
  },
  transitionCard: {
    padding: Size.huge,
    alignItems: 'center',
    justifyContent: 'center',
  },
  transitionText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
    textAlign: 'center',
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Size.medium,
    paddingVertical: Size.smedium,
    gap: Size.small,
  },
  barButton: {
    padding: Size.extraSmall,
  },
  barButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },
  barTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  bottomBar: {
    borderTopLeftRadius: Size.large,
    borderTopRightRadius: Size.large,
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: Size.medium,
    gap: Size.small,
  },
  controlsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Size.small,
  },
  counter: {
    fontSize: 14,
    fontWeight: '600',
    minWidth: 64,
    textAlign: 'center',
  },
  track: { flex: 1, height: 44, justifyContent: 'center' },
  line: { height: 6, borderRadius: 4 },
});
