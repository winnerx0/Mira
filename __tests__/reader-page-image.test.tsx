import React from 'react';
import { Image, Text } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { ErrorBanner } from '../src/components/StateViews';
import { ReaderPageImage } from '../src/reader/ReaderPageImage';
import { ThemeProvider } from '../src/theme/ThemeContext';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));
jest.mock('../src/components/MiraLoadingMark', () => ({
  MiraLoadingMark: () => null,
}));

test('retries the failed page with its original URL and source headers', async () => {
  const source = {
    uri: 'https://example.org/pages/1.png',
    headers: { Referer: 'https://example.org/' },
  };
  const measure = jest.fn();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ThemeProvider>
        <ReaderPageImage
          source={source}
          style={{ width: 200, height: 300 }}
          onPress={() => {}}
          onMeasure={measure}
        />
      </ThemeProvider>,
    );
  });

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(Image).props.onError();
  });
  expect(renderer.root.findAllByType(Image)).toHaveLength(0);
  expect(
    renderer.root
      .findAllByType(Text)
      .some(node => node.props.children === 'reader_page_failed'),
  ).toBe(true);

  await ReactTestRenderer.act(async () => {
    renderer.root.findByType(ErrorBanner).props.onRetry();
  });
  const image = renderer.root.findByType(Image);
  expect(image.props.source).toEqual({ ...source, cache: 'reload' });
  await ReactTestRenderer.act(async () => {
    image.props.onLoad({
      nativeEvent: { source: { width: 200, height: 400 } },
    });
  });
  expect(measure).toHaveBeenCalledWith(0.5);
  expect(
    renderer.root
      .findAllByType(Text)
      .some(node => node.props.children === 'loading_pages'),
  ).toBe(false);

  await ReactTestRenderer.act(async () => renderer.unmount());
});
