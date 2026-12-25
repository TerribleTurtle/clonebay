import { AppErrorBoundary } from './components/AppErrorBoundary';
import { Footer } from './components/Footer';
import { GlobalHeader } from './components/GlobalHeader';
import { LegacyDomainNotice } from './components/LegacyDomainNotice';
import { StateInit } from './components/StateInit';
import { Toaster } from './components/ui/Toaster';
import { Route, Switch } from './lib/navigation';
import AuthCallbackPage from './routes/AuthCallbackPage';
import AuthLoginPage from './routes/AuthLoginPage';
import DebugPage from './routes/DebugPage';
import HomePage from './routes/HomePage';
import NotFoundPage from './routes/NotFoundPage';
import PrivacyPage from './routes/PrivacyPage';
import SettingsPage from './routes/SettingsPage';
import TrustPage from './routes/TrustPage';

export function App() {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-4 focus:bg-zinc-950 focus:text-cyan-400 focus:border-cyan-500 focus:border"
      >
        Skip to main content
      </a>
      <GlobalHeader />
      <main
        id="main-content"
        className="flex-1 w-full max-w-7xl 2xl:max-w-[1600px] mx-auto p-4 sm:p-6 flex flex-col"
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
      <StateInit />
    </>
  );
}
