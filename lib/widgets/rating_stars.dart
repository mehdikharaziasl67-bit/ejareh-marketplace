import 'package:flutter/material.dart';

/// نمایش امتیاز به صورت ستاره + عدد
class RatingStars extends StatelessWidget {
  final double rating;
  final int? count;
  final double starSize;

  const RatingStars({super.key, required this.rating, this.count, this.starSize = 15});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        ...List.generate(5, (i) {
          final filled = rating >= i + 0.75;
          final half = !filled && rating >= i + 0.25;
          return Icon(
            filled ? Icons.star_rounded : (half ? Icons.star_half_rounded : Icons.star_outline_rounded),
            size: starSize,
            color: const Color(0xFFF59E0B),
          );
        }),
        const SizedBox(width: 4),
        Text(
          count == null ? rating.toStringAsFixed(1) : '${rating.toStringAsFixed(1)} (${count!} نظر)',
          style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant),
        ),
      ],
    );
  }
}
