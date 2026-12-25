'use client';

import { useAppShell } from '@/components/app-frame';
import { ListingWizardView } from '@/components/views/dynamic';

export default function WizardPage() {
  const shell = useAppShell();

  return (
    <ListingWizardView
      categories={shell.categories}
      monetizationSettings={shell.monetizationSettings}
      onPublish={shell.handlePublishListing}
      onCancel={() => shell.navigate('home')}
      compactMobile={false}
    />
  );
}
