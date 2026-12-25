import 'json_helpers.dart';

class Conversation {
  final String id;
  final String? listingId;
  final String? listingTitle;
  final String? listingImage;
  final String? counterpartId;
  final String counterpartName;
  final String? lastMessage;
  final String? lastMessageAt;
  final int unreadCount;

  const Conversation({
    required this.id,
    this.listingId,
    this.listingTitle,
    this.listingImage,
    this.counterpartId,
    this.counterpartName = 'کاربر',
    this.lastMessage,
    this.lastMessageAt,
    this.unreadCount = 0,
  });

  factory Conversation.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['conversation'] ?? json);
    final listing = asMap(m['listing']);
    final other = asMap(m['otherUser'] ?? m['participant'] ?? m['user']);
    return Conversation(
      id: asId(m),
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(m['listingTitle'] ?? listing['title']),
      listingImage: asStrOrNull(m['listingImage'] ?? (asList(listing['images']).isNotEmpty ? asList(listing['images']).first : null)),
      counterpartId: asStrOrNull(m['counterpartId'] ?? other['id'] ?? m['otherUserId']),
      counterpartName: asStr(m['counterpartName'] ?? other['fullName'] ?? other['name'] ?? m['otherUserName'], 'کاربر'),
      lastMessage: asStrOrNull(m['lastMessage'] is Map ? (m['lastMessage']['text'] ?? m['lastMessage']['body']) : m['lastMessage']),
      lastMessageAt: asStrOrNull(m['lastMessageAt'] ?? m['updatedAt'] ?? m['last_message_at']),
      unreadCount: asInt(m['unreadCount'] ?? m['unread']) ?? 0,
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

  const ChatMessage({
    required this.id,
    required this.conversationId,
    required this.senderId,
    this.senderName,
    required this.text,
    this.createdAt,
  });

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    final m = asMap(json['message'] ?? json);
    return ChatMessage(
      id: asId(m),
      conversationId: asStr(m['conversationId'] ?? m['conversation_id']),
      senderId: asStr(m['senderId'] ?? m['sender_id'] ?? m['userId']),
      senderName: asStrOrNull(m['senderName'] ?? m['sender_name']),
      text: asStr(m['text'] ?? m['body'] ?? m['content']),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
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

  const AppNotification({
    required this.id,
    required this.title,
    required this.body,
    this.read = false,
    this.createdAt,
    this.type,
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
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
    );
  }
}

class SafetyReport {
  final String id;
  final String? listingId;
  final String? listingTitle;
  final String? reason;
  final String? note;
  final String status; // open | resolved | dismissed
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
      listingId: asStrOrNull(m['listingId'] ?? m['listing_id'] ?? listing['id']),
      listingTitle: asStrOrNull(listing['title'] ?? m['listingTitle']),
      reason: asStrOrNull(m['reason'] ?? m['reportType'] ?? m['type']),
      note: asStrOrNull(m['note'] ?? m['description'] ?? m['comment']),
      status: asStr(m['status'], 'open'),
      createdAt: asStrOrNull(m['createdAt'] ?? m['created_at']),
    );
  }
}
