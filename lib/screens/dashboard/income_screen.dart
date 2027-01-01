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

  /// آگهی‌هایی که ریز ماه‌به‌ماه‌شان باز است
  final _expandedListings = <String>{};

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

  String _monthKeyOf(DateTime d) {
    final j = JalaliDate.fromGregorian(d);
    return '${j.year}-${j.month.toString().padLeft(2, '0')}';
  }

  String _monthLabelFromKey(String key) {
    final parts = key.split('-');
    final m = parts.length == 2 ? int.tryParse(parts[1]) : null;
    if (m != null && m >= 1 && m <= 12) return '${JalaliDate.monthNames[m - 1]} ${parts[0]}';
    return key;
  }

  /// درآمد ماه‌به‌ماه هر آگهی، از روی تاریخ تأیید (یا ثبت) درخواست‌های درآمدزا
  Map<String, Map<String, int>> _monthlyByListing(DashboardProvider dash) {
    final map = <String, Map<String, int>>{};
    for (final r in dash.incomeEligibleRequests) {
      final dt = DateTime.tryParse(r.approvedAt ?? '') ?? DateTime.tryParse(r.createdAt ?? '');
      if (dt == null) continue;
      final key = _monthKeyOf(dt);
      final per = map.putIfAbsent(r.listingId, () => <String, int>{});
      per[key] = (per[key] ?? 0) + (r.totalPrice ?? 0);
    }
    return map;
  }

  /// جزئیات بازشوندهٔ یک آگهی: این ماه/امسال/مجموع + ریز ماه‌های اخیر همان آگهی
  Widget _listingMonthlyDetail(ColorScheme scheme, Map<String, int> monthly, int total, String currentMonthKey, String currentYearPrefix) {
    final thisMonth = monthly[currentMonthKey] ?? 0;
    final thisYear = monthly.entries.where((e) => e.key.startsWith(currentYearPrefix)).fold<int>(0, (s, e) => s + e.value);
    final months = monthly.entries.toList()..sort((a, b) => b.key.compareTo(a.key));

    Widget mini(String label, int amount) => Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(label, style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
              const SizedBox(height: 2),
              Text(formatToman(amount),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  softWrap: false,
                  style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
            ],
          ),
        );

    return Container(
      margin: const EdgeInsets.fromLTRB(14, 0, 14, 12),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: scheme.surfaceContainerHighest.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(12)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              mini('این ماه', thisMonth),
              const SizedBox(width: 8),
              mini('امسال', thisYear),
              const SizedBox(width: 8),
              mini('مجموع', total),
            ],
          ),
          if (months.isNotEmpty) ...[
            const SizedBox(height: 10),
            const Divider(height: 1),
            const SizedBox(height: 8),
            for (final e in months.take(6))
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(toPersianDigits(_monthLabelFromKey(e.key)),
                          style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant)),
                    ),
                    Text(formatToman(e.value), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                  ],
                ),
              ),
          ],
        ],
      ),
    );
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
    final nowJalali = JalaliDate.fromGregorian(DateTime.now());
    final currentMonthKey = '${nowJalali.year}-${nowJalali.month.toString().padLeft(2, '0')}';
    final currentYearPrefix = '${nowJalali.year}-';
    final maxSeriesAmount = series.fold<int>(0, (m, b) => b.amount > m ? b.amount : m);
    final byYear = <String, int>{};
    for (final b in series) {
      final y = b.key.split('-').first;
      byYear[y] = (byYear[y] ?? 0) + b.amount;
    }
    final monthlyByListing = _monthlyByListing(dash);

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
                                Text('جزئیات ماه‌به‌ماه', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: scheme.onSurface)),
                                const SizedBox(height: 10),
                                for (final b in series.reversed)
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 12),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          children: [
                                            Expanded(
                                              child: Text(toPersianDigits(incomeBucketFullLabel(b)),
                                                  style: TextStyle(
                                                      fontSize: 13.5,
                                                      fontWeight: b.key == currentMonthKey ? FontWeight.w700 : FontWeight.w500,
                                                      color: b.key == currentMonthKey ? scheme.onSurface : scheme.onSurfaceVariant)),
                                            ),
                                            if (b.key == currentMonthKey) ...[
                                              Container(
                                                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                                decoration: BoxDecoration(color: scheme.primary.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(999)),
                                                child: Text('ماه جاری', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: scheme.primary)),
                                              ),
                                              const SizedBox(width: 8),
                                            ],
                                            Text(formatToman(b.amount),
                                                style: TextStyle(
                                                    fontSize: 13.5,
                                                    fontWeight: FontWeight.w800,
                                                    color: b.key == currentMonthKey ? scheme.primary : scheme.onSurface)),
                                          ],
                                        ),
                                        const SizedBox(height: 5),
                                        Row(
                                          children: [
                                            Expanded(
                                              child: ClipRRect(
                                                borderRadius: BorderRadius.circular(99),
                                                child: LinearProgressIndicator(
                                                  value: maxSeriesAmount == 0 ? 0 : b.amount / maxSeriesAmount,
                                                  minHeight: 5,
                                                  backgroundColor: scheme.primary.withValues(alpha: 0.12),
                                                  color: scheme.primary,
                                                ),
                                              ),
                                            ),
                                            const SizedBox(width: 8),
                                            Text('${toPersianDigits(b.requests.toString())} درخواست',
                                                style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
                                          ],
                                        ),
                                      ],
                                    ),
                                  ),
                                if (byYear.length > 1) ...[
                                  const Divider(height: 20),
                                  Text('مجموع سالانه', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: scheme.onSurface)),
                                  const SizedBox(height: 8),
                                  for (final y in byYear.keys.toList()..sort((a, b) => b.compareTo(a)))
                                    Padding(
                                      padding: const EdgeInsets.only(bottom: 8),
                                      child: Row(
                                        children: [
                                          Expanded(
                                            child: Text('سال ${toPersianDigits(y)}',
                                                style: TextStyle(fontSize: 13.5, color: scheme.onSurfaceVariant)),
                                          ),
                                          Text(formatToman(byYear[y]!),
                                              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800, color: scheme.onSurface)),
                                        ],
                                      ),
                                    ),
                                ],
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
                          child: ClipRRect(
                            borderRadius: BorderRadius.circular(16),
                            child: Column(
                              children: [
                                for (var i = 0; i < entries.length; i++) ...[
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.stretch,
                                    children: [
                                      InkWell(
                                        onTap: () => setState(() {
                                          if (_expandedListings.contains(entries[i].key)) {
                                            _expandedListings.remove(entries[i].key);
                                          } else {
                                            _expandedListings.add(entries[i].key);
                                          }
                                        }),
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
                                              const SizedBox(width: 2),
                                              AnimatedRotation(
                                                turns: _expandedListings.contains(entries[i].key) ? 0.5 : 0,
                                                duration: const Duration(milliseconds: 200),
                                                child: Icon(Icons.expand_more_rounded, size: 20, color: scheme.onSurfaceVariant),
                                              ),
                                              IconButton(
                                                tooltip: 'مشاهده در آگهی‌های من',
                                                icon: const Icon(Icons.open_in_new_rounded, size: 17),
                                                visualDensity: VisualDensity.compact,
                                                padding: EdgeInsets.zero,
                                                constraints: const BoxConstraints(minWidth: 32, minHeight: 32),
                                                onPressed: _openMyListings,
                                              ),
                                            ],
                                          ),
                                        ),
                                      ),
                                      if (_expandedListings.contains(entries[i].key))
                                        _listingMonthlyDetail(
                                          scheme,
                                          monthlyByListing[entries[i].key] ?? const <String, int>{},
                                          entries[i].value,
                                          currentMonthKey,
                                          currentYearPrefix,
                                        ),
                                    ],
                                  ),
                                  if (i < entries.length - 1) const Divider(height: 1, indent: 78, endIndent: 14),
                                ],
                              ],
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
    );
  }
}
