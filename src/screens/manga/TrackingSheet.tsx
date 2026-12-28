import { getAniListToken } from '../../data/trackers/aniListAuth';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { aniListRequest } from '../../data/trackers/aniList';
import React, { useState } from 'react';
import {
  Button,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import Minus from 'lucide-react-native/icons/minus';
import Plus from 'lucide-react-native/icons/plus';
import Star from 'lucide-react-native/icons/star';
import X from 'lucide-react-native/icons/x';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useServices } from '../../app/ServiceContext';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

const statuses = [
  'reading',
  'plan_to_read',
  'completed',
  'on_hold',
  'dropped',
] as const;
export function TrackingSheet({
  id,
  title,
  close,
  aniListId,
}: {
  id: string;
  aniListId?: number;
  title: string;
  close: () => void;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const services = useServices();
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const store = services.keyValueStore;
  const [connected, setConnected] = useState(() =>
    Boolean(store.getString('anilist.viewer')),
  );
  const key = 'tracking.' + id + '.';
  const [status, setStatus] = useState(() => store.getString(key + 'status'));
  const [progress, setProgress] = useState(
    () => store.getNumber(key + 'progress') ?? 0,
  );
  const [score, setScore] = useState(() => store.getNumber(key + 'score') ?? 0);
  const [syncState, setSyncState] = useState<
    'idle' | 'sending' | 'done' | 'failed'
  >('idle');
  async function sync() {
    if (!aniListId || !status) return;
    setSyncState('sending');
    try {
      const token = await getAniListToken(services);
      if (!token) {
        setConnected(false);
        setSyncState('idle');
        return;
      }
      const statusesByName: Record<string, string> = {
        reading: 'CURRENT',
        plan_to_read: 'PLANNING',
        completed: 'COMPLETED',
        on_hold: 'PAUSED',
        dropped: 'DROPPED',
      };
      await aniListRequest(
        'mutation ($id:Int,$status:MediaListStatus,$progress:Int,$score:Int){SaveMediaListEntry(mediaId:$id,status:$status,progress:$progress,scoreRaw:$score){id}}',
        {
          id: aniListId,
          status: statusesByName[status],
          progress,
          score: score * 20,
        },
        { token },
      );
      setSyncState('done');
    } catch {
      setSyncState('failed');
    }
  }
  function change(value: number) {
    const next = Math.max(0, value);
    store.setNumber(key + 'progress', next);
    setProgress(next);
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityLabel={t('close')}
          style={styles.scrim}
          onPress={close}
        />
        <ScrollView
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bottom + Size.large },
          ]}
        >
          <View style={styles.row}>
            <Text style={[styles.heading, { color: colors.onSurface }]}>
              {t('local_tracking')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('close')}
              hitSlop={10}
              onPress={close}
            >
              <X color={colors.onSurface} />
            </Pressable>
          </View>
          <Text style={{ color: colors.onSurfaceVariant }}>{title}</Text>
          <View style={styles.options}>
            {statuses.map(s => (
              <Pressable
                key={s}
                accessibilityRole="button"
                accessibilityState={{ selected: s === status }}
                onPress={() => {
                  if (status === s) {
                    store.delete(key + 'status');
                    setStatus(undefined);
                  } else {
                    store.setString(key + 'status', s);
                    setStatus(s);
                  }
                }}
                style={[
                  styles.option,
                  {
                    backgroundColor:
                      s === status ? colors.primary : colors.surfaceVariant,
                  },
                ]}
              >
                <Text
                  style={{
                    color: s === status ? colors.onPrimary : colors.onSurface,
                  }}
                >
                  {t(s)}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.onSurface }]}>
              {t('chapters_read')}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('decrease_progress')}
              hitSlop={8}
              onPress={() => change(progress - 1)}
            >
              <Minus color={colors.primary} />
            </Pressable>
            <Text style={{ color: colors.onSurface }}>{progress}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('increase_progress')}
              hitSlop={8}
              onPress={() => change(progress + 1)}
            >
              <Plus color={colors.primary} />
            </Pressable>
          </View>
          <View style={styles.row}>
            <Text style={[styles.label, { color: colors.onSurface }]}>
              {t('score')}
            </Text>
            {[1, 2, 3, 4, 5].map(n => (
              <Pressable
                key={n}
                accessibilityRole="button"
                accessibilityLabel={n + '/5'}
                hitSlop={5}
                onPress={() => {
                  const next = score === n ? 0 : n;
                  store.setNumber(key + 'score', next);
                  setScore(next);
                }}
              >
                <Star
                  size={22}
                  color={colors.primary}
                  fill={score >= n ? colors.primary : 'transparent'}
                />
              </Pressable>
            ))}
          </View>
          {aniListId && connected ? (
            <Button
              title={t('anilist_sync')}
              disabled={!status || syncState === 'sending'}
              onPress={sync}
            />
          ) : aniListId ? (
            <Button
              title={t('anilist_authorize')}
              onPress={() => {
                close();
                navigation.navigate('TrackingSettings');
              }}
            />
          ) : null}
          {syncState === 'done' || syncState === 'failed' ? (
            <Text
              accessibilityLiveRegion="polite"
              style={{ color: colors.onSurface }}
            >
              {t(syncState === 'done' ? 'anilist_synced' : 'anilist_error')}
            </Text>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: '#0008' },
  scrim: { ...StyleSheet.absoluteFill },
  sheet: {
    flexGrow: 0,
    maxHeight: '85%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
  },
  content: { padding: Size.large, gap: Size.medium },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.smedium,
    minHeight: 44,
  },
  heading: { flex: 1, fontSize: 22, fontWeight: '600' },
  label: { flex: 1, fontSize: 15 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: Size.small },
  option: {
    paddingHorizontal: Size.medium,
    paddingVertical: Size.smedium,
    borderRadius: Size.large,
  },
});
