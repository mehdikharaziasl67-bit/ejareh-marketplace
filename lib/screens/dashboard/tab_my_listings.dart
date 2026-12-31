import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../models/listing.dart';
import '../../providers/auth_provider.dart';
import '../../providers/billing_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../billing/billing_screen.dart';

class TabMyListings extends StatelessWidget {
  const TabMyListings({super.key});

  Color _statusColor(String status) => switch (status) {
        'active' => const Color(0xFF10B981),
        'pending_review' || 'pending_payment' => const Color(0xFFF59E0B),
        'rejected' => const Color(0xFFF43F5E),
        'paused' => const Color(0xFF64748B),
        _ => const Color(0xFF64748B),
      };

  @override
  Widget build(BuildContext context) {
    final dash = context.watch<DashboardProvider>();
    final auth = context.watch<AuthProvider>();

    if (dash.loading && dash.myListings.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 3, height: 110));
    }
    if (dash.myListings.isEmpty) {
      return const EmptyState(icon: Icons.campaign_outlined, title: 'هنوز آگهی ثبت نکرده‌اید', subtitle: 'با دکمه‌ی «+» در پایین اپ، اولین آگهی خود را ثبت کنید.');
    }

    return RefreshIndicator(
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
                        : Image.network(listing.images.first, width: 86, height: 86, fit: BoxFit.cover, httpHeaders: const {'User-Agent': 'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36'}, errorBuilder: (_, __, ___) => Container(width: 86, height: 86, color: Theme.of(context).colorScheme.surfaceContainerHighest, child: const Icon(Icons.broken_image_outlined))),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(listing.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, height: 1.6)),
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(color: _statusColor(listing.status).withValues(alpha: 0.15), borderRadius: BorderRadius.circular(8)),
                              child: Text(listingStatusLabel(listing.status), style: TextStyle(fontSize: 11.5, color: _statusColor(listing.status), fontWeight: FontWeight.w700)),
                            ),
                            const SizedBox(width: 8),
                            Text(formatToman(listing.priceDaily ?? listing.priceMonthly), style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w500)),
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
