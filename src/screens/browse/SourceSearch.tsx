import React, { useEffect, useState } from 'react';
import {
  Button,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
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
import { MergeType } from '../../domain/models/enums';
import { useTheme } from '../../theme/ThemeContext';
import { Size } from '../../theme/tokens';

const sources = MERGED_SOURCES.filter(
  source =>
    source.type === MergeType.Komga || source.type === MergeType.Suwayomi,
);
type ResultRow = { id: string; title: string; path: string };

async function searchServer(
  type: number,
  server: string,
  query: string,
  signal: AbortSignal,
  authorization?: string,
): Promise<ResultRow[]> {
  const headers = authorization ? { Authorization: authorization } : undefined;
  if (type === MergeType.Komga) {
    const response = await fetch(
      server +
        '/api/v1/series?size=50&deleted=false&search=' +
        encodeURIComponent(query),
      { signal, headers },
    );
    if (!response.ok) throw new Error('Komga request failed');
    const result = (await response.json()) as {
      content: { id: string; metadata: { title: string } }[];
    };
    return result.content.map(item => ({
      id: item.id,
      title: item.metadata.title,
      path: '/series/' + encodeURIComponent(item.id),
    }));
  }
  const response = await fetch(server + '/api/graphql', {
    method: 'POST',
    signal,
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query:
        'query ($input:String){mangas(first:50,condition:{inLibrary:true},filter:{title:{includesInsensitive:$input}}){nodes{id title source{isNsfw}}}}',
      variables: { input: query },
    }),
  });
  if (!response.ok) throw new Error('Suwayomi request failed');
  const result = (await response.json()) as {
    data?: {
      mangas: {
        nodes: { id: number; title: string; source?: { isNsfw: boolean } }[];
      };
    };
  };
  if (!result.data) throw new Error('Suwayomi request failed');
  return result.data.mangas.nodes
    .filter(item => item.source?.isNsfw === false)
    .map(item => ({
      id: String(item.id),
      title: item.title,
      path: '/manga/' + item.id,
    }));
}

export function SourceSearch({
  query,
  submission,
}: {
  query: string;
  submission: number;
}) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { keyValueStore, secureStore } = useServices();
  const [selected, setSelected] = useState<number>(MergeType.Komga);
  const [server, setServer] = useState(
    () => keyValueStore.getString('browse.source.' + selected) ?? '',
  );
  const [draft, setDraft] = useState(server);
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<ResultRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setItems([]);
    setFailed(false);
    if (!server) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    secureStore
      .getSecret('browse.source.' + selected + '.' + server)
      .then(result => {
        if (result.isErr()) throw result.error;
        return searchServer(
          selected,
          server,
          query.trim(),
          controller.signal,
          result.value ?? undefined,
        );
      })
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
  }, [selected, server, query, submission, retry, secureStore]);
  async function save() {
    setSaving(true);
    try {
      const parsed = new URL(draft.trim());
      if (
        parsed.protocol !== 'https:' ||
        parsed.username ||
        parsed.password ||
        parsed.search ||
        parsed.hash
      )
        throw new Error();
      const url = parsed.href.replace(/\/+$/, '');
      if (user || password) {
        if (!user || !password || user.includes(':'))
          throw new Error('Invalid credentials');
        const bytes = encodeURIComponent(user + ':' + password).replace(
          /%([0-9A-F]{2})/g,
          (_, hex: string) => String.fromCharCode(parseInt(hex, 16)),
        );
        const alphabet =
          'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
        let encoded = '';
        for (let i = 0; i < bytes.length; i += 3) {
          const first = bytes.charCodeAt(i),
            second = bytes.charCodeAt(i + 1) || 0,
            third = bytes.charCodeAt(i + 2) || 0;
          encoded +=
            alphabet[Math.floor(first / 4)] +
            alphabet[(first % 4) * 16 + Math.floor(second / 16)] +
            (i + 1 < bytes.length
              ? alphabet[(second % 16) * 4 + Math.floor(third / 64)]
              : '=') +
            (i + 2 < bytes.length ? alphabet[third % 64] : '=');
        }
        const result = await secureStore.setSecret(
          'browse.source.' + selected + '.' + url,
          'Basic ' + encoded,
        );
        if (result.isErr()) throw result.error;
      }
      keyValueStore.setString('browse.source.' + selected, url);
      setUser('');
      setPassword('');
      setServer(url);
      setRetry(retry + 1);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={styles.container}>
      <View style={styles.row}>
        {sources.map(source => (
          <Pressable
            key={source.type}
            disabled={saving}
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
            onPress={() => {
              const url =
                keyValueStore.getString('browse.source.' + source.type) ?? '';
              setUser('');
              setPassword('');
              setSelected(source.type);
              setDraft(url);
              setServer(url);
            }}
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
      </View>
      <TextInput
        accessibilityLabel={t('source_server_url')}
        placeholder={t('source_server_url')}
        placeholderTextColor={colors.onSurfaceVariant}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        value={draft}
        onChangeText={setDraft}
        style={[
          styles.input,
          { color: colors.onSurface, backgroundColor: colors.surfaceVariant },
        ]}
      />
      <View style={styles.row}>
        <TextInput
          accessibilityLabel={t('source_username')}
          placeholder={t('source_username')}
          placeholderTextColor={colors.onSurfaceVariant}
          autoCapitalize="none"
          value={user}
          onChangeText={setUser}
          style={[
            styles.input,
            styles.credential,
            { color: colors.onSurface, backgroundColor: colors.surfaceVariant },
          ]}
        />
        <TextInput
          accessibilityLabel={t('source_password')}
          placeholder={t('source_password')}
          placeholderTextColor={colors.onSurfaceVariant}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={[
            styles.input,
            styles.credential,
            { color: colors.onSurface, backgroundColor: colors.surfaceVariant },
          ]}
        />
      </View>
      <Button title={t('save')} disabled={saving} onPress={save} />
      {failed ? (
        <ErrorBanner message={t('source_server_error')} onRetry={save} />
      ) : null}
      {loading ? (
        <LoadingView />
      ) : server && !failed ? (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          ListEmptyComponent={<EmptyState title={t('no_results_found')} />}
          renderItem={({ item }) => (
            <Pressable
              accessibilityRole="link"
              onPress={() => Linking.openURL(server + item.path)}
              style={styles.result}
            >
              <Text style={{ color: colors.onSurface }}>{item.title}</Text>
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
  credential: { flex: 1 },
  input: {
    minHeight: 48,
    paddingHorizontal: Size.medium,
    borderRadius: Size.medium,
  },
  result: { paddingVertical: Size.medium },
});
