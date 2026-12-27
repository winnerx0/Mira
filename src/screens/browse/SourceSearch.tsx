import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import {
  searchPublicSource,
  type SourceMatch,
} from '../../data/sources/merged/search';
import React, { useEffect, useState } from 'react';
import {
  FlatList,
  Image,
  ScrollView,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import {
  ErrorBanner,
  LoadingView,
  EmptyState,
} from '../../components/StateViews';
import { MERGED_SOURCES } from '../../data/sources/merged/registry';
import type { MergeTypeId } from '../../domain/models/enums';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

const sources = MERGED_SOURCES;
export function SourceSearch({
  query,
  submission,
}: {
  query: string;
  submission: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { mangaDexClient } = useServices();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [selected, setSelected] = useState<MergeTypeId>(sources[0].type);
  const server = sources.find(source => source.type === selected)!.baseUrl;
  const [items, setItems] = useState<SourceMatch[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setItems([]);
    setFailed(false);
    if (!server || !query.trim()) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const request = searchPublicSource(
      selected,
      server,
      query.trim(),
      mangaDexClient,
      controller.signal,
    );
    request
      .then(result => {
        if (!controller.signal.aborted) setItems(result);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [selected, server, query, submission, retry, mangaDexClient]);
  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabs}
        contentContainerStyle={styles.row}
      >
        {sources.map(source => (
          <Pressable
            key={source.type}
            accessibilityRole="tab"
            accessibilityState={{ selected: source.type === selected }}
            style={[
              styles.tab,
              {
                backgroundColor:
                  source.type === selected
                    ? colors.primary
                    : colors.surfaceVariant,
              },
            ]}
            onPress={() => setSelected(source.type)}
          >
            <Text
              style={{
                color:
                  source.type === selected
                    ? colors.onPrimary
                    : colors.onSurface,
              }}
            >
              {source.name}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      {failed ? (
        <ErrorBanner
          message={t('source_search_error')}
          onRetry={() => setRetry(value => value + 1)}
        />
      ) : null}
      {!query.trim() ? (
        <EmptyState title={t('browse_sources_search')} />
      ) : loading ? (
        <LoadingView />
      ) : server && !failed ? (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          ListEmptyComponent={<EmptyState title={t('source_no_match')} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              onPress={() =>
                navigation.navigate('MangaDetail', {
                  mangaId: item.id,
                  title: item.title,
                })
              }
              style={styles.result}
            >
              {item.cover ? (
                <Image source={{ uri: item.cover }} style={styles.cover} />
              ) : null}
              <Text style={[styles.title, { color: colors.onSurface }]}>
                {item.title}
              </Text>
            </Pressable>
          )}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  container: { flex: 1, padding: Size.medium, gap: Size.small },
  row: { flexDirection: 'row', gap: Size.small },
  tab: { padding: Size.smedium, borderRadius: Size.large },
  tabs: { flexGrow: 0, flexShrink: 0 },
  cover: { width: 48, height: 68, borderRadius: Size.small },
  title: { flex: 1, fontWeight: '500', fontSize: 15 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.smedium,
    paddingVertical: Size.small,
    minHeight: 48,
  },
});
