import 'package:workmanager/workmanager.dart';

import '../api/api_client.dart';
import '../api/ejareh_api.dart';
import 'app_config.dart';
import 'chat_snapshot.dart';
import 'notification_service.dart';

const _taskName = 'ejareh.chatCheck';
const _uniqueName = 'ejareh-chat-check';

/// چک پس‌زمینه‌ی پیام‌ها وقتی اپ بسته/در پس‌زمینه است.
/// WorkManager حداقل هر ۱۵ دقیقه اجرا می‌شود و فقط وقتی اینترنت هست
/// (Immediate واقعی نیازمند FCM است — در گزارش تحویل توضیح داده شده).
@pragma('vm:entry-point')
void callbackDispatcher() {
  Workmanager().executeTask((task, inputData) async {
    try {
      if (kDemoMode) return true;
      final client = ApiClient();
      await client.bootstrap();
      if (client.token == null) return true; // وارد نشده: کاری نیست

      final api = EjarehApi(client);
      final convs = await api.listConversations();
      final previous = await loadChatSnapshot();
      final next = <String, String>{};

      for (final c in convs) {
        next[c.id] = conversationSignature(c);
        if (isNewIncoming(previous[c.id], c)) {
          await ChatNotificationService.showNewMessage(
            conversationId: c.id,
            title: chatAlertTitleOf(c),
            body: messageSnippetOf(c),
          );
        }
      }
      await saveChatSnapshot(next);
    } catch (_) {
      // دوره‌ی بعدی WorkManager دوباره تلاش می‌کند.
    }
    return true;
  });
}

/// ثبت تسک دوره‌ای (در main صدا زده می‌شود؛ با ExistingPeriodicWorkPolicy.update.idempotent نیست)
Future<void> registerBackgroundChatCheck() async {
  try {
    await Workmanager().initialize(callbackDispatcher, isInDebugMode: false);
    await Workmanager().registerPeriodicTask(
      _uniqueName,
      _taskName,
      frequency: const Duration(minutes: 15),
      constraints: Constraints(networkType: NetworkType.connected),
      existingWorkPolicy: ExistingPeriodicWorkPolicy.update,
    );
  } catch (_) {
    // اگر پلاگین در دستگاهی در دسترس نبود، پولینگ foreground همچنان کار می‌کند.
  }
}
