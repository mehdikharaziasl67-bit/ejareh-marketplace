import 'dart:convert';

import 'package:shared_preferences/shared_preferences.dart';

import '../models/chat.dart';
import 'persian_format.dart';

/// اسنپ‌شات آخرین وضعیت هر گفتگو (خوانده‌نشده/زمان/متن آخرین پیام)
/// بین پولینگ foreground و چک پس‌زمینه‌ی WorkManager مشترک است تا
/// پیام جدید دوباره و دوباره هشدار داده نشود.
const _snapshotKey = 'ejareh_chat_snapshot_v1';

String conversationSignature(Conversation c) =>
    '${c.unreadCount}|${c.lastMessageAt ?? ''}|${c.lastMessage ?? ''}';

int _unreadOf(String? signature) {
  if (signature == null) return -1;
  return int.tryParse(signature.split('|').first) ?? -1;
}

/// پیام ورودی تازه رسیده؟ (افزایش تعداد خوانده‌نشده نسبت به اسنپ‌شات)
/// اولین مشاهده (بدون اسنپ‌شات قبلی) فقط ذخیره می‌شود و هشدار نمی‌دهد.
bool isNewIncoming(String? previousSignature, Conversation c) {
  final prev = _unreadOf(previousSignature);
  if (prev < 0) return false;
  return c.unreadCount > prev;
}

String messageSnippetOf(Conversation c) {
  final text = (c.lastMessage ?? 'پیام جدید').trim();
  if (text.isEmpty) return 'پیام جدید';
  return text.length > 90 ? '${text.substring(0, 90)}…' : text;
}

String chatAlertTitleOf(Conversation c) {
  if (c.unreadCount > 1) {
    return '${c.counterpartName} (${toPersianDigits(c.unreadCount.toString())} پیام خوانده‌نشده)';
  }
  return c.counterpartName;
}

Future<Map<String, String>> loadChatSnapshot() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_snapshotKey);
    if (raw == null || raw.isEmpty) return {};
    final decoded = jsonDecode(raw);
    if (decoded is! Map) return {};
    return decoded.map((k, v) => MapEntry(k.toString(), v.toString()));
  } catch (_) {
    return {};
  }
}

Future<void> saveChatSnapshot(Map<String, String> snapshot) async {
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_snapshotKey, jsonEncode(snapshot));
  } catch (_) {
    // ذخیره محلی حیاتی نیست؛ پول بعدی دوباره تلاش می‌کند.
  }
}

Future<void> clearChatSnapshot() async {
  try {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_snapshotKey);
  } catch (_) {}
}
