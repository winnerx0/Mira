import React, { useState } from 'react';
import type { ImageURISource } from 'react-native';
import { ReaderPageImage } from './ReaderPageImage';

export function WebtoonPage({
  source,
  width,
  initialRatio = 2 / 3,
  onMeasure,
  onPress,
  onOpenSource,
}: {
  source: ImageURISource;
  width: number;
  initialRatio?: number;
  onMeasure: (ratio: number) => void;
  onPress: () => void;
  onOpenSource?: () => void;
}) {
  const [ratio, setRatio] = useState(initialRatio);
  return (
    <ReaderPageImage
      source={source}
      style={{ width, aspectRatio: ratio }}
      onPress={onPress}
      onOpenSource={onOpenSource}
      onMeasure={next => {
        setRatio(next);
        onMeasure(next);
      }}
    />
  );
}
