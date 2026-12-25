import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../api/ejareh_api.dart';
import '../../providers/dashboard_provider.dart';

/// صفحه‌ی مشترک پروتکل‌ها (تحویل / بازگشت)
abstract class _ProtocolBase<T extends StatefulWidget> extends State<T> {
  RentalRequest get request;
  final Map<String, bool> checklist = {};
  final List<XFile> photos = [];
  final notesController = TextEditingController();
  bool busy = false;

  @override
  void dispose() {
    notesController.dispose();
    super.dispose();
  }

  Future<void> pickPhotos() async {
    final picker = ImagePicker();
    final files = await picker.pickMultiImage(imageQuality: 55, maxWidth: 1600);
    setState(() => photos.addAll(files));
  }

  Future<void> submitPhotos() async {
    // آپلود عکس‌ها؛ در صورت نبود اندپوینت آپلود، URLها خالی و چک‌لیست متنی ثبت می‌شود
    final api = context.read<EjarehApi>();
    final urls = <String>[];
    for (final photo in photos) {
      try {
        final bytes = await photo.readAsBytes();
        final url = await api.client.uploadImage(bytes, photo.name);
        if (url != null) urls.add(url);
      } catch (_) {/* رسید اختیاری است */}
    }
    await submit(urls);
  }

  Future<void> submit(List<String> photoUrls);

  Widget protocolScaffold({
    required BuildContext context,
    required String title,
    required String subtitle,
    required List<({String key, String label})> items,
    required List<Widget> extraFields,
  }) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(subtitle, style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant, height: 1.9)),
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const Icon(Icons.inventory_2_outlined),
              title: Text(request.listingTitle ?? 'آگهی', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
              subtitle: Text('${request.startDate == null ? '' : JalaliDate.fromGregorian(DateTime.tryParse(request.startDate!) ?? DateTime.now()).toMediumString()} ← ${request.endDate == null ? '' : JalaliDate.fromGregorian(DateTime.tryParse(request.endDate!) ?? DateTime.now()).toMediumString()}'),
            ),
          ),
          const SizedBox(height: 12),
          const Text('چک‌لیست', style: TextStyle(fontWeight: FontWeight.w800)),
          ...items.map((item) => CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(item.label, style: const TextStyle(fontSize: 13)),
                value: checklist[item.key] ?? false,
                onChanged: (v) => setState(() => checklist[item.key] = v ?? false),
              )),
          ...extraFields,
          const SizedBox(height: 8),
          const Text('عکس‌ها (قبل/بعد)', style: TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          OutlinedButton.icon(
            onPressed: pickPhotos,
            icon: const Icon(Icons.add_a_photo_outlined),
            label: Text(photos.isEmpty ? 'افزودن عکس' : '${toPersianDigits(photos.length.toString())} عکس انتخاب شد — افزودن بیشتر'),
          ),
          if (photos.isNotEmpty) ...[
            const SizedBox(height: 8),
            SizedBox(
              height: 76,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: photos.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, i) => ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: FutureBuilder<List<int>>(
                    future: photos[i].readAsBytes(),
                    builder: (_, snap) => snap.hasData ? Image.memory(Uint8List.fromList(snap.data!), width: 100, height: 76, fit: BoxFit.cover) : Container(width: 100, color: Colors.grey.shade300),
                  ),
                ),
              ),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            controller: notesController,
            maxLines: 3,
            decoration: const InputDecoration(labelText: 'یادداشت (اختیاری)', hintText: 'هر نکته‌ای درباره وضعیت کالا…'),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: busy ? null : () async {
              setState(() => busy = true);
              try {
                await submitPhotos();
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('ثبت شد و برای طرف مقابل هم اطلاع‌رسانی می‌شود.')));
                  Navigator.of(context).pop();
                }
              } catch (e) {
                if (mounted) {
                  setState(() => busy = false);
                  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
                }
              }
            },
            child: busy
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                : const Text('ثبت پروتکل'),
          ),
        ],
      ),
    );
  }

  String _msg(Object e) => e.toString().replaceAll(RegExp(r'ApiException\(\d+\): '), '');
}

/// پروتکل تحویل کالا — لایه ۴
class HandoverScreen extends StatefulWidget {
  final RentalRequest request;
  const HandoverScreen({super.key, required this.request});

  @override
  State<HandoverScreen> createState() => _HandoverScreenState();
}

class _HandoverScreenState extends _ProtocolBase<HandoverScreen> {
  final _contractCode = TextEditingController();

  @override
  RentalRequest get request => widget.request;

  @override
  void dispose() {
    _contractCode.dispose();
    super.dispose();
  }

  @override
  Future<void> submit(List<String> photoUrls) async {
    final api = context.read<EjarehApi>();
    await api.submitHandover(
      request.id,
      checklist: checklist,
      notes: notesController.text.trim().isEmpty ? null : notesController.text.trim(),
      photoUrls: photoUrls,
      contractCode: _contractCode.text.trim().isEmpty ? null : _contractCode.text.trim(),
    );
    if (mounted) {
      await context.read<DashboardProvider>().updateRequestStatus(request.id, 'active');
    }
  }

