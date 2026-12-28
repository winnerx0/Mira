import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';
import { useServices } from '../app/ServiceContext';
import { ErrorBanner, LoadingView } from '../components/StateViews';
import type { ChapterLocation } from '../data/sources/merged/reader';
import { useRecents } from '../screens/feed/recents';
import { useMangaDetailStore } from '../screens/manga/mangaStore';
import { useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';

interface Props {
  location: ChapterLocation;
  chapterId: string;
  mangaId: string;
  title: string;
}

export function SourceReader({ location, chapterId, mangaId, title }: Props) {
  const { WebView } =
    require('react-native-webview') as typeof import('react-native-webview');
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { keyValueStore } = useServices();
  const navigation = useNavigation();
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const uri = location.base + location.path;

  function allowed(url: string) {
    return url.split(/[?#]/, 1)[0].replace(/\/$/, '') === uri;
  }
  function finish() {
    useMangaDetailStore
      .getState()
      .setChaptersRead([chapterId], true, keyValueStore);
    navigation.goBack();
  }
  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          onPress={() => navigation.goBack()}
          hitSlop={10}
        >
          <ArrowLeft color={colors.primary} />
        </Pressable>
        <Text
          numberOfLines={1}
          style={[styles.title, { color: colors.onSurface }]}
        >
          {location.name} · {title}
        </Text>
        {loaded && !failed ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={finish}>
            <Text style={{ color: colors.primary }}>{t('mark_as_read')}</Text>
          </Pressable>
        ) : null}
      </View>
      {failed ? (
        <ErrorBanner
          message={t('reader_chapter_failed')}
          onRetry={() => {
            setFailed(false);
            setLoaded(false);
          }}
        />
      ) : (
        <WebView
          source={{ uri }}
          originWhitelist={['*']}
          onShouldStartLoadWithRequest={request => allowed(request.url)}
          onNavigationStateChange={state => {
            if (!allowed(state.url)) setFailed(true);
          }}
          onOpenWindow={() => undefined}
          javaScriptCanOpenWindowsAutomatically={false}
          allowFileAccess={false}
          mixedContentMode="never"
          thirdPartyCookiesEnabled={false}
          startInLoadingState
          renderLoading={() => <LoadingView />}
          onError={() => setFailed(true)}
          onHttpError={({ nativeEvent }) => {
            if (allowed(nativeEvent.url)) setFailed(true);
          }}
          onLoad={({ nativeEvent }) => {
            if (allowed(nativeEvent.url)) {
              setLoaded(true);
              useRecents.getState().open(chapterId, mangaId);
            }
          }}
        />
      )}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Size.medium,
    gap: Size.small,
  },
  title: { flex: 1, fontSize: 15, fontWeight: '600' },
});
