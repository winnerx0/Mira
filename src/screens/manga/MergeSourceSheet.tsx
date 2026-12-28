import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { ActionSheet } from '../../components/ActionSheet';
import { SearchBar } from '../../components/SearchBar';
import {
  EmptyState,
  ErrorBanner,
  LoadingView,
} from '../../components/StateViews';
import { MERGED_SOURCES } from '../../data/sources/merged/registry';
import {
  searchMergeSource,
  sourceKey,
  type LinkedSource,
} from '../../data/sources/merged/mergeSources';
import { MERGE_TYPES, type MergeTypeId } from '../../domain/models/enums';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

interface Props {
  title: string;
  alternateTitles?: readonly string[];
  sources: readonly LinkedSource[];
  onToggle: (source: LinkedSource) => void;
  onClose: () => void;
}

function normalizedTitle(title: string) {
  return title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

export function MergeSourceSheet({
  title,
  alternateTitles,
  sources,
  onToggle,
  onClose,
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [query, setQuery] = useState(title);
  const [search, setSearch] = useState<{ query: string; type: MergeTypeId }>();
  const [result, setResult] = useState<LinkedSource[] | 'loading' | 'failed'>(
    'loading',
  );
  const linked = new Set(sources.map(sourceKey));

  useEffect(() => {
    if (!search?.query) return;
    const controller = new AbortController();
    searchMergeSource(search.type, search.query, controller.signal).then(
      matches => {
        if (controller.signal.aborted) return;
        const names = new Set(
          [title, ...(alternateTitles ?? [])]
            .map(normalizedTitle)
            .filter(Boolean),
        );
        setResult(
          matches.filter(match => names.has(normalizedTitle(match.title))),
        );
      },
      () => {
        if (!controller.signal.aborted) setResult('failed');
      },
    );
    return () => controller.abort();
  }, [search, title, alternateTitles]);

  function submit(type: MergeTypeId) {
    setResult('loading');
    setSearch({ query: query.trim(), type });
  }

  return (
    <ActionSheet onClose={onClose}>
      <Text
        accessibilityRole="header"
        style={[styles.heading, { color: colors.onSurface }]}
      >
        {t('merged_sources')}
      </Text>
      <ScrollView keyboardShouldPersistTaps="handled">
        {sources.map(source => (
          <View key={sourceKey(source)} style={styles.linkedRow}>
            <Text style={[styles.linkedTitle, { color: colors.onSurface }]}>
              {MERGE_TYPES[source.type].scanlatorName} · {source.title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('remove_named_merge_source', {
                title: source.title,
                source: MERGE_TYPES[source.type].scanlatorName,
              })}
              style={styles.row}
              onPress={() => onToggle(source)}
            >
              <Text style={{ color: colors.primary }}>{t('remove')}</Text>
            </Pressable>
          </View>
        ))}
        <Text
          accessibilityRole="header"
          style={[styles.heading, { color: colors.onSurface }]}
        >
          {t('add_merge_source')}
        </Text>
        <View style={styles.sources}>
          {MERGED_SOURCES.map(source => {
            const selected = search?.type === source.type;
            return (
              <Pressable
                key={source.type}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => submit(source.type)}
                style={[
                  styles.source,
                  {
                    backgroundColor: selected
                      ? colors.primary
                      : colors.surfaceVariant,
                  },
                ]}
              >
                <Text
                  style={{
                    color: selected ? colors.onPrimary : colors.onSurface,
                  }}
                >
                  {source.name}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {search ? (
          <SearchBar
            value={query}
            onChangeText={setQuery}
            placeholder={t('search')}
            onSubmit={() => submit(search.type)}
          />
        ) : null}
        {!search?.query ? null : result === 'loading' ? (
          <LoadingView />
        ) : result === 'failed' ? (
          <ErrorBanner
            message={t('merge_source_load_error')}
            onRetry={() => submit(search.type)}
          />
        ) : result.length === 0 ? (
          <EmptyState title={t('no_results_found')} />
        ) : (
          result.map(match => {
            const checked = linked.has(sourceKey(match));
            return (
              <Pressable
                key={sourceKey(match)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                style={styles.linkedRow}
                onPress={() => onToggle(match)}
              >
                <Text style={[styles.linkedTitle, { color: colors.onSurface }]}>
                  {match.title}
                </Text>
                <Text style={{ color: colors.primary }}>
                  {t(checked ? 'is_merged' : 'add_merge_source')}
                </Text>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </ActionSheet>
  );
}

const styles = StyleSheet.create({
  heading: { fontSize: 18, fontWeight: '600' },
  linkedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    gap: Size.small,
    paddingHorizontal: Size.small,
  },
  linkedTitle: { flex: 1 },
  row: {
    minHeight: 48,
    justifyContent: 'center',
    paddingHorizontal: Size.small,
  },
  sources: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Size.small,
    marginVertical: Size.small,
  },
  source: { padding: Size.smedium, borderRadius: Size.large },
});
