import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import BookOpen from 'lucide-react-native/icons/book-open';
import Check from 'lucide-react-native/icons/check';
import ChevronRight from 'lucide-react-native/icons/chevron-right';
import ChartNoAxesColumn from 'lucide-react-native/icons/chart-no-axes-column';
import Folder from 'lucide-react-native/icons/folder';
import Palette from 'lucide-react-native/icons/palette';
import Settings2 from 'lucide-react-native/icons/settings-2';
import Info from 'lucide-react-native/icons/info';
import CloudDownload from 'lucide-react-native/icons/cloud-download';
import { useTranslation } from 'react-i18next';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../../navigation/types';
import { useServices } from '../../app/ServiceContext';
import { ActionSheet } from '../../components/ActionSheet';
import { SearchBar } from '../../components/SearchBar';
import { useRecents } from '../feed/recents';
import { SettingsButton } from './SettingsButton';
import { formatCacheSize } from './formatCacheSize';
import { clearMangaCache, getMangaCacheSize } from '../manga/libraryCache';
import { ReaderModes } from '../../reader/ReaderModes';
import {
  MAX_MEMORY_PRELOAD_PAGES,
  READER_PRELOAD_PREFERENCE,
} from '../../reader/preloadPolicy';
import { useReaderStore } from '../../reader/readerStore';
import { resolveColorScheme, useTheme } from '../../theme/ThemeContext';
import { lightPalettes, darkPalettes } from '../../theme/palettes';
import { AmoledColorScheme, Size } from '../../theme/tokens';

