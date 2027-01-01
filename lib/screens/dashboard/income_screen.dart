import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/listing_stats.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/app_image.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/income_trend_chart.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';
import '../main_shell.dart';

/// بخش درآمد مالک: درآمد این ماه، امسال و مجموع کل + روند ماهانه + درآمد هر آگهی.
/// روند ماهانه از GET /api/me/listing-stats می‌آید؛ درآمد هر آگهی از مبلغ کل
/// درخواست‌های تأییدشده/فعال/تکمیل‌شدهٔ دریافتی (DashboardProvider.incomeByListing).
class IncomeScreen extends StatefulWidget {
  const IncomeScreen({super.key});

  @override
  State<IncomeScreen> createState() => _IncomeScreenState();
}

class _IncomeScreenState extends State<IncomeScreen> {
  MyIncomeTrend? _income;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    final dash = context.read<DashboardProvider>();
    final uid = context.read<AuthProvider>().user?.id;
    if (dash.myListings.isEmpty && !dash.loading) await dash.load(myUserId: uid);
    if (!mounted) return;
    try {
      final payload = await dash.api.getMyListingStatsPayload();
      if (!mounted) return;
      setState(() {
        _income = payload.income;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'دریافت اطلاعات درآمد ناموفق بود.';
        _loading = false;
      });
    }
  }

  /// رفتن به تب «آگهی‌های من» روی پوستهٔ اصلی (نوبار می‌ماند)
  void _openMyListings() {
    final nav = Navigator.of(context);
    final open = MainShell.openAccountHandler;
    nav.popUntil((route) => route.isFirst);
    open?.call(1);
  }

  String _titleFor(DashboardProvider dash, String listingId) {
    for (final l in dash.myListings) {
      if (l.id == listingId) return l.title;
    }
    for (final r in dash.incomeEligibleRequests) {
      if (r.listingId == listingId && (r.listingTitle ?? '').isNotEmpty) return r.listingTitle!;
    }
    return 'آگهی';
  }

  String? _imageFor(DashboardProvider dash, String listingId) {
    for (final l in dash.myListings) {
      if (l.id == listingId && l.images.isNotEmpty) return l.images.first;
    }
    for (final r in dash.incomeEligibleRequests) {
      if (r.listingId == listingId && (r.listingImage ?? '').isNotEmpty) return r.listingImage;
    }
    return null;
  }

  Widget _miniStat(String label, String value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.85))),
        const SizedBox(height: 3),
        Text(value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            softWrap: false,
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: Colors.white)),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dash = context.watch<DashboardProvider>();
    final income = _income;
    final thisYear = incomeForJalaliYear(income, JalaliDate.fromGregorian(DateTime.now()).year);
    final growth = income?.growthPercent;
    final byListing = dash.incomeByListing;
    final entries = byListing.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    final series = income?.series ?? const <IncomeTrendBucket>[];
    final recentMonths = series.reversed.take(6).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('درآمد من')),
      body: _loading
          ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 4, height: 120))
          : _error != null && income == null
              ? ErrorView(message: _error!, onRetry: _load)
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.fromLTRB(16, 14, 16, 96),
                    children: [
                      // خلاصه: این ماه + امسال + ماه قبل + مجموع کل
                      Container(
                        padding: const EdgeInsets.all(18),
                        decoration: BoxDecoration(
                          gradient: LinearGradient(colors: [scheme.primary, const Color(0xFF115E59)]),
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: [BoxShadow(color: scheme.primary.withValues(alpha: 0.25), blurRadius: 16, offset: const Offset(0, 6))],
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('درآمد اجاره این ماه', style: TextStyle(fontSize: 13.5, color: Colors.white.withValues(alpha: 0.9))),
                            const SizedBox(height: 8),
                            Text(formatToman(income?.thisMonthAmount ?? 0),
                                style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                            if (growth != null && (income?.previousMonthAmount ?? 0) > 0) ...[
                              const SizedBox(height: 4),
                              Text(
                                '${growth >= 0 ? '▲' : '▼'} ${formatPercent(growth.abs())} نسبت به ماه قبل',
                                style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.85)),
                              ),
                            ],
                            const SizedBox(height: 14),
                            Container(height: 1, color: Colors.white.withValues(alpha: 0.25)),
                            const SizedBox(height: 12),
                            Row(
                              children: [
                                Expanded(child: _miniStat('امسال', formatToman(thisYear))),
                                const SizedBox(width: 10),
                                Expanded(child: _miniStat('ماه قبل', formatToman(income?.previousMonthAmount ?? 0))),
                                const SizedBox(width: 10),
                                Expanded(child: _miniStat('مجموع کل', formatToman(income?.totalAllTime ?? 0))),
                              ],
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 18),
                      // روند ماهانه
                      const SectionHeader(title: 'روند درآمد ماهانه'),
                      Card(
                        margin: EdgeInsets.zero,
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (series.isEmpty || (income?.totalAllTime ?? 0) == 0)
                                Text(
                                  'هنوز درآمد اجاره‌ای ثبت نشده است؛ پس از تأیید اولین درخواست اجاره، روند درآمد اینجا نمایش داده می‌شود.',
                                  style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant, height: 1.8),
                                )
                              else ...[
                                IncomeTrendChart(series: series),
                                const Divider(height: 20),
                                for (final b in recentMonths)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Row(
                                      children: [
                                        Expanded(
                                          child: Text(toPersianDigits(incomeBucketFullLabel(b)),
                                              style: TextStyle(fontSize: 13.5, color: scheme.onSurfaceVariant)),
                                        ),
                                        Text(formatToman(b.amount),
                                            style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: scheme.onSurface)),
                                      ],
                                    ),
                                  ),
                              ],
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 18),
                      // درآمد هر آگهی
                      const SectionHeader(title: 'درآمد هر آگهی'),
                      Text(
                        'بر اساس مبلغ کل درخواست‌های تأییدشده، فعال و تکمیل‌شدهٔ هر آگهی',
                        style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 10),
                      if (entries.isEmpty)
                        const EmptyState(
                          icon: Icons.payments_outlined,
                          title: 'هنوز درآمدی ثبت نشده است',
                          subtitle: 'پس از تأیید درخواست‌های اجاره، درآمد هر آگهی اینجا نمایش داده می‌شود.',
                        )
                      else
                        Card(
                          margin: EdgeInsets.zero,
                          child: Column(
                            children: [
                              for (var i = 0; i < entries.length; i++) ...[
                                InkWell(
                                  onTap: _openMyListings,
                                  borderRadius: i == 0
                                      ? const BorderRadius.vertical(top: Radius.circular(16))
                                      : i == entries.length - 1
                                          ? const BorderRadius.vertical(bottom: Radius.circular(16))
                                          : BorderRadius.zero,
                                  child: Padding(
                                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                                    child: Row(
                                      children: [
                                        ClipRRect(
                                          borderRadius: BorderRadius.circular(10),
                                          child: _imageFor(dash, entries[i].key) != null
                                              ? AppImage(imageUrl: _imageFor(dash, entries[i].key)!, width: 52, height: 52)
                                              : Container(
                                                  width: 52,
                                                  height: 52,
                                                  color: scheme.surfaceContainerHighest,
                                                  child: Icon(Icons.home_work_outlined, size: 22, color: scheme.onSurfaceVariant),
                                                ),
                                        ),
                                        const SizedBox(width: 12),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(_titleFor(dash, entries[i].key),
                                                  maxLines: 1,
                                                  overflow: TextOverflow.ellipsis,
                                                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
                                              const SizedBox(height: 3),
                                              Text(
                                                '${toPersianDigits(dash.incomeRequestCountFor(entries[i].key).toString())} درخواست تأییدشده',
                                                style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        Text(formatToman(entries[i].value),
                                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: scheme.primary)),
                                      ],
                                    ),
                                  ),
                                ),
                                if (i < entries.length - 1) const Divider(height: 1, indent: 78, endIndent: 14),
                              ],
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
    );
  }
}
