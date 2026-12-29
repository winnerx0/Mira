import { err, ok } from 'neverthrow';

import { createAppError } from '../src/core/result';
import type { AtHomeClient } from '../src/data/network/mangadex/atHomeClient';
import { createReaderStore } from '../src/reader/readerStore';

function makeAtHomeClient(
  pages: string[] = ['1.jpg', '2.jpg', '3.jpg'],
): AtHomeClient {
  return {
    getAtHomeServer: async () =>
      ok({
        baseUrl: 'https://at-home.example',
        chapter: {
          hash: 'hash1',
          data: pages,
          dataSaver: pages.map(p => `s-${p}`),
        },
      }),
  };
}

describe('readerStore controller', () => {
  test('loads chapter pages, appends transition, and navigates via taps', async () => {
    const store = createReaderStore({
      mode: 'ltr',
      navigationMap: 'right_and_left',
    });
    await store.getState().loadChapter(makeAtHomeClient(), 'ch-1', 'Chapter 1');

    expect(store.getState().items).toHaveLength(4); // 3 pages + transition
    expect(store.getState().currentIndex).toBe(0);
    expect(store.getState().preloadUrls.length).toBeGreaterThan(0);

    expect(store.getState().handleTap(0.9, 0.5)).toBe('NEXT');
    expect(store.getState().currentIndex).toBe(1);

    expect(store.getState().handleTap(0.1, 0.5)).toBe('PREV');
    expect(store.getState().currentIndex).toBe(0);

    expect(store.getState().handleTap(0.5, 0.5)).toBe('MENU');
    expect(store.getState().showOverlay).toBe(true);
  });

  test('respects RTL tap direction and records load errors', async () => {
    const store = createReaderStore({
      mode: 'rtl',
      navigationMap: 'right_and_left',
    });
    await store.getState().loadChapter(makeAtHomeClient(), 'ch-2');

    expect(store.getState().handleTap(0.1, 0.5)).toBe('NEXT');
    expect(store.getState().currentIndex).toBe(1);

    await store.getState().loadChapter(
      {
        getAtHomeServer: async () => err(createAppError('network', 'Timeout')),
      },
      'ch-err',
    );
    expect(store.getState().error).toBe('Timeout');
    expect(store.getState().items).toHaveLength(0);
  });
});

test('waits for the first four page downloads before showing the chapter', async () => {
  const pending: (() => void)[] = [];
  let notifyStarted!: () => void;
  const started = new Promise<void>(resolve => {
    notifyStarted = resolve;
  });
  const download = jest.fn(
    (_: string) =>
      new Promise<void>(resolve => {
        pending.push(resolve);
        notifyStarted();
      }),
  );
  const store = createReaderStore({ mode: 'rtl' }, download);
  const opening = store
    .getState()
    .loadChapter(
      makeAtHomeClient(['1.jpg', '2.jpg', '3.jpg', '4.jpg', '5.jpg']),
      'ch-1',
    );
  await started;
  expect(download.mock.calls.map(([url]) => url.split('/').pop())).toEqual([
    '1.jpg',
    '2.jpg',
    '3.jpg',
    '4.jpg',
  ]);
  expect(store.getState().isLoading).toBe(true);
  expect(store.getState().items).toHaveLength(0);
  pending.forEach(resolve => resolve());
  await opening;
  expect(store.getState().isLoading).toBe(false);
  expect(store.getState().items).toHaveLength(6);
});

test('respects the configured preload count and opens even if an image fails', async () => {
  const download = jest.fn(async () => {
    throw new Error('Image unavailable');
  });
  const store = createReaderStore({ preloadPages: 2 }, download);
  await store.getState().loadChapter(makeAtHomeClient(), 'ch-1');
  expect(download).toHaveBeenCalledTimes(2);
  expect(store.getState().items).toHaveLength(4);
  expect(store.getState().error).toBeNull();

  store.getState().updateSettings({ preloadPages: 0 });
  download.mockClear();
  await store.getState().loadChapter(makeAtHomeClient(), 'ch-2');
  expect(download).not.toHaveBeenCalled();
});

test('caps the initial predownload at the number of available pages', async () => {
  const download = jest.fn(async () => true);
  const store = createReaderStore({}, download);
  await store.getState().loadChapter(makeAtHomeClient(['1.jpg']), 'ch-1');
  expect(download).toHaveBeenCalledTimes(1);
});
