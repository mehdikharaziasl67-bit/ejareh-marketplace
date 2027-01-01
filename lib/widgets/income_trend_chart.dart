import 'package:flutter/material.dart';

import '../core/jalali.dart';
import '../core/persian_format.dart';
import '../models/listing_stats.dart';

/// برچسب کامل ماه شمسی از کلید باکت («1404-02» ← «اردیبهشت 1404» با ارقام لاتین؛
/// برای نمایش فارسی، خروجی را با [toPersianDigits] قالب‌بندی کنید)
String incomeBucketFullLabel(IncomeTrendBucket b) {
  final parts = b.key.split('-');
  final m = parts.length == 2 ? int.tryParse(parts[1]) : null;
  if (m != null && m >= 1 && m <= 12) return '${JalaliDate.monthNames[m - 1]} ${parts[0]}';
  return b.label;
}

/// نمودار میله‌ای روند درآمد ماهانهٔ مالک (ماه‌های شمسی سری سرور) — مشترک تب آمار و صفحهٔ درآمد
class IncomeTrendChart extends StatelessWidget {
  final List<IncomeTrendBucket> series;
  const IncomeTrendChart({super.key, required this.series});

  String _monthLabel(IncomeTrendBucket b) {
    final parts = b.key.split('-');
    final m = parts.length == 2 ? int.tryParse(parts[1]) : null;
    if (m != null && m >= 1 && m <= 12) {
      final full = JalaliDate.monthNames[m - 1];
      return full.length > 4 ? full.substring(0, 3) : full;
    }
    return b.label.length > 4 ? b.label.substring(0, 3) : b.label;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final maxAmount = series.fold<int>(0, (m, x) => x.amount > m ? x.amount : m);

    return SizedBox(
      height: 104,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: series.map((b) {
          final frac = maxAmount == 0 ? 0.0 : b.amount / maxAmount;
          final barH = b.amount == 0 ? 3.0 : 6 + frac * 52;
          final isThisMonth = series.isNotEmpty && identical(b, series.last);
          return Expanded(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.end,
              children: [
                if (b.amount > 0 && (b.amount == maxAmount || isThisMonth))
                  Text(
                    toPersianDigits((b.amount / 1000).round().toString()),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 10.5, fontWeight: FontWeight.w600, color: scheme.onSurfaceVariant),
                  ),
                if (b.amount > 0 && (b.amount == maxAmount || isThisMonth)) const SizedBox(height: 2),
                Container(
                  height: barH,
                  margin: const EdgeInsets.symmetric(horizontal: 2),
                  decoration: BoxDecoration(
                    color: isThisMonth ? scheme.primary : scheme.primary.withValues(alpha: 0.45),
                    borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  _monthLabel(b),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
                ),
              ],
            ),
          );
        }).toList(),
      ),
    );
  }
}
