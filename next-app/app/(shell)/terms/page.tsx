'use client';

import { useAppShell } from '@/components/app-frame';
import { LegalAndInfoView } from '@/components/views/dynamic';

export default function TermsPage() {
  const shell = useAppShell();

  return (
    <LegalAndInfoView
      mode="terms"
      rules={shell.cmsData?.rules}
      settings={shell.cmsData?.settings}
      onNavigateTab={shell.navigate}
    />
  );
}
