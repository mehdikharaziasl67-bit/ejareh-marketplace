import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/chat.dart';

class NotificationsProvider extends ChangeNotifier {
  final EjarehApi api;

  List<AppNotification> items = [];
  bool loading = false;
  String? error;

  NotificationsProvider(this.api);

  int get unreadCount => items.where((n) => !n.read).length;

  Future<void> load() async {
    loading = true;
    error = null;
    notifyListeners();
    try {
      items = await api.notifications();
    } on ApiException catch (e) {
      error = e.message;
    } catch (_) {
      error = 'بارگذاری اعلان‌ها ناموفق بود.';
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> markAllRead() async {
    try {
      await api.markAllNotificationsRead();
      items = items.map((n) => AppNotification(
            id: n.id,
            title: n.title,
            body: n.body,
            read: true,
            createdAt: n.createdAt,
            type: n.type,
            timeAgo: n.timeAgo,
          )).toList();
      notifyListeners();
    } catch (_) {/* بی‌اهمیت */}
  }

  Future<void> markRead(String id) async {
    try {
      await api.markNotificationRead(id);
      items = items
          .map((n) => n.id == id
              ? AppNotification(
                  id: n.id,
                  title: n.title,
                  body: n.body,
                  read: true,
                  createdAt: n.createdAt,
                  type: n.type,
                  timeAgo: n.timeAgo,
                )
              : n)
          .toList();
      notifyListeners();
    } catch (_) {/* بی‌اهمیت */}
  }
}
