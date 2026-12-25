import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';

const List<String> _statusFilters = ['all', 'pending', 'approved', 'active', 'completed', 'cancelled', 'rejected'];

class AdminRequestsTab extends StatefulWidget {
  const AdminRequestsTab({super.key});

  @override
  State<AdminRequestsTab> createState() => _AdminRequestsTabState();
}

class _AdminRequestsTabState extends State<AdminRequestsTab> {
  String _filter = 'all';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadRequests();
    });
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final requests = admin.requests.where((r) => _filter == 'all' || r.status == _filter).toList();

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
          child: SizedBox(
            height: 38,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: _statusFilters.map((f) => Padding(
                    padding: const EdgeInsets.only(left: 8),
                    child: ChoiceChip(
                      label: Text(f == 'all' ? 'همه' : rentalRequestStatusLabel(f), style: const TextStyle(fontSize: 11)),
                      selected: _filter == f,
                      onSelected: (_) => setState(() => _filter = f),
                    ),
                  )).toList(),
            ),
          ),
        ),
        Expanded(
          child: admin.loading && admin.requests.isEmpty
              ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 5, height: 96))
              : requests.isEmpty
                  ? const EmptyState(icon: Icons.assignment_outlined, title: 'درخواستی برای این وضعیت نیست')
                  : RefreshIndicator(
                      onRefresh: admin.loadRequests,
                      child: ListView.separated(
                        padding: const EdgeInsets.all(14),
                        itemCount: requests.length,
                        separatorBuilder: (_, __) => const SizedBox(height: 8),
                        itemBuilder: (context, i) {
                          final r = requests[i];
                          final scheme = Theme.of(context).colorScheme;
                          return Card(
                            child: ListTile(
                              title: Text(r.listingTitle ?? r.listingId, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800)),
                              subtitle: Text(
                                '${rentalRequestStatusLabel(r.status)} • ${formatToman(r.totalPrice)}\n'
                                '${_fa(r.startDate)} ← ${_fa(r.endDate)}${r.renterName != null ? '\nاجاره‌گیرنده: ${r.renterName}' : ''}',
                                style: const TextStyle(fontSize: 10.5, height: 1.7),
                              ),
                              isThreeLine: true,
                              trailing: IconButton(
                                tooltip: 'ارسال یادآوری',
                                icon: const Icon(Icons.notification_add_outlined),
                                onPressed: () => _remind(context, r),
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

  String _fa(String? iso) {
    final dt = iso == null ? null : DateTime.tryParse(iso);
    return dt == null ? '—' : JalaliDate.fromGregorian(dt).toMediumString();
  }

  Future<void> _remind(BuildContext context, RentalRequest r) async {
    try {
      // یادآوری از طریق API عمومی درخواست‌ها
      await context.read<AdminProvider>().api.sendReminder(r.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('یادآوری ارسال شد.')));
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.toString())));
      }
    }
  }
}
