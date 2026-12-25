import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminDiscountsSmsTab extends StatefulWidget {
  const AdminDiscountsSmsTab({super.key});

  @override
  State<AdminDiscountsSmsTab> createState() => _AdminDiscountsSmsTabState();
}

class _AdminDiscountsSmsTabState extends State<AdminDiscountsSmsTab> with SingleTickerProviderStateMixin {
  late final TabController _inner;

  @override
  void initState() {
    super.initState();
    _inner = TabController(length: 2, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadDiscounts();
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
            tabs: const [Tab(text: 'کدهای تخفیف'), Tab(text: 'پیامک گروهی و اضطراری')],
          ),
        ),
        Expanded(child: TabBarView(controller: _inner, children: const [_DiscountsList(), _SmsPanel()])),
      ],
    );
  }
}

class _DiscountsList extends StatelessWidget {
  const _DiscountsList();

  static const _orderTypes = {
    'listing_fee': 'هزینه ثبت آگهی',
    'ladder': 'نردبان',
    'pelle': 'پله',
    'urgent': 'فوری',
    'renew': 'تمدید',
    'package_pro': 'بسته پرو',
    'package_agency': 'بسته آژانسی',
  };

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _edit(context, null),
        icon: const Icon(Icons.add),
        label: const Text('کد تخفیف جدید'),
      ),
      body: admin.loading && admin.discounts.isEmpty
          ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 4, height: 80))
          : admin.discounts.isEmpty
              ? const EmptyState(icon: Icons.discount_outlined, title: 'کد تخفیف فعالی وجود ندارد')
              : RefreshIndicator(
                  onRefresh: admin.loadDiscounts,
                  child: ListView.separated(
                    padding: const EdgeInsets.all(14),
                    itemCount: admin.discounts.length,
                    separatorBuilder: (_, __) => const SizedBox(height: 8),
                    itemBuilder: (context, i) {
                      final d = admin.discounts[i];
                      return Card(
                        child: ListTile(
                          leading: Icon(d.active ? Icons.local_offer_outlined : Icons.local_offer, color: d.active ? const Color(0xFF0F766E) : const Color(0xFF64748B)),
                          title: Text(d.code, textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w900, letterSpacing: 1)),
                          subtitle: Text(
                            '${_orderTypes[d.orderType] ?? d.orderType} • ${d.percent != null ? '٪${toPersianDigits(d.percent.toString())} تخفیف' : '${formatToman(d.amount)} تخفیف'} • مصرف: ${toPersianDigits(d.usedCount.toString())}${d.maxUses != null ? '/${toPersianDigits(d.maxUses.toString())}' : ''}${d.expiresAt != null ? '\nانقضا: ${_fa(d.expiresAt!)}' : ''}',
                            style: const TextStyle(fontSize: 10.5, height: 1.7),
                          ),
                          isThreeLine: true,
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(icon: const Icon(Icons.edit_outlined, size: 19), onPressed: () => _edit(context, d)),
                              IconButton(icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFF43F5E)), onPressed: () => admin.deleteDiscount(d.id)),
                            ],
                          ),
                        ),
                      );
                    },
                  ),
                ),
    );
  }

  String _fa(String iso) {
    final dt = DateTime.tryParse(iso);
    return dt == null ? iso : JalaliDate.fromGregorian(dt).toMediumString();
  }

  Future<void> _edit(BuildContext context, dynamic discount) async {
    final codeCtrl = TextEditingController(text: discount?.code ?? '');
    final percentCtrl = TextEditingController(text: (discount?.percent ?? '').toString());
    final amountCtrl = TextEditingController(text: (discount?.amount ?? '').toString());
    final maxUsesCtrl = TextEditingController(text: (discount?.maxUses ?? '').toString());
    var orderType = (discount?.orderType as String?) ?? 'listing_fee';

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: Text(discount == null ? 'کد تخفیف جدید' : 'ویرایش کد تخفیف'),
          content: SizedBox(
            width: 400,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  TextField(controller: codeCtrl, textDirection: TextDirection.ltr, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(labelText: 'کد (انگلیسی)')),
                  const SizedBox(height: 10),
                  DropdownButtonFormField<String>(
                    value: orderType,
                    isExpanded: true,
                    decoration: const InputDecoration(labelText: 'نوع سفارش'),
                    items: _orderTypes.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(),
                    onChanged: (v) => setState(() => orderType = v ?? orderType),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: percentCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'درصد تخفیف'))),
                      const SizedBox(width: 10),
                      Expanded(child: TextField(controller: amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'یا مبلغ (تومان)'))),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(controller: maxUsesCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'حداکثر مصرف (خالی = نامحدود)')),
                ],
              ),
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('انصراف')),
            FilledButton(
              onPressed: () {
                final payload = <String, dynamic>{
                  'code': codeCtrl.text.trim().toUpperCase(),
                  'orderType': orderType,
                  if (int.tryParse(toLatinDigits(percentCtrl.text.trim())) != null) 'percent': int.parse(toLatinDigits(percentCtrl.text.trim())),
                  if (int.tryParse(toLatinDigits(amountCtrl.text.trim())) != null) 'amount': int.parse(toLatinDigits(amountCtrl.text.trim())),
                  if (int.tryParse(toLatinDigits(maxUsesCtrl.text.trim())) != null) 'maxUses': int.parse(toLatinDigits(maxUsesCtrl.text.trim())),
                };
                Navigator.pop(ctx, payload);
              },
              child: const Text('ذخیره'),
            ),
          ],
        ),
      ),
    );

    if (result != null && context.mounted) {
      final admin = context.read<AdminProvider>();
      if (discount == null) {
        await admin.createDiscount(result);
      } else {
        await admin.updateDiscount(discount.id, result);
      }
    }
  }
}

