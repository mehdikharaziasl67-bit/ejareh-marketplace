import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../api/api_exception.dart';
import '../api/ejareh_api.dart';
import '../core/jalali.dart';
import '../core/persian_format.dart';
import '../models/user_session.dart';

/// کارت «نشست‌های فعال» — فهرست دستگاه‌های واردشده به حساب و لغو آن‌ها
/// (GET /api/me/sessions و DELETE /api/me/sessions/:id)
class ActiveSessionsCard extends StatefulWidget {
  const ActiveSessionsCard({super.key});

  @override
  State<ActiveSessionsCard> createState() => _ActiveSessionsCardState();
}

class _ActiveSessionsCardState extends State<ActiveSessionsCard> {
  List<UserSessionItem> _sessions = [];
  bool _loading = true;
  bool _busy = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (mounted) {
      setState(() {
        _loading = true;
        _error = null;
      });
    }
    try {
      final list = await context.read<EjarehApi>().listMySessions();
      if (!mounted) return;
      setState(() {
        _sessions = list;
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e is ApiException ? e.message : 'دریافت نشست‌های فعال ناموفق بود.';
        _loading = false;
      });
    }
  }

  Future<bool> _confirm(String title, String body) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(body, style: const TextStyle(fontSize: 14.5, height: 1.8)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('لغو نشست')),
        ],
      ),
    );
    return ok == true;
  }

  Future<void> _revokeOne(UserSessionItem s) async {
    final device = s.deviceLabel ?? 'این دستگاه';
    if (!await _confirm('لغو نشست', 'نشست «$device» لغو شود؟ آن دستگاه باید دوباره وارد حساب شود.')) return;
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      await context.read<EjarehApi>().revokeSession(s.id);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نشست لغو شد.')));
      _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e is ApiException ? e.message : 'لغو نشست ناموفق بود.')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _revokeOthers() async {
    if (!await _confirm('لغو همه نشست‌های دیگر',
        'همه دستگاه‌های دیگر از حساب شما خارج می‌شوند؛ دستگاه فعلی شما وارد می‌ماند. ادامه می‌دهید؟')) {
      return;
    }
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      final revoked = await context.read<EjarehApi>().revokeOtherSessions();
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('دستگاه فعلی ماند و ${toPersianDigits(revoked.toString())} نشست دیگر لغو شد.')));
      _load();
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(e is ApiException ? e.message : 'لغو نشست‌ها ناموفق بود.')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _fmtDate(String? iso) {
    final dt = iso == null ? null : DateTime.tryParse(iso);
    if (dt == null) return '—';
    final local = dt.toLocal();
    final j = JalaliDate.fromGregorian(local);
    final hh = local.hour.toString().padLeft(2, '0');
    final mm = local.minute.toString().padLeft(2, '0');
    return JalaliDate.toPersianDigits('${j.toMediumString()} • ساعت $hh:$mm');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;

    if (_loading) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 16),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (_error != null) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Row(
          children: [
            Expanded(child: Text(_error!, style: TextStyle(fontSize: 14.5, color: scheme.error))),
            TextButton.icon(onPressed: _load, icon: const Icon(Icons.refresh, size: 16), label: const Text('تلاش دوباره')),
          ],
        ),
      );
    }
    if (_sessions.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Text('نشست فعالی یافت نشد.', style: TextStyle(fontSize: 14.5, color: scheme.onSurfaceVariant)),
      );
    }

    final hasOthers = _sessions.any((s) => !s.isCurrent);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ..._sessions.map((s) => _sessionTile(scheme, s)),
        if (hasOthers) ...[
          const SizedBox(height: 6),
          OutlinedButton.icon(
            onPressed: _busy ? null : _revokeOthers,
            icon: const Icon(Icons.devices_outlined, size: 18),
            label: const Text('لغو همه نشست‌های دیگر'),
          ),
        ],
      ],
    );
  }

  Widget _sessionTile(ColorScheme scheme, UserSessionItem s) {
    final device = (s.deviceLabel != null && s.deviceLabel!.isNotEmpty) ? s.deviceLabel! : 'دستگاه';
    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: ListTile(
        leading: Icon(s.isCurrent ? Icons.smartphone_rounded : Icons.devices_outlined,
            color: s.isCurrent ? scheme.primary : scheme.onSurfaceVariant),
        title: Row(
          children: [
            Expanded(
              child: Text(device,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
            ),
            if (s.isCurrent)
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(
                  color: scheme.primaryContainer,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text('دستگاه فعلی',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: scheme.onPrimaryContainer)),
              ),
          ],
        ),
        subtitle: Text(
          [
            if (s.ipAddress != null && s.ipAddress!.isNotEmpty) 'آی‌پی: ${toPersianDigits(s.ipAddress!)}',
            'آخرین فعالیت: ${_fmtDate(s.lastSeenAt)}',
          ].join(' • '),
          style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant),
        ),
        trailing: s.isCurrent
            ? null
            : IconButton(
                tooltip: 'لغو این نشست',
                icon: const Icon(Icons.logout_rounded, size: 20),
                onPressed: _busy ? null : () => _revokeOne(s),
              ),
      ),
    );
  }
}
