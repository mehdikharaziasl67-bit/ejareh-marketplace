import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/chat.dart';
import '../../providers/auth_provider.dart';
import '../../providers/chat_provider.dart';
import '../../core/message_watch_service.dart';
import '../../widgets/app_image.dart';
import '../../widgets/avatar_initial.dart';
import '../../widgets/empty_state.dart';
import '../../core/auth_guard.dart';

class ChatScreen extends StatefulWidget {
  final Conversation conversation;
  const ChatScreen({super.key, required this.conversation});

  @override
  State<ChatScreen> createState() => _ChatScreenState();
}

class _ChatScreenState extends State<ChatScreen> {
  final _controller = TextEditingController();
  final _scrollController = ScrollController();
  bool _sending = false;

  @override
  void initState() {
    super.initState();
    MessageWatchService.instance?.activeConversationId = widget.conversation.id;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<ChatProvider>().loadMessages(widget.conversation.id);
    });
  }

  @override
  void dispose() {
    final watch = MessageWatchService.instance;
    if (watch != null && watch.activeConversationId == widget.conversation.id) {
      watch.activeConversationId = null;
    }
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final text = _controller.text.trim();
    if (text.isEmpty || _sending) return;
    if (!await requireAuth(context)) return;
    setState(() => _sending = true);
    _controller.clear();
    try {
      await context.read<ChatProvider>().sendMessage(widget.conversation.id, text);
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 250),
          curve: Curves.easeOut,
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('ارسال پیام ناموفق بود: ${_messageOf(e)}')));
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  String _messageOf(Object e) {
    final s = e.toString();
    final match = RegExp(r'ApiException\(\d+\): ([^)]+)').firstMatch(s);
    return match?.group(1) ?? s;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final chat = context.watch<ChatProvider>();
    final myId = context.watch<AuthProvider>().user?.id;
    final messages = chat.messagesFor(widget.conversation.id);

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(
          children: [
            AvatarInitial(name: widget.conversation.counterpartName, radius: 19),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(widget.conversation.counterpartName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                  if (widget.conversation.listingTitle != null)
                    Text(widget.conversation.listingTitle!, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                ],
              ),
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          Expanded(
            child: messages.isEmpty
                ? const EmptyState(icon: Icons.waving_hand_outlined, title: 'گفتگو را شروع کنید', subtitle: 'پیام شما برای طرف مقابل ارسال می‌شود.')
                : ListView.builder(
                    controller: _scrollController,
                    padding: const EdgeInsets.all(12),
                    itemCount: messages.length,
                    itemBuilder: (context, i) {
                      final m = messages[i];
                      final mine = m.isMine(myId);
                      final dt = _parseLocal(m.createdAt);
                      final prevDt = i > 0 ? _parseLocal(messages[i - 1].createdAt) : null;
                      final showDateSeparator = dt != null &&
                          (prevDt == null ||
                              !JalaliDate.fromGregorian(dt).isSameDay(JalaliDate.fromGregorian(prevDt)));

                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          if (showDateSeparator) _buildDateSeparator(dt, scheme),
                          Align(
                            alignment: mine ? Alignment.centerLeft : Alignment.centerRight,
                            child: Container(
                              margin: const EdgeInsets.symmetric(vertical: 3),
                              padding: const EdgeInsets.fromLTRB(12, 8, 12, 6),
                              constraints: BoxConstraints(maxWidth: MediaQuery.of(context).size.width * 0.75),
                              decoration: BoxDecoration(
                                color: mine ? scheme.primary : scheme.surfaceContainerHighest,
                                borderRadius: BorderRadius.only(
                                  topLeft: const Radius.circular(14),
                                  topRight: const Radius.circular(14),
                                  bottomLeft: mine ? const Radius.circular(2) : const Radius.circular(14),
                                  bottomRight: mine ? const Radius.circular(14) : const Radius.circular(2),
                                ),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  if (m.imageUrl != null && m.imageUrl!.isNotEmpty) ...[
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(8),
                                      child: AppImage(imageUrl: m.imageUrl!, width: 180, height: 120, fit: BoxFit.cover),
                                    ),
                                    const SizedBox(height: 4),
                                  ],
                                  if (m.text.isNotEmpty)
                                    Text(m.text, style: TextStyle(fontSize: 15, height: 1.8, color: mine ? scheme.onPrimary : scheme.onSurface)),
                                  const SizedBox(height: 2),
                                  Text(_timeOnly(dt), style: TextStyle(fontSize: 11, color: mine ? scheme.onPrimary.withValues(alpha: 0.75) : scheme.onSurfaceVariant)),
                                ],
                              ),
                            ),
                          ),
                        ],
                      );
                    },
                  ),
          ),
          SafeArea(
            top: false,
            child: Container(
              padding: const EdgeInsets.fromLTRB(10, 6, 10, 10),
              decoration: BoxDecoration(
                border: Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5))),
                color: Theme.of(context).scaffoldBackgroundColor,
              ),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _controller,
                      textInputAction: TextInputAction.send,
                      onSubmitted: (_) => _send(),
                      minLines: 1,
                      maxLines: 4,
                      decoration: const InputDecoration(hintText: 'پیام…', isDense: true),
                    ),
                  ),
                  const SizedBox(width: 8),
                  IconButton.filled(
                    onPressed: _sending ? null : _send,
                    icon: _sending
                        ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
                        : const Icon(Icons.send_rounded),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  DateTime? _parseLocal(String? iso) {
    if (iso == null || iso.isEmpty) return null;
    return DateTime.tryParse(iso)?.toLocal();
  }

  String _timeOnly(DateTime? dt) {
    if (dt == null) return '';
    return '${toPersianDigits(dt.hour.toString().padLeft(2, '0'))}:${toPersianDigits(dt.minute.toString().padLeft(2, '0'))}';
  }

  String _dateLabel(DateTime dt) {
    final jalali = JalaliDate.fromGregorian(dt);
    final today = JalaliDate.fromGregorian(DateTime.now());
    final daysDiff = today.differenceInDays(jalali);
    if (daysDiff > 90) {
      return toPersianDigits(jalali.toMediumString());
    }
    return toPersianDigits('${jalali.day} ${JalaliDate.monthNames[jalali.month - 1]}');
  }

  Widget _buildDateSeparator(DateTime dt, ColorScheme scheme) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 10),
      child: Center(
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
          decoration: BoxDecoration(
            color: scheme.surfaceContainerHighest.withValues(alpha: 0.8),
            borderRadius: BorderRadius.circular(12),
          ),
          child: Text(
            _dateLabel(dt),
            style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600, color: scheme.onSurfaceVariant),
          ),
        ),
      ),
    );
  }
}
