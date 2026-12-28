import { DexLinkSheet } from './DexLinkSheet';
import { isAniList, dexLinkKey } from '../../data/trackers/aniListCatalog';
import { useServices } from '../../app/ServiceContext';
import { writeLibraryCache } from './libraryCache';
import { AniListDetails } from './AniListDetails';
import { CoverGallery } from './CoverGallery';
import React, { useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Check from 'lucide-react-native/icons/check';
import Plus from 'lucide-react-native/icons/plus';
import GitMerge from 'lucide-react-native/icons/git-merge';
import Globe from 'lucide-react-native/icons/globe';
import Images from 'lucide-react-native/icons/images';
import ChartNoAxesColumn from 'lucide-react-native/icons/chart-no-axes-column';
import BookOpen from 'lucide-react-native/icons/book-open';
import ChevronDown from 'lucide-react-native/icons/chevron-down';
import ChevronUp from 'lucide-react-native/icons/chevron-up';
import { MdConstants } from '../../data/network/mangadex/constants';
import type { MangaSummary } from '../../data/network/mangadex/mappers';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { ErrorBanner } from '../../components/StateViews';
import type { quickReadChapter } from './chapters';

interface Props {
  manga: MangaSummary;
  cover: string;
  onCover: (url: string) => void;
  wide: boolean;
  favorite: boolean;
  saving: boolean;
  saveError: string | null;
  quickRead: ReturnType<typeof quickReadChapter>;
  onRead: () => void;
  onFavorite: () => void;
  onTrack: () => void;
  merged: boolean;
  onMerge: () => void;
  onReload: () => void;
}

export function MangaHeader({
  manga,
  cover,
  onCover,
  wide,
  favorite,
  saving,
  saveError,
  quickRead,
  onRead,
  onFavorite,
  onTrack,
  merged,
  onMerge,
  onReload,
}: Props) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { top } = useSafeAreaInsets();
  const { keyValueStore } = useServices();
  const catalog = isAniList(manga.id);
  const linkKey = dexLinkKey(manga.id);
  const linked = catalog ? keyValueStore.getString(linkKey) : undefined;
  const [linking, setLinking] = useState(false);
  const [artwork, setArtwork] = useState(false);
  const [manual, setManual] = useState<boolean>();
  const expanded = wide || (manual ?? !favorite);
  const creators = [...new Set([...manga.authors, ...manga.artists])];
  const details = [
    catalog ? t('anilist') : MdConstants.name,
    linked ? MdConstants.name : null,
    manga.year,
    t(manga.status, { defaultValue: manga.status }),
    manga.lastChapter
      ? t('final_chapter_label', { arg1: manga.lastChapter })
      : null,
  ].filter(Boolean);
  const FavoriteIcon = favorite ? Check : Plus;
  const chevronColor = colors.primary;
  const quickButton = quickRead ? (
    <Pressable
      accessibilityRole="button"
      onPress={onRead}
      style={[styles.quick, { backgroundColor: colors.primary }]}
    >
      <BookOpen size={20} color={colors.onPrimary} />
      <Text style={[styles.quickLabel, { color: colors.onPrimary }]}>
        {t(quickRead.label)}
      </Text>
      <Text
        numberOfLines={1}
        style={[styles.quickTitle, { color: colors.onPrimary }]}
      >
        {quickRead.chapter.title}
      </Text>
    </Pressable>
  ) : null;
  return (
    <View>
      <View style={[styles.hero, { paddingTop: top + 245 }]}>
        <Image
          source={{ uri: cover, cache: 'force-cache' }}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
        />
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              experimental_backgroundImage: `linear-gradient(180deg, ${colors.surface}99 0%, ${colors.surface}40 24%, ${colors.surface}EE 61%, ${colors.surface} 100%)`,
            },
          ]}
        />
        <View style={[styles.info, { backgroundColor: colors.surface + 'B8' }]}>
          <Text
            selectable
            accessibilityRole="header"
            style={[styles.title, { color: colors.onSurface }]}
          >
            {manga.title}
          </Text>
          {creators.length ? (
            <Text
              selectable
              style={[styles.creators, { color: colors.onSurfaceVariant }]}
            >
              {creators.join(' · ')}
            </Text>
          ) : null}
          <Text style={[styles.details, { color: colors.primary }]}>
            {details.join('  ·  ')}
          </Text>
        </View>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.actions}
      >
        <Pressable
          accessibilityRole="button"
          disabled={saving}
          accessibilityLabel={t(
            favorite ? 'remove_from_library' : 'add_to_library',
          )}
          onPress={() => {
            setManual(undefined);
            onFavorite();
          }}
          style={[
            styles.action,
            {
              borderColor: colors.primary,
              backgroundColor: favorite ? colors.primary : colors.surface,
            },
          ]}
        >
          <FavoriteIcon
            size={18}
            color={favorite ? colors.onPrimary : colors.primary}
          />
          <Text
            style={[
              styles.actionLabel,
              { color: favorite ? colors.onPrimary : colors.primary },
            ]}
          >
            {t(favorite ? 'in_library' : 'add_to_library')}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={onTrack}
          style={[styles.action, { borderColor: colors.outline }]}
        >
          <ChartNoAxesColumn size={18} color={colors.primary} />
          <Text style={[styles.actionLabel, { color: colors.onSurface }]}>
            {t('tracking')}
          </Text>
        </Pressable>
        {catalog ? (
          <Pressable
            accessibilityRole="button"
            style={[styles.action, { borderColor: colors.outline }]}
            onPress={() => setLinking(true)}
          >
            <GitMerge size={18} color={colors.primary} />
            <Text style={[styles.actionLabel, { color: colors.onSurface }]}>
              {linked ? MdConstants.name : t('link_dex')}
            </Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={onMerge}
          style={[styles.action, { borderColor: colors.outline }]}
        >
          <GitMerge size={18} color={colors.primary} />
          <Text style={[styles.actionLabel, { color: colors.onSurface }]}>
            {t(merged ? 'merged_sources' : 'add_merge_source')}
          </Text>
        </Pressable>
        {!catalog || linked ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('artwork')}
            onPress={() => setArtwork(true)}
            style={[styles.icon, { borderColor: colors.outline }]}
          >
            <Images color={colors.primary} size={20} />
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={catalog ? t('anilist') : MdConstants.name}
          onPress={() =>
            Linking.openURL(
              catalog
                ? 'https://anilist.co/manga/' + manga.aniListId
                : MdConstants.baseUrl + manga.url,
            )
          }
          style={[styles.icon, { borderColor: colors.outline }]}
        >
          <Globe color={colors.primary} size={20} />
        </Pressable>
      </ScrollView>
      {saveError ? (
        <ErrorBanner message={saveError} onRetry={onFavorite} />
      ) : null}
      <View style={styles.body}>
        {wide ? quickButton : null}
        {manga.description ||
        manga.genres?.length ||
        manga.alternateTitles?.length ? (
          <View>
            <Pressable
              disabled={wide}
              accessibilityRole={wide ? 'header' : 'button'}
              accessibilityState={{ expanded }}
              style={styles.summary}
              onPress={() => setManual(!expanded)}
            >
              <Text style={[styles.heading, { color: colors.onSurface }]}>
                {t('about_this_', { arg1: t('manga') })}
              </Text>
              {!wide && (
                <Text style={{ color: colors.primary }}>
                  {t(expanded ? 'less' : 'more')}
                </Text>
              )}
              {wide ? null : expanded ? (
                <ChevronUp color={chevronColor} size={18} />
              ) : (
                <ChevronDown color={chevronColor} size={18} />
              )}
            </Pressable>
            {manga.description ? (
              <Text
                selectable
                numberOfLines={expanded ? undefined : 3}
                style={[styles.description, { color: colors.onSurfaceVariant }]}
              >
                {manga.description}
              </Text>
            ) : null}
            {expanded && manga.alternateTitles?.length ? (
              <View style={styles.alt}>
                <Text style={[styles.actionLabel, { color: colors.onSurface }]}>
                  {t('alternate_titles')}
                </Text>
                <Text
                  selectable
                  style={[
                    styles.description,
                    { color: colors.onSurfaceVariant },
                  ]}
                >
                  {manga.alternateTitles.join('  ·  ')}
                </Text>
              </View>
            ) : null}
            {manga.genres?.length ? (
              <View style={styles.tags}>
                {(expanded ? manga.genres : manga.genres.slice(0, 3)).map(
                  genre => (
                    <Text
                      key={genre}
                      style={[
                        styles.tag,
                        {
                          color: colors.onSurface,
                          backgroundColor: colors.surfaceVariant,
                        },
                      ]}
                    >
                      {genre}
                    </Text>
                  ),
                )}
              </View>
            ) : null}
          </View>
        ) : null}
        <AniListDetails
          key={manga.id}
          id={manga.aniListId}
          title={manga.title}
        />
        {!wide ? quickButton : null}
      </View>
      {linking ? (
        <DexLinkSheet
          manga={manga}
          linked={linked}
          close={() => setLinking(false)}
          select={id => {
            setLinking(false);
            if (id === linked) return;
            if (cover !== manga.coverUrl) onCover(manga.coverUrl);
            if (id) keyValueStore.setString(linkKey, id);
            else keyValueStore.delete(linkKey);
            writeLibraryCache(keyValueStore, manga, [], !!id);
            onReload();
          }}
        />
      ) : null}
      {artwork ? (
        <CoverGallery
          id={linked ?? manga.id}
          original={manga.coverUrl}
          selected={cover}
          onClose={() => setArtwork(false)}
          onSelect={url => {
            onCover(url);
            setArtwork(false);
          }}
        />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  hero: { overflow: 'hidden' },
  info: {
    padding: Size.medium,
    gap: Size.extraSmall,
    borderTopLeftRadius: Size.large,
    borderTopRightRadius: Size.large,
  },
  title: { fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  creators: { fontSize: 16 },
  details: { fontSize: 14, fontWeight: '500', marginTop: Size.extraSmall },
  actions: {
    paddingHorizontal: Size.medium,
    gap: Size.small,
    paddingVertical: Size.extraSmall,
  },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: Size.large,
    paddingHorizontal: Size.smedium,
    gap: Size.extraSmall,
    minHeight: 44,
  },
  icon: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Size.large,
    borderWidth: 1,
    width: 44,
    height: 44,
  },
  actionLabel: { fontWeight: '600', fontSize: 14 },
  body: { padding: Size.medium, gap: Size.medium },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.extraSmall,
    minHeight: 40,
  },
  heading: { flex: 1, fontSize: 17, fontWeight: '600' },
  description: { fontSize: 14, lineHeight: 21 },
  alt: { marginTop: Size.smedium, gap: Size.extraSmall },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Size.small,
    marginTop: Size.smedium,
  },
  tag: {
    paddingHorizontal: Size.smedium,
    paddingVertical: 6,
    fontSize: 12,
    borderRadius: Size.small,
  },
  quick: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.small,
    paddingHorizontal: Size.medium,
    paddingVertical: Size.medium,
    borderRadius: Size.large,
  },
  quickLabel: { fontSize: 15, fontWeight: '600' },
  quickTitle: { flex: 1, textAlign: 'right', fontSize: 13 },
  art: { flex: 1, alignItems: 'flex-end', paddingRight: Size.medium },
});
