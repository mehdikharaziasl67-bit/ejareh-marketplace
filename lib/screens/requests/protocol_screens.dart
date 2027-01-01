import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';

import '../../core/image_data_url.dart';
import '../../core/persian_format.dart';
import '../../models/request.dart';
import '../../api/ejareh_api.dart';
import '../../providers/dashboard_provider.dart';
import '../../api/api_exception.dart';
import '../../providers/auth_provider.dart';
import '../dashboard/dashboard_screen.dart';
import '../main_shell.dart';

/// پیام سرور برای پروفایل ناقص (PROFILE_INCOMPLETE) — عین متن سایت
const String kProfileIncompleteMessage =
    'برای ثبت صورت‌جلسه تحویل یا بازگشت کالا، ابتدا پروفایل خود را کامل کنید: نام و نام خانوادگی واقعی، شماره موبایل، کد ملی ۱۰ رقمی و ۴ رقم آخر کارت بانکی به‌نام خودتان.';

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
    // الگوی سایت: عکس‌ها آپلود نمی‌شوند؛ dataURL فشرده داخل بدنه‌ی پروتکل می‌رود
    final dataUrls = <String>[];
    for (final photo in photos) {
      final bytes = await photo.readAsBytes();
      dataUrls.add(jpegDataUrl(bytes));
    }
    await submit(dataUrls);
  }

  /// پیش‌بررسی پروفایل (نام واقعی و شماره موبایل) قبل از ثبت صورت‌جلسه — هم‌تراز سایت
  bool _profilePrecheckOk() {
    final user = context.read<AuthProvider>().user;
    if (user == null) return false;
    final name = (user.fullName ?? '').trim();
    final nameOk = name.length >= 2 && !RegExp(r'^کاربر(\s|$)').hasMatch(name);
    final phoneOk = user.phone.trim().isNotEmpty;
    return nameOk && phoneOk;
  }

  Future<void> _showProfileIncomplete(String message) async {
    if (!mounted) return;
    final goProfile = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('پروفایل ناقص است'),
        content: Text(message),
        actions: [
          TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('بعداً')),
          FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('تکمیل پروفایل')),
        ],
      ),
    );
    if (goProfile != true || !mounted) return;
    final nav = Navigator.of(context);
    final openAccount = MainShell.openAccountHandler;
    if (openAccount != null) {
      // حساب کاربری روی شِل باز می‌شود تا نوبار باتوم بماند و کاربر به بن‌بست نرسد
      nav.popUntil((route) => route.isFirst);
      openAccount(8);
    } else {
      nav.push(MaterialPageRoute(builder: (_) => const DashboardScreen(initialTab: 8)));
    }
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
          Text(subtitle, style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant, height: 1.9)),
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const Icon(Icons.inventory_2_outlined),
              title: Text(request.listingTitle ?? 'آگهی', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
              subtitle: Text('${request.startDate ?? ''} ← ${request.endDate ?? ''}'),
            ),
          ),
          const SizedBox(height: 12),
          const Text('چک‌لیست', style: TextStyle(fontWeight: FontWeight.w700)),
          ...items.map((item) => CheckboxListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(item.label, style: const TextStyle(fontSize: 15)),
                value: checklist[item.key] ?? false,
                onChanged: (v) => setState(() => checklist[item.key] = v ?? false),
              )),
          ...extraFields,
          const SizedBox(height: 8),
          const Text('عکس‌ها (قبل/بعد)', style: TextStyle(fontWeight: FontWeight.w700)),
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
              final messenger = ScaffoldMessenger.of(context);
              final navigator = Navigator.of(context);
              if (!_profilePrecheckOk()) {
                await _showProfileIncomplete(kProfileIncompleteMessage);
                return;
              }
              setState(() => busy = true);
              try {
                await submitPhotos();
                if (mounted) {
                  messenger.showSnackBar(const SnackBar(content: Text('ثبت شد و برای طرف مقابل هم اطلاع‌رسانی می‌شود.')));
                  navigator.pop();
                }
              } catch (e) {
                if (mounted) {
                  setState(() => busy = false);
                  // سرور: ۴۲۲ پروفایل ناقص (کد ملی/کارت) — پیام سرور نمایش و کاربر به پروفایل برده می‌شود
                  if (e is ApiException && e.statusCode == 422) {
                    await _showProfileIncomplete(e.message);
                  } else {
                    messenger.showSnackBar(SnackBar(content: Text(_msg(e))));
                  }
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
  @override
  RentalRequest get request => widget.request;

  @override
  Future<void> submit(List<String> photoUrls) async {
    final api = context.read<EjarehApi>();
    // چک‌لیست فقط راهنمای محلی است؛ سرور عکس + یادداشت + تأیید را ثبت می‌کند
    // و پس از تأیید طرفین، وضعیت را خودش به «در حال اجاره» می‌برد.
    await api.submitHandover(
      request.id,
      photoDataUrls: photoUrls,
      note: notesController.text.trim(),
      confirm: true,
    );
    if (mounted) {
      await context.read<DashboardProvider>().load();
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
        if (request.contractCode != null) ...[
          const SizedBox(height: 8),
          Text('کد قرارداد سامانه: ${request.contractCode}',
              textDirection: TextDirection.rtl,
              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
        ],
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
    if (days <= 0) return 0;
    // جریمه‌ی هر روز را سرور هنگام ساخت درخواست حساب کرده (lateFeePerDay)
    final perDay = request.lateFeePerDay;
    if (perDay != null && perDay > 0) return perDay * days;
    final price = widget.dailyPrice;
    if (price == null) return null;
    return (price * widget.lateFeeMultiplier * days).round();
  }

  @override
  Future<void> submit(List<String> photoUrls) async {
    final api = context.read<EjarehApi>();
    // وضعیت کالا و چک‌لیست محلی‌اند؛ سرور پس از تأیید دوطرفه اجاره را پایان‌یافته می‌کند.
    // وضعیت انتخاب‌شده در یادداشت ثبت می‌شود تا در پرونده‌ی قرارداد بماند.
    final noteParts = [
      if (notesController.text.trim().isNotEmpty) notesController.text.trim(),
      'وضعیت کالا هنگام بازگشت: $_condition',
    ];
    await api.submitReturn(
      request.id,
      photoDataUrls: photoUrls,
      note: noteParts.join('\n'),
      confirm: true,
    );
    if (mounted) {
      await context.read<DashboardProvider>().load();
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
          initialValue: _condition,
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
            helperText: request.lateFeePerDay != null && request.lateFeePerDay! > 0
                ? 'جریمه هر روز تأخیر طبق قرارداد: ${formatToman(request.lateFeePerDay)}'
                : widget.dailyPrice == null
                    ? 'مبلغ جریمه توسط سامانه محاسبه می‌شود'
                    : 'جریمه = ${formatToman(widget.dailyPrice)} × ${toPersianDigits(widget.lateFeeMultiplier.toStringAsFixed(1))} × روز',
          ),
          onChanged: (_) => setState(() {}),
        ),
        if (lateFee != null && lateFee > 0)
          Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Text('جریمه دیرکرد محاسبه‌شده: ${formatToman(lateFee)}', style: const TextStyle(color: Color(0xFFF43F5E), fontWeight: FontWeight.w700, fontSize: 15)),
          ),
      ],
    );
  }
}
