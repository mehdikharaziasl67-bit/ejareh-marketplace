import 'package:flutter/material.dart';

/// نشان احراز هویت مالک
class VerifiedBadge extends StatelessWidget {
  final double size;
  final bool compact;
  const VerifiedBadge({super.key, this.size = 16, this.compact = false});

  @override
  Widget build(BuildContext context) {
    if (compact) {
      return const Icon(Icons.verified, color: Color(0xFF10B981), size: 15);
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: const Color(0xFF10B981).withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: const Color(0xFF10B981).withValues(alpha: 0.4)),
      ),
      child: const Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.verified, size: 13, color: Color(0xFF10B981)),
          SizedBox(width: 4),
          Text('احراز شده', style: TextStyle(fontSize: 10, color: Color(0xFF047857), fontWeight: FontWeight.w700)),
        ],
      ),
    );
  }
}
