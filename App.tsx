import React, { useMemo } from 'react';
import { StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nextProvider } from 'react-i18next';

import { ServiceProvider } from './src/app/ServiceContext';
import { openServices } from './src/core/production';
import { ErrorBanner, LoadingView } from './src/components/StateViews';
import type { ServiceContainer } from './src/core/di';
import { initI18n } from './src/i18n';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider, useTheme } from './src/theme/ThemeContext';

function ThemedNavigation() {
  const { isDark } = useTheme();
  return (
    <>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />
      <NavigationContainer>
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
