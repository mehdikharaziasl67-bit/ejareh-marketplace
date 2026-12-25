import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../api/api_exception.dart';
import '../../api/ejareh_api.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../requests/protocol_screens.dart';

class TabRequests extends StatefulWidget {
  const TabRequests({super.key});

  @override
  State<TabRequests> createState() => _TabRequestsState();
}

class _TabRequestsState extends State<TabRequests> with SingleTickerProviderStateMixin {
  late final TabController _inner;

  @override
  void initState() {
    super.initState();
    _inner = TabController(length: 2, vsync: this);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<DashboardProvider>().load(myUserId: context.read<AuthProvider>().user?.id);
    });
  }

  @override
  void dispose() {
    _inner.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final dash = context.watch<DashboardProvider>();
    final scheme = Theme.of(context).colorScheme;

    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 10, 14, 0),
          child: SegmentedButton<int>(
            segments: const [
              ButtonSegment(value: 0, label: Text('دریافتی (مالک)'), icon: Icon(Icons.inbox_outlined, size: 16)),
              ButtonSegment(value: 1, label: Text('ارسالی (اجاره‌گیرنده)'), icon: Icon(Icons.send_outlined, size: 16)),
            ],
            selected: {_inner.index},
            onSelectionChanged: (s) {
              _inner.animateTo(s.first);
              setState(() {});
            },
          ),
        ),
        const SizedBox(height: 6),
        Expanded(
          child: dash.loading && dash.incomingRequests.isEmpty && dash.outgoingRequests.isEmpty
              ? const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 3, height: 120))
              : TabBarView(
                  controller: _inner,
                  children: [
                    _RequestList(requests: dash.incomingRequests, asOwner: true),
                    _RequestList(requests: dash.outgoingRequests, asOwner: false),
                  ],
                ),
        ),
      ],
    );
  }
}

class _RequestList extends StatelessWidget {
  final List<RentalRequest> requests;
  final bool asOwner;
  const _RequestList({required this.requests, required this.asOwner});

