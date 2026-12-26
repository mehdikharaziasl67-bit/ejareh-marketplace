import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/jalali.dart';
import '../providers/notifications_provider.dart';
import '../widgets/empty_state.dart';
import '../widgets/error_view.dart';
import '../widgets/loading_skeleton.dart';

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
                            onTap: () => notifications.markRead(n.id),
                            tileColor: n.read ? null : scheme.primaryContainer.withValues(alpha: 0.35),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                            leading: Icon(n.read ? Icons.notifications_none_rounded : Icons.notifications_active_rounded,
                                color: n.read ? scheme.onSurfaceVariant : scheme.primary),
                            title: Text(n.title, style: TextStyle(fontSize: 12.5, fontWeight: n.read ? FontWeight.w500 : FontWeight.w800)),
                            subtitle: Text(n.body, style: const TextStyle(fontSize: 11, height: 1.7)),
                            trailing: Text(n.timeAgo ?? (n.createdAt != null ? _time(n.createdAt!) : ''), style: TextStyle(fontSize: 9.5, color: scheme.onSurfaceVariant)),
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
