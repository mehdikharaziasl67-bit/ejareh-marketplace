'use client';

import { useAppShell } from '@/components/app-frame';
import { MessagesView } from '@/components/views/dynamic';
import { apiMarkConversationRead } from '@shared/lib/api.ts';

export default function MessagesPage() {
  const shell = useAppShell();

  return (
    <MessagesView
      threads={shell.threads}
      activeThreadId={shell.activeThreadId}
      onSelectThread={(id) => {
        shell.setActiveThreadId(id);
        shell.setThreads((prev) =>
          prev.map((t) => (t.id === id ? { ...t, unreadCount: 0 } : t)),
        );
        if (shell.authUser && /^\d+$/.test(id)) {
          void apiMarkConversationRead(id).catch(() => undefined);
        }
      }}
      onSendMessage={shell.handleSendMessage}
      onOpenListing={shell.handleSelectListing}
      authUser={shell.authUser}
      compactMobile={false}
    />
  );
}
