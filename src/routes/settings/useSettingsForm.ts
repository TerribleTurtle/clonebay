import { useState, useSyncExternalStore, type SetStateAction } from 'react';
import { configSchema } from '../../lib/schemas/configSchema';
import { useSettingsStore } from '../../store/useSettingsStore';

export interface DraftSettings {
  walletYellowThreshold: number;
  walletRedThreshold: number;
}

export type SettingsErrorField = 'walletYellowThreshold' | 'walletRedThreshold';

export interface SaveSettingsResult {
  ok: boolean;
  firstErrorField?: SettingsErrorField;
}

interface DraftOverride {
  draft: DraftSettings;
  errors: Record<string, string>;
}

const subscribeNoop = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export function useSettingsForm() {
  const settings = useSettingsStore();
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );

  const storeDraft: DraftSettings = {
    walletYellowThreshold: settings.walletYellowThreshold,
    walletRedThreshold: settings.walletRedThreshold,
  };

  const [prevBase, setPrevBase] = useState<DraftSettings>(storeDraft);
  const [override, setOverride] = useState<DraftOverride | null>(null);

  const storeChanged =
    prevBase.walletYellowThreshold !== settings.walletYellowThreshold ||
    prevBase.walletRedThreshold !== settings.walletRedThreshold;

  if (storeChanged) {
    setPrevBase(storeDraft);
    if (override !== null) {
      setOverride(null);
    }
  }

  const activeOverride = storeChanged ? null : override;
  const draftSettings = activeOverride?.draft ?? storeDraft;
  const errors = activeOverride?.errors ?? {};
  const isDirty =
    draftSettings.walletYellowThreshold !== settings.walletYellowThreshold ||
    draftSettings.walletRedThreshold !== settings.walletRedThreshold;

  const setDraftSettings = (updater: SetStateAction<DraftSettings>) => {
    setOverride((prev) => {
      const currentDraft = prev?.draft ?? storeDraft;
      const nextDraft = typeof updater === 'function' ? updater(currentDraft) : updater;
      return {
        draft: nextDraft,
        errors: prev?.errors ?? {},
      };
    });
  };

  const handleSave = (): SaveSettingsResult => {
    const result = configSchema.safeParse(draftSettings);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      const yellowErr = fieldErrors['walletYellowThreshold']?.[0] || '';
      const redErr = fieldErrors['walletRedThreshold']?.[0] || '';
      setOverride({
        draft: draftSettings,
        errors: {
          walletYellowThreshold: yellowErr,
          walletRedThreshold: redErr,
        },
      });
      return {
        ok: false,
        firstErrorField: yellowErr ? 'walletYellowThreshold' : 'walletRedThreshold',
      };
    }

    setOverride(null);
    settings.setWalletYellowThreshold(draftSettings.walletYellowThreshold);
    settings.setWalletRedThreshold(draftSettings.walletRedThreshold);
    return { ok: true };
  };

  const formSettings = {
    ...settings,
    resetToDefaults: () => {
      setOverride(null);
      settings.resetWalletThresholds();
    },
  };

  return {
    mounted,
    draftSettings,
    setDraftSettings,
    isDirty,
    errors,
    handleSave,
    settings: formSettings,
  };
}
