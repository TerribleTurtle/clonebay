import { useState, useSyncExternalStore, type SetStateAction } from "react";
import { useSettingsStore } from "../../store/useSettingsStore";
import { configSchema } from "../../lib/schemas/configSchema";

interface DraftSettings {
  walletYellowThreshold: number;
  walletRedThreshold: number;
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

  const setDraftSettings = (updater: SetStateAction<DraftSettings>) => {
    setOverride((prev) => {
      const currentDraft = prev?.draft ?? storeDraft;
      const nextDraft =
        typeof updater === "function" ? updater(currentDraft) : updater;
      return {
        draft: nextDraft,
        errors: prev?.errors ?? {},
      };
    });
  };

  const handleSave = () => {
    const result = configSchema.safeParse(draftSettings);
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors;
      setOverride({
        draft: draftSettings,
        errors: {
          walletYellowThreshold: fieldErrors["walletYellowThreshold"]?.[0] || "",
          walletRedThreshold: fieldErrors["walletRedThreshold"]?.[0] || "",
        },
      });
      return;
    }

    setOverride(null);
    settings.setWalletYellowThreshold(draftSettings.walletYellowThreshold);
    settings.setWalletRedThreshold(draftSettings.walletRedThreshold);
  };

  const formSettings = {
    ...settings,
    resetToDefaults: () => {
      setOverride(null);
      settings.resetToDefaults();
    },
  };

  return {
    mounted,
    draftSettings,
    setDraftSettings,
    errors,
    handleSave,
    settings: formSettings,
  };
}
