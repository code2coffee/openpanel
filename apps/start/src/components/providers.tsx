import { NuqsAdapter } from 'nuqs/adapters/tanstack-router';
import { useRef } from 'react';
import { Provider as ReduxProvider } from 'react-redux';
import { Toaster } from 'sonner';
import { ThemeProvider } from './theme-provider';
import {
  ChartConfigProvider,
  type ChartConfigValue,
} from '@/components/charts/chart-config-context';
import { NotificationProvider } from '@/components/notifications/notification-provider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { PageContextProvider } from '@/contexts/page-context';
import { I18nProvider } from '@/i18n';
import { ModalProvider } from '@/modals';
import type { AppStore } from '@/redux';
import makeStore from '@/redux';

// Dense time series are hovered bucket to bucket; bklit's default springs
// read as lag there.
const SNAPPY_SPRING = { stiffness: 1000, damping: 60 };
const CHART_CONFIG: ChartConfigValue = {
  tooltipSpring: SNAPPY_SPRING,
  tooltipBoxSpring: SNAPPY_SPRING,
  highlightSpring: SNAPPY_SPRING,
};

export function Providers({
  children,
  userId,
  initialProjectDefaultLocale,
  initialWorkspaceDefaultLocale,
}: {
  children: React.ReactNode;
  userId?: string | null;
  initialProjectDefaultLocale?: string | null;
  initialWorkspaceDefaultLocale?: string | null;
}) {
  const storeRef = useRef<AppStore>(undefined);
  if (!storeRef.current) {
    storeRef.current = makeStore();
  }

  return (
    <NuqsAdapter>
      <ThemeProvider>
        <I18nProvider
          initialProjectDefaultLocale={initialProjectDefaultLocale}
          initialWorkspaceDefaultLocale={initialWorkspaceDefaultLocale}
          userId={userId}
        >
          <ReduxProvider store={storeRef.current}>
            <TooltipProvider delayDuration={200}>
              <ChartConfigProvider value={CHART_CONFIG}>
                <PageContextProvider>
                  {children}
                  <NotificationProvider />
                  <Toaster />
                  <ModalProvider />
                </PageContextProvider>
              </ChartConfigProvider>
            </TooltipProvider>
          </ReduxProvider>
        </I18nProvider>
      </ThemeProvider>
    </NuqsAdapter>
  );
}