const themes = ['system', 'light', 'dark', 'amoled'] as const;
function PaletteChoices({ night }: { night: boolean }) {
  const { t } = useTranslation();
  const { colors, mode, light, dark, setLight, setDark } = useTheme();
  const options = night ? darkPalettes : lightPalettes;
  const selected = night ? dark : light;
  const select = night ? setDark : setLight;
  const title = t(night ? 'dark_theme' : 'light_theme');
  return (
    <View style={styles.paletteRow}>
      <Text style={[styles.title, { color: colors.onSurface }]}>{title}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.cards}
        keyboardShouldPersistTaps="handled"
      >
        {options.map(option => {
          const active = selected === option;
          const palette = option.colors;
          return (
            <Pressable
              key={option.name}
              onPress={() => select(option)}
              accessibilityRole="radio"
              accessibilityState={{ checked: active }}
              accessibilityLabel={title + ', ' + t(option.name)}
              style={styles.choice}
            >
              <View
                style={[
                  styles.sample,
                  {
                    backgroundColor:
                      night && mode === 'amoled'
                        ? AmoledColorScheme.surface
                        : palette.surface,
                    borderColor: active ? colors.primary : colors.outline,
                  },
                ]}
              >
                <View
                  style={[
                    styles.swatch,
                    { backgroundColor: palette.surfaceVariant },
                  ]}
                >
                  <View
                    style={[
                      styles.sampleDot,
                      { backgroundColor: palette.primary },
                    ]}
                  >
                    {active ? (
                      <Check color={palette.onPrimary} size={17} />
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.sampleLine,
                      { backgroundColor: palette.onSurfaceVariant },
                    ]}
                  />
                </View>
              </View>
              <Text
                style={[
                  styles.caption,
                  { color: active ? colors.primary : colors.onSurface },
                ]}
              >
                {t(option.name)}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}
function ThemeCards() {
  const { t } = useTranslation();
  const { colors, mode, setMode, light, dark } = useTheme();
  const system = useColorScheme();
  return (
    <>
      <View style={styles.cards}>
        {themes.map(item => {
          const palette = resolveColorScheme(item, system).isDark
            ? dark.colors
            : light.colors;
          const selected = item === mode;
          return (
            <Pressable
              key={item}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => setMode(item)}
              style={styles.card}
            >
              <View
                style={[
                  styles.preview,
                  {
                    backgroundColor:
                      item === 'amoled'
                        ? AmoledColorScheme.surface
                        : palette.surface,
                    borderColor: selected
                      ? colors.primary
                      : colors.surfaceVariant,
                  },
                ]}
              >
                <View
                  style={[styles.line, { backgroundColor: palette.onSurface }]}
                />
                <View
                  style={[
                    styles.hero,
                    { backgroundColor: palette.surfaceVariant },
                  ]}
                />
                <View
                  style={[styles.line, { backgroundColor: palette.outline }]}
                />
                <View
                  style={[styles.badge, { backgroundColor: palette.primary }]}
                >
                  {selected ? (
                    <Check size={15} color={palette.onPrimary} />
                  ) : null}
                </View>
              </View>
              <Text
                style={[
                  styles.caption,
                  { color: selected ? colors.primary : colors.onSurface },
                ]}
              >
                {t('mode_' + item)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {mode === 'light' || mode === 'system' ? (
        <PaletteChoices night={false} />
      ) : null}
      {mode !== 'light' ? <PaletteChoices night /> : null}
    </>
  );
}
export function SettingsScreen() {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const switchColors = {
    trackColor: { false: colors.outline, true: colors.primary },
    ios_backgroundColor: colors.outline,
  };
  const navigation =
    useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { keyValueStore: store, offlineDownloads } = useServices();
  const [folder, setFolder] = useState(() => offlineDownloads?.folder());
  const [folderOpen, setFolderOpen] = useState(false);
  const [choosingFolder, setChoosingFolder] = useState(false);
  async function chooseFolder() {
    setFolderOpen(false);
    setChoosingFolder(true);
    try {
      setFolder(await offlineDownloads?.chooseFolder());
    } catch {
      Alert.alert(t('offline_folder_error'));
    } finally {
      setChoosingFolder(false);
    }
  }
  const [cacheSize, setCacheSize] = useState(0);
  const cacheLabel = formatCacheSize(cacheSize, i18n.language);
  useFocusEffect(
    React.useCallback(() => {
      setCacheSize(getMangaCacheSize(store));
    }, [store]),
  );
  const [query, setQuery] = useState('');
  const [numbers, setNumbers] = useState(
    () => store.getBoolean('reader.numbers') ?? true,
  );
  const saver = useReaderStore(s => s.settings.dataSaver);
  const preloadPages = useReaderStore(s => s.settings.preloadPages);
  function setPreloadPages(value: number) {
    store.setNumber(READER_PRELOAD_PREFERENCE, value);
    useReaderStore.getState().updateSettings({ preloadPages: value });
  }
  const sections = [
    {
      icon: Palette,
      title: 'appearance',
      description: 'theme_help',
      body: <ThemeCards />,
    },
    {
      icon: Folder,
      title: 'library',
      description: 'categories',
      action: () => navigation.navigate('Categories'),
    },
    {
      icon: BookOpen,
      title: 'reader',
      description: 'reading_mode',
      body: <ReaderModes />,
    },
    {
      icon: CloudDownload,
      title: 'page_preload_amount',
      description: 'reader_preload_before_opening',
      control: (
        <View style={styles.preloadControl}>
          <SettingsButton
            label="−"
            accessibilityLabel={t('reader_preload_decrease')}
            disabled={preloadPages === 0}
            onPress={() => setPreloadPages(preloadPages - 1)}
          />
          <Text style={[styles.preloadValue, { color: colors.onSurface }]}>
            {preloadPages || t('off')}
          </Text>
          <SettingsButton
            label="+"
            accessibilityLabel={t('reader_preload_increase')}
            disabled={preloadPages === MAX_MEMORY_PRELOAD_PAGES}
            onPress={() => setPreloadPages(preloadPages + 1)}
          />
        </View>
      ),
    },
    {
      icon: Settings2,
      title: 'show_page_number',
      control: (
        <Switch
          {...switchColors}
          accessibilityLabel={t('show_page_number')}
          thumbColor={numbers ? colors.onPrimary : colors.surface}
          value={numbers}
          onValueChange={v => {
            store.setBoolean('reader.numbers', v);
            setNumbers(v);
          }}
        />
      ),
    },
    {
      icon: CloudDownload,
      title: 'data_saver',
      description: 'saver_help',
      control: (
        <Switch
          {...switchColors}
          accessibilityLabel={t('data_saver')}
          thumbColor={saver ? colors.onPrimary : colors.surface}
          value={saver}
          onValueChange={v => {
            store.setBoolean('reader.saver', v);
            useReaderStore.getState().updateSettings({ dataSaver: v });
          }}
        />
      ),
    },
    {
      icon: ChartNoAxesColumn,
      title: 'tracking',
      description: 'tracking_help',
      action: () => navigation.navigate('TrackingSettings'),
    },
    ...(offlineDownloads
      ? [
          {
            icon: CloudDownload,
            title: 'downloads',
            action: () => navigation.navigate('Downloads'),
          },
        ]
      : []),
    ...(offlineDownloads?.canChangeFolder
      ? [
          {
            icon: Folder,
            title: 'offline_download_folder',
            description: 'offline_current_folder',
            action: () => setFolderOpen(true),
          },
        ]
      : []),
    {
      icon: Folder,
      title: 'mira_backup_and_sync',
      description: 'mira_backup_and_sync_settings',
      action: () => navigation.navigate('LibraryData'),
    },
    {
      icon: Folder,
      title: 'manga_cache',
      description: 'manga_cache_size',
      control: (
        <SettingsButton
          label={t('clear_manga_cache')}
          disabled={cacheSize === 0}
          onPress={() => {
            useRecents.setState({ updates: [] });
            clearMangaCache(store);
            setCacheSize(getMangaCacheSize(store));
          }}
        />
      ),
    },
    {
      icon: Info,
      title: 'about',
      description: 'app_name',
      action: () => navigation.navigate('About'),
    },
  ].filter(s =>
    (t(s.title) + ' ' + (s.description ? t(s.description) : ''))
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      style={{ backgroundColor: colors.surface }}
      contentContainerStyle={styles.content}
    >
      <SearchBar
        value={query}
        onChangeText={setQuery}
        placeholder={t('search_settings')}
      />
      {sections.map(
        ({ title, description, icon: Icon, body, action, control }) => (
          <View
            key={title}
            style={[
              styles.section,
              { borderBottomColor: colors.surfaceVariant },
            ]}
          >
            <View style={styles.row}>
              <Pressable
                disabled={!action}
                accessibilityRole={action ? 'button' : undefined}
                onPress={action}
                style={styles.rowContent}
              >
                <Icon size={23} color={colors.primary} />
                <View style={styles.copy}>
                  <Text style={[styles.title, { color: colors.onSurface }]}>
                    {t(title)}
                  </Text>
                  {description ? (
                    <Text
                      style={[
                        styles.description,
                        { color: colors.onSurfaceVariant },
                      ]}
                    >
                      {t(description, {
                        size: cacheLabel,
                        folder: folder?.name ?? t('offline_app_folder'),
                      })}
                    </Text>
                  ) : null}
                </View>
                {action ? (
                  <ChevronRight color={colors.onSurfaceVariant} size={20} />
                ) : null}
              </Pressable>
              {control ? <View style={styles.control}>{control}</View> : null}
            </View>
            {body}
          </View>
        ),
      )}
      {folderOpen ? (
        <ActionSheet onClose={() => setFolderOpen(false)}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: colors.onSurface }]}
          >
            {t('offline_download_folder')}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }}>
            {t('offline_current_folder', {
              folder: folder?.name ?? t('offline_app_folder'),
            })}
          </Text>
          <Text style={{ color: colors.onSurfaceVariant }}>
            {t('offline_folder_hint')}
          </Text>
          <SettingsButton
            label={t('offline_choose_folder')}
            disabled={choosingFolder}
            onPress={chooseFolder}
          />
          {folder ? (
            <SettingsButton
              label={t('offline_restore_folder')}
              disabled={choosingFolder}
              onPress={() => {
                offlineDownloads?.resetFolder();
                setFolder(undefined);
                setFolderOpen(false);
              }}
            />
          ) : null}
        </ActionSheet>
      ) : null}
      {!sections.length ? (
        <Text style={[styles.caption, { color: colors.onSurface }]}>
          {t('no_results_found')}
        </Text>
      ) : null}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: {
    paddingBottom: Size.huge,
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
  },
  section: {
    padding: Size.medium,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: Size.medium,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.medium,
    minHeight: 40,
  },
  rowContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.medium,
    minHeight: 40,
  },
  copy: { flex: 1 },
  control: { maxWidth: '54%', flexShrink: 1 },
  preloadControl: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Size.extraSmall,
  },
  preloadValue: {
    minWidth: 24,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  title: { fontSize: 16, fontWeight: '500' },
  description: { fontSize: 13, marginTop: 3, lineHeight: 18 },
  paletteRow: { gap: Size.small },
  choice: { width: 94, gap: Size.small },
  sample: {
    borderRadius: Size.medium,
    borderWidth: 2,
    padding: Size.small,
    height: 64,
    justifyContent: 'center',
  },
  swatch: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Size.extraSmall,
    borderRadius: Size.large,
    gap: Size.extraSmall,
  },
  sampleDot: {
    height: 26,
    width: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sampleLine: { height: 4, width: 23, borderRadius: 2 },
  cards: { flexDirection: 'row', gap: Size.small },
  card: { flex: 1, gap: Size.small },
  caption: { fontSize: 12, textAlign: 'center', fontWeight: '500' },
  preview: {
    height: 110,
    borderWidth: 2,
    borderRadius: Size.smedium,
    padding: Size.small,
    gap: Size.small,
  },
  line: { height: 4, borderRadius: 2, width: '70%' },
  hero: { flex: 1, borderRadius: Size.extraSmall },
  badge: {
    height: 20,
    width: 20,
    borderRadius: 10,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
