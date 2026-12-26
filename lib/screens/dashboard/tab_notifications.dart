import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/notifications_provider.dart';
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
                    style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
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
                      return ListTile(
                        onTap: () => notifications.markRead(n.id),
                        tileColor: n.read ? null : scheme.primaryContainer.withValues(alpha: 0.35),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                        leading: Icon(
                          n.read ? Icons.notifications_none_rounded : Icons.notifications_active_rounded,
                          color: n.read ? scheme.onSurfaceVariant : scheme.primary,
                        ),
                        title: Text(n.title, style: TextStyle(fontSize: 12.5, fontWeight: n.read ? FontWeight.w500 : FontWeight.w800)),
                        subtitle: Text(n.body, style: const TextStyle(fontSize: 11, height: 1.7)),
                        trailing: Text(n.timeAgo ?? (n.createdAt != null ? _time(n.createdAt!) : ''), style: TextStyle(fontSize: 9.5, color: scheme.onSurfaceVariant)),
                      );
                    },
                  ),
                ),
        ),
      ],
    );
  }

  String _time(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return '';
    return JalaliDate.fromGregorian(dt).toMediumString();
  }
}
