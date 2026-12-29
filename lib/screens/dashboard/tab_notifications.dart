import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/billing_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../models/chat.dart';
import '../../widgets/empty_state.dart';

class TabNotifications extends StatelessWidget {
  const TabNotifications({super.key});

  @override
  Widget build(BuildContext context) {
    final notifications = context.watch<NotificationsProvider>();
    final scheme = Theme.of(context).colorScheme;

    return Column(
      children: [
        if (notifications.items.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
            child: Row(
              children: [
                Text('${toPersianDigits(notifications.unreadCount.toString())} خوانده‌نشده',
                    style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
                const Spacer(),
                TextButton.icon(
                  onPressed: notifications.markAllRead,
                  icon: const Icon(Icons.done_all_rounded, size: 18),
                  label: const Text('همه را خواندم'),
                ),
              ],
            ),
          ),
        Expanded(
          child: notifications.items.isEmpty
              ? const EmptyState(icon: Icons.notifications_none_rounded, title: 'اعلانی ندارید')
              : RefreshIndicator(
                  onRefresh: notifications.load,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(14),
                    itemCount: notifications.items.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, i) {
                      final n = notifications.items[i];
                      final isPayment = n.isPaymentAction;
                      return ListTile(
                        onTap: () {
                          notifications.markRead(n.id);
                          if (isPayment) _openBilling(context, n);
                        },
                        tileColor: n.read ? null : scheme.primaryContainer.withValues(alpha: 0.35),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        leading: Icon(
                          n.read ? Icons.notifications_none_rounded : Icons.notifications_active_rounded,
                          color: n.read ? scheme.onSurfaceVariant : scheme.primary,
                        ),
                        title: Text(n.title, style: TextStyle(fontSize: 14.5, fontWeight: n.read ? FontWeight.w500 : FontWeight.w800)),
                        subtitle: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(n.body, style: const TextStyle(fontSize: 13, height: 1.7)),
                            if (isPayment) ...[
                              const SizedBox(height: 6),
                              FilledButton.tonalIcon(
                                onPressed: () => _openBilling(context, n),
                                icon: const Icon(Icons.payments_outlined, size: 16),
                                label: const Text('پرداخت صورتحساب', style: TextStyle(fontSize: 13.5)),
                              ),
                            ],
                          ],
                        ),
                        trailing: Text(n.timeAgo ?? (n.createdAt != null ? _time(n.createdAt!) : ''), style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
                      );
                    },
                  ),
                ),
        ),
      ],
    );
  }

  /// اعلان پرداخت → تب صورتحساب داشبورد (ایندکس ۴)؛ سفارش مرتبط (از کد INV در متن اعلان) برجسته می‌شود
  Future<void> _openBilling(BuildContext context, AppNotification n) async {
    final billing = context.read<BillingProvider>();
    final code = n.orderCode;
    if (code != null) {
      if (billing.orders.isEmpty) await billing.load();
      if (!context.mounted) return;
      String? matchId;
      for (final o in billing.orders) {
        if (o.orderCode == code) {
          matchId = o.id;
          break;
        }
      }
      billing.setHighlight(matchId);
    }
    if (!context.mounted) return;
    DefaultTabController.of(context).animateTo(4);
  }

  String _time(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return '';
    return JalaliDate.fromGregorian(dt).toMediumString();
  }
}
