import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/chat_provider.dart';
import '../../widgets/avatar_initial.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/loading_skeleton.dart';
import 'chat_screen.dart';

class MessagesScreen extends StatefulWidget {
  const MessagesScreen({super.key});

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<ChatProvider>().loadConversations();
    });
  }

  @override
  Widget build(BuildContext context) {
    final chat = context.watch<ChatProvider>();
    final scheme = Theme.of(context).colorScheme;

    return Scaffold(
      appBar: AppBar(title: const Text('پیام‌ها')),
      body: RefreshIndicator(
        onRefresh: chat.loadConversations,
        child: chat.loading && chat.conversations.isEmpty
            ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 5, height: 72))
            : chat.error != null && chat.conversations.isEmpty
                ? ErrorView(message: chat.error!, onRetry: chat.loadConversations)
                : chat.conversations.isEmpty
                    ? const EmptyState(
                        icon: Icons.chat_bubble_outline_rounded,
                        title: 'هنوز گفتگویی ندارید',
                        subtitle: 'از صفحه‌ی هر آگهی می‌توانید با مالک گفتگو را شروع کنید.',
                      )
                    : ListView.separated(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        itemCount: chat.conversations.length,
                        separatorBuilder: (_, __) => const Divider(height: 1, indent: 76),
                        itemBuilder: (context, i) {
                          final c = chat.conversations[i];
                          return ListTile(
                            leading: Stack(
                              clipBehavior: Clip.none,
                              children: [
                                if (c.listingImage != null && c.listingImage!.isNotEmpty)
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(10),
                                    child: CachedNetworkImage(
                                      imageUrl: c.listingImage!,
                                      width: 52,
                                      height: 52,
                                      fit: BoxFit.cover,
                                      errorWidget: (_, __, ___) => const SizedBox(width: 52, height: 52, child: Icon(Icons.image_outlined)),
                                    ),
                                  )
                                else
                                  AvatarInitial(name: c.counterpartName, radius: 26),
                                if (c.unreadCount > 0)
                                  Positioned(
                                    top: -4,
                                    right: -4,
                                    child: Container(
                                      constraints: const BoxConstraints(minWidth: 20, minHeight: 20),
                                      padding: const EdgeInsets.symmetric(horizontal: 5),
                                      decoration: BoxDecoration(color: scheme.error, borderRadius: BorderRadius.circular(10)),
                                      child: Center(
                                        child: Text(toPersianDigits(c.unreadCount.toString()),
                                            style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w800)),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                            title: Text(c.counterpartName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                            subtitle: Text(
                              c.listingTitle != null ? '${c.listingTitle}\n${c.lastMessage ?? ''}' : (c.lastMessage ?? ''),
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 11, height: 1.6),
                            ),
                            trailing: c.lastMessageAt != null ? Text(_timeLabel(c.lastMessageAt!), style: TextStyle(fontSize: 10, color: scheme.onSurfaceVariant)) : null,
                            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(conversation: c))),
                          );
                        },
                      ),
      ),
    );
  }

  String _timeLabel(String iso) {
    final dt = DateTime.tryParse(iso)?.toLocal();
    if (dt == null) return '';
    final now = DateTime.now();
    final diff = now.difference(dt);
    if (diff.inMinutes < 60) return '${toPersianDigits(diff.inMinutes.clamp(1, 59).toString())} دقیقه پیش';
    if (diff.inHours < 24) return '${toPersianDigits(diff.inHours.toString())} ساعت پیش';
    if (diff.inDays < 7) return '${toPersianDigits(diff.inDays.toString())} روز پیش';
    return JalaliDate.fromGregorian(dt).toMediumString();
  }
}
