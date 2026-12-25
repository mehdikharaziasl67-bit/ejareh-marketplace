import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/categories.dart';
import '../../core/persian_format.dart';
import '../../providers/admin_provider.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';

class AdminSettingsTab extends StatefulWidget {
  const AdminSettingsTab({super.key});

  @override
  State<AdminSettingsTab> createState() => _AdminSettingsTabState();
}

class _AdminSettingsTabState extends State<AdminSettingsTab> {
  late final TextEditingController _ladder, _pelle, _urgent, _renew, _pro, _agency;
  late final TextEditingController _validity, _threshold;
  late final TextEditingController _cardNumber, _cardOwner;
  late final TextEditingController _bannedKeywords;
  final Map<String, TextEditingController> _feeControllers = {};
  String _gatewayMode = 'manual';
  bool _autoApprove = false;
  bool _saving = false;
  String? _message;

  List<({String slug, String label})> get _feeCategories =>
      kCategories.values.map((c) => (slug: c.slug, label: c.title)).toList();

  @override
  void initState() {
    super.initState();
    _ladder = TextEditingController();
    _pelle = TextEditingController();
    _urgent = TextEditingController();
    _renew = TextEditingController();
    _pro = TextEditingController();
    _agency = TextEditingController();
    _validity = TextEditingController();
    _threshold = TextEditingController();
    _cardNumber = TextEditingController();
    _cardOwner = TextEditingController();
    _bannedKeywords = TextEditingController();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  Future<void> _load() async {
    final admin = context.read<AdminProvider>();
    await admin.loadSettings();
    if (!mounted) return;
    final s = admin.settings;
    setState(() {
      _ladder.text = '${s.ladderPrice}';
      _pelle.text = '${s.pellePrice}';
      _urgent.text = '${s.urgentPrice}';
      _renew.text = '${s.renewPrice}';
      _pro.text = '${s.packageProPrice}';
      _agency.text = '${s.packageAgencyPrice}';
      _validity.text = '${s.validityDays}';
      _threshold.text = '${s.reportThreshold}';
      _cardNumber.text = s.cardNumber ?? '';
      _cardOwner.text = s.cardOwner ?? '';
      _bannedKeywords.text = s.bannedKeywords.join('، ');
      _gatewayMode = s.gatewayMode;
      _autoApprove = s.autoApproveVerified;
      for (final c in _feeCategories) {
        _feeControllers[c.slug] = TextEditingController(text: '${s.fees[c.slug] ?? ''}');
      }
    });
  }

  @override
  void dispose() {
    for (final c in [_ladder, _pelle, _urgent, _renew, _pro, _agency, _validity, _threshold, _cardNumber, _cardOwner, _bannedKeywords, ..._feeControllers.values]) {
      c.dispose();
    }
    super.dispose();
  }

  int _intOr(TextEditingController c, int fallback) => int.tryParse(toLatinDigits(c.text.trim())) ?? fallback;

  Future<void> _save() async {
    final admin = context.read<AdminProvider>();
    final s = admin.settings;
    final fees = <String, int>{
      for (final e in _feeControllers.entries)
        if (int.tryParse(toLatinDigits(e.value.text.trim())) != null) e.key: int.parse(toLatinDigits(e.value.text.trim())),
    };
    setState(() { _saving = true; _message = null; });
    await admin.saveSettings({
      'ladderPrice': _intOr(_ladder, s.ladderPrice),
      'pellePrice': _intOr(_pelle, s.pellePrice),
      'urgentPrice': _intOr(_urgent, s.urgentPrice),
      'renewPrice': _intOr(_renew, s.renewPrice),
      'packageProPrice': _intOr(_pro, s.packageProPrice),
      'packageAgencyPrice': _intOr(_agency, s.packageAgencyPrice),
      'validityDays': _intOr(_validity, s.validityDays),
      'reportThreshold': _intOr(_threshold, s.reportThreshold),
      'gatewayMode': _gatewayMode,
      'autoApproveVerified': _autoApprove,
      'cardNumber': _cardNumber.text.trim().isEmpty ? null : toLatinDigits(_cardNumber.text.replaceAll('-', '').replaceAll(' ', '')),
      'cardOwner': _cardOwner.text.trim().isEmpty ? null : _cardOwner.text.trim(),
      'bannedKeywords': _bannedKeywords.text.split(RegExp(r'[،,\n]')).map((e) => e.trim()).where((e) => e.isNotEmpty).toList(),
      'fees': fees,
    });
    if (mounted) {
      setState(() {
        _saving = false;
        _message = admin.error == null ? 'تنظیمات ذخیره شد.' : admin.error;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final admin = context.watch<AdminProvider>();

    if (admin.loading && _ladder.text.isEmpty) {
      return const Padding(padding: EdgeInsets.all(16), child: LoadingSkeleton(count: 6, height: 64));
    }

    final scheme = Theme.of(context).colorScheme;
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const SectionHeader(title: 'درآمد و تعرفه‌ها (تومان)'),
        Row(children: [Expanded(child: _field(_ladder, 'نردبان (لادر)')), const SizedBox(width: 10), Expanded(child: _field(_pelle, 'پله (ویژه)'))]),
        const SizedBox(height: 10),
        Row(children: [Expanded(child: _field(_urgent, 'آگهی فوری')), const SizedBox(width: 10), Expanded(child: _field(_renew, 'تمدید'))]),
        const SizedBox(height: 10),
        Row(children: [Expanded(child: _field(_pro, 'بسته ۱۰ آگهی')), const SizedBox(width: 10), Expanded(child: _field(_agency, 'بسته ۳۵ آگهی'))]),
        const SizedBox(height: 10),
        Row(children: [Expanded(child: _field(_validity, 'اعتبار آگهی (روز)')), const SizedBox(width: 10), Expanded(child: _field(_threshold, 'آستانه ریسک گزارش'))]),
        const SizedBox(height: 16),

        const SectionHeader(title: 'تعرفه ثبت آگهی به تفکیک دسته (خالی = پیش‌فرض)'),
        ..._feeCategories.map((c) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                children: [
                  SizedBox(width: 132, child: Text(c.label, style: const TextStyle(fontSize: 11))),
                  Expanded(child: _feeControllers[c.slug] == null ? const SizedBox() : _field(_feeControllers[c.slug]!, 'تومان (اختیاری)', dense: true)),
                ],
              ),
            )),
        const SizedBox(height: 16),

        const SectionHeader(title: 'درگاه پرداخت'),
        SegmentedButton<String>(
          segments: const [
            ButtonSegment(value: 'manual', label: Text('کارت‌به‌کارت دستی')),
            ButtonSegment(value: 'zarinpal', label: Text('زرین‌پال')),
            ButtonSegment(value: 'zibal', label: Text('زیبال')),
          ],
          selected: {_gatewayMode},
          onSelectionChanged: (s) => setState(() => _gatewayMode = s.first),
        ),
        const SizedBox(height: 6),
        Text('در حالت دستی، فاکتور در انتظار پرداخت نمایش داده می‌شود و پس از تایید ادمین فعال می‌گردد. در حالت زرین‌پال/زیبال، کاربر به درگاه هدایت می‌شود.', style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant, height: 1.8)),
        const SizedBox(height: 10),
        TextField(controller: _cardNumber, keyboardType: TextInputType.number, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'شماره کارت رسمی سامانه (۱۶ رقم)', hintText: '6037-0000-0000-0000')),
        const SizedBox(height: 10),
        TextField(controller: _cardOwner, decoration: const InputDecoration(labelText: 'نام صاحب کارت (مثلاً خانم زهرا محمدی)')),
        const SizedBox(height: 12),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('تایید خودکار آگهی‌های مالکان احرازشده', style: TextStyle(fontSize: 13)),
          subtitle: const Text('اگر روشن باشد، آگهی‌های مالکان KYC-تاییدشده بدون عبور از صف بررسی فعال می‌شوند.', style: TextStyle(fontSize: 10.5, height: 1.7)),
          value: _autoApprove,
          onChanged: (v) => setState(() => _autoApprove = v),
        ),
        const SizedBox(height: 16),

        const SectionHeader(title: 'کلیدواژه‌های ممنوعه (ریسک +۲۵)'),
        TextField(controller: _bannedKeywords, maxLines: 3, decoration: const InputDecoration(labelText: 'با «،» جدا کنید', hintText: 'مثلاً: مواد، دارو، سلاح')),
        const SizedBox(height: 16),

        if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_message!, style: TextStyle(fontSize: 12, color: _message!.contains('شد') ? const Color(0xFF10B981) : scheme.error, fontWeight: FontWeight.w700))),
        _saving
            ? const Center(child: Padding(padding: EdgeInsets.all(12), child: CircularProgressIndicator()))
            : FilledButton.icon(onPressed: _save, icon: const Icon(Icons.save_rounded), label: const Text('ذخیره تنظیمات')),
        const SizedBox(height: 30),
      ],
    );
  }

  Widget _field(TextEditingController controller, String label, {bool dense = false}) {
    return TextField(
      controller: controller,
      keyboardType: TextInputType.number,
      decoration: InputDecoration(labelText: label, isDense: dense, border: const OutlineInputBorder()),
    );
  }
}
