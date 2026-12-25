import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminOrdersTab extends StatefulWidget {
  const AdminOrdersTab({super.key});

  @override
  State<AdminOrdersTab> createState() => _AdminOrdersTabState();
}

class _AdminOrdersTabState extends State<AdminOrdersTab> with SingleTickerProviderStateMixin {
  late final TabController _inner;

  @override
  void initState() {
    super.initState();
    _inner = TabController(length: 2, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadOrders();
    });
  }

  @override
  void dispose() {
    _inner.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
          child: TabBar(
            controller: _inner,
            dividerColor: Colors.transparent,
            tabs: const [Tab(text: 'سفارش‌ها و فاکتورها'), Tab(text: 'کتاب‌درآمد / دفتر مالی')],
          ),
        ),
        Expanded(child: TabBarView(controller: _inner, children: const [_OrdersList(), _LedgerView()])),
      ],
    );
  }
}

String _orderTypeLabel(String t) => switch (t) {
      'listing_fee' => 'هزینه ثبت آگهی',
      'ladder' => 'نردبان (لادر)',
      'pelle' => 'پله (ویژه)',
      'urgent' => 'آگهی فوری',
      'renew' => 'تمدید آگهی',
      'package_pro' => 'بسته ۱۰ آگهی (پرو)',
      'package_agency' => 'بسته ۳۵ آگهی (آژانسی)',
      _ => t,
    };

Color _statusColor(String s) => switch (s) {
      'paid' || 'approved' => const Color(0xFF10B981),
      'pending_payment' => const Color(0xFFF59E0B),
      'rejected' => const Color(0xFFF43F5E),
      'waived' => const Color(0xFF64748B),
      _ => const Color(0xFF64748B),
    };

class _OrdersList extends StatelessWidget {
  const _OrdersList();

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();

