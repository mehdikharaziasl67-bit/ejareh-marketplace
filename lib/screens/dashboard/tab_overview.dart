import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../providers/auth_provider.dart';
import '../../providers/billing_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../widgets/section_header.dart';
import '../wizard/wizard_screen.dart';
import '../../core/auth_guard.dart';

class TabOverview extends StatefulWidget {
  const TabOverview({super.key});

  @override
  State<TabOverview> createState() => _TabOverviewState();
}

class _TabOverviewState extends State<TabOverview> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<DashboardProvider>().load(myUserId: context.read<AuthProvider>().user?.id);
      context.read<BillingProvider>().load();
      context.read<NotificationsProvider>().load();
    });
  }

  /// ثبت آگهی: ابتدا کاربر وارد پنل اجاره‌دهنده می‌شود (نقش در پروفایل ذخیره و
  /// نوبار/خانه مالک نمایش داده می‌شود) و سپس صفحه ثبت آگهی باز می‌شود.
  Future<void> _openCreateListing() async {
    if (!await requireAuth(context)) return;
    if (!mounted) return;
    final auth = context.read<AuthProvider>();
    if (!auth.isOwnerMode) await auth.setOwnerMode(true);
    if (!mounted) return;
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => const WizardScreen(), fullscreenDialog: true),
    );
    if (created == true && mounted) {
      await context.read<DashboardProvider>().load(myUserId: context.read<AuthProvider>().user?.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dash = context.watch<DashboardProvider>();
    final billing = context.watch<BillingProvider>();
    final notifications = context.watch<NotificationsProvider>();
    final auth = context.watch<AuthProvider>();
    final kyc = auth.user?.kycStatus ?? 'none';

    return RefreshIndicator(
      onRefresh: () => dash.load(myUserId: auth.user?.id),
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        children: [
          // ---------- آمار سریع ----------
          Row(
            children: [
              Expanded(child: _StatCard(icon: Icons.campaign_outlined, label: 'آگهی فعال', value: toPersianDigits(dash.activeCount.toString()), color: const Color(0xFF10B981), onTap: () => DefaultTabController.of(context).animateTo(1))),
              const SizedBox(width: 10),
              Expanded(child: _StatCard(icon: Icons.hourglass_top_rounded, label: 'در انتظار بررسی', value: toPersianDigits(dash.pendingCount.toString()), color: const Color(0xFFF59E0B), onTap: () => DefaultTabController.of(context).animateTo(1))),
              const SizedBox(width: 10),
              Expanded(child: _StatCard(icon: Icons.block_outlined, label: 'رد شده', value: toPersianDigits(dash.rejectedCount.toString()), color: const Color(0xFFF43F5E), onTap: () => DefaultTabController.of(context).animateTo(1))),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Expanded(child: _StatCard(icon: Icons.pending_actions_outlined, label: 'فاکتور باز', value: toPersianDigits(billing.pendingOrders.length.toString()), color: const Color(0xFF0EA5E9), onTap: () => DefaultTabController.of(context).animateTo(5))),
              const SizedBox(width: 10),
              Expanded(child: _StatCard(icon: Icons.notifications_active_outlined, label: 'اعلان خوانده‌نشده', value: toPersianDigits(notifications.unreadCount.toString()), color: const Color(0xFF8B5CF6), onTap: () => DefaultTabController.of(context).animateTo(7))),
              const SizedBox(width: 10),
              Expanded(child: _StatCard(icon: Icons.confirmation_number_outlined, label: 'اعتبار آگهی', value: toPersianDigits((auth.user?.adCredits ?? 0).toString()), color: scheme.primary, onTap: () => DefaultTabController.of(context).animateTo(5))),
            ],
          ),
          const SizedBox(height: 16),

          // ---------- ثبت آگهی: ورود به پنل اجاره‌دهنده و بازکردن صفحه ثبت ----------
          FilledButton.icon(
            onPressed: _openCreateListing,
            icon: const Icon(Icons.add_rounded),
            label: const Text('ثبت آگهی جدید'),
            style: FilledButton.styleFrom(
              minimumSize: const Size.fromHeight(52),
              textStyle: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w700),
            ),
          ),
          const SizedBox(height: 16),

          // ---------- دعوت به احراز هویت ----------
          if (kyc != 'verified')
            Card(
              color: const Color(0xFFF59E0B).withValues(alpha: 0.12),
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Row(
                  children: [
                    Icon(Icons.gpp_maybe_outlined, color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309)),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(
                        kyc == 'pending'
                            ? 'احراز هویت شما در انتظار بررسی مدیر است؛ پس از تایید، نشان «احراز شده» می‌گیرید.'
                            : 'هنوز احراز هویت نکرده‌اید. با KYC، نشان «مالک احرازشده» می‌گیرید و اعتماد اجاره‌گیرنده‌ها بیشتر می‌شود.',
                        style: TextStyle(fontSize: 13, height: 1.8, color: Theme.of(context).brightness == Brightness.dark ? const Color(0xFFFCD34D) : const Color(0xFF92400E)),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          if (kyc != 'verified') const SizedBox(height: 14),

          // ---------- میانبرها ----------
          const SectionHeader(title: 'میانبرها'),
          Row(
            children: [
              Expanded(child: _Shortcut(icon: Icons.add_circle_outline, label: 'ثبت آگهی جدید', onTap: _openCreateListing)),
              const SizedBox(width: 10),
              Expanded(child: _Shortcut(icon: Icons.receipt_long_outlined, label: 'پرداخت فاکتورها', onTap: () => DefaultTabController.of(context).animateTo(5))),
              const SizedBox(width: 10),
              Expanded(child: _Shortcut(icon: Icons.assignment_outlined, label: 'درخواست‌های اجاره', onTap: () => DefaultTabController.of(context).animateTo(3))),
            ],
          ),
          const SizedBox(height: 16),

          // ---------- آخرین اعلان‌ها ----------
          const SectionHeader(title: 'آخرین اعلان‌ها'),
          if (notifications.items.isEmpty)
            Text('اعلانی وجود ندارد.', style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 14))
          else
            ...notifications.items.take(3).map((n) => ListTile(
                  contentPadding: EdgeInsets.zero,
                  dense: true,
                  leading: Icon(n.read ? Icons.notifications_none_rounded : Icons.notifications_active_rounded, size: 20, color: n.read ? scheme.onSurfaceVariant : scheme.primary),
                  title: Text(n.title, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                  subtitle: Text(n.body, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, height: 1.7)),
                )),
        ],
      ),
    );
  }
}

