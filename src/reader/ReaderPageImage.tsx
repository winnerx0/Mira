import React, { useState } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type ImageURISource,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { ErrorBanner, LoadingView } from '../components/StateViews';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';

export function ReaderPageImage({
  source,
  style,
  onPress,
  onMeasure,
  onOpenSource,
}: {
  source: ImageURISource;
  style: StyleProp<ViewStyle>;
  onPress: (event: GestureResponderEvent) => void;
  onMeasure?: (ratio: number) => void;
  onOpenSource?: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>(
    'loading',
  );

  if (status === 'failed') {
    return (
      <View style={[style, styles.center]}>
        <View style={[styles.panel, { backgroundColor: colors.surface }]}>
          <ErrorBanner
            message={t('reader_page_failed')}
            retryLabel={t('retry')}
            onRetry={() => {
              setAttempt(current => current + 1);
              setStatus('loading');
            }}
          />
          {onOpenSource ? (
            <Pressable
              accessibilityRole="button"
              style={styles.sourceAction}
              onPress={onOpenSource}
            >
              <Text style={{ color: colors.primary }}>
                {t('reader_open_source')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('reader_canvas')}
      onPress={onPress}
      style={style}
    >
      <Image
        key={attempt}
        source={attempt ? { ...source, cache: 'reload' } : source}
        resizeMode="contain"
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
        onError={() => setStatus('failed')}
        onLoad={({ nativeEvent: { source: size } }) => {
          setStatus('loaded');
          if (size.width > 0 && size.height > 0)
            onMeasure?.(size.width / size.height);
        }}
      />
      {attempt > 0 && status === 'loading' ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LoadingView label={t('loading_pages')} />
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  center: { justifyContent: 'center', alignItems: 'center' },
  panel: { width: '90%', maxWidth: 420, borderRadius: Size.medium },
  sourceAction: { alignSelf: 'center', padding: Size.smedium },
});
