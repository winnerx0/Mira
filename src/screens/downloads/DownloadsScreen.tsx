import React from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import Trash2 from 'lucide-react-native/icons/trash-2';
import RotateCcw from 'lucide-react-native/icons/rotate-ccw';
import { useServices } from '../../app/ServiceContext';
import { EmptyState } from '../../components/StateViews';
import {
  useDownloadStore,
  type DownloadStatus,
} from '../../data/downloads/downloadStore';
import type { RootStackParamList } from '../../navigation/types';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

const labels: Record<DownloadStatus, string> = {
  queued: 'offline_download_queued',
  downloading: 'downloading_progress',
  paused: 'download_paused',
  completed: 'downloaded',
  error: 'download_error',
};

export function DownloadsScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, 'Downloads'>) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { offlineDownloads } = useServices();
  const queue = useDownloadStore(state => state.queue);
  return (
    <FlatList
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
      data={queue}
      keyExtractor={item => item.chapterId}
      ListEmptyComponent={<EmptyState title={t('offline_downloads_empty')} />}
      renderItem={({ item }) => (
        <View style={[styles.row, { borderBottomColor: colors.outline }]}>
          <Pressable
            accessibilityRole={
              item.status === 'completed' ? 'button' : undefined
            }
            disabled={item.status !== 'completed'}
            onPress={() =>
              navigation.navigate('Reader', {
                chapterId: item.chapterId,
                mangaId: item.mangaId,
                title: item.chapterTitle,
              })
            }
            style={styles.details}
          >
            <Text style={[styles.title, { color: colors.onSurface }]}>
              {item.mangaTitle}
            </Text>
            <Text style={{ color: colors.onSurface }}>{item.chapterTitle}</Text>
            <Text style={{ color: colors.onSurfaceVariant }}>
              {t(
                item.status === 'downloading' && !item.totalPages
                  ? 'downloading'
                  : labels[item.status],
                {
                  arg1: item.downloadedPages,
                  arg2: item.totalPages,
                },
              )}
            </Text>
          </Pressable>
          {item.status === 'error' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('retry')}
              style={styles.action}
              onPress={() => offlineDownloads?.enqueue(item)}
            >
              <RotateCcw size={21} color={colors.primary} />
            </Pressable>
          ) : null}
          {item.status !== 'downloading' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(
                item.status === 'completed' ? 'remove_download' : 'cancel',
              )}
              style={styles.action}
              onPress={() => {
                offlineDownloads
                  ?.remove(item.chapterId)
                  .catch(() =>
                    Alert.alert(t('offline_download_remove_failed')),
                  );
              }}
            >
              <Trash2 size={21} color={colors.primary} />
            </Pressable>
          ) : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    padding: Size.medium,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  details: { flex: 1, gap: Size.extraSmall, paddingVertical: Size.medium },
  title: { fontWeight: '600', fontSize: 16 },
  action: { padding: Size.smedium },
});
