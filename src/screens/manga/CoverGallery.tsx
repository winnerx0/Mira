import React, { useEffect, useState } from 'react';
import { FlatList, Image, Pressable, StyleSheet, Text } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useServices } from '../../app/ServiceContext';
import { ActionSheet } from '../../components/ActionSheet';
import { LoadingView } from '../../components/StateViews';
import { buildCoverUrl } from '../../data/network/mangadex/mappers';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

export function CoverGallery({
  id,
  original,
  selected,
  onSelect,
  onClose,
}: {
  id: string;
  original: string;
  selected: string;
  onSelect: (url: string) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { mangaDexClient } = useServices();
  const [covers, setCovers] = useState([
    { url: original, label: t('default') },
  ]);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [more, setMore] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    mangaDexClient
      .viewArtwork(id, 24, offset, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setFailed(result.isErr());
        if (result.isErr()) return;
        const { data, total } = result.value;
        const entries = data.flatMap(art =>
          art.attributes?.fileName
            ? [
                {
                  url: buildCoverUrl(id, [{ ...art, type: 'cover_art' }]),
                  label: art.attributes.volume
                    ? t('cover_volume', { volume: art.attributes.volume })
                    : t('artwork'),
                },
              ]
            : [],
        );
        setCovers(previous => [
          ...new Map(
            [...entries, ...previous].map(cover => [cover.url, cover]),
          ).values(),
        ]);
        setMore(data.length > 0 && offset + data.length < total);
      });
    return () => controller.abort();
  }, [id, mangaDexClient, offset, retry, t]);
  return (
    <ActionSheet onClose={onClose}>
      <Text
        accessibilityRole="header"
        style={[styles.title, { color: colors.onSurface }]}
      >
        {t('artwork')}
      </Text>
      <FlatList
        data={covers}
        numColumns={3}
        keyExtractor={item => item.url}
        style={styles.list}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: item.url === selected }}
            onPress={() => onSelect(item.url)}
            style={[
              styles.card,
              {
                borderColor:
                  item.url === selected
                    ? colors.primary
                    : colors.surfaceVariant,
              },
            ]}
          >
            <Image
              source={{ uri: item.url, cache: 'force-cache' }}
              style={styles.cover}
            />
            <Text style={{ color: colors.onSurface }}>{item.label}</Text>
          </Pressable>
        )}
        ListFooterComponent={
          loading ? (
            <LoadingView />
          ) : failed || more ? (
            <Pressable
              onPress={() => {
                setLoading(true);
                if (failed) setRetry(retry + 1);
                else setOffset(offset + 24);
              }}
            >
              <Text style={{ color: colors.primary }}>
                {t(failed ? 'retry' : 'more')}
              </Text>
            </Pressable>
          ) : undefined
        }
      />
    </ActionSheet>
  );
}
const styles = StyleSheet.create({
  title: { fontSize: 22 },
  list: { maxHeight: 520 },
  card: {
    width: '31%',
    margin: '1%',
    padding: Size.extraSmall,
    borderWidth: 2,
    borderRadius: Size.small,
  },
  cover: { width: '100%', aspectRatio: 2 / 3, borderRadius: Size.extraSmall },
});
