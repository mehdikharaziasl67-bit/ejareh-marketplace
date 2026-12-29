import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// سرویس نوتیفیکیشن سیستمی پیام‌های گفتگو (نوار اعلان گوشی).
/// هم در اجرای اصلی و هم در ایزوله‌ی پس‌زمینه‌ی WorkManager قابل استفاده است.
class ChatNotificationService {
  ChatNotificationService._();

  static final FlutterLocalNotificationsPlugin _plugin = FlutterLocalNotificationsPlugin();
  static bool _initialized = false;

  /// وقتی کاربر روی نوتیفیکیشن پیام ضربه می‌زند (شناسه گفتگو).
  /// اگر هنوز سرویسی برای هندل کردن آماده نباشد، شناسه در [pendingConversationId] می‌ماند.
  static void Function(String conversationId)? onMessageTap;
  static String? pendingConversationId;

  static const _channelId = 'chat_messages';
  static const _channelName = 'پیام‌های گفتگو';
  static const _permAskedKey = 'ejareh_notif_perm_asked_v1';

  static Future<void> ensureInitialized() async {
    if (_initialized) return;
    _initialized = true;
    const androidSettings = AndroidInitializationSettings('@mipmap/ic_launcher');
    const settings = InitializationSettings(android: androidSettings);
    await _plugin.initialize(settings, onDidReceiveNotificationResponse: _handleTap);

    final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
    await android?.createNotificationChannel(
      const AndroidNotificationChannel(
        _channelId,
        _channelName,
        description: 'هشدار پیام جدید در گفتگوهای اجاره',
        importance: Importance.high,
        playSound: true,
        enableVibration: true,
      ),
    );

    // اپ با ضربه روی نوتیفیکیشن از حالت بسته باز شده است؟
    try {
      final launch = await _plugin.getNotificationAppLaunchDetails();
      final payload = launch?.notificationResponse?.payload;
      if (launch?.didNotificationLaunchApp == true && payload != null && payload.isNotEmpty) {
        _handleTap(NotificationResponse(
          id: launch!.notificationResponse!.id,
          payload: payload,
          notificationResponseType: NotificationResponseType.selectedNotification,
        ));
      }
    } catch (_) {
      // در برخی دستگاه‌ها در دسترس نیست؛ مسیر عادی ضربه روی نوتیفیکیشن کافی است.
    }
  }

  static void _handleTap(NotificationResponse response) {
    final payload = response.payload;
    if (payload == null || payload.isEmpty) return;
    final handler = onMessageTap;
    if (handler != null) {
      handler(payload);
    } else {
      pendingConversationId = payload;
    }
  }

  /// درخواست مجوز نوتیفیکیشن (اندروید ۱۳+) — فقط یک بار در هر نصب.
  static Future<void> requestPermissionOnce() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      if (prefs.getBool(_permAskedKey) ?? false) return;
      await prefs.setBool(_permAskedKey, true);
      final android = _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();
      await android?.requestNotificationsPermission();
    } catch (_) {}
  }

  static int _notificationId(String conversationId) {
    final id = conversationId.hashCode & 0x7fffffff;
    return id == 0 ? 1 : id;
  }

  static Future<void> showNewMessage({
    required String conversationId,
    required String title,
    required String body,
  }) async {
    try {
      await ensureInitialized();
      await _plugin.show(
        _notificationId(conversationId),
        title,
        body,
        NotificationDetails(
          android: AndroidNotificationDetails(
            _channelId,
            _channelName,
            channelDescription: 'هشدار پیام جدید در گفتگوهای اجاره',
            importance: Importance.high,
            priority: Priority.high,
            styleInformation: BigTextStyleInformation(body),
            category: AndroidNotificationCategory.message,
            visibility: NotificationVisibility.public,
          ),
        ),
        payload: conversationId,
      );
    } catch (_) {
      // نمایش نوتیفیکیشن نباید هیچ‌وقت جریان اپ را مختل کند.
    }
  }

  static Future<void> cancelForConversation(String conversationId) async {
    try {
      await _plugin.cancel(_notificationId(conversationId));
    } catch (_) {}
  }
}
