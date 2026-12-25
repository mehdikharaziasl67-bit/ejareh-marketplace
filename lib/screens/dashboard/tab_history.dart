import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../widgets/empty_state.dart';

class TabHistory extends StatelessWidget {
  const TabHistory({super.key});

  @override
  Widget build(BuildContext context) {
    final dash = context.watch<DashboardProvider>();
    final scheme = Theme.of(context).colorScheme;

    if (dash.requestHistory.isEmpty) {
      return const EmptyState(icon: Icons.history_rounded, title: 'تاریخچه‌ای وجود ندارد', subtitle: 'درخواست‌های کامل‌شده یا لغو‌شده اینجا نمایش داده می‌شوند.');
    }

    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: dash.requestHistory.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (context, i) {
        final r = dash.requestHistory[i];
        final done = r.status == 'completed';
        return ListTile(
          tileColor: scheme.surfaceContainerHighest.withValues(alpha: 0.3),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
          leading: CircleAvatar(
            backgroundColor: (done ? const Color(0xFF10B981) : const Color(0xFFF43F5E)).withValues(alpha: 0.15),
            child: Icon(done ? Icons.check_circle_outline : Icons.cancel_outlined, color: done ? const Color(0xFF10B981) : const Color(0xFFF43F5E)),
          ),
          title: Text(r.listingTitle ?? 'آگهی', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
          subtitle: Text(
            '${rentalRequestStatusLabel(r.status)} • ${formatToman(r.totalPrice)}\n${r.endDate == null ? '' : JalaliDate.fromGregorian(DateTime.tryParse(r.endDate!) ?? DateTime.now()).toMediumString()}',
            style: const TextStyle(fontSize: 10.5, height: 1.7),
          ),
          isThreeLine: true,
        );
      },
    );
  }
}