class _StatCard extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  final Color color;
  final VoidCallback? onTap;
  const _StatCard({required this.icon, required this.label, required this.value, required this.color, this.onTap});

  @override
  Widget build(BuildContext context) {
    // روی پس‌زمینهٔ هم‌رنگِ بسیار روشن، متن و آیکن با نسخهٔ تیره‌تر (روشن) / روشن‌تر (تیره) رنگ کارت خوانا می‌شوند
    final fg = Theme.of(context).brightness == Brightness.dark
        ? Color.lerp(color, Colors.white, 0.28)!
        : Color.lerp(color, Colors.black, 0.20)!;
    return Material(
      color: color.withValues(alpha: 0.1),
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: color.withValues(alpha: 0.3)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 10),
          child: Column(
            children: [
              Icon(icon, color: fg, size: 20),
              const SizedBox(height: 4),
              Text(value, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: fg)),
              Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11.5, height: 1.5)),
            ],
          ),
        ),
      ),
    );
  }
}

class _Shortcut extends StatelessWidget {
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  const _Shortcut({required this.icon, required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(16), border: Border.all(color: scheme.outlineVariant)),
        child: Column(
          children: [
            Icon(icon, color: scheme.primary, size: 22),
            const SizedBox(height: 6),
            Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500)),
          ],
        ),
      ),
    );
  }
}
