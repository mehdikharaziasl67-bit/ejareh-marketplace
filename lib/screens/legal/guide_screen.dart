import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/ejareh_api.dart';
import '../../models/app_settings.dart';
import '../../widgets/loading_skeleton.dart';

class GuideScreen extends StatefulWidget {
  const GuideScreen({super.key});

  @override
  State<GuideScreen> createState() => _GuideScreenState();
}

class _GuideScreenState extends State<GuideScreen> {
  List<CmsGuide>? _guides;

  static const _fallbackGuides = [
    CmsGuide(
      id: 'g1',
      title: 'چطور آگهی مطمئن پیدا کنم؟',
      summary: 'همیشه مالک احرازشده انتخاب کنید و قبل از تحویل، کالا را بررسی کنید.',
    ),
    CmsGuide(
      id: 'g2',
      title: 'ودیعه و امنیت پرداخت',
      summary: 'مبلغ ودیعه را فقط پس از تحویل و کنترل کالا پرداخت کنید.',
    ),
    CmsGuide(
      id: 'g3',
      title: 'لغو رزرو چه قوانین دارد؟',
      summary: 'سیاست لغو هر آگهی توسط مالک تعیین می‌شود؛ قبل از رزرو بخوانید.',
    ),
  ];

  @override
  void initState() {
    super.initState();
    _loadGuides();
  }

  Future<void> _loadGuides() async {
    try {
      final guides = (await context.read<EjarehApi>().getCms()).guides;
      if (mounted) {
        setState(() => _guides = guides.isNotEmpty ? guides : _fallbackGuides);
      }
    } catch (_) {
      if (mounted) {
        setState(() => _guides = _fallbackGuides);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('راهنمای اجاره')),
      body: _guides == null
          ? const Padding(
              padding: EdgeInsets.all(16),
              child: LoadingSkeleton(count: 3, height: 76),
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: _guides!.length,
              separatorBuilder: (_, __) => const SizedBox(height: 10),
              itemBuilder: (context, i) {
                final guide = _guides![i];
                return Card(
                  margin: EdgeInsets.zero,
                  child: ListTile(
                    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    leading: Icon(Icons.menu_book_outlined, color: Theme.of(context).colorScheme.primary),
                    title: Text(guide.title, style: const TextStyle(fontSize: 15.5, fontWeight: FontWeight.w600)),
                    subtitle: guide.summary != null
                        ? Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text(guide.summary!, style: const TextStyle(fontSize: 13.5, height: 1.7)),
                          )
                        : null,
                  ),
                );
              },
            ),
    );
  }
}
