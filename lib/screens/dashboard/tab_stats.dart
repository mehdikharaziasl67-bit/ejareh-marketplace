import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/ejareh_api.dart';
import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/dashboard_provider.dart';
import '../../models/listing.dart';
import '../../models/listing_stats.dart';
import '../../widgets/app_image.dart';
import '../../widgets/error_view.dart';
import '../../widgets/income_trend_chart.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/rating_stars.dart';

/// تب «آمار آگهی‌ها» — آمار خصوصی هر آگهی مالک (GET /api/me/listing-stats)
class TabStats extends StatefulWidget {
  const TabStats({super.key});

  @override
  State<TabStats> createState() => _TabStatsState();
}

class _TabStatsState extends State<TabStats> {
  List<MyListingStatsItem> _items = [];
  MyIncomeTrend? _income;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final payload = await context.read<EjarehApi>().getMyListingStatsPayload();
      if (!mounted) return;
      setState(() {
        _items = payload.listings;
        _income = payload.income;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'دریافت آمار آگهی‌ها ناموفق بود.';
        _loading = false;
      });
    }
  }

  int get _totalViews => _items.fold(0, (sum, i) => sum + i.viewsTotal);
  int get _totalRequests => _items.fold(0, (sum, i) => sum + i.requestsCount);

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dash = context.watch<DashboardProvider>();
    if (_loading) return const LoadingSkeleton(count: 4, height: 150);
    if (_error != null) return ErrorView(message: _error!, onRetry: _load);

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          Text('آمار آگهی‌های شما',
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700, color: scheme.onSurface)),
          const SizedBox(height: 4),
          Text('بازدید، درخواست‌های اجاره، نشان‌شده‌ها و امتیاز هر آگهی فقط به شما نمایش داده می‌شود.',
              style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(child: _summaryCard(scheme, 'مجموع بازدیدها', _totalViews, Icons.visibility_outlined, scheme.brightness == Brightness.dark ? const Color(0xFF38BDF8) : const Color(0xFF0369A1))),
              const SizedBox(width: 8),
              Expanded(child: _summaryCard(scheme, 'مجموع درخواست‌ها', _totalRequests, Icons.inbox_outlined, scheme.primary)),
            ],
          ),
          const SizedBox(height: 12),
          if (_income != null) ...[
            _IncomeCard(income: _income!),
            const SizedBox(height: 12),
          ],
          if (_items.isEmpty)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Text(
                  'پس از انتشار اولین آگهی، آمار بازدید و درخواست‌های آن اینجا نمایش داده می‌شود.',
                  style: TextStyle(fontSize: 14.5, color: scheme.onSurfaceVariant),
                ),
              ),
            )
          else
            ..._items.map((item) => _StatsCard(item: item, income: dash.incomeByListing[item.id] ?? 0)),
        ],
      ),
    );
  }

  Widget _summaryCard(ColorScheme scheme, String label, int value, IconData icon, Color color) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, size: 16, color: color),
                const SizedBox(width: 6),
                Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 13.5, color: scheme.onSurfaceVariant))),
              ],
            ),
            const SizedBox(height: 6),
            Text(toPersianDigits(value.toString()),
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700, color: color)),
          ],
        ),
      ),
    );
  }
}

class _StatsCard extends StatelessWidget {
  final MyListingStatsItem item;

  /// درآمد این آگهی از درخواست‌های تأییدشده/فعال/تکمیل‌شده (تومان)
  final int income;
  const _StatsCard({required this.item, this.income = 0});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final maxCount = item.dailySeries.fold<int>(0, (m, d) => d.count > m ? d.count : m);

