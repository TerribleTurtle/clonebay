import { AppErrorBoundary } from './components/AppErrorBoundary';
import { Footer } from './components/Footer';
import { GlobalHeader } from './components/GlobalHeader';
import { LegacyDomainNotice } from './components/LegacyDomainNotice';
import { StateInit } from './components/StateInit';
import { ConfirmDialogHost } from './components/ui/ConfirmDialog';
import { Toaster } from './components/ui/Toaster';
import { TooltipProvider } from './components/ui/tooltip';
import { Route, Switch } from './lib/navigation';
import AuthCallbackPage from './routes/AuthCallbackPage';
import AuthLoginPage from './routes/AuthLoginPage';
import DebugPage from './routes/DebugPage';
import HomePage from './routes/HomePage';
import NotFoundPage from './routes/NotFoundPage';
import PrivacyPage from './routes/PrivacyPage';
import SettingsPage from './routes/SettingsPage';
import TrustPage from './routes/TrustPage';

const TOOLTIP_DELAY_MS = 200;

export function App() {
  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-panel focus:text-accent focus:border-accent focus:border"
      >
        Skip to main content
      </a>
      <GlobalHeader />
      <main
        id="main-content"
        className="flex-1 w-full max-w-7xl 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex flex-col"
      >
        <LegacyDomainNotice>
          <AppErrorBoundary>
            <Switch>
              <Route path={/^\/$/} component={HomePage} />
              <Route path={/^\/auth\/callback\/?$/} component={AuthCallbackPage} />
              <Route path={/^\/auth\/login\/?$/} component={AuthLoginPage} />
              <Route path={/^\/trust\/?$/} component={TrustPage} />
              <Route path={/^\/privacy\/?$/} component={PrivacyPage} />
              <Route path={/^\/settings\/?$/} component={SettingsPage} />
              <Route path={/^\/debug\/?$/} component={DebugPage} />
              <Route component={NotFoundPage} />
            </Switch>
          </AppErrorBoundary>
        </LegacyDomainNotice>
      </main>
      <Footer />
      <Toaster />
      <ConfirmDialogHost />
      <StateInit />
    </TooltipProvider>
  );
}
