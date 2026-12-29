import React, { useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { useServices } from '../../app/ServiceContext';
import { isMergedChapter } from '../../data/sources/merged/mergeSources';
import { MdConstants } from '../../data/network/mangadex/constants';
import type { ChapterSummary } from '../../data/network/mangadex/mappers';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';
import { chapterSources } from './chapters';

export interface ChapterSelection {
  chapter: ChapterSummary;
  x: number;
  y: number;
}

interface Props {
  selection: ChapterSelection;
  onClose: () => void;
  onMarkPrevious: (read: boolean) => void;
  onBlock: (source: string) => void;
  downloadAction?: { label: string; run: () => void };
}

export function ChapterMenu({
  selection,
  onClose,
  onMarkPrevious,
  onBlock,
  downloadAction,
}: Props) {
  const { chapter, x, y } = selection;
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { mangaDexClient } = useServices();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [page, setPage] = useState<'main' | 'previous' | 'block'>('main');
  const [menuHeight, setMenuHeight] = useState(208);
  const sources = chapterSources(chapter);
  const menuWidth = Math.min(
    252,
    width - insets.left - insets.right - Size.medium,
  );
  const left = Math.max(
    insets.left + Size.small,
    Math.min(x - Size.medium, width - menuWidth - insets.right - Size.small),
  );
  const bottom = height - insets.bottom - Size.small;
  const top = Math.max(
    insets.top + Size.small,
    y + menuHeight + Size.small <= bottom
      ? y + Size.small
      : y - menuHeight - Size.small,
  );

  function dismiss() {
    if (page === 'main') onClose();
    else setPage('main');
  }

  async function openLink(comments: boolean) {
    onClose();
    try {
      let url = chapter.externalUrl ?? MdConstants.baseUrl + chapter.url;
      if (comments) {
        const result = await mangaDexClient.chapterStatistics(chapter.id);
        const thread =
          result.isOk() &&
          result.value.statistics[chapter.id]?.comments?.threadId;
        if (!thread) {
          Alert.alert(t('comments'), t('comments_unavailable'));
          return;
        }
        url = MdConstants.forumUrl + thread;
      }
      await Linking.openURL(url);
    } catch {
      Alert.alert(t('chapter_link_error'));
    }
  }

  function row(label: string, action: () => void, direction?: 'next' | 'back') {
    return (
      <Pressable
        key={label}
        accessibilityRole="menuitem"
        onPress={action}
        style={({ pressed }) => [
          styles.row,
          pressed && { backgroundColor: colors.surfaceVariant },
        ]}
      >
        {direction === 'back' && (
          <ChevronLeft color={colors.primary} size={18} />
        )}
        <Text style={[styles.label, { color: colors.onSurface }]}>{label}</Text>
        {direction === 'next' && (
          <ChevronRight color={colors.onSurfaceVariant} size={18} />
        )}
      </Pressable>
    );
  }

  return (
    <Modal
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={dismiss}
    >
      <Pressable
        accessible={false}
        style={StyleSheet.absoluteFill}
        onPress={onClose}
      />
      <ScrollView
        accessibilityRole="menu"
        onLayout={event => setMenuHeight(event.nativeEvent.layout.height)}
        style={[
          styles.menu,
          {
            left,
            top,
            width: menuWidth,
            maxHeight: bottom - insets.top - Size.small,
            backgroundColor: colors.surface,
            borderColor: colors.outline,
          },
        ]}
      >
        {page === 'main' ? (
          <>
            {downloadAction
              ? row(downloadAction.label, downloadAction.run)
              : null}
            {row(t('open_in_browser'), () => openLink(false))}
            {row(t('mark_previous_as'), () => setPage('previous'), 'next')}
            {sources.length > 0 &&
              row(t('block_scanlator'), () => setPage('block'), 'next')}
            {!isMergedChapter(chapter) &&
              row(t('comments'), () => openLink(true))}
          </>
        ) : (
          <>
            {row(t('back'), dismiss, 'back')}
            {page === 'previous' ? (
              <>
                {row(t('read'), () => onMarkPrevious(true))}
                {row(t('unread'), () => onMarkPrevious(false))}
              </>
            ) : (
              sources.map(name => row(name, () => onBlock(name)))
            )}
          </>
        )}
      </ScrollView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: 'absolute',
    borderRadius: Size.smedium,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    paddingVertical: Size.extraSmall,
  },
  row: {
    minHeight: Size.huge,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.small,
    paddingHorizontal: Size.medium,
    paddingVertical: Size.small,
  },
  label: { flex: 1, fontSize: 16 },
});
