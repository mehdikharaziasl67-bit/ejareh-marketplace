'use client';

import { useAppShell } from '@/components/app-frame';
import { LegalAndInfoView } from '@/components/views/dynamic';

export default function ContactPage() {
  const shell = useAppShell();

  return (
    <LegalAndInfoView
      mode="contact"
      rules={shell.cmsData?.rules}
      settings={shell.cmsData?.settings}
      onNavigateTab={shell.navigate}
    />
  );
}