    if (admin.loading && admin.orders.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 5, height: 110));
    }
    if (admin.orders.isEmpty) {
      return const EmptyState(icon: Icons.receipt_long_outlined, title: 'فاکتوری ثبت نشده', subtitle: 'سفارش‌های پرداخت کاربران اینجا نمایش داده می‌شود.');
    }

    // سفارش‌های در انتظار پرداخت کارت‌به‌کارت، بالای لیست
    final sorted = [...admin.orders]..sort((a, b) {
        final pa = a.status == 'pending_payment' ? 0 : 1;
        final pb = b.status == 'pending_payment' ? 0 : 1;
        if (pa != pb) return pa - pb;
        return (b.createdAt ?? '').compareTo(a.createdAt ?? '');
      });

    return RefreshIndicator(
      onRefresh: admin.loadOrders,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: sorted.length,
        separatorBuilder: (_, __) => const SizedBox(height: 10),
        itemBuilder: (context, i) {
          final o = sorted[i];
          final pending = o.status == 'pending_payment';
          return Card(
            color: pending ? const Color(0xFFFEF3C7).withValues(alpha: Theme.of(context).brightness == Brightness.dark ? 0.12 : 1) : null,
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(_orderTypeLabel(o.orderType), style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800))),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(color: _statusColor(o.status).withValues(alpha: 0.15), borderRadius: BorderRadius.circular(8)),
                        child: Text(orderStatusLabel(o.status), style: TextStyle(fontSize: 10, color: _statusColor(o.status), fontWeight: FontWeight.w800)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text('مبلغ: ${formatToman(o.amount)}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5)),
                  if (o.listingTitle != null) Text('آگهی: ${o.listingTitle}', style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                  if (o.trackingRef != null) ...[
                    const SizedBox(height: 4),
                    Text('کد رهگیری: ${toLatinDigits(o.trackingRef!)}', textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                    Text('کارت پرداخت‌کننده: ****${toPersianDigits(o.payerCardLast4 ?? '----')} • نام: ${o.payerName ?? '—'}', style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                  ],
                  if (o.adminNote != null) Padding(padding: const EdgeInsets.only(top: 4), child: Text('یادداشت ادمین: ${o.adminNote}', style: TextStyle(fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant))),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      if (o.receiptImageUrl != null)
                        TextButton.icon(
                          onPressed: () => _showReceipt(context, o.receiptImageUrl!),
                          icon: const Icon(Icons.receipt_outlined, size: 17),
                          label: const Text('رسید (بزرگ‌نمایی)', style: TextStyle(fontSize: 11)),
                        ),
                      Text('تلاش ثبت کد: ${toPersianDigits(o.trackingAttempts.toString())}/۳', style: TextStyle(fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                      if (pending) ...[
                        FilledButton.tonalIcon(
                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981).withValues(alpha: 0.15), foregroundColor: const Color(0xFF047857)),
                          onPressed: () => admin.reviewOrder(o.id, 'approve'),
                          icon: const Icon(Icons.verified_outlined, size: 17),
                          label: const Text('تایید پرداخت', style: TextStyle(fontSize: 11)),
                        ),
                        FilledButton.tonalIcon(
                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E).withValues(alpha: 0.12), foregroundColor: const Color(0xFFBE123D)),
                          onPressed: () => _reject(context, o.id),
                          icon: const Icon(Icons.cancel_outlined, size: 17),
                          label: const Text('رد (کد فاک/اشتباه)', style: TextStyle(fontSize: 11)),
                        ),
                      ],
                      if (!pending && o.status == 'paid')
                        OutlinedButton.icon(
                          onPressed: () => admin.reviewOrder(o.id, 'waive'),
                          icon: const Icon(Icons.volunteer_activism_outlined, size: 16),
                          label: const Text('بخشیدن بدهی/هزینه', style: TextStyle(fontSize: 11)),
                        ),
                      IconButton(
                        tooltip: 'حذف فاکتور',
                        icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFF43F5E)),
                        onPressed: () => _delete(context, o.id),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _reject(BuildContext context, String orderId) async {
    final noteController = TextEditingController();
    final note = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('رد پرداخت'),
        content: TextField(controller: noteController, maxLines: 2, decoration: const InputDecoration(labelText: 'دلیل رد (مثلاً: کد رهگیری تکراری/فاک)')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('انصراف')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E)), onPressed: () => Navigator.pop(ctx, noteController.text.trim()), child: const Text('رد')),
        ],
      ),
    );
    if (note == null || !context.mounted) return;
    await context.read<AdminProvider>().reviewOrder(orderId, 'reject', note: note);
  }

  Future<void> _delete(BuildContext context, String orderId) async {
    final sure = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('حذف فاکتور'),
        content: const Text('این فاکتور برای همیشه حذف می‌شود.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error), onPressed: () => Navigator.pop(ctx, true), child: const Text('حذف')),
        ],
      ),
    );
    if (sure == true && context.mounted) {
      await context.read<AdminProvider>().deleteOrder(orderId);
    }
  }

  void _showReceipt(BuildContext context, String url) {
    showDialog<void>(
      context: context,
      builder: (ctx) => Dialog(
        backgroundColor: Colors.black,
        child: Stack(
          children: [
            InteractiveViewer(
              minScale: 1,
              maxScale: 6,
              child: url.startsWith('data:')
                  ? Image.memory(base64Decode(url.split(',').last), fit: BoxFit.contain)
                  : Image.network(url, fit: BoxFit.contain, errorBuilder: (_, __, ___) => const Padding(padding: EdgeInsets.all(60), child: Icon(Icons.broken_image_outlined, color: Colors.white70, size: 64))),
            ),
            Positioned(
              top: 8,
              right: 8, // در RTL «بالا سمت چپ»
              child: IconButton(
                icon: const CircleAvatar(backgroundColor: Colors.black54, child: Icon(Icons.close, color: Colors.white)),
                onPressed: () => Navigator.pop(ctx),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LedgerView extends StatelessWidget {
  const _LedgerView();

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final scheme = Theme.of(context).colorScheme;

    final paid = admin.orders.where((o) => o.status == 'paid' || o.status == 'approved').toList();
    final revenue = paid.fold<int>(0, (s, o) => s + (o.amount ?? 0));
    final byType = <String, int>{};
    for (final o in paid) {
      byType[o.orderType] = (byType[o.orderType] ?? 0) + (o.amount ?? 0);
    }

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const SectionHeader(title: 'جمع‌بندی درآمد'),
        Card(
          color: scheme.primaryContainer.withValues(alpha: 0.5),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(
              children: [
                const Icon(Icons.account_balance_wallet_outlined, size: 34),
                const SizedBox(width: 12),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('کل درآمد وصول‌شده', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant)),
                    Text(formatToman(revenue), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900)),
                    Text('${toPersianDigits(paid.length.toString())} تراکنش موفق', style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant)),
                  ],
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 14),
        const SectionHeader(title: 'درآمد به تفکیک نوع سفارش'),
        ...byType.entries.map((e) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  Expanded(child: Text(_orderTypeLabel(e.key), style: const TextStyle(fontSize: 12))),
                  Text(formatToman(e.value), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
                ],
              ),
            )),
        if (byType.isEmpty) Text('تراکنش موفقی ثبت نشده است.', style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
      ],
    );
  }
}
