import 'package:flutter/material.dart';
import 'package:provider/provider.dart';


import '../../core/persian_format.dart';
import '../../models/listing.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';

class AdminModerationTab extends StatefulWidget {
  const AdminModerationTab({super.key});

  @override
  State<AdminModerationTab> createState() => _AdminModerationTabState();
}

class _AdminModerationTabState extends State<AdminModerationTab> with SingleTickerProviderStateMixin {
  late final TabController _inner;

  @override
  void initState() {
    super.initState();
    _inner = TabController(length: 2, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final admin = context.read<AdminProvider>();
      admin.loadListings();
      admin.loadReports();
      admin.loadSettings();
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
            tabs: const [Tab(text: 'صف بررسی آگهی‌ها'), Tab(text: 'گزارش‌های تخلف')],
          ),
        ),
        Expanded(
          child: TabBarView(controller: _inner, children: const [_ModerationQueue(), _SafetyReports()]),
        ),
      ],
    );
  }
}

class _ModerationQueue extends StatelessWidget {
  const _ModerationQueue();

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();

    if (admin.loading && admin.pendingListings.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 4, height: 120));
    }

    final queue = admin.pendingListings.isNotEmpty
        ? admin.pendingListings
        : admin.adminListings.where((l) => l.status != 'active').toList();

    return Column(
      children: [
        // ---------- نوار انتخاب گروهی ----------
        if (queue.isNotEmpty)
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
            child: Row(
              children: [
                Text('${toPersianDigits(admin.selectedListingIds.length.toString())} انتخاب‌شده', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                const Spacer(),
                TextButton.icon(
                  onPressed: () => admin.bulkReview('approve'),
                  icon: const Icon(Icons.done_all_rounded, size: 17, color: Color(0xFF10B981)),
                  label: const Text('تایید گروهی'),
                ),
                TextButton.icon(
                  onPressed: () => admin.bulkReview('reject'),
                  icon: const Icon(Icons.block_rounded, size: 17, color: Color(0xFFF43F5E)),
                  label: const Text('رد گروهی'),
                ),
              ],
            ),
          ),
        Expanded(
          child: queue.isEmpty
              ? const EmptyState(icon: Icons.fact_check_outlined, title: 'صف بررسی خالی است')
              : RefreshIndicator(
                  onRefresh: admin.loadListings,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(14),
                    itemCount: queue.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 10),
                    itemBuilder: (context, i) => _ModerationCard(listing: queue[i]),
                  ),
                ),
        ),
      ],
    );
  }
}

