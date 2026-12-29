import 'json_helpers.dart';

class Conversation {
  final String id;
  final String? listingId;
  final String? listingTitle;
  final String? listingImage;
  final String? counterpartId;
  final String counterpartName;
  final String? counterpartInitials;
  final bool counterpartVerified;
  final String? lastMessage;
  final String? lastMessageAt;
  final int unreadCount;

  /// پیام‌های جاسازی‌شده در پاسخ سایت (`GET /api/me`): سرور مسیر جداگانه‌ی
  /// فهرست پیام ندارد و همه‌ی پیام‌های هر گفتگو را همین‌جا می‌فرستد.
  final List<ChatMessage> messages;

  const Conversation({
    required this.id,
    this.listingId,
    this.listingTitle,
    this.listingImage,
    this.counterpartId,
    this.counterpartName = 'کاربر',
    this.counterpartInitials,
    this.counterpartVerified = false,
    this.lastMessage,
    this.lastMessageAt,
    this.unreadCount = 0,
    this.messages = const [],
  });

  factory Conversation.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['conversation'] ?? json);
    final listing = asMap(m['listing']);
    final other = asMap(m['otherUser'] ?? m['participant'] ?? m['user']);
    final convId = asId(m);
    final messages = asList(m['messages'])
        .map((e) => ChatMessage.fromJson({
              ...asMap(e),
              if (asStrOrNull(asMap(e)['conversationId']) == null)
                'conversationId': convId,
            }))
        .toList();
    String? lastMessage = asStrOrNull(
        m['lastMessage'] is Map ? (m['lastMessage']['text'] ?? m['lastMessage']['body']) : m['lastMessage']);
    if (lastMessage == null && messages.isNotEmpty) {
      // در پاسخ سایت فیلد lastMessage نیست؛ آخرین پیام غیرخالی همان پیش‌نمایش است
      for (final msg in messages.reversed) {
        if (msg.text.trim().isNotEmpty) {
          lastMessage = msg.text;
          break;
        }
        if (msg.imageUrl != null) {
          lastMessage = '📷 تصویر';
          break;
        }
      }
    }
    return Conversation(
      id: convId,
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(m['listingTitle'] ?? listing['title']),
      listingImage: asStrOrNull(m['listingImage'] ??
          (asList(listing['images']).isNotEmpty ? asList(listing['images']).first : null)),
      counterpartId: asStrOrNull(
          m['counterpartId'] ?? m['otherOwnerId'] ?? other['id'] ?? m['otherUserId']),
      counterpartName: asStr(
          m['counterpartName'] ??
              m['otherName'] ??
              other['fullName'] ??
              other['name'] ??
              m['otherUserName'],
          'کاربر'),
      counterpartInitials: asStrOrNull(m['otherInitials']),
      counterpartVerified: asBool(m['otherVerified'] ?? m['counterpartVerified']),
      lastMessage: lastMessage,
      lastMessageAt: asStrOrNull(m['lastMessageAt'] ?? m['updatedAt'] ?? m['last_message_at']),
      unreadCount: asInt(m['unreadCount'] ?? m['unread']) ?? 0,
      messages: messages,
    );
  }
}

class ChatMessage {
  final String id;
  final String conversationId;
  final String senderId;
  final String? senderName;
  final String text;
  final String? createdAt;

  /// در پاسخ جاسازی‌شده‌ی سایت: 'me' | 'other' (سرور از روی کاربر جاری تشخیص می‌دهد)
  final String? sender;
  final String? imageUrl;
  final bool isRentalShortcut;
  final bool isRead;
  final String? timestampLabel;

  const ChatMessage({
    required this.id,
    required this.conversationId,
    required this.senderId,
    this.senderName,
    required this.text,
    this.createdAt,
    this.sender,
    this.imageUrl,
    this.isRentalShortcut = false,
    this.isRead = false,
    this.timestampLabel,
  });

