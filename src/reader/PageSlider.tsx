import React, { useEffect, useRef } from 'react';
import {
  FlatList,
  I18nManager,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import type { ReaderUiItem } from './types';

type ScrollEvent = NativeSyntheticEvent<NativeScrollEvent>;

export function PageSlider({
  items,
  index,
  width,
  height,
  mode,
  onChange,
  renderPage,
}: {
  items: readonly ReaderUiItem[];
  index: number;
  width: number;
  height: number;
  mode: 'ltr' | 'rtl' | 'vertical';
  onChange: (index: number) => void;
  renderPage: (item: ReaderUiItem) => React.ReactElement;
}) {
  const list = useRef<FlatList<ReaderUiItem>>(null);
  const position = useRef(index);
  const horizontal = mode !== 'vertical';
  const stride = horizontal ? width : height;
  const rtlLayout = horizontal && I18nManager.isRTL;
  const drag = useRef<'dragging' | 'settling' | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    if (position.current === index) return;
    drag.current = undefined;
    clearTimeout(timer.current);
    list.current?.scrollToOffset({
      offset: index * stride,
      animated: Math.abs(position.current - index) === 1,
    });
    position.current = index;
  }, [index, stride]);

  useEffect(() => () => clearTimeout(timer.current), []);

  function snappedIndex(event: ScrollEvent) {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const offset = !horizontal
      ? contentOffset.y
      : rtlLayout
      ? contentSize.width - layoutMeasurement.width - contentOffset.x
      : contentOffset.x;
    return Math.max(0, Math.min(items.length - 1, Math.round(offset / stride)));
  }

  function finish(target: number) {
    if (drag.current !== 'settling') return;
    drag.current = undefined;
    clearTimeout(timer.current);
    position.current = target;
    onChange(target);
  }

  function settle(event: ScrollEvent) {
    if (drag.current !== 'settling') return;
    const target = snappedIndex(event);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => finish(target), 120);
  }

  return (
    <FlatList
      ref={list}
      data={items}
      horizontal={horizontal}
      inverted={horizontal && (mode === 'rtl') !== rtlLayout}
      pagingEnabled
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      initialScrollIndex={index}
      getItemLayout={(_, itemIndex) => ({
        length: stride,
        offset: itemIndex * stride,
        index: itemIndex,
      })}
      keyExtractor={item => item.key}
      renderItem={({ item }) => renderPage(item)}
      onScrollBeginDrag={() => {
        clearTimeout(timer.current);
        drag.current = 'dragging';
      }}
      onScrollEndDrag={event => {
        drag.current = 'settling';
        settle(event);
      }}
      onScroll={settle}
      scrollEventThrottle={16}
      onMomentumScrollEnd={event => finish(snappedIndex(event))}
    />
  );
}
