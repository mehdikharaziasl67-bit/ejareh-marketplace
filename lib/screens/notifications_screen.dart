import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/jalali.dart';
import '../models/chat.dart';
import '../providers/notifications_provider.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_view.dart';
import '../widgets/loading_skeleton.dart';
import 'billing/billing_screen.dart';
import 'dashboard/dashboard_screen.dart';
import 'main_shell.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<NotificationsProvider>().load();
    });
  }

  @override
  Widget build(BuildContext context) {
    final notifications = context.watch<NotificationsProvider>();
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(
        title: const Text('اعلان‌ها'),
        actions: [
          if (notifications.items.any((n) => !n.read))
            IconButton(
              tooltip: 'همه را خواندم',
              onPressed: notifications.markAllRead,
              icon: const Icon(Icons.done_all_rounded),
            ),
        ],
      ),
      body: notifications.loading && notifications.items.isEmpty
          ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 5, height: 64))
          : notifications.error != null && notifications.items.isEmpty
              ? ErrorView(message: notifications.error!, onRetry: notifications.load)
              : notifications.items.isEmpty
                  ? const EmptyState(icon: Icons.notifications_none_rounded, title: 'اعلانی ندارید')
                  : RefreshIndicator(
                      onRefresh: notifications.load,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(14),
                        itemCount: notifications.items.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (context, i) {
                          final n = notifications.items[i];
                          return ListTile(
                            onTap: () {
                              notifications.markRead(n.id);
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => _NotificationDetailScreen(notification: n),
                                ),
                              );
                            },
                            tileColor: n.read ? null : scheme.primaryContainer.withValues(alpha: 0.35),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            leading: Icon(n.read ? Icons.notifications_none_rounded : Icons.notifications_active_rounded,
                                color: n.read ? scheme.onSurfaceVariant : scheme.primary),
                            title: Text(n.title, style: TextStyle(fontSize: 14.5, fontWeight: n.read ? FontWeight.w400 : FontWeight.w700)),
                            subtitle: Text(n.body, style: const TextStyle(fontSize: 13, height: 1.7)),
                            trailing: Text(n.timeAgo ?? (n.createdAt != null ? _time(n.createdAt!) : ''), style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
                          );
                        },
                      ),
                    ),
    );
  }

  String _time(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return '';
    return JalaliDate.fromGregorian(dt).toMediumString();
  }
}

class _NotificationDetailScreen extends StatelessWidget {
  final AppNotification notification;
  const _NotificationDetailScreen({required this.notification});

  String _formatDate(String? iso) {
    if (iso == null || iso.isEmpty) return '';
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return '';
    final j = JalaliDate.fromGregorian(dt);
    final hh = dt.hour.toString().padLeft(2, '0');
    final mm = dt.minute.toString().padLeft(2, '0');
    return JalaliDate.toPersianDigits('${j.toMediumString()} • ساعت $hh:$mm');
  }

  ({String label, Widget page, IconData icon, int? dashboardTab})? _targetFor(AppNotification n) {
    // هشدار امنیتی ورود جدید: مستقیم به بخش نشست‌های فعال در پروفایل
    if (n.type == 'security') {
      return (label: 'مشاهده نشست‌های فعال', page: const DashboardScreen(initialTab: 8), icon: Icons.devices_outlined, dashboardTab: 8);
    }
    final text = '${n.title} ${n.body}';
    if (text.contains('پرداخت') || text.contains('فاکتور') || text.contains('صورتحساب') || text.contains('صورت‌حساب')) {
      return (label: 'مشاهده صورت‌حساب', page: const BillingScreen(), icon: Icons.receipt_long_outlined, dashboardTab: null);
    }
    if (text.contains('آگهی') || text.contains('درخواست') || text.contains('تأیید') || text.contains('تایید')) {
      return (label: 'مشاهده در حساب من', page: const DashboardScreen(), icon: Icons.dashboard_outlined, dashboardTab: 0);
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dateText = _formatDate(notification.createdAt);
    final target = _targetFor(notification);

    return Scaffold(
      appBar: AppBar(title: const Text('جزئیات اعلان')),
      body: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: SingleChildScrollView(
                child: Card(
                  margin: EdgeInsets.zero,
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: scheme.primaryContainer.withValues(alpha: 0.5),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(Icons.notifications_active_rounded, color: scheme.primary),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                notification.title,
                                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, height: 1.5),
                              ),
                              if (dateText.isNotEmpty) ...[
                                const SizedBox(height: 4),
                                Text(
                                  dateText,
                                  style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 24),
                    Text(
                      notification.body,
                      style: TextStyle(fontSize: 15.5, height: 1.9, color: scheme.onSurface),
                    ),
                  ],
                ),
              ),
                ),
              ),
            ),
            const SizedBox(height: 12),
            if (target != null) ...[
              FilledButton.icon(
                onPressed: () {
                  final nav = Navigator.of(context);
                  final openAccount = MainShell.openAccountHandler;
                  nav.popUntil((route) => route.isFirst);
                  // حساب کاربری روی شِل باز می‌شود تا نوبار باتوم بماند و کاربر بین صفحه‌ها جابه‌جا شود (بن‌بست نشود)
                  if (target.dashboardTab != null && openAccount != null) {
                    openAccount(target.dashboardTab!);
                  } else {
                    nav.push(MaterialPageRoute(builder: (_) => target.page));
                  }
                },
                icon: Icon(target.icon),
                label: Text(target.label),
              ),
              const SizedBox(height: 10),
            ],
            OutlinedButton(
              onPressed: () => Navigator.of(context).pop(),
              child: const Text('بازگشت'),
            ),
          ],
        ),
      ),
    );
  }
}