class _SmsPanel extends StatefulWidget {
  const _SmsPanel();

  @override
  State<_SmsPanel> createState() => _SmsPanelState();
}

class _SmsPanelState extends State<_SmsPanel> {
  final _emergencyCtrl = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _emergencyCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const SectionHeader(title: 'یادآوری‌های تمدید خودکار'),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('برای مالکینی که آگهی‌شان در حال انقضاست، پیامک تمدید ارسال می‌کند.', style: TextStyle(fontSize: 12, height: 1.8)),
                const SizedBox(height: 10),
                _busy
                    ? const Center(child: CircularProgressIndicator())
                    : OutlinedButton.icon(
                        onPressed: _sendRenewal,
                        icon: const Icon(Icons.send_time_extension_outlined),
                        label: const Text('ارسال یادآوری تمدید هم‌اکنون'),
                      ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        const SectionHeader(title: 'پیامک اضطراری (به همه کاربران)'),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: const Color(0xFFF43F5E).withValues(alpha: 0.08), borderRadius: BorderRadius.circular(12), border: Border.all(color: const Color(0xFFF43F5E).withValues(alpha: 0.35))),
          child: const Text('این پیام به همه کاربران «اجاره» ارسال می‌شود. فقط در شرایط واقعی ضروری (مثل قطع سرویس یا کلاهبرداری گسترده) استفاده کنید.', style: TextStyle(fontSize: 11, height: 1.9, color: Color(0xFF9F1239))),
        ),
        const SizedBox(height: 10),
        TextField(controller: _emergencyCtrl, maxLines: 4, maxLength: 300, decoration: const InputDecoration(labelText: 'متن پیامک اضطراری', hintText: 'مثلاً: سرویس پرداخت موقتاً در دسترس نیست…')),
        const SizedBox(height: 8),
        _busy
            ? const Center(child: CircularProgressIndicator())
            : FilledButton.icon(
                style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E)),
                onPressed: _sendEmergency,
                icon: const Icon(Icons.campaign_outlined),
                label: const Text('ارسال پیامک اضطراری'),
              ),
        const SizedBox(height: 24),
      ],
    );
  }

  Future<void> _sendRenewal() async {
    setState(() => _busy = true);
    try {
      await context.read<AdminProvider>().sendRenewalReminders();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('یادآوری‌های تمدید ارسال شد.')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _sendEmergency() async {
    final text = _emergencyCtrl.text.trim();
    if (text.length < 3) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('متن پیامک خیلی کوتاه است.')));
      return;
    }
    final sure = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('تأیید ارسال همگانی'),
        content: Text('این پیامک برای همه کاربران ارسال می‌شود:\n\n«$text»'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E)), onPressed: () => Navigator.pop(ctx, true), child: const Text('ارسال')),
        ],
      ),
    );
    if (sure != true || !mounted) return;
    setState(() => _busy = true);
    try {
      await context.read<AdminProvider>().sendEmergencySms(text);
      _emergencyCtrl.clear();
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('پیامک اضطراری ارسال شد.')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _msg(Object e) => e.toString().replaceAll(RegExp(r'ApiException\(\d+\): '), '');
}
