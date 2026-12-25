import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/verified_badge.dart';

class AdminUsersTab extends StatefulWidget {
  const AdminUsersTab({super.key});

  @override
  State<AdminUsersTab> createState() => _AdminUsersTabState();
}

class _AdminUsersTabState extends State<AdminUsersTab> {
  final _search = TextEditingController();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadUsers();
    });
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final query = _search.text.trim();
    final users = admin.users.where((u) {
      if (query.isEmpty) return true;
      return (u.fullName ?? '').contains(query) || u.phone.contains(toLatinDigits(query));
    }).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
          child: TextField(
            controller: _search,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              hintText: 'جستجو نام یا شماره موبایل…',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: query.isNotEmpty ? IconButton(icon: const Icon(Icons.clear), onPressed: () => setState(() => _search.clear())) : null,
              isDense: true,
              border: const OutlineInputBorder(),
            ),
          ),
        ),
        Expanded(
          child: admin.loading && admin.users.isEmpty
              ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 5, height: 92))
              : users.isEmpty
                  ? EmptyState(icon: Icons.group_outlined, title: 'کاربری یافت نشد', subtitle: admin.users.isEmpty ? 'فهرست کاربران از سرور در دسترس نیست (یا خالی است).' : 'عبارت دیگری جستجو کنید.')
                  : RefreshIndicator(
                      onRefresh: admin.loadUsers,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(14),
                        itemCount: users.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (context, i) {
                          final u = users[i];
                          final kycColor = switch (u.kycStatus) {
                            'verified' => const Color(0xFF10B981),
                            'pending' => const Color(0xFFF59E0B),
                            'rejected' => const Color(0xFFF43F5E),
                            _ => const Color(0xFF64748B),
                          };
                          return Card(
                            child: Padding(
                              padding: const EdgeInsets.all(12),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      CircleAvatar(child: Text((u.fullName?.trim().isNotEmpty ?? false ? u.fullName!.trim()[0] : '?'))),
                                      const SizedBox(width: 10),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Flexible(child: Text(u.fullName?.trim().isNotEmpty == true ? u.fullName! : 'بدون نام', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13))),
                                                if (u.isVerified) ...[const SizedBox(width: 6), const VerifiedBadge(compact: true)],
                                                if (u.isBlacklisted) const SizedBox(width: 6),
                                                if (u.isBlacklisted) const Icon(Icons.block, size: 14, color: Color(0xFFF43F5E)),
                                              ],
                                            ),
                                            Text(toPersianDigits(u.phone), textDirection: TextDirection.ltr, style: TextStyle(fontSize: 11, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                                          ],
                                        ),
                                      ),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                        decoration: BoxDecoration(color: kycColor.withValues(alpha: 0.15), borderRadius: BorderRadius.circular(8)),
                                        child: Text('KYC: ${_kycLabel(u.kycStatus)}', style: TextStyle(fontSize: 9.5, color: kycColor, fontWeight: FontWeight.w800)),
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 6),
                                  Text('اعتبار آگهی: ${toPersianDigits(u.adCredits.toString())} • امتیاز: ${u.rating.toStringAsFixed(1)} (${toPersianDigits(u.ratingCount.toString())} نظر) • اجاره موفق: ${toPersianDigits(u.completedRentals.toString())}',
                                      style: TextStyle(fontSize: 10.5, color: Theme.of(context).colorScheme.onSurfaceVariant)),
                                  const SizedBox(height: 8),
                                  Wrap(
                                    spacing: 6,
                                    runSpacing: 6,
                                    children: [
                                      if (u.kycStatus == 'pending') ...[
                                        FilledButton.tonal(
                                          style: FilledButton.styleFrom(backgroundColor: const Color(0xFF10B981).withValues(alpha: 0.15), foregroundColor: const Color(0xFF047857)),
                                          onPressed: () => admin.reviewKyc(u.id, 'approve'),
                                          child: const Text('تایید KYC', style: TextStyle(fontSize: 11)),
                                        ),
                                        OutlinedButton(
                                          style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFF43F5E)),
                                          onPressed: () => admin.reviewKyc(u.id, 'reject'),
                                          child: const Text('رد KYC', style: TextStyle(fontSize: 11)),
                                        ),
                                      ],
                                      OutlinedButton(
                                        onPressed: () => _grantCredits(context, u.id),
                                        child: const Text('اهدای اعتبار آگهی', style: TextStyle(fontSize: 11)),
                                      ),
                                      OutlinedButton(
                                        onPressed: () => _message(context, u.id),
                                        child: const Text('ارسال پیامک', style: TextStyle(fontSize: 11)),
                                      ),
                                      OutlinedButton(
                                        style: OutlinedButton.styleFrom(foregroundColor: u.isBlacklisted ? const Color(0xFF10B981) : const Color(0xFFF43F5E)),
                                        onPressed: () => admin.toggleUserBlacklist(u),
                                        child: Text(u.isBlacklisted ? 'برداشتن از لیست سیاه' : 'افزودن به لیست سیاه', style: const TextStyle(fontSize: 11)),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
                    ),
        ),
      ],
    );
  }

  String _kycLabel(String s) => switch (s) {
        'verified' => 'تایید شده',
        'pending' => 'در انتظار بررسی',
        'rejected' => 'رد شده',
        _ => 'انجام نشده',
      };

  Future<void> _grantCredits(BuildContext context, String userId) async {
    final ctrl = TextEditingController();
    final credits = await showDialog<int>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('اهدای اعتبار آگهی'),
        content: TextField(controller: ctrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'تعداد اعتبار (می‌تواند منفی باشد)')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, int.tryParse(toLatinDigits(ctrl.text.trim()))), child: const Text('ثبت')),
        ],
      ),
    );
    if (credits != null && context.mounted) {
      await context.read<AdminProvider>().grantAdCredits(userId, credits);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('اعتبار به‌روزرسانی شد (${credits > 0 ? '+' : ''}${toPersianDigits(credits.toString())}).')));
      }
    }
  }

  Future<void> _message(BuildContext context, String userId) async {
    final ctrl = TextEditingController();
    final text = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ارسال پیامک به کاربر'),
        content: TextField(controller: ctrl, maxLines: 3, decoration: const InputDecoration(labelText: 'متن پیامک')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, ctrl.text.trim()), child: const Text('ارسال')),
        ],
      ),
    );
    if (text != null && text.isNotEmpty && context.mounted) {
      await context.read<AdminProvider>().notifyUser(userId, text);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('پیام برای کاربر ارسال شد.')));
      }
    }
  }
}
