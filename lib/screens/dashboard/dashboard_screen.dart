import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/avatar_initial.dart';
import '../../widgets/rating_stars.dart';
import '../../widgets/verified_badge.dart';
import 'tab_billing.dart';
import 'tab_favorites.dart';
import 'tab_history.dart';
import 'tab_my_listings.dart';
import 'tab_notifications.dart';
import 'tab_overview.dart';
import 'tab_profile.dart';
import 'tab_stats.dart';
import 'tab_requests.dart';

class DashboardScreen extends StatelessWidget {
  /// تب شروع (مثلاً ۸ = پروفایل) — برای هدایت از اعلان امنیتی
  final int initialTab;
  const DashboardScreen({super.key, this.initialTab = 0});

  static const _tabs = <Tab>[
    Tab(text: 'نمای کلی'),
    Tab(text: 'آگهی‌های من'),
    Tab(text: 'آمار آگهی‌ها'),
    Tab(text: 'درخواست‌ها'),
    Tab(text: 'تاریخچه'),
    Tab(text: 'صورت‌حساب'),
    Tab(text: 'علاقه‌مندی'),
    Tab(text: 'اعلان‌ها'),
    Tab(text: 'پروفایل و KYC'),
  ];

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final user = auth.user;
    final scheme = Theme.of(context).colorScheme;

    return DefaultTabController(
      length: _tabs.length,
      initialIndex: initialTab.clamp(0, _tabs.length - 1),
      child: Scaffold(
        appBar: AppBar(
          title: const Text('حساب من'),
          toolbarHeight: 0,
          bottom: null,
        ),
        body: Column(
          children: [
            // ---------- سربرگ پروفایل ----------
            Container(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 10),
              decoration: BoxDecoration(
                gradient: LinearGradient(
                  colors: [scheme.primary.withValues(alpha: 0.12), scheme.surfaceContainerHighest.withValues(alpha: 0.25)],
                  begin: Alignment.topRight,
                  end: Alignment.bottomLeft,
                ),
              ),
              child: Row(
                children: [
                  AvatarInitial(name: user?.fullName ?? user?.phone ?? '?', radius: 30),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Row(
                          children: [
                            Flexible(
                              child: Text(
                                user?.fullName?.trim().isNotEmpty == true ? user!.fullName! : 'کاربر اجاره',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
                              ),
                            ),
                            if (user?.isVerified ?? false) ...[const SizedBox(width: 6), const VerifiedBadge(compact: true)],
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(toPersianDigits(user?.phone ?? ''), textDirection: TextDirection.ltr, style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                        const SizedBox(height: 3),
                        RatingStars(rating: user?.rating ?? 0, count: user?.ratingCount),
                      ],
                    ),
                  ),
                  _KycChip(status: user?.kycStatus ?? 'none'),
                ],
              ),
            ),
            // ---------- تب‌ها ----------
            const TabBar(
              isScrollable: true,
              tabAlignment: TabAlignment.start,
              labelStyle: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
              unselectedLabelStyle: TextStyle(fontSize: 14),
              dividerColor: Colors.transparent,
              tabs: _tabs,
            ),
            const Expanded(
              child: TabBarView(
                children: [
                  TabOverview(),
                  TabMyListings(),
                  TabStats(),
                  TabRequests(),
                  TabHistory(),
                  TabBilling(),
                  TabFavorites(),
                  TabNotifications(),
                  TabProfile(),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _KycChip extends StatelessWidget {
  final String status;
  const _KycChip({this.status = 'none'});

  @override
  Widget build(BuildContext context) {
    late final Color color;
    late final String label;
    switch (status) {
      case 'verified':
        color = const Color(0xFF10B981);
        label = 'KYC تایید شد';
        break;
      case 'pending':
        color = const Color(0xFFF59E0B);
        label = 'KYC در انتظار';
        break;
      case 'rejected':
        color = const Color(0xFFF43F5E);
        label = 'KYC رد شد';
        break;
      default:
        color = const Color(0xFF64748B);
        label = 'KYC انجام نشده';
    }
    final fg = Theme.of(context).brightness == Brightness.dark
        ? Color.lerp(color, Colors.white, 0.28)!
        : Color.lerp(color, Colors.black, 0.22)!;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(20), border: Border.all(color: color.withValues(alpha: 0.45))),
      child: Text(label, style: TextStyle(fontSize: 11.5, color: fg, fontWeight: FontWeight.w700)),
    );
  }
}
