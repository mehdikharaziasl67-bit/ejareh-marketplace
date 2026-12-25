'use client';

import { useAppShell } from '@/components/app-frame';
import { TrustSafetyView } from '@/components/views/dynamic';

export default function SafetyPage() {
  const shell = useAppShell();

  return (
    <TrustSafetyView
      authUser={shell.authUser}
      initialReportRef={shell.reportTargetRef}
      extraRules={shell.cmsData?.rules.filter((r) => r.section === 'safety')}
      onRequestLogin={() => shell.setAuthModalOpen(true)}
    />
  );
}
