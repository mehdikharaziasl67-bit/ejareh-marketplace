import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../models/listing.dart';
import '../../providers/auth_provider.dart';
import '../../providers/billing_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/app_image.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../billing/billing_screen.dart';

class TabMyListings extends StatelessWidget {
  /// بازگشت در حالت تب نوبار (به خانه)؛ در داشبورد و صفحه پوش‌شده خودکار انجام می‌شود
  final VoidCallback? onBack;
  const TabMyListings({super.key, this.onBack});

  Color _statusColor(String status) => switch (status) {
        'active' => const Color(0xFF10B981),
        'pending_review' || 'pending_payment' => const Color(0xFFF59E0B),
        'rejected' => const Color(0xFFF43F5E),
        'paused' => const Color(0xFF64748B),
        _ => const Color(0xFF64748B),
      };

  /// رنگ متن وضعیت روی پس‌زمینه کم‌رنگ هم‌رنگ: روشن ← تیره‌تر، تیره ← روشن‌تر (خوانایی)
  Color _statusTextColor(String status, Brightness brightness) {
    if (brightness == Brightness.dark) {
      return switch (status) {
            'active' => const Color(0xFF34D399),
            'pending_review' || 'pending_payment' => const Color(0xFFFBBF24),
            'rejected' => const Color(0xFFFB7185),
            _ => const Color(0xFF94A3B8),
          };
    }
    return switch (status) {
          'active' => const Color(0xFF047857),
          'pending_review' || 'pending_payment' => const Color(0xFF92400E),
          'rejected' => const Color(0xFFBE123C),
          _ => const Color(0xFF475569),
        };
  }

  /// دکمه برگشت: در داشبورد ← نمای کلی، در مسیر پوش‌شده ← صفحه قبل، در تب نوبار ← خانه
  void _goBack(BuildContext context) {
    final tabs = DefaultTabController.maybeOf(context);
    if (tabs != null) {
      tabs.animateTo(0);
      return;
    }
    if (Navigator.of(context).canPop()) {
      Navigator.of(context).pop();
      return;
    }
    onBack?.call();
  }

  @override
  Widget build(BuildContext context) {
    final dash = context.watch<DashboardProvider>();
    final auth = context.watch<AuthProvider>();

    final header = Padding(
      padding: const EdgeInsets.fromLTRB(6, 8, 16, 6),
      child: Row(
        children: [
          IconButton(
            tooltip: 'بازگشت',
            onPressed: () => _goBack(context),
            icon: Transform.flip(flipX: Directionality.of(context) == TextDirection.rtl, child: const Icon(Icons.arrow_back_rounded)),
          ),
          const SizedBox(width: 2),
          const Text('آگهی‌های من', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(width: 8),
          Text('${toPersianDigits(dash.myListings.length.toString())} آگهی', style: TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
        ],
      ),
    );

    final Widget body;
    if (dash.loading && dash.myListings.isEmpty) {
      body = const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 3, height: 110));
    } else if (dash.myListings.isEmpty) {
      body = const EmptyState(icon: Icons.campaign_outlined, title: 'هنوز آگهی ثبت نکرده‌اید', subtitle: 'با دکمه‌ی «+» در پایین اپ، اولین آگهی خود را ثبت کنید.');
    }

    else {
      body = RefreshIndicator(
      onRefresh: () => dash.load(myUserId: auth.user?.id),
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: dash.myListings.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          final listing = dash.myListings[i];
          return Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Row(
                children: [
                  ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: listing.images.isEmpty
                        ? Container(width: 86, height: 86, color: Theme.of(context).colorScheme.surfaceContainerHighest, child: const Icon(Icons.image_outlined))
                        : AppImage(imageUrl: listing.images.first, width: 86, height: 86),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(listing.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, height: 1.6)),
                        const SizedBox(height: 4),
                        Wrap(
                          spacing: 8,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(color: _statusColor(listing.status).withValues(alpha: 0.15), borderRadius: BorderRadius.circular(8)),
                              child: Text(listingStatusLabel(listing.status), maxLines: 1, overflow: TextOverflow.ellipsis, softWrap: false, style: TextStyle(fontSize: 11.5, color: _statusTextColor(listing.status, Theme.of(context).brightness), fontWeight: FontWeight.w700)),
                            ),
                            Text(formatToman(listing.priceHourly ?? listing.priceDaily ?? listing.priceMonthly), maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
                          ],
                        ),
                      ],
                    ),
                  ),
                  PopupMenuButton<String>(
                    onSelected: (action) => _handleAction(context, action, listing),
                    itemBuilder: (_) {
                      final meta = dash.metaFor(listing.id);
                      final canPromote = meta?.canPromoteActive ?? true;
                      String freeLabel(String base, bool free) => free ? '$base (رایگان)' : base;
                      return [
                        const PopupMenuItem(value: 'pause', child: Text('توقف / فعال‌سازی')),
                        if (canPromote) ...[
                          PopupMenuItem(value: 'renew', child: Text(freeLabel('تمدید آگهی', (meta?.freeRenewRemaining ?? 0) > 0))),
                          PopupMenuItem(value: 'pelle', child: Text(freeLabel('ارتقا به پله (جایگاه ویژه)', meta?.freePelleAvailable == true || (meta?.freePelleRemaining ?? 0) > 0))),
                          PopupMenuItem(value: 'urgent', child: Text(freeLabel('تبدیل به آگهی فوری', (meta?.freeUrgentRemaining ?? 0) > 0))),
                          PopupMenuItem(value: 'ladder', child: Text(freeLabel('نردبان (جایگاه بالاتر)', (meta?.freeLadderRemaining ?? 0) > 0))),
                        ],
                        const PopupMenuItem(value: 'resubmit', child: Text('ارسال مجدد برای بررسی')),
                        const PopupMenuItem(value: 'delete', child: Text('حذف آگهی', style: TextStyle(color: Color(0xFFF43F5E)))),
                      ];
                    },
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
    }

