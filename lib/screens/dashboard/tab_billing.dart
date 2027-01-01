import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../api/ejareh_api.dart';
import '../../providers/billing_provider.dart';
import '../../widgets/section_header.dart';
import '../../widgets/empty_state.dart';
import '../billing/billing_screen.dart';

class TabBilling extends StatefulWidget {
  const TabBilling({super.key});

  @override
  State<TabBilling> createState() => _TabBillingState();
}

class _TabBillingState extends State<TabBilling> {
  List<Map<String, dynamic>> _promos = [];
  bool _promosLoading = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      context.read<BillingProvider>().load();
      try {
        final promos = await context.read<EjarehApi>().getActivePromos();
        if (mounted) setState(() { _promos = promos; _promosLoading = false; });
      } catch (_) {
        if (mounted) setState(() => _promosLoading = false);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final billing = context.watch<BillingProvider>();

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(child: _miniStat('فاکتورهای در انتظار', toPersianDigits(billing.pendingOrders.length.toString()), const Color(0xFFF59E0B))),
            const SizedBox(width: 10),
            Expanded(
              child: _miniStat(
                'جمع فاکتورهای باز',
                formatToman(billing.pendingOrders.fold<int>(0, (sum, o) => sum + (o.amount ?? 0))),
                const Color(0xFF0EA5E9),
              ),
            ),
          ],
        ),
        const SizedBox(height: 14),
        FilledButton.icon(
          onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BillingScreen())),
          icon: const Icon(Icons.receipt_long_outlined),
          label: const Text('باز کردن صورت‌حساب و پرداخت کامل'),
        ),
        const SizedBox(height: 18),
        const SectionHeader(title: 'کدهای تخفیف فعال'),
        if (_promosLoading)
          const LinearProgressIndicator()
        else if (_promos.isEmpty)
          const EmptyState(icon: Icons.local_offer_outlined, title: 'کد تخفیف فعالی نیست')
        else
          ..._promos.map((promo) {
            final code = (promo['code'] ?? '').toString();
            final percent = promo['percent'] ?? promo['discountPct'];
            return Card(
              child: ListTile(
                leading: Icon(Icons.local_offer_outlined, color: Theme.of(context).colorScheme.primary),
                title: Text(code, textDirection: TextDirection.ltr, style: const TextStyle(fontWeight: FontWeight.w700, letterSpacing: 1)),
                subtitle: percent != null ? Text('٪${toPersianDigits(percent.toString())} تخفیف', style: const TextStyle(fontSize: 13)) : null,
                trailing: IconButton(
                  icon: const Icon(Icons.copy_outlined, size: 18),
                  onPressed: () {
                    Clipboard.setData(ClipboardData(text: code));
                    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('کد تخفیف کپی شد.')));
                  },
                ),
              ),
            );
          }),
      ],
    );
  }

  Widget _miniStat(String label, String value, Color color) {
    final fg = Theme.of(context).brightness == Brightness.dark
        ? Color.lerp(color, Colors.white, 0.28)!
        : Color.lerp(color, Colors.black, 0.20)!;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(14), border: Border.all(color: color.withValues(alpha: 0.3))),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 12.5)),
          const SizedBox(height: 4),
          Text(value, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: fg)),
        ],
      ),
    );
  }
}
