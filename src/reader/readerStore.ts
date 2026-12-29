import { create } from 'zustand';
import { Image } from 'react-native';
import i18n from '../i18n';
import type { AtHomeClient } from '../data/network/mangadex/atHomeClient';
import { resolveChapterPages } from './chapterPages';
import type { OfflineDownloads } from '../data/downloads/offlineDownloads';
import { resolveTapAction, type NavigationRegion } from './navigation';
import { computePreloadWindow, normalizePreloadAmount } from './preloadPolicy';
import {
  DEFAULT_READER_SETTINGS,
  type ReaderSettings,
  type ReaderUiItem,
} from './types';

export interface ReaderState {
  readonly chapterId: string | null;
  readonly items: readonly ReaderUiItem[];
  readonly currentIndex: number;
  readonly preloadUrls: readonly string[];
  readonly showOverlay: boolean;
  readonly settings: ReaderSettings;
  readonly isLoading: boolean;
  readonly error: string | null;
  loadChapter(
    client: AtHomeClient,
    chapterId: string,
    title?: string,
    forcePort443?: boolean,
    offlineDownloads?: OfflineDownloads,
  ): Promise<void>;
  setCurrentIndex(index: number): void;
  nextPage(): void;
  prevPage(): void;
  toggleOverlay(): void;
  updateSettings(patch: Partial<ReaderSettings>): void;
  handleTap(normalizedX: number, normalizedY: number): NavigationRegion;
  reset(): void;
}

function computePreload(
  index: number,
  items: readonly ReaderUiItem[],
  settings: ReaderSettings,
): readonly string[] {
  return computePreloadWindow(index, items, settings.preloadPages, {
    isWebtoon: settings.mode === 'webtoon',
    isRtl: settings.mode === 'rtl',
  }).urls;
}

type PreloadImage = (url: string, referer?: string) => Promise<unknown>;

function preloadChapterStart(
  urls: readonly string[],
  preloadImage: PreloadImage,
  signal: AbortSignal,
  referer?: string,
) {
  return new Promise<void>(resolve => {
    if (signal.aborted || !urls.length) {
      resolve();
      return;
    }
    const finish = () => {
      clearTimeout(timeout);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timeout = setTimeout(finish, 8000);
    signal.addEventListener('abort', finish, { once: true });
    Promise.allSettled(urls.map(async url => preloadImage(url, referer))).then(
      finish,
    );
  });
}

export function createReaderStore(
  initialSettings: Partial<ReaderSettings> = {},
  preloadImage?: PreloadImage,
) {
  const defaultSettings: ReaderSettings = {
    ...DEFAULT_READER_SETTINGS,
    ...initialSettings,
    preloadPages: normalizePreloadAmount(initialSettings.preloadPages),
  };

  let request: AbortController | undefined;
  return create<ReaderState>((set, get) => ({
    chapterId: null,
    items: [],
    currentIndex: 0,
    preloadUrls: [],
    showOverlay: false,
    settings: defaultSettings,
    isLoading: false,
    error: null,

    async loadChapter(
      client,
      chapterId,
      title = 'End of Chapter',
      forcePort443 = false,
      offlineDownloads,
    ) {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      set({
        chapterId,
        isLoading: true,
        error: null,
        items: [],
        currentIndex: 0,
        preloadUrls: [],
      });

      let urls: readonly string[];
      let referer: string | undefined;
      let local = false;
      try {
        const downloaded = offlineDownloads
          ? await offlineDownloads.pages(chapterId)
          : undefined;
        if (signal.aborted) return;
        if (downloaded) {
          local = true;
          urls = downloaded;
        } else {
          const result = await resolveChapterPages(
            client,
            chapterId,
            () => get().settings.dataSaver,
            signal,
            forcePort443,
          );
          if (signal.aborted) return;
          if (!result.urls) {
            set({ isLoading: false, error: result.error });
            return;
          }
          urls = result.urls;
          referer = result.referer;
        }
      } catch {
        if (!signal.aborted)
          set({
            isLoading: false,
            error: i18n.t('reader_chapter_failed') || 'reader_chapter_failed',
          });
        return;
      }
      if (signal.aborted) return;
      if (preloadImage && !local) {
        await preloadChapterStart(
          urls.slice(0, get().settings.preloadPages),
          preloadImage,
          signal,
          referer,
        );
      }
      if (signal.aborted) return;
      const settings = get().settings;
      const items: ReaderUiItem[] = urls.map((imageUrl, index) => ({
        type: 'page',
        key: `${chapterId}:${index}`,
        chapterId,
        page: { index, chapterId, imageUrl },
      }));

      if (items.length > 0) {
        items.push({
          type: 'transition',
          key: `${chapterId}:end`,
          fromChapterId: chapterId,
          toChapterId: null,
          label: `Finished: ${title}`,
        });
      }

      set({
        isLoading: false,
        error: null,
        items,
        currentIndex: 0,
        preloadUrls: computePreload(0, items, settings),
      });
    },

    setCurrentIndex(index) {
      const { items, settings } = get();
      if (items.length === 0) {
        return;
      }
      const clamped = Math.max(0, Math.min(index, items.length - 1));
      set({
        currentIndex: clamped,
        preloadUrls: computePreload(clamped, items, settings),
      });
    },

    nextPage() {
      const { currentIndex, items } = get();
      if (currentIndex < items.length - 1) {
        get().setCurrentIndex(currentIndex + 1);
      }
    },

    prevPage() {
      const { currentIndex } = get();
      if (currentIndex > 0) {
        get().setCurrentIndex(currentIndex - 1);
      }
    },

    toggleOverlay() {
      set({ showOverlay: !get().showOverlay });
    },

    updateSettings(patch) {
      const current = get().settings;
      const nextSettings: ReaderSettings = {
        ...current,
        ...patch,
        preloadPages: normalizePreloadAmount(
          patch.preloadPages ?? current.preloadPages,
        ),
      };
      const { currentIndex, items } = get();
      set({
        settings: nextSettings,
        preloadUrls: computePreload(currentIndex, items, nextSettings),
      });
    },

    handleTap(normalizedX, normalizedY) {
      const { settings } = get();
      const action = resolveTapAction(
        settings.navigationMap,
        normalizedX,
        normalizedY,
        {
          invertMode: settings.invertMode,
          isLtr: settings.mode !== 'rtl',
        },
      );

      if (action === 'NEXT') {
        get().nextPage();
      } else if (action === 'PREV') {
        get().prevPage();
      } else {
        get().toggleOverlay();
      }
      return action;
    },

    reset() {
      request?.abort();
      set({
        chapterId: null,
        items: [],
        currentIndex: 0,
        preloadUrls: [],
        showOverlay: false,
        isLoading: false,
        error: null,
      });
    },
  }));
}

export const useReaderStore = createReaderStore({}, (url, referer) =>
  referer
    ? Image.getSizeWithHeaders(url, { Referer: referer })
    : Image.prefetch(url),
);
