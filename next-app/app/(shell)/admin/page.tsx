'use client';

import { useAppShell } from '@/components/app-frame';
import { AdminConsoleView } from '@/components/views/dynamic';
import { apiFetchCms } from '@shared/lib/api.ts';

export default function AdminPage() {
  const shell = useAppShell();

  return (
    <AdminConsoleView
      onBack={() => shell.navigate('home')}
      onOpenListing={shell.handleSelectListing}
      onShowToast={shell.showToast}
      onSettingsUpdated={(next) => shell.setMonetizationSettings(next)}
      onMarketplaceChanged={() => {
        void shell.reloadMarketplace(false);
      }}
      onCmsUpdated={() => {
        void apiFetchCms()
          .then((next) => shell.setCmsData(next))
          .catch(() => undefined);
      }}
    />
  );
}