    Widget metric(IconData icon, String label, String value, {String? hint}) {
      return Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, size: 13, color: scheme.onSurfaceVariant),
                const SizedBox(width: 4),
                Expanded(
                  child: Text(label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                ),
              ],
            ),
            const SizedBox(height: 3),
            Text(value, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
            if (hint != null)
              Text(hint, style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
          ],
        ),
      );
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: item.image != null && item.image!.isNotEmpty
                      ? AppImage(imageUrl: item.image!, width: 44, height: 44)
                      : Container(
                          width: 44,
                          height: 44,
                          color: scheme.surfaceContainerHighest,
                          child: Icon(Icons.image_outlined, color: scheme.outline),
                        ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(item.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w600)),
                      const SizedBox(height: 2),
                      Text(listingStatusLabel(item.status),
                          style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                metric(Icons.visibility_outlined, 'بازدید کل', toPersianDigits(item.viewsTotal.toString())),
                metric(Icons.calendar_month_outlined, 'بازدید ۷ روز اخیر', toPersianDigits(item.viewsLast7Days.toString())),
                metric(Icons.inbox_outlined, 'درخواست دریافتی', toPersianDigits(item.requestsCount.toString())),
              ],
            ),
            const SizedBox(height: 10),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.star_rounded, size: 13, color: Color(0xFFF59E0B)),
                          const SizedBox(width: 4),
                          Text('امتیاز آگهی', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                        ],
                      ),
                      const SizedBox(height: 3),
                      if (item.reviewCount > 0)
                        RatingStars(rating: item.avgRating, count: item.reviewCount, starSize: 13)
                      else
                        Text('بدون نظر', style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
                    ],
                  ),
                ),
                metric(Icons.favorite_border_rounded, 'نشان‌شده‌ها', toPersianDigits(item.favoritesCount.toString())),
                metric(Icons.autorenew_rounded, 'نرخ تبدیل',
                    '${toPersianDigits(item.conversionRate.toStringAsFixed(1))}٪',
                    hint: 'درخواست از هر بازدید'),
              ],
            ),
            if (income > 0) ...[
              const SizedBox(height: 10),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(color: scheme.primary.withValues(alpha: 0.08), borderRadius: BorderRadius.circular(10)),
                child: Row(
                  children: [
                    Icon(Icons.payments_outlined, size: 16, color: scheme.primary),
                    const SizedBox(width: 6),
                    Expanded(child: Text('درآمد از درخواست‌های تأییدشده', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant))),
                    Text(formatToman(income), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: scheme.primary)),
                  ],
                ),
              ),
            ],
            if (item.dailySeries.isNotEmpty) ...[
              const SizedBox(height: 14),
              Text('روند بازدید ۷ روز اخیر',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: scheme.onSurface)),
              const SizedBox(height: 8),
              SizedBox(
                height: 72,
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: item.dailySeries.map((d) {
                    final frac = maxCount == 0 ? 0.0 : d.count / maxCount;
                    final barH = d.count == 0 ? 3.0 : 6 + frac * 34;
                    return Expanded(
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.end,
                        children: [
                          Text(
                            toPersianDigits(d.count.toString()),
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: scheme.onSurfaceVariant),
                          ),
                          const SizedBox(height: 2),
                          Container(
                            height: barH,
                            margin: const EdgeInsets.symmetric(horizontal: 3),
                            decoration: BoxDecoration(
                              color: scheme.primary,
                              borderRadius: const BorderRadius.vertical(top: Radius.circular(4)),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            _dayLabel(d.date),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
                          ),
                        ],
                      ),
                    );
                  }).toList(),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

/// برچسب روز نمودار: نام روز هفته (شنبه…جمعه) بر اساس تاریخ UTC سری روزانه
String _dayLabel(String isoDate) {
  final parsed = DateTime.tryParse(isoDate);
  if (parsed == null) return isoDate;
  const weekdayNames = ['شنبه', 'یک‌شنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنج‌شنبه', 'جمعه'];
  // DateTime.weekday: دوشنبه=1 … شنبه=6، یک‌شنبه=7 → شیفت به شنبه-محور
  return weekdayNames[(parsed.weekday + 1) % 7];
}

/// کارت روند درآمد اجاره (۱۲ ماه شمسی اخیر) — هم‌تراز وب
class _IncomeCard extends StatelessWidget {
  final MyIncomeTrend income;
  const _IncomeCard({required this.income});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final growth = income.growthPercent;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(Icons.trending_up_rounded, size: 17, color: scheme.primary),
                const SizedBox(width: 6),
                Expanded(
                  child: Text('روند درآمد اجاره',
                      style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: scheme.onSurface)),
                ),
                if (growth != null && income.previousMonthAmount > 0)
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: (growth >= 0 ? const Color(0xFF059669) : const Color(0xFFE11D48)).withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      '${growth >= 0 ? '▲' : '▼'} ${formatPercent(growth.abs())}',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: Theme.of(context).brightness == Brightness.dark
                            ? (growth >= 0 ? const Color(0xFF34D399) : const Color(0xFFFB7185))
                            : (growth >= 0 ? const Color(0xFF059669) : const Color(0xFFE11D48)),
                      ),
                    ),
                  ),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              'مجموع درآمد: ${formatToman(income.totalAllTime)}',
              style: TextStyle(fontSize: 14.5, color: scheme.onSurfaceVariant),
            ),
            const SizedBox(height: 2),
            Text(
              'این ماه: ${formatToman(income.thisMonthAmount)}',
              style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600),
            ),
            const SizedBox(height: 2),
            Text(
              'امسال: ${formatToman(incomeForJalaliYear(income, JalaliDate.fromGregorian(DateTime.now()).year))}',
              style: TextStyle(fontSize: 14.5, color: scheme.onSurfaceVariant),
            ),
            const SizedBox(height: 12),
            if (income.series.isEmpty || income.totalAllTime == 0)
              Text(
                'هنوز درآمد اجاره‌ای ثبت نشده است؛ پس از تأیید اولین درخواست اجاره، روند درآمد اینجا نمایش داده می‌شود.',
                style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant, height: 1.8),
              )
            else
              IncomeTrendChart(series: income.series),
          ],
        ),
      ),
    );
  }
}