class _ModerationCard extends StatelessWidget {
  final Listing listing;
  const _ModerationCard({required this.listing});

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final scheme = Theme.of(context).colorScheme;
    final risk = listingRiskScore(listing, bannedKeywords: admin.settings.bannedKeywords);
    final selected = admin.selectedListingIds.contains(listing.id);
    final riskColor = risk >= 60 ? const Color(0xFFF43F5E) : (risk >= 30 ? const Color(0xFFF59E0B) : const Color(0xFF10B981));

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Checkbox(value: selected, onChanged: (_) => admin.toggleListingSelection(listing.id)),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(child: Text(listing.title, maxLines: 2, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, height: 1.6))),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                        decoration: BoxDecoration(color: riskColor.withValues(alpha: 0.14), borderRadius: BorderRadius.circular(8)),
                        child: Text('ریسک ${toPersianDigits(risk.toString())}', style: TextStyle(fontSize: 10.5, color: riskColor, fontWeight: FontWeight.w900)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text('وضعیت: ${listingStatusLabel(listing.status)} • ${listing.city}', style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant)),
                  const SizedBox(height: 2),
                  Text('${formatToman(listing.priceDaily ?? listing.priceMonthly)} • مالک: ${listing.ownerName}', style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant)),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    children: [
                      FilledButton.tonalIcon(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981).withValues(alpha: 0.15), foregroundColor: const Color(0xFF047857)),
                        onPressed: () => admin.reviewListing(listing.id, 'approve'),
                        icon: const Icon(Icons.check_rounded, size: 17),
                        label: const Text('تایید', style: TextStyle(fontSize: 11)),
                      ),
                      FilledButton.tonalIcon(
                        style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E).withValues(alpha: 0.12), foregroundColor: const Color(0xFFBE123D)),
                        onPressed: () => _reject(context, listing),
                        icon: const Icon(Icons.close_rounded, size: 17),
                        label: const Text('رد', style: TextStyle(fontSize: 11)),
                      ),
                      IconButton(
                        tooltip: 'ویرایش آگهی',
                        icon: const Icon(Icons.edit_outlined, size: 19),
                        onPressed: () => _edit(context, listing),
                      ),
                      IconButton(
                        tooltip: 'حذف',
                        icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFF43F5E)),
                        onPressed: () => _delete(context, listing),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _reject(BuildContext context, Listing listing) async {
    final noteController = TextEditingController();
    final note = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('رد آگهی'),
        content: TextField(controller: noteController, maxLines: 3, decoration: const InputDecoration(labelText: 'دلیل رد (برای مالک ارسال می‌شود)')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('انصراف')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E)), onPressed: () => Navigator.pop(ctx, noteController.text.trim()), child: const Text('رد آگهی')),
        ],
      ),
    );
    if (note == null || !context.mounted) return;
    await context.read<AdminProvider>().reviewListing(listing.id, 'reject', note: note);
  }

  Future<void> _edit(BuildContext context, Listing listing) async {
    final titleController = TextEditingController(text: listing.title);
    final descController = TextEditingController(text: listing.description);
    final priceController = TextEditingController(text: (listing.priceDaily ?? listing.priceMonthly ?? '').toString());
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ویرایش آگهی'),
        content: SizedBox(
          width: 420,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: titleController, decoration: const InputDecoration(labelText: 'عنوان')),
              const SizedBox(height: 10),
              TextField(controller: descController, maxLines: 3, decoration: const InputDecoration(labelText: 'توضیحات')),
              const SizedBox(height: 10),
              TextField(controller: priceController, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'قیمت (تومان)')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ذخیره')),
        ],
      ),
    );
    if (saved == true && context.mounted) {
      await context.read<AdminProvider>().api.adminUpdateListing(listing.id, {
        'title': titleController.text.trim(),
        'description': descController.text.trim(),
        if (int.tryParse(toLatinDigits(priceController.text)) != null) 'priceDaily': int.parse(toLatinDigits(priceController.text)),
      });
      await context.read<AdminProvider>().loadListings();
    }
  }

  Future<void> _delete(BuildContext context, Listing listing) async {
    final sure = await showConfirmDialog(context, title: 'حذف آگهی', message: '«${listing.title}» حذف می‌شود.', confirmLabel: 'حذف', destructive: true);
    if (sure == true && context.mounted) {
      await context.read<AdminProvider>().api.adminDeleteListing(listing.id);
      await context.read<AdminProvider>().loadListings();
    }
  }
}

class _SafetyReports extends StatelessWidget {
  const _SafetyReports();

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();

    if (admin.loading && admin.reports.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 3, height: 96));
    }
    if (admin.reports.isEmpty) {
      return const EmptyState(icon: Icons.shield_outlined, title: 'گزارش بازی وجود ندارد');
    }
    return RefreshIndicator(
      onRefresh: admin.loadReports,
      child: ListView.separated(
        padding: const EdgeInsets.all(14),
        itemCount: admin.reports.length,
        separatorBuilder: (_, __) => const SizedBox(height: 8),
        itemBuilder: (context, i) {
          final r = admin.reports[i];
          return Card(
            child: ListTile(
              leading: Icon(r.status == 'open' ? Icons.report_gmailerrorred_outlined : Icons.shield_outlined,
                  color: r.status == 'open' ? const Color(0xFFF43F5E) : const Color(0xFF64748B)),
              title: Text(r.listingTitle ?? r.reason ?? 'گزارش', style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
              subtitle: Text('${r.reason ?? ''}${r.note != null ? '\n${r.note}' : ''}', style: const TextStyle(fontSize: 10.5, height: 1.7)),
              isThreeLine: true,
              trailing: r.status == 'open'
                  ? Wrap(
                      spacing: 4,
                      children: [
                        IconButton(tooltip: 'حل شد', icon: const Icon(Icons.check_circle_outline, color: Color(0xFF10B981)), onPressed: () => admin.updateReport(r.id, 'resolved')),
                        IconButton(tooltip: 'رد گزارش', icon: const Icon(Icons.cancel_outlined, color: Color(0xFFF43F5E)), onPressed: () => admin.updateReport(r.id, 'dismissed')),
                      ],
                    )
                  : Chip(label: Text(r.status == 'resolved' ? 'حل شد' : 'رد شد', style: const TextStyle(fontSize: 10))),
            ),
          );
        },
      ),
    );
  }
}