    // داخل داشبورد: هدر فشرده با برگشت به نمای کلی می‌ماند؛ در تب نوبار: اپ‌بار استاندارد صفحه
    if (DefaultTabController.maybeOf(context) != null) {
      return Column(
        children: [
          header,
          Expanded(child: body),
        ],
      );
    }

    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'بازگشت',
          onPressed: () => _goBack(context),
          icon: Transform.flip(flipX: Directionality.of(context) == TextDirection.rtl, child: const Icon(Icons.arrow_back_rounded)),
        ),
        title: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text('آگهی‌های من'),
            const SizedBox(width: 8),
            Text('${toPersianDigits(dash.myListings.length.toString())} آگهی', style: TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant)),
          ],
        ),
      ),
      body: body,
    );
  }

  Future<void> _handleAction(BuildContext context, String action, Listing listing) async {
    final dash = context.read<DashboardProvider>();
    final api = dash.api;
    final billing = context.read<BillingProvider>();
    final auth = context.read<AuthProvider>();
    final scaffoldMessenger = ScaffoldMessenger.of(context);

    switch (action) {
      case 'pause':
        await dash.pauseListing(listing.id, listing.status == 'active');
        return;
      case 'delete':
        final sure = await showConfirmDialog(context, title: 'حذف آگهی', message: 'آگهی «${listing.title}» حذف می‌شود. این عمل قابل بازگشت نیست.', confirmLabel: 'حذف', destructive: true);
        if (sure == true) {
          await dash.deleteListing(listing.id);
          scaffoldMessenger.showSnackBar(const SnackBar(content: Text('آگهی حذف شد.')));
        }
        return;
      case 'resubmit':
        try {
          await api.updateListing(listing.id, {'status': 'pending_review'});
          await dash.load(myUserId: auth.user?.id);
          scaffoldMessenger.showSnackBar(const SnackBar(content: Text('آگهی برای بررسی مجدد ارسال شد.')));
        } catch (e) {
          scaffoldMessenger.showSnackBar(SnackBar(content: Text(_msg(e))));
        }
        return;
      case 'renew':
      case 'pelle':
      case 'urgent':
      case 'ladder':
        final orderType = switch (action) { 'renew' => 'renew', 'pelle' => 'pelle', 'ladder' => 'ladder', _ => 'urgent' };
        try {
          final orderId = await billing.createOrder(orderType: orderType, listingId: listing.id);
          if (orderId != null && context.mounted) {
            Navigator.of(context).push(MaterialPageRoute(builder: (_) => BillingScreen(highlightOrderId: orderId)));
          }
        } catch (e) {
          scaffoldMessenger.showSnackBar(SnackBar(content: Text(_msg(e))));
        }
        return;
    }
  }

  String _msg(Object e) => e.toString().replaceAll(RegExp(r'ApiException\(\d+\): '), '');
}
