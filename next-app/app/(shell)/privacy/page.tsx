'use client';

import { useAppShell } from '@/components/app-frame';
import { LegalAndInfoView } from '@/components/views/dynamic';

export default function PrivacyPage() {
  const shell = useAppShell();

  return (
    <LegalAndInfoView
      mode="privacy"
      rules={shell.cmsData?.rules}
      settings={shell.cmsData?.settings}
      onNavigateTab={shell.navigate}
    />
  );
}