  Color _statusColor(String s) => switch (s) {
        'pending' => const Color(0xFFF59E0B),
        'approved' => const Color(0xFF0EA5E9),
        'active' => const Color(0xFF10B981),
        'completed' => const Color(0xFF64748B),
        'cancelled' || 'rejected' => const Color(0xFFF43F5E),
        _ => const Color(0xFF64748B),
      };

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    if (requests.isEmpty) {
      return EmptyState(
        icon: Icons.assignment_outlined,
        title: asOwner ? 'درخواستی دریافت نکرده‌اید' : 'هنوز درخواستی ثبت نکرده‌اید',
        subtitle: asOwner ? 'پس از ثبت آگهی، درخواست‌های اجاره اینجا نمایش داده می‌شوند.' : 'از صفحه‌ی آگهی‌ها می‌توانید درخواست اجاره ثبت کنید.',
      );
    }
    return ListView.separated(
      padding: const EdgeInsets.all(14),
      itemCount: requests.length,
      separatorBuilder: (_, __) => const SizedBox(height: 10),
      itemBuilder: (context, i) {
        final r = requests[i];
        return Card(
          child: Padding(
            padding: const EdgeInsets.all(12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text(r.listingTitle ?? 'آگهی', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13))),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                      decoration: BoxDecoration(color: _statusColor(r.status).withValues(alpha: 0.15), borderRadius: BorderRadius.circular(8)),
                      child: Text(rentalRequestStatusLabel(r.status), style: TextStyle(fontSize: 10, color: _statusColor(r.status), fontWeight: FontWeight.w800)),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Row(children: [const Icon(Icons.calendar_today_outlined, size: 13), const SizedBox(width: 4), Text('${_faDate(r.startDate)} تا ${_faDate(r.endDate)}', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant))]),
                const SizedBox(height: 3),
                Row(children: [const Icon(Icons.payments_outlined, size: 13), const SizedBox(width: 4), Text('${formatToman(r.totalPrice)} • ودیعه: ${formatToman(r.deposit)}', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant))]),
                if (r.lateFeeAmount != null && r.lateFeeAmount! > 0)
                  Padding(padding: const EdgeInsets.only(top: 3), child: Text('جریمه دیرکرد: ${formatToman(r.lateFeeAmount)}', style: const TextStyle(fontSize: 10.5, color: Color(0xFFF43F5E)))),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: [
                    OutlinedButton.icon(
                      onPressed: () => _openProtocol(context, r, asOwner),
                      icon: const Icon(Icons.layers_outlined, size: 15),
                      label: const Text('پروتکل ۵ لایه', style: TextStyle(fontSize: 11)),
                    ),
                    if (asOwner && r.status == 'pending') ...[
                      FilledButton(
                        style: FilledButton.styleFrom(minimumSize: const Size(72, 36), padding: const EdgeInsets.symmetric(horizontal: 12)),
                        onPressed: () => _setStatus(context, r, 'approved'),
                        child: const Text('تایید', style: TextStyle(fontSize: 11)),
                      ),
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(minimumSize: const Size(64, 36), padding: const EdgeInsets.symmetric(horizontal: 12), foregroundColor: const Color(0xFFF43F5E)),
                        onPressed: () => _setStatus(context, r, 'rejected'),
                        child: const Text('رد', style: TextStyle(fontSize: 11)),
                      ),
                    ],
                    if (asOwner && r.status == 'approved')
                      FilledButton.tonalIcon(
                        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => HandoverScreen(request: r))),
                        icon: const Icon(Icons.handshake_outlined, size: 16),
                        label: const Text('تحویل کالا', style: TextStyle(fontSize: 11)),
                      ),
                    if (!asOwner && r.status == 'active')
                      FilledButton.tonalIcon(
                        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ReturnScreen(request: r))),
                        icon: const Icon(Icons.assignment_return_outlined, size: 16),
                        label: const Text('ثبت بازگشت', style: TextStyle(fontSize: 11)),
                      ),
                    if (asOwner && r.status == 'active')
                      OutlinedButton.icon(
                        onPressed: () => _remind(context, r),
                        icon: const Icon(Icons.notification_add_outlined, size: 15),
                        label: const Text('یادآوری', style: TextStyle(fontSize: 11)),
                      ),
                    if (r.status == 'approved' || r.status == 'active')
                      OutlinedButton.icon(
                        onPressed: () => _extend(context, r),
                        icon: const Icon(Icons.event_repeat_outlined, size: 15),
                        label: const Text('تمدید اجاره', style: TextStyle(fontSize: 11)),
                      ),
                    if (r.status == 'completed')
                      OutlinedButton.icon(
                        onPressed: () => _rate(context, r, asOwner),
                        icon: const Icon(Icons.star_rate_rounded, size: 15),
                        label: Text(asOwner ? 'امتیاز به اجاره‌گیرنده' : 'امتیاز به مالک', style: const TextStyle(fontSize: 11)),
                      ),
                    if (!asOwner && r.status == 'approved')
                      OutlinedButton(
                        style: OutlinedButton.styleFrom(foregroundColor: const Color(0xFFF43F5E)),
                        onPressed: () => _setStatus(context, r, 'cancelled'),
                        child: const Text('لغو درخواست', style: TextStyle(fontSize: 11)),
                      ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }

  String _faDate(String? iso) {
    final dt = iso == null ? null : DateTime.tryParse(iso);
    if (dt == null) return '—';
    return JalaliDate.fromGregorian(dt).toMediumString();
  }

  Future<void> _setStatus(BuildContext context, RentalRequest r, String status) async {
    try {
      await context.read<DashboardProvider>().updateRequestStatus(r.id, status);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('وضعیت درخواست به‌روزرسانی شد.')));
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
      }
    }
  }

  Future<void> _extend(BuildContext context, RentalRequest r) async {
    final reasonController = TextEditingController();
    DateTime? newEnd;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: const Text('تمدید اجاره'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text('پایان فعلی: ${_faDate(r.endDate)}', style: const TextStyle(fontSize: 12)),
              const SizedBox(height: 12),
              OutlinedButton.icon(
                onPressed: () async {
                  final picked = await showDatePicker(
                    context: ctx,
                    initialDate: (DateTime.tryParse(r.endDate ?? '') ?? DateTime.now()).add(const Duration(days: 7)),
                    firstDate: DateTime.now(),
                    lastDate: DateTime(2035),
                    helpText: 'تاریخ پایان جدید',
                  );
                  if (picked != null) setDialogState(() => newEnd = picked);
                },
                icon: const Icon(Icons.date_range_outlined),
                label: Text(newEnd == null ? 'انتخاب تاریخ پایان جدید' : 'تاریخ پایان جدید انتخاب شد'),
              ),
              const SizedBox(height: 10),
              TextField(controller: reasonController, maxLines: 2, decoration: const InputDecoration(labelText: 'دلیل تمدید (اختیاری)')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ثبت تمدید')),
          ],
        ),
      ),
    );
    if (ok != true || newEnd == null) return;
    try {
      await context.read<EjarehApi>().submitExtension(
            r.id,
            newEndDate: newEnd!.toIso8601String().split('T').first,
            reason: reasonController.text.trim().isEmpty ? null : reasonController.text.trim(),
          );
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('درخواست تمدید ثبت شد و در حال بررسی است.')));
        await context.read<DashboardProvider>().load();
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
      }
    }
  }

  Future<void> _rate(BuildContext context, RentalRequest r, bool asOwner) async {
    double stars = 5;
    final commentController = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          title: Text(asOwner ? 'امتیاز به اجاره‌گیرنده' : 'امتیاز به مالک'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    onPressed: () => setDialogState(() => stars = i + 1.0),
                    icon: Icon(i < stars ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF59E0B), size: 32),
                  ),
                ),
              ),
              TextField(controller: commentController, maxLines: 3, decoration: const InputDecoration(hintText: 'بازخورد شما درباره این تجربه…')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ثبت امتیاز')),
          ],
        ),
      ),
    );
    if (ok != true || !context.mounted) return;
    try {
      await context.read<EjarehApi>().client.post('/api/requests/${r.id}/review', body: {
        'rating': stars,
        'comment': commentController.text.trim(),
        'target': asOwner ? 'renter' : 'owner',
      });
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('امتیاز شما ثبت شد؛ از همراهی شما ممنونیم.')));
      }
    } on ApiException catch (e) {
      if (context.mounted) {
        final msg = (e.statusCode == 404 || e.statusCode == 405)
            ? 'این نسخه از بک‌اند از ثبت امتیاز مستقیم پشتیبانی نمی‌کند.'
            : e.message;
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('ثبت امتیاز ناموفق بود.')));
      }
    }
  }

  Future<void> _remind(BuildContext context, RentalRequest r) async {
    try {
      await context.read<EjarehApi>().sendReminder(r.id);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('یادآوری برای اجاره‌گیرنده ارسال شد.')));
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
      }
    }
  }

  void _openProtocol(BuildContext context, RentalRequest r, bool asOwner) {
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => _ProtocolSheet(request: r, asOwner: asOwner),
    );
  }

  String _msg(Object e) => e.toString().replaceAll(RegExp(r'ApiException\(\d+\): '), '');
}

