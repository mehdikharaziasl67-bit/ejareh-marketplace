'use client';

import { useAppShell } from '@/components/app-frame';
import { DashboardView } from '@/components/views/dynamic';

export default function DashboardPage() {
  const shell = useAppShell();

  return (
    <DashboardView
      role={shell.role}
      onToggleRole={shell.handleToggleRole}
      listings={shell.listings}
      owners={shell.owners}
      favorites={shell.favorites}
      onToggleFavorite={shell.handleToggleFavorite}
      onSelectListing={shell.handleSelectListing}
      onDeleteListing={shell.handleDeleteListing}
      onUpdateListing={shell.handleUpdateListing}
      requests={shell.requests}
      onUpdateRequestStatus={shell.handleUpdateRequestStatus}
      notifications={shell.notifications}
      onMarkAllRead={shell.handleMarkAllRead}
      onMarkNotificationRead={shell.handleMarkNotificationRead}
      onOpenWizard={() => shell.navigate('wizard')}
      onOpenSafety={() => shell.navigate('safety')}
      onOpenMessages={() => shell.navigate('messages')}
      onOpenAdmin={() => shell.navigate('admin')}
      monetizationSettings={shell.monetizationSettings}
      onRefreshUserData={shell.refreshUserData}
      onShowToast={shell.showToast}
      darkMode={shell.darkMode || shell.concept === 'dark'}
      onToggleDarkMode={shell.handleToggleDarkMode}
      concept={shell.concept}
      compactMobile={false}
      authUser={shell.authUser}
      activeTab={shell.dashboardTab}
      onTabChange={shell.setDashboardTab}
      onLogoutAll={shell.handleLogoutAll}
      onUpdateProfile={shell.handleUpdateProfile}
      billingFocusOrderCode={shell.billingFocusOrderCode}
      billingFallbackReason={shell.billingFallbackReason}
      onClearBillingFallback={() => {
        shell.setBillingFallbackReason(null);
        shell.setBillingFocusOrderCode(null);
      }}
    />
  );
}