  /// پیام از طرف خود کاربر فعلی است؟ (با `sender` سرور یا با senderId)
  bool isMine(String? myUserId) =>
      sender == 'me' || (myUserId != null && senderId.isNotEmpty && senderId == myUserId);

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['message'] ?? json);
    return ChatMessage(
      id: asId(m),
      conversationId: asStr(m['conversationId'] ?? m['conversation_id']),
      senderId: asStr(m['senderId'] ?? m['sender_id'] ?? m['userId']),
      senderName: asStrOrNull(m['senderName'] ?? m['sender_name']),
      text: asStr(m['text'] ?? m['body'] ?? m['content']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      sender: asStrOrNull(m['sender']),
      imageUrl: asStrOrNull(m['imageUrl'] ?? m['image_url']),
      isRentalShortcut: asBool(m['isRentalShortcut'] ?? m['is_rental_shortcut']),
      isRead: m['isRead'] != null ? asBool(m['isRead']) : m['readAt'] != null,
      timestampLabel: asStrOrNull(m['timestamp'] ?? m['createdAt'] ?? m['created_at']),
    );
  }
}

class AppNotification {
  final String id;
  final String title;
  final String body;
  final bool read;
  final String? createdAt;
  final String? type;

  /// متن نسبی آماده‌ی نمایش از سرور (مثل «۲ ساعت پیش»)؛ سرور createdAt خام نمی‌فرستد
  final String? timeAgo;

  /// اعلان پرداخت است؟ — هم‌منطق با isPaymentActionNotification سایت:
  /// type=payment، یا متن پرداختِ تسویه‌نشده (به‌جز اعلان‌های تسویه‌شده)
  bool get isPaymentAction {
    if (type == 'payment') return true;
    final text = '$title $body';
    final settled = RegExp(r'پرداخت.{0,12}تأیید شد|تایید شد|رسید کارت‌به‌کارت.{0,40}ثبت شد|رایگان|منتشر شد|فعال شد|تمدید شد').hasMatch(text);
    if (settled) return false;
    return RegExp(r'در انتظار پرداخت|باقی مانده است|هزینه ثبت.{0,30}تسویه کنید').hasMatch(text);
  }

  /// کد سفارش (مثل INV-123-456) استخراج‌شده از عنوان/متن اعلان، برای برجسته‌سازی در صورتحساب
  String? get orderCode {
    final m = RegExp(r'\b(INV-[0-9A-Z]+(?:-[0-9A-Z]+)?)\b', caseSensitive: false).firstMatch('$title $body');
    return m?.group(1)?.toUpperCase();
  }

  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    this.read = false,
    this.createdAt,
    this.type,
    this.timeAgo,
  });

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['notification'] ?? json);
    return AppNotification(
      id: asId(m),
      title: asStr(m['title']),
      body: asStr(m['body'] ?? m['description'] ?? m['message'] ?? m['text']),
      read: asBool(m['read'] ?? m['isRead']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
      type: asStrOrNull(m['type']),
      timeAgo: asStrOrNull(m['timeAgo']),
    );
  }
}

class ListingReview {
  final String id;
  final String authorName;
  final double rating;
  final String comment;
  final String? createdAt;

  const ListingReview({
    required this.id,
    required this.authorName,
    required this.rating,
    required this.comment,
    this.createdAt,
  });

  factory ListingReview.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['review'] ?? json);
    final author = asMap(m['author'] ?? m['user']);
    return ListingReview(
      id: asId(m),
      authorName: asStr(m['authorName'] ?? author['fullName'] ?? author['name'], 'کاربر'),
      rating: asDouble(m['rating']) ?? 0,
      comment: asStr(m['comment'] ?? m['text'] ?? m['body']),
      // سایت برچسب تاریخ فارسی (dateLabel) می‌فرستد، نه ISO
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at'] ?? m['dateLabel'] ?? m['date_label']),
    );
  }
}

class SafetyReport {
  final String id;
  final String? listingId;
  final String? listingTitle;
  final String? reason;
  final String? note;
  final String status; // open | reviewing | resolved (سایت)
  final String? createdAt;

  const SafetyReport({
    required this.id,
    this.listingId,
    this.listingTitle,
    this.reason,
    this.note,
    this.status = 'open',
    this.createdAt,
  });

  factory SafetyReport.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['report'] ?? json);
    final listing = asMap(m['listing']);
    return SafetyReport(
      id: asId(m),
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id'] ?? m['targetRef']),
      listingTitle: asStrOrNull(listing['title'] ?? m['listingTitle']),
      reason: asStrOrNull(m['reason'] ?? m['reportType'] ?? m['type']),
      note: asStrOrNull(m['note'] ?? m['description'] ?? m['comment']),
      status: asStr(m['status'], 'open'),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
    );
  }
}