/// پروتکل ۵ لایه‌ی اعتماد و اجاره (نمایش مراحل + اکشن‌ها)
class _ProtocolSheet extends StatelessWidget {
  final RentalRequest request;
  final bool asOwner;
  const _ProtocolSheet({required this.request, required this.asOwner});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final status = request.status;
    final steps = [
      ('احراز هویت طرفین (KYC)', 'کارت ملی و ۴ رقم آخر کارت بانکی تایید شده باشد.', Icons.verified_user_outlined, status != ''),
      ('ثبت درخواست اجاره', 'درخواست با تاریخ و مبلغ نهایی ثبت و برای مالک ارسال شد.', Icons.send_outlined, const ['pending', 'approved', 'active', 'completed'].contains(status)),
      ('تایید مالک و پرداخت ودیعه', 'مالک درخواست را تایید کند؛ ودیعه فقط پس از تحویل کالا پرداخت شود.', Icons.handshake_outlined, ['approved', 'active', 'completed'].contains(status)),
      ('تحویل کالا و قرارداد دیجیتال', 'چک‌لیست تحویل + عکس قبل از تحویل + کد قرارداد ثبت شود.', Icons.inventory_2_outlined, ['active', 'completed'].contains(status)),
      ('بازگشت کالا و امتیاز متقابل', 'چک‌لیست بازگشت + عکس + محاسبه جریمه دیرکرد و ثبت امتیاز.', Icons.assignment_return_outlined, ['completed'].contains(status)),
    ];

    return Padding(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text('پروتکل ۵ لایه‌ی اجاره', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w900)),
          const SizedBox(height: 2),
          Text('اجاره «${request.listingTitle ?? 'کالا'}» — وضعیت: ${rentalRequestStatusLabel(status)}',
              style: TextStyle(fontSize: 11.5, color: scheme.onSurfaceVariant)),
          const SizedBox(height: 14),
          ...List.generate(steps.length, (i) {
            final (title, subtitle, icon, done) = steps[i];
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Column(
                  children: [
                    Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        color: done ? const Color(0xFF10B981) : scheme.surfaceContainerHighest,
                        shape: BoxShape.circle,
                      ),
                      child: Icon(done ? Icons.check_rounded : icon, size: 18, color: done ? Colors.white : scheme.onSurfaceVariant),
                    ),
                    if (i < steps.length - 1) Container(width: 2, height: 26, color: scheme.outlineVariant),
                  ],
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('لایه ${toPersianDigits((i + 1).toString())}: $title', style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 2),
                        Text(subtitle, style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant, height: 1.7)),
                      ],
                    ),
                  ),
                ),
              ],
            );
          }),
          const SizedBox(height: 6),
          if (asOwner && (status == 'approved' || status == 'active'))
            FilledButton.icon(
              onPressed: () {
                Navigator.of(context).pop();
                Navigator.of(context).push(MaterialPageRoute(builder: (_) => HandoverScreen(request: request)));
              },
              icon: const Icon(Icons.handshake_outlined),
              label: const Text('رفتن به پروتکل تحویل (لایه ۴)'),
            ),
          if (!asOwner && status == 'active')
            FilledButton.icon(
              onPressed: () {
                Navigator.of(context).pop();
                Navigator.of(context).push(MaterialPageRoute(builder: (_) => ReturnScreen(request: request)));
              },
              icon: const Icon(Icons.assignment_return_outlined),
              label: const Text('ثبت بازگشت کالا (لایه ۵)'),
            ),
        ],
      ),
    );
  }
}
