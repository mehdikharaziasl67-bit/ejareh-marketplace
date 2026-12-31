import 'dart:async';

import 'package:flutter/material.dart';

import '../core/message_watch_service.dart';
import 'avatar_initial.dart';

/// بنر هشدار پیام جدید بالای اپ (وقتی برنامه باز است).
/// با ضربه روی بنر گفتگو باز می‌شود و بعد از چند ثانیه خودکار پنهان می‌شود.
class MessageAlertBanner extends StatefulWidget {
  const MessageAlertBanner({super.key});

  @override
  State<MessageAlertBanner> createState() => _MessageAlertBannerState();
}

class _MessageAlertBannerState extends State<MessageAlertBanner> {
  Timer? _hideTimer;
  ChatAlert? _shown;

  void _scheduleAutoHide(ChatAlert alert) {
    _hideTimer?.cancel();
    _hideTimer = Timer(const Duration(seconds: 6), () {
      if (!mounted) return;
      if (identical(MessageWatchService.bannerNotifier.value, alert)) {
        MessageWatchService.bannerNotifier.value = null;
      }
    });
  }

  @override
  void dispose() {
    _hideTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Positioned(
      top: 0,
      left: 0,
      right: 0,
      child: ValueListenableBuilder<ChatAlert?>(
        valueListenable: MessageWatchService.bannerNotifier,
        builder: (context, alert, _) {
          if (alert == null) {
            _shown = null;
            return const SizedBox.shrink();
          }
          if (!identical(_shown, alert)) {
            _shown = alert;
            _scheduleAutoHide(alert);
          }
          final scheme = Theme.of(context).colorScheme;
          final c = alert.conversation;
          return SafeArea(
            bottom: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
              child: Material(
                elevation: 8,
                borderRadius: BorderRadius.circular(16),
                color: scheme.inverseSurface,
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: () => MessageWatchService.instance?.openConversation(c.id),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                    child: Row(
                      children: [
                        AvatarInitial(name: c.counterpartName, radius: 20),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Text(
                                c.counterpartName,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                  color: scheme.onInverseSurface,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                alert.snippet,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 14, color: scheme.onInverseSurface.withValues(alpha: 0.85)),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          icon: Icon(Icons.close, size: 18, color: scheme.onInverseSurface),
                          onPressed: () => MessageWatchService.bannerNotifier.value = null,
                          visualDensity: VisualDensity.compact,
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}
