import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../api/ejareh_api.dart';
import '../models/chat.dart';
import '../providers/chat_provider.dart';
import '../screens/messages/chat_screen.dart';
import '../screens/messages/messages_screen.dart';
import 'app_config.dart';
import 'app_navigator.dart';
import 'chat_snapshot.dart';
import 'notification_service.dart';

/// رویداد پیام جدید برای بنر داخل اپ
class ChatAlert {
  final Conversation conversation;
  final DateTime at;
  const ChatAlert({required this.conversation, required this.at});

  String get snippet => messageSnippetOf(conversation);
}

/// پایش دوره‌ای گفتگوها وقتی اپ در foreground است:
/// پیام جدید طرف مقابل را با نوتیفیکیشن سیستمی + بنر داخل اپ هشدار می‌دهد
/// و فهرست گفتگوها/نشان خوانده‌نشده را زنده نگه می‌دارد.
class MessageWatchService {
  MessageWatchService({required this.api, required this.chatProvider});

  final EjarehApi api;
  final ChatProvider chatProvider;

  static MessageWatchService? instance;

  /// بنر بالای اپ هنگام رسیدن پیام جدید (وقتی اپ باز است)
  static final ValueNotifier<ChatAlert?> bannerNotifier = ValueNotifier<ChatAlert?>(null);

  static const Duration pollInterval = Duration(seconds: 20);

  Timer? _timer;
  bool _running = false;
  bool _polling = false;

  /// گفتگویی که کاربر همین حالا داخلش است (هشدار نمی‌گیرد)
  String? activeConversationId;

  bool get isRunning => _running;

  Future<void> start() async {
    if (_running) return;
    _running = true;
    await _poll();
    if (!_running) return;
    _timer = Timer.periodic(pollInterval, (_) => _poll());
    // ضربه روی نوتیفیکیشن در حالت بسته بودن اپ
    final pending = ChatNotificationService.pendingConversationId;
    if (pending != null) {
      ChatNotificationService.pendingConversationId = null;
      openConversation(pending);
    }
  }

  Future<void> stop() async {
    _running = false;
    _timer?.cancel();
    _timer = null;
    bannerNotifier.value = null;
    await clearChatSnapshot();
  }

  Future<void> pollNow() => _poll();

  Future<void> _poll() async {
    if (_polling || kDemoMode) return;
    _polling = true;
    try {
      final convs = await api.listConversations();
      final previous = await loadChatSnapshot();
      final next = <String, String>{};
      final alerts = <Conversation>[];
      for (final c in convs) {
        next[c.id] = conversationSignature(c);
        if (c.id == activeConversationId) continue;
        if (isNewIncoming(previous[c.id], c)) alerts.add(c);
      }
      await saveChatSnapshot(next);

      // فهرست گفتگوها و نشان خوانده‌نشده‌ی منوی پایین زنده به‌روز شود
      chatProvider.applyPolledConversations(convs);

      // گفتگوی باز کاربر: پیام‌های تازه بی‌صدا لود شوند
      final active = activeConversationId;
      if (active != null) {
        unawaited(chatProvider.loadMessages(active));
      }

      // گفتگوهای بدون خوانده‌نشده نوتیفیکیشن فعال نداشته باشند
      for (final c in convs) {
        if (c.unreadCount == 0) {
          unawaited(ChatNotificationService.cancelForConversation(c.id));
        }
      }

      for (final c in alerts) {
        final alert = ChatAlert(conversation: c, at: DateTime.now());
        unawaited(ChatNotificationService.showNewMessage(
          conversationId: c.id,
          title: chatAlertTitleOf(c),
          body: alert.snippet,
        ));
        bannerNotifier.value = alert;
      }
    } catch (_) {
      // خطای شبکه بی‌صدا رد می‌شود؛ دوره‌ی بعدی دوباره تلاش می‌کند.
    } finally {
      _polling = false;
    }
  }

  /// باز کردن گفتگو (از بنر داخل اپ یا ضربه روی نوتیفیکیشن)
  Future<void> openConversation(String conversationId) async {
    bannerNotifier.value = null;
    unawaited(ChatNotificationService.cancelForConversation(conversationId));
    final nav = rootNavigatorKey.currentState;
    if (nav == null) return;

    var conv = chatProvider.conversationById(conversationId);
    if (conv == null) {
      await chatProvider.loadConversations();
      conv = chatProvider.conversationById(conversationId);
    }
    if (conv == null) {
      nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      return;
    }
    nav.push(MaterialPageRoute(builder: (_) => ChatScreen(conversation: conv)));
  }
}
