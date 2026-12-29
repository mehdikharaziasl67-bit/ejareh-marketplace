import 'package:flutter/foundation.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../models/chat.dart';

class ChatProvider extends ChangeNotifier {
  final EjarehApi api;

  List<Conversation> conversations = [];
  final Map<String, List<ChatMessage>> _messages = {};
  bool loading = false;
  String? error;

  ChatProvider(this.api);

  int get unreadTotal => conversations.fold(0, (sum, c) => sum + c.unreadCount);

  List<ChatMessage> messagesFor(String conversationId) =>
      List.unmodifiable(_messages[conversationId] ?? const []);

  Future<void> loadConversations() async {
    loading = true;
    error = null;
    notifyListeners();
    try {
      conversations = await api.listConversations();
    } on ApiException catch (e) {
      error = e.message;
    } catch (_) {
      error = 'بارگذاری گفتگوها ناموفق بود.';
    } finally {
      loading = false;
      notifyListeners();
    }
  }

  Future<void> loadMessages(String conversationId) async {
    try {
      final list = await api.listMessages(conversationId);
      if (list.isNotEmpty || !_messages.containsKey(conversationId)) {
        _messages[conversationId] = list;
      }
      // پیام‌های طرف مقابل خوانده‌شده علامت بخورند تا شمارنده‌ی واقعی سرور صفر شود
      try {
        await api.markConversationRead(conversationId);
      } catch (_) {/* در دمو/خطای شبکه مهم نیست */}
      final idx = conversations.indexWhere((c) => c.id == conversationId);
      if (idx >= 0 && conversations[idx].unreadCount != 0) {
        final c = conversations[idx];
        conversations[idx] = Conversation(
          id: c.id,
          listingId: c.listingId,
          listingTitle: c.listingTitle,
          listingImage: c.listingImage,
          counterpartId: c.counterpartId,
          counterpartName: c.counterpartName,
          counterpartInitials: c.counterpartInitials,
          counterpartVerified: c.counterpartVerified,
          lastMessage: c.lastMessage,
          lastMessageAt: c.lastMessageAt,
          unreadCount: 0,
          messages: c.messages,
        );
      }
      notifyListeners();
    } on ApiException {
      // اگر اندپوینت لیست پیام نداشت، فقط پیام‌های ارسالی همین نشست را نشان می‌دهیم
    }
  }

  Future<void> sendMessage(String conversationId, String text) async {
    final trimmed = text.trim();
    if (trimmed.isEmpty) return;
    final msg = await api.sendMessage(conversationId, trimmed);
    _messages.putIfAbsent(conversationId, () => []).add(msg);
    // به‌روزرسانی پیش‌نمایش گفتگو
    final idx = conversations.indexWhere((c) => c.id == conversationId);
    if (idx >= 0) {
      final c = conversations[idx];
      conversations[idx] = Conversation(
        id: c.id,
        listingId: c.listingId,
        listingTitle: c.listingTitle,
        listingImage: c.listingImage,
        counterpartId: c.counterpartId,
        counterpartName: c.counterpartName,
        lastMessage: trimmed,
        lastMessageAt: DateTime.now().toIso8601String(),
        unreadCount: 0,
      );
    }
    notifyListeners();
  }

  Conversation? conversationById(String conversationId) {
    for (final c in conversations) {
      if (c.id == conversationId) return c;
    }
    return null;
  }

  /// به‌روزرسانی بی‌حاشیه از پولینگ سرویس پیام‌ها (بدون لودینگ)؛
  /// پیام‌های جاسازی‌شده‌ی پاسخ سرور کش گفتگوها را هم تازه نگه می‌دارند.
  void applyPolledConversations(List<Conversation> list) {
    conversations = list;
    for (final c in list) {
      if (c.messages.isNotEmpty) _messages[c.id] = c.messages;
    }
    notifyListeners();
  }

  Conversation? findByListing(String listingId) {
    for (final c in conversations) {
      if (c.listingId == listingId) return c;
    }
    return null;
  }
}
