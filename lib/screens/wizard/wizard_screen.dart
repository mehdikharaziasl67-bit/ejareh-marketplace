import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../models/json_helpers.dart';
import '../../providers/billing_provider.dart';
import '../../providers/wizard_provider.dart';
import '../../api/ejareh_api.dart';
import '../../widgets/confirm_dialog.dart';
import '../billing/billing_screen.dart';
import 'steps/step1_category.dart';
import 'steps/step2_details.dart';
import 'steps/step3_photos.dart';
import 'steps/step4_pricing.dart';
import 'steps/step5_location.dart';
import 'steps/step6_rules.dart';
import 'steps/step7_preview.dart';

const _stepTitles = [
  'دسته‌بندی',
  'مشخصات کالا',
  'تصاویر',
  'قیمت و ودیعه',
  'موقعیت و تحویل',
  'قوانین اجاره',
  'بازبینی و انتشار',
];

class WizardScreen extends StatefulWidget {
  const WizardScreen({super.key});

  @override
  State<WizardScreen> createState() => _WizardScreenState();
}

class _WizardScreenState extends State<WizardScreen> {
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      final restored = await context.read<WizardProvider>().loadDraft();
      if (restored && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('پیش‌نویس قبلی شما بارگذاری شد.')),
        );
      }
    });
  }

  Future<bool> _confirmExit() async {
    final w = context.read<WizardProvider>();
    final hasData = w.categorySlug != null || w.title.isNotEmpty || w.photos.isNotEmpty;
    if (!hasData) return true;
    final confirm = await showConfirmDialog(
      context,
      title: 'خروج از ثبت آگهی',
      message: 'اطلاعات شما به صورت پیش‌نویس ذخیره می‌شود و بعداً می‌توانید ادامه دهید. خارج می‌شوید؟',
      confirmLabel: 'خروج',
    );
    return confirm == true;
  }

  Future<void> _handleNext() async {
    final w = context.read<WizardProvider>();
    final error = w.validateStep(w.step);
    if (error != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error)));
      return;
    }
    await w.saveDraft();
    if (!mounted) return;
    w.next();
  }

  Future<void> _publish() async {
    final w = context.read<WizardProvider>();
    setState(() => _busy = true);
    Map<String, dynamic> result;
    try {
      result = await w.publish();
    } catch (e) {
      if (!mounted) return;
      setState(() => _busy = false);
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_messageOf(e))));
      return;
    }
    if (!mounted) return;

    final order = result['order'];
    final orderId = (order is Map ? asId(Map<String, dynamic>.from(order)) : null) ??
        result['orderId']?.toString();
    final status = result['status']?.toString();

    if (status == 'pending_payment' && orderId != null) {
      await _handlePendingPayment(orderId);
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('آگهی شما با موفقیت ثبت شد و در صف بررسی قرار گرفت.')),
      );
      Navigator.of(context).pop(true);
    }
  }

  Future<void> _handlePendingPayment(String orderId) async {
    final api = context.read<EjarehApi>();
    final billing = context.read<BillingProvider>();

    String gatewayMode = 'manual';
    try {
      final settings = await api.getMonetizationSettings();
      gatewayMode = settings.gatewayMode;
    } catch (_) {/* در حالت دستی ادامه می‌دهیم */}

    if (gatewayMode == 'zarinpal' || gatewayMode == 'zibal') {
      final pay = await billing.startOnlinePayment(orderId, provider: gatewayMode);
      if (pay.url != null) {
        final launched = await launchUrl(Uri.parse(pay.url!), mode: LaunchMode.externalApplication);
        if (launched) {
          if (!mounted) return;
          _openBilling(orderId, message: 'پس از پرداخت، فاکتور شما به‌صورت خودکار فعال می‌شود.');
          return;
        }
        _openBilling(orderId, message: 'درگاه بانکی باز نشد؛ پرداخت را به‌صورت کارت‌به‌کارت انجام دهید.');
        return;
      }
      _openBilling(orderId, message: pay.error ?? 'درگاه آنلاین در دسترس نیست؛ از کارت‌به‌کارت استفاده کنید.');
      return;
    }
    _openBilling(orderId, message: 'هزینه ثبت آگهی را به کارت رسمی واریز کنید و رسید را ثبت کنید.');
  }

  void _openBilling(String orderId, {String? message}) {
    if (!mounted) return;
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => BillingScreen(highlightOrderId: orderId)),
    );
    if (message != null) {
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
    }
    Navigator.of(context).pop(true);
  }

  String _messageOf(Object e) {
    final s = e.toString();
    final match = RegExp(r'ApiException\(\d+\): ([^)]+)').firstMatch(s);
    if (match != null) return match.group(1)!;
    return s.replaceAll('Exception: ', '');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    final step = w.step;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) async {
        if (didPop) return;
        final navigator = Navigator.of(context);
        if (await _confirmExit() && mounted) navigator.pop(false);
      },
      child: Scaffold(
        appBar: AppBar(
          title: const Text('ثبت آگهی جدید'),
          leading: IconButton(
            icon: const Icon(Icons.close),
            onPressed: () async {
              if (await _confirmExit() && context.mounted) Navigator.of(context).pop(false);
            },
          ),
        ),
        body: Column(
          children: [
            // ---------- نشانگر ۷ مرحله ----------
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
              child: Column(
                children: [
                  Row(
                    children: List.generate(7, (i) {
                      final active = i <= step;
                      return Expanded(
                        child: Container(
                          height: 4,
                          margin: EdgeInsets.only(left: i == 6 ? 0 : 4),
                          decoration: BoxDecoration(
                            color: active ? scheme.primary : scheme.surfaceContainerHighest,
                            borderRadius: BorderRadius.circular(2),
                          ),
                        ),
                      );
                    }),
                  ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Text('مرحله ${step + 1} از ۷ — ${_stepTitles[step]}',
                          style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: scheme.primary)),
                      const Spacer(),
                      TextButton(onPressed: () => _saveAndExit(context), child: const Text('ذخیره پیش‌نویس', style: TextStyle(fontSize: 13))),
                    ],
                  ),
                ],
              ),
            ),
            // ---------- محتوای مرحله ----------
            Expanded(
              child: AnimatedSwitcher(
                duration: const Duration(milliseconds: 220),
                child: KeyedSubtree(
                  key: ValueKey(step),
                  child: switch (step) {
                    0 => const Step1Category(),
                    1 => const Step2Details(),
                    2 => const Step3Photos(),
                    3 => const Step4Pricing(),
                    4 => const Step5Location(),
                    5 => const Step6Rules(),
                    _ => const Step7Preview(),
                  },
                ),
              ),
            ),
            // ---------- دکمه‌های پایین ----------
            SafeArea(
              top: false,
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
                decoration: BoxDecoration(
                  border: Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5))),
                  color: Theme.of(context).scaffoldBackgroundColor,
                ),
                child: Row(
                  children: [
                    if (step > 0)
                      OutlinedButton(
                        onPressed: _busy ? null : w.back,
                        style: OutlinedButton.styleFrom(minimumSize: const Size(110, 52)),
                        child: const Text('مرحله قبل'),
                      ),
                    if (step > 0) const SizedBox(width: 12),
                    Expanded(
                      child: step == 6
                          ? FilledButton(
                              onPressed: _busy ? null : _publish,
                              child: _busy
                                  ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                                  : const Text('انتشار آگهی'),
                            )
                          : FilledButton(
                              onPressed: _busy ? null : _handleNext,
                              child: const Text('مرحله بعد'),
                            ),
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _saveAndExit(BuildContext context) async {
    await context.read<WizardProvider>().saveDraft();
    if (!context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('پیش‌نویس ذخیره شد.')));
    Navigator.of(context).pop(false);
  }
}