  @override
  Widget build(BuildContext context) {
    return protocolScaffold(
      context: context,
      title: 'پروتکل تحویل کالا',
      subtitle: 'هنگام تحویل حضور داشته باشید؛ چک‌لیست را با دقت پر کنید و از کالا عکس بگیرید. این رکورد در صورت اختلاف، سند است.',
      items: const [
        (key: 'item_ok', label: 'سلامت ظاهری کالا بررسی شد'),
        (key: 'accessories', label: 'لوازم جانبی کامل است'),
        (key: 'deposit', label: 'ودیعه / تضمین دریافت شد'),
        (key: 'training', label: 'نحوه استفاده به اجاره‌گیرنده آموزش داده شد'),
        (key: 'photos', label: 'عکس قبل از تحویل گرفته شد'),
      ],
      extraFields: [
        const SizedBox(height: 8),
        TextField(
          controller: _contractCode,
          textDirection: TextDirection.ltr,
          decoration: const InputDecoration(labelText: 'کد قرارداد (اختیاری)', hintText: 'مثلاً EJ-1405-000123', helperText: 'در صورت صدور کد قرارداد توسط سامانه'),
        ),
      ],
    );
  }
}

/// پروتکل بازگشت کالا — لایه ۵ با محاسبه جریمه دیرکرد
class ReturnScreen extends StatefulWidget {
  final RentalRequest request;
  final int? dailyPrice;
  final double lateFeeMultiplier;

  const ReturnScreen({super.key, required this.request, this.dailyPrice, this.lateFeeMultiplier = 1.0});

  @override
  State<ReturnScreen> createState() => _ReturnScreenState();
}

class _ReturnScreenState extends _ProtocolBase<ReturnScreen> {
  String _condition = 'سالم';
  late final TextEditingController _lateDays;

  @override
  RentalRequest get request => widget.request;

  @override
  void initState() {
    super.initState();
    _lateDays = TextEditingController(text: '0');
  }

  @override
  void dispose() {
    _lateDays.dispose();
    super.dispose();
  }

  int? get _lateFee {
    final days = parsePersianNumber(_lateDays.text) ?? 0;
    final price = widget.dailyPrice;
    if (days <= 0 || price == null) return days <= 0 ? 0 : null;
    return (price * widget.lateFeeMultiplier * days).round();
  }

  @override
  Future<void> submit(List<String> photoUrls) async {
    final api = context.read<EjarehApi>();
    await api.submitReturn(
      request.id,
      checklist: checklist,
      condition: _condition,
      notes: notesController.text.trim().isEmpty ? null : notesController.text.trim(),
      photoUrls: photoUrls,
      lateFeeAmount: _lateFee,
    );
    if (mounted) {
      await context.read<DashboardProvider>().updateRequestStatus(request.id, 'completed');
    }
  }

  @override
  Widget build(BuildContext context) {
    final lateFee = _lateFee;
    return protocolScaffold(
      context: context,
      title: 'پروتکل بازگشت کالا',
      subtitle: 'کالا را در حضور مالک بررسی کنید. در صورت آسیب یا گم‌شدگی، جریمه طبق قرارداد اعمال می‌شود.',
      items: const [
        (key: 'item_ok', label: 'کالا سالم و کامل برگشت داده شد'),
        (key: 'deposit_return', label: 'ودیعه بازگردانده شد'),
        (key: 'photos', label: 'عکس بعد از بازگشت گرفته شد'),
      ],
      extraFields: [
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          value: _condition,
          decoration: const InputDecoration(labelText: 'وضعیت کالا هنگام بازگشت'),
          items: const [
            DropdownMenuItem(value: 'سالم', child: Text('سالم')),
            DropdownMenuItem(value: 'آسیب جزئی', child: Text('آسیب جزئی (قابل تعمیر)')),
            DropdownMenuItem(value: 'آسیب کلی', child: Text('آسیب کلی / نیازمند تعویض قطعه')),
            DropdownMenuItem(value: 'گم‌شده', child: Text('گم‌شده / بازگردانده نشد')),
          ],
          onChanged: (v) => setState(() => _condition = v ?? 'سالم'),
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _lateDays,
          keyboardType: TextInputType.number,
          decoration: InputDecoration(
            labelText: 'تعداد روزهای تأخیر',
            helperText: widget.dailyPrice == null
                ? 'مبلغ جریمه توسط مدیر محاسبه می‌شود'
                : 'جریمه = ${formatToman(widget.dailyPrice)} × ${toPersianDigits(widget.lateFeeMultiplier.toStringAsFixed(1))} × روز',
          ),
          onChanged: (_) => setState(() {}),
        ),
        if (lateFee != null && lateFee > 0)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text('جریمه دیرکرد محاسبه‌شده: ${formatToman(lateFee)}', style: const TextStyle(color: Color(0xFFF43F5E), fontWeight: FontWeight.w800, fontSize: 13)),
          ),
      ],
    );
  }
}
