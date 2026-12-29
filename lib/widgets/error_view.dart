import 'package:flutter/material.dart';

class ErrorView extends StatelessWidget {
  final String message;
  final VoidCallback? onRetry;

  const ErrorView({super.key, required this.message, this.onRetry});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    // در ارتفاع کم (مثلاً هنگام باز بودن کیبورد) محتوا اسکرول می‌شود تا سرریز ندهد؛
    // در ارتفاع کافی وسط‌چین می‌ماند. (در اسلیورها ارتفاع نامحدود است)
    return LayoutBuilder(
      builder: (context, constraints) {
        return SingleChildScrollView(
          child: ConstrainedBox(
            constraints: BoxConstraints(
              minHeight: constraints.maxHeight.isFinite ? constraints.maxHeight : 0,
            ),
            child: Center(
              child: Padding(
                padding: const EdgeInsets.all(28),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.cloud_off_outlined, size: 46, color: scheme.error),
                    const SizedBox(height: 14),
                    Text(message, textAlign: TextAlign.center, style: const TextStyle(fontSize: 14, height: 1.8)),
                    if (onRetry != null) ...[
                      const SizedBox(height: 16),
                      OutlinedButton.icon(
                        onPressed: onRetry,
                        icon: const Icon(Icons.refresh, size: 18),
                        label: const Text('تلاش دوباره'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }
}
