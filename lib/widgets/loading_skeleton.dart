import 'package:flutter/material.dart';

/// اسکلتون بارگذاری ساده با انیمیشن پالس
class LoadingSkeleton extends StatefulWidget {
  final int count;
  final double height;
  const LoadingSkeleton({super.key, this.count = 3, this.height = 108});

  @override
  State<LoadingSkeleton> createState() => _LoadingSkeletonState();
}

class _LoadingSkeletonState extends State<LoadingSkeleton> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(vsync: this, duration: const Duration(milliseconds: 1100))
      ..repeat(reverse: true);
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final base = Theme.of(context).colorScheme.surfaceContainerHighest.withValues(alpha: 0.7);
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final shade = base.withValues(alpha: 0.35 + 0.4 * _controller.value);
        final column = Column(
          mainAxisSize: MainAxisSize.min,
          children: List.generate(
            widget.count,
            (_) => Container(
              height: widget.height,
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(color: shade, borderRadius: BorderRadius.circular(16)),
            ),
          ),
        );
        // در ارتفاع محدود (بدنه تب‌ها و صفحات) اسکلتون اسکرول می‌شود تا سرریز ندهد؛ در اسلیورها آزاد است
        return LayoutBuilder(
          builder: (context, constraints) {
            if (!constraints.maxHeight.isFinite) return column;
            return SingleChildScrollView(
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: constraints.maxHeight),
                child: column,
              ),
            );
          },
        );
      },
    );
  }
}
