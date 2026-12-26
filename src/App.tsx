import { AppErrorBoundary } from './components/AppErrorBoundary';
import { CockpitShell } from './components/cockpit/CockpitShell';
import { LegacyDomainNotice } from './components/LegacyDomainNotice';
import { StateInit } from './components/StateInit';
import { ConfirmDialogHost } from './components/ui/ConfirmDialog';
import { Toaster } from './components/ui/Toaster';
import { TooltipProvider } from './components/ui/tooltip';
import { Route, Switch } from './lib/navigation';
import AuthCallbackPage from './routes/AuthCallbackPage';
import AuthLoginPage from './routes/AuthLoginPage';
import DebugPage from './routes/DebugPage';
import FleetMatrixPage from './routes/FleetMatrixPage';
import HomePage from './routes/HomePage';
import IndustrySkillsPage from './routes/IndustrySkillsPage';
import NotFoundPage from './routes/NotFoundPage';
import PiColoniesPage from './routes/PiColoniesPage';
import PrivacyPage from './routes/PrivacyPage';
import SettingsPage from './routes/SettingsPage';
import TrustPage from './routes/TrustPage';

const TOOLTIP_DELAY_MS = 200;

export function App() {
  return (
    <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
      <AppErrorBoundary>
        <LegacyDomainNotice>
          <StateInit />
          <CockpitShell>
            <AppErrorBoundary>
              <Switch>
                <Route path={/^\/$/} component={HomePage} />
                <Route path={/^\/fleet\/?$/} component={FleetMatrixPage} />
                <Route path={/^\/pi\/?$/} component={PiColoniesPage} />
                <Route path={/^\/industry\/?$/} component={IndustrySkillsPage} />
                <Route path={/^\/auth\/callback\/?$/} component={AuthCallbackPage} />
                <Route path={/^\/auth\/login\/?$/} component={AuthLoginPage} />
                <Route path={/^\/trust\/?$/} component={TrustPage} />
                <Route path={/^\/privacy\/?$/} component={PrivacyPage} />
                <Route path={/^\/settings\/?$/} component={SettingsPage} />
                <Route path={/^\/debug\/?$/} component={DebugPage} />
                <Route component={NotFoundPage} />
              </Switch>
            </AppErrorBoundary>
          </CockpitShell>
        </LegacyDomainNotice>
      </AppErrorBoundary>
      <Toaster />
      <ConfirmDialogHost />
    </TooltipProvider>
  );
}
