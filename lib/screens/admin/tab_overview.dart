import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/error_view.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminOverviewTab extends StatefulWidget {
  const AdminOverviewTab({super.key});

  @override
  State<AdminOverviewTab> createState() => _AdminOverviewTabState();
}

class _AdminOverviewTabState extends State<AdminOverviewTab> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadOverview();
    });
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final scheme = Theme.of(context).colorScheme;
    final o = admin.overview;

    if (admin.loading && o == null) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 6, height: 72));
    }
    if (admin.error != null && o == null) {
      return ErrorView(message: admin.error!, onRetry: () => admin.loadOverview());
    }

    return RefreshIndicator(
      onRefresh: admin.loadOverview,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const SectionHeader(title: 'شاخص‌های کلیدی'),
          GridView.count(
            crossAxisCount: 3,
            childAspectRatio: 1.12,
            crossAxisSpacing: 8,
            mainAxisSpacing: 8,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            children: [
              _Kpi(label: 'کل آگهی‌ها', value: toPersianDigits('${o?.totalListings ?? 0}'), color: const Color(0xFF0F766E)),
              _Kpi(label: 'در صف بررسی', value: toPersianDigits('${o?.pendingListings ?? 0}'), color: const Color(0xFFF59E0B)),
              _Kpi(label: 'آگهی فعال', value: toPersianDigits('${o?.activeListings ?? 0}'), color: const Color(0xFF10B981)),
              _Kpi(label: 'کل کاربران', value: toPersianDigits('${o?.totalUsers ?? 0}'), color: const Color(0xFF0369A1)),
              _Kpi(label: 'KYC در انتظار', value: toPersianDigits('${o?.kycPending ?? 0}'), color: const Color(0xFFF97316)),
              _Kpi(label: 'لیست سیاه', value: toPersianDigits('${o?.blacklistedUsers ?? 0}'), color: const Color(0xFFF43F5E)),
              _Kpi(label: 'فاکتور باز', value: toPersianDigits('${o?.pendingOrders ?? 0}'), color: const Color(0xFFF59E0B)),
              _Kpi(label: 'فاکتور موفق', value: toPersianDigits('${o?.paidOrders ?? 0}'), color: const Color(0xFF10B981)),
              _Kpi(label: 'فاکتور ردشده', value: toPersianDigits('${o?.rejectedOrders ?? 0}'), color: const Color(0xFFF43F5E)),
              _Kpi(label: 'کل درخواست‌ها', value: toPersianDigits('${o?.totalRequests ?? 0}'), color: const Color(0xFF6366F1)),
              _Kpi(label: 'اجاره فعال', value: toPersianDigits('${o?.activeRequests ?? 0}'), color: const Color(0xFF14B8A6)),
              _Kpi(label: 'گزارش باز', value: toPersianDigits('${o?.openReports ?? 0}'), color: const Color(0xFFF43F5E)),
            ],
          ),
          const SizedBox(height: 16),
          // ---------- درآمد ----------
          const SectionHeader(title: 'درآمد سامانه'),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Row(
                children: [
                  CircleAvatar(backgroundColor: scheme.primaryContainer, child: Icon(Icons.payments_outlined, color: scheme.primary)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('مجموع درآمد ثبت‌شده', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant)),
                        Text(formatToman(o?.revenueToman ?? 0), style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w900)),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          // ---------- آمادگی درگاه‌ها ----------
          const SectionHeader(title: 'آمادگی سرویس‌ها'),
          _GatewayTile(name: 'پیامک (SMS)', ready: o?.gatewayReady['sms'] ?? false, icon: Icons.sms_outlined),
          const SizedBox(height: 8),
          _GatewayTile(name: 'زرین‌پال (ZarinPal)', ready: o?.gatewayReady['zarinpal'] ?? false, icon: Icons.credit_card_outlined),
          const SizedBox(height: 8),
          _GatewayTile(name: 'زیبال (Zibal)', ready: o?.gatewayReady['zibal'] ?? false, icon: Icons.credit_card_outlined),
          const SizedBox(height: 24),
        ],
      ),
    );
  }
}

class _Kpi extends StatelessWidget {
  final String label;
  final String value;
  final Color color;
  const _Kpi({required this.label, required this.value, required this.color});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(color: color.withValues(alpha: 0.09), borderRadius: BorderRadius.circular(14), border: Border.all(color: color.withValues(alpha: 0.28))),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: color)),
          const SizedBox(height: 2),
          Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 9, height: 1.5)),
        ],
      ),
    );
  }
}

class _GatewayTile extends StatelessWidget {
  final String name;
  final bool ready;
  final IconData icon;
  const _GatewayTile({required this.name, required this.ready, required this.icon});

  @override
  Widget build(BuildContext context) {
    final color = ready ? const Color(0xFF10B981) : const Color(0xFFF43F5E);
    return Card(
      child: ListTile(
        leading: Icon(icon, color: color),
        title: Text(name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
        subtitle: Text(ready ? 'پیکربندی شده و فعال' : 'پیکربندی نشده / غیرفعال', style: TextStyle(fontSize: 10.5, color: color)),
        trailing: Icon(ready ? Icons.check_circle : Icons.cancel, color: color),
      ),
    );
  }
}
