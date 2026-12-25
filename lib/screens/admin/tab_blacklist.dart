import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminBlacklistTab extends StatefulWidget {
  const AdminBlacklistTab({super.key});

  @override
  State<AdminBlacklistTab> createState() => _AdminBlacklistTabState();
}

class _AdminBlacklistTabState extends State<AdminBlacklistTab> {
  final _phone = TextEditingController();
  final _nationalCode = TextEditingController();
  final _reason = TextEditingController();
  String? _error;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadBlacklist();
    });
  }

  @override
  void dispose() {
    _phone.dispose();
    _nationalCode.dispose();
    _reason.dispose();
    super.dispose();
  }

  Future<void> _add() async {
    final phone = toLatinDigits(_phone.text.trim());
    final code = toLatinDigits(_nationalCode.text.trim());
    setState(() => _error = null);
    if (phone.isEmpty && code.isEmpty) {
      setState(() => _error = 'شماره موبایل یا کد ملی را وارد کنید.');
      return;
    }
    if (phone.isNotEmpty && !RegExp(r'^09\d{9}$').hasMatch(phone)) {
      setState(() => _error = 'شماره موبایل باید با ۰۹ شروع و ۱۱ رقمی باشد.');
      return;
    }
    if (code.isNotEmpty && !isValidNationalCode(code)) {
      setState(() => _error = 'کد ملی معتبر نیست.');
      return;
    }
    await context.read<AdminProvider>().addBlacklist(
          phone: phone.isEmpty ? null : phone,
          nationalCode: code.isEmpty ? null : code,
          reason: _reason.text.trim().isEmpty ? null : _reason.text.trim(),
        );
    if (mounted) {
      _phone.clear();
      _nationalCode.clear();
      _reason.clear();
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('به لیست سیاه اضافه شد.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final scheme = Theme.of(context).colorScheme;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const SectionHeader(title: 'افزودن به لیست سیاه'),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _phone,
                keyboardType: TextInputType.number,
                textDirection: TextDirection.ltr,
                maxLength: 11,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: const InputDecoration(labelText: 'شماره موبایل (۰۹…)', counterText: '', isDense: true),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _nationalCode,
                keyboardType: TextInputType.number,
                textDirection: TextDirection.ltr,
                maxLength: 10,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                decoration: const InputDecoration(labelText: 'کد ملی (۱۰ رقم)', counterText: '', isDense: true),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        TextField(controller: _reason, decoration: const InputDecoration(labelText: 'دلیل (اختیاری)', hintText: 'مثلاً: کلاهبرداری گزارش‌شده')),
        if (_error != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_error!, style: TextStyle(fontSize: 11, color: scheme.error))),
        const SizedBox(height: 10),
        FilledButton.icon(
          style: FilledButton.styleFrom(backgroundColor: const Color(0xFFF43F5E)),
          onPressed: _add,
          icon: const Icon(Icons.block),
          label: const Text('افزودن به لیست سیاه'),
        ),
        const SizedBox(height: 20),

        const SectionHeader(title: 'فهرست لیست سیاه'),
        if (admin.loading && admin.blacklist.isEmpty)
          const LoadingSkeleton(count: 3, height: 64)
        else if (admin.blacklist.isEmpty)
          const EmptyState(icon: Icons.verified_user_outlined, title: 'لیست سیاه خالی است')
        else
          ...admin.blacklist.map((entry) => Card(
                child: ListTile(
                  leading: const Icon(Icons.block, color: Color(0xFFF43F5E)),
                  title: Text(
                    [
                      if (entry.phone != null) toPersianDigits(entry.phone!),
                      if (entry.nationalCode != null) 'کد ملی: ${toPersianDigits(entry.nationalCode!)}',
                    ].join(' • '),
                    textDirection: TextDirection.ltr,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                  ),
                  subtitle: Text('${entry.reason ?? ''}${entry.createdAt != null ? '\n${_fa(entry.createdAt!)}' : ''}', style: const TextStyle(fontSize: 10.5, height: 1.7)),
                  isThreeLine: true,
                  trailing: IconButton(
                    tooltip: 'حذف از لیست',
                    icon: const Icon(Icons.remove_circle_outline, color: Color(0xFF10B981)),
                    onPressed: () => admin.removeBlacklist(entry.id),
                  ),
                ),
              )),
        const SizedBox(height: 30),
      ],
    );
  }

  String _fa(String iso) {
    final dt = DateTime.tryParse(iso);
    return dt == null ? iso : JalaliDate.fromGregorian(dt).toMediumString();
  }
}
