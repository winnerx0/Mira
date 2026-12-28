import React, { useMemo } from 'react';
import { Linking, StatusBar } from 'react-native';
import {
  NavigationContainer,
  useNavigationContainerRef,
} from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';

import type { RootStackParamList } from './src/navigation/types';
import { finishAniListLogin } from './src/data/trackers/aniListAuth';
import { ServiceProvider, useServices } from './src/app/ServiceContext';
import { openServices } from './src/core/production';
import { ErrorBanner, LoadingView } from './src/components/StateViews';
import type { ServiceContainer } from './src/core/di';
import { initI18n } from './src/i18n';
import { persistRecents } from './src/screens/feed/recents';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

function ThemedNavigation() {
  const { isDark } = useTheme();
  const services = useServices();
  const navigation = useNavigationContainerRef<RootStackParamList>();
  const [ready, setReady] = React.useState(false);
  React.useEffect(() => {
    if (!ready) return;
    const handle = async (url?: string | null) => {
      if (!url) return;
      const login = await finishAniListLogin(services, url);
      if (login && navigation.isReady())
        navigation.navigate('TrackingSettings', { login });
    };
    const subscription = Linking.addEventListener('url', event =>
      handle(event.url),
    );
    Linking.getInitialURL()
      .then(handle)
      .catch(() => undefined);
    return () => subscription.remove();
  }, [navigation, ready, services]);
  return (
    <>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavigationContainer ref={navigation} onReady={() => setReady(true)}>
        <RootNavigator />
      </NavigationContainer>
    </>
  );
}

export default function App() {
  const i18n = useMemo(() => initI18n(), []);
  const [container, setContainer] = React.useState<ServiceContainer>();
  const [failed, setFailed] = React.useState(false);
  const start = React.useCallback(() => {
    setFailed(false);
    openServices()
      .then(setContainer)
      .catch(() => setFailed(true));
  }, []);
  React.useEffect(start, [start]);
  React.useLayoutEffect(() => {
    if (container) return persistRecents(container.keyValueStore);
  }, [container]);
  if (!container)
    return (
      <ThemeProvider>
        {failed ? (
          <ErrorBanner message={i18n.t('storage_error')} onRetry={start} />
        ) : (
          <LoadingView />
        )}
      </ThemeProvider>
    );

  return (
    <I18nextProvider i18n={i18n}>
      <SafeAreaProvider>
        <ServiceProvider container={container}>
          <ThemeProvider storage={container.keyValueStore}>
            <ThemedNavigation />
          </ThemeProvider>
        </ServiceProvider>
      </SafeAreaProvider>
    </I18nextProvider>
  );
}
