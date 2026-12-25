import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../providers/admin_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminCmsTab extends StatefulWidget {
  const AdminCmsTab({super.key});

  @override
  State<AdminCmsTab> createState() => _AdminCmsTabState();
}

class _AdminCmsTabState extends State<AdminCmsTab> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AdminProvider>().loadCms();
    });
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();
    final cms = admin.cms;

    if (admin.loading && cms.rules.isEmpty && cms.guides.isEmpty && cms.siteSettings.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 4, height: 84));
    }

    return RefreshIndicator(
      onRefresh: admin.loadCms,
      child: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // ---------- تنظیمات سایت ----------
          const SectionHeader(title: 'تنظیمات سایت / متن‌های عمومی'),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                children: [
                  if (cms.siteSettings.isEmpty)
                    const Text('کلید تنظیماتی موجود نیست. برای نمونه: siteTitle، supportPhone، aboutText', style: TextStyle(fontSize: 11))
                  else
                    ...cms.siteSettings.entries.map((e) => _SettingRow(settingKey: e.key, value: '${e.value}')),
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: OutlinedButton.icon(
                      onPressed: () => _addSiteSetting(context, cms.siteSettings),
                      icon: const Icon(Icons.add),
                      label: const Text('افزودن/ویرایش تنظیم'),
                    ),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),

          // ---------- قوانین ----------
          Row(
            children: [
              const Expanded(child: SectionHeader(title: 'قوانین و مقررات (نمایش در اپ)')),
              IconButton(onPressed: () => _editRule(context, null), icon: const Icon(Icons.add_circle_outline)),
            ],
          ),
          if (cms.rules.isEmpty)
            const EmptyState(icon: Icons.rule_folder_outlined, title: 'قانونی ثبت نشده')
          else
            ...cms.rules.map((rule) => Card(
                  child: ListTile(
                    leading: Icon(rule.active ? Icons.check_circle_outline : Icons.pause_circle_outline, color: rule.active ? const Color(0xFF10B981) : const Color(0xFF64748B)),
                    title: Text(rule.title, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                    subtitle: rule.body == null ? null : Text(rule.body!, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10.5, height: 1.7)),
                    isThreeLine: true,
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(icon: const Icon(Icons.edit_outlined, size: 19), onPressed: () => _editRule(context, rule)),
                        IconButton(icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFF43F5E)), onPressed: () => admin.deleteRule(rule.id)),
                      ],
                    ),
                  ),
                )),
          const SizedBox(height: 16),

          // ---------- راهنماها / مقالات ----------
          Row(
            children: [
              const Expanded(child: SectionHeader(title: 'راهنماها و مقالات')),
              IconButton(onPressed: () => _editGuide(context, null), icon: const Icon(Icons.add_circle_outline)),
            ],
          ),
          if (cms.guides.isEmpty)
            const EmptyState(icon: Icons.menu_book_outlined, title: 'راهنمایی ثبت نشده')
          else
            ...cms.guides.map((guide) => Card(
                  child: ListTile(
                    leading: const Icon(Icons.article_outlined, color: Color(0xFF0F766E)),
                    title: Text(guide.title, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700)),
                    subtitle: guide.summary == null ? null : Text(guide.summary!, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 10.5, height: 1.7)),
                    isThreeLine: true,
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        IconButton(icon: const Icon(Icons.edit_outlined, size: 19), onPressed: () => _editGuide(context, guide)),
                        IconButton(icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFF43F5E)), onPressed: () => admin.deleteGuide(guide.id)),
                      ],
                    ),
                  ),
                )),
          const SizedBox(height: 24),
        ],
      ),
    );
  }

  Future<void> _addSiteSetting(BuildContext context, Map<String, dynamic> current) async {
    final keyCtrl = TextEditingController();
    final valueCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('افزودن/ویرایش تنظیم سایت'),
        content: SizedBox(
          width: 400,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: keyCtrl, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'کلید (مثلاً supportPhone)')),
              const SizedBox(height: 10),
              TextField(controller: valueCtrl, maxLines: 2, decoration: const InputDecoration(labelText: 'مقدار')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ذخیره')),
        ],
      ),
    );
    if (ok == true && context.mounted && keyCtrl.text.trim().isNotEmpty) {
      await context.read<AdminProvider>().updateSiteSettings({keyCtrl.text.trim(): valueCtrl.text.trim()});
    }
  }

  Future<void> _editRule(BuildContext context, dynamic rule) async {
    final titleCtrl = TextEditingController(text: rule?.title ?? '');
    final bodyCtrl = TextEditingController(text: rule?.body ?? '');
    var active = rule?.active ?? true;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: Text(rule == null ? 'قانون جدید' : 'ویرایش قانون'),
          content: SizedBox(
            width: 440,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'عنوان قانون')),
                const SizedBox(height: 10),
                TextField(controller: bodyCtrl, maxLines: 4, decoration: const InputDecoration(labelText: 'متن کامل')),
                SwitchListTile(contentPadding: EdgeInsets.zero, title: const Text('فعال'), value: active, onChanged: (v) => setState(() => active = v)),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ذخیره')),
          ],
        ),
      ),
    );
    if (ok == true && context.mounted && titleCtrl.text.trim().isNotEmpty) {
      final payload = {'title': titleCtrl.text.trim(), 'body': bodyCtrl.text.trim(), 'active': active};
      final admin = context.read<AdminProvider>();
      if (rule == null) {
        await admin.createRule(payload);
      } else {
        await admin.updateRule(rule.id, payload);
      }
    }
  }

  Future<void> _editGuide(BuildContext context, dynamic guide) async {
    final titleCtrl = TextEditingController(text: guide?.title ?? '');
    final summaryCtrl = TextEditingController(text: guide?.summary ?? '');
    final bodyCtrl = TextEditingController(text: guide?.body ?? '');
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(guide == null ? 'راهنمای جدید' : 'ویرایش راهنما'),
        content: SizedBox(
          width: 440,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'عنوان')),
              const SizedBox(height: 10),
              TextField(controller: summaryCtrl, decoration: const InputDecoration(labelText: 'خلاصه (یک خط)')),
              const SizedBox(height: 10),
              TextField(controller: bodyCtrl, maxLines: 5, decoration: const InputDecoration(labelText: 'متن کامل')),
            ],
          ),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ذخیره')),
        ],
      ),
    );
    if (ok == true && context.mounted && titleCtrl.text.trim().isNotEmpty) {
      final payload = {'title': titleCtrl.text.trim(), 'summary': summaryCtrl.text.trim(), 'body': bodyCtrl.text.trim()};
      final admin = context.read<AdminProvider>();
      if (guide == null) {
        await admin.createGuide(payload);
      } else {
        await admin.updateGuide(guide.id, payload);
      }
    }
  }
}

class _SettingRow extends StatelessWidget {
  final String settingKey;
  final String value;
  const _SettingRow({required this.settingKey, required this.value});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(width: 140, child: Text(settingKey, textDirection: TextDirection.ltr, style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700))),
          Expanded(child: Text(value, style: const TextStyle(fontSize: 11))),
        ],
      ),
    );
  }
}
