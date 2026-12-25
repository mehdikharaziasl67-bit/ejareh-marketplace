import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../../core/persian_format.dart';
import '../../../providers/billing_provider.dart';
import '../../../providers/wizard_provider.dart';
import '../../../widgets/currency_field.dart';

class Step4Pricing extends StatefulWidget {
  const Step4Pricing({super.key});

  @override
  State<Step4Pricing> createState() => _Step4PricingState();
}

class _Step4PricingState extends State<Step4Pricing> {
  late final TextEditingController _minDays;
  late final TextEditingController _maxDays;
  late final TextEditingController _discount;

  @override
  void initState() {
    super.initState();
    final w = context.read<WizardProvider>();
    _minDays = TextEditingController(text: w.minDays?.toString() ?? '1');
    _maxDays = TextEditingController(text: w.maxDays?.toString() ?? '30');
    _discount = TextEditingController(text: w.discountPct.toString());
    // بارگذاری پیش‌نمایش هزینه ثبت آگهی در صورت نبودن
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (context.read<BillingProvider>().listingFeePreview == null) {
        context.read<BillingProvider>().load();
      }
    });
  }

  @override
  void dispose() {
    _minDays.dispose();
    _maxDays.dispose();
    _discount.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    final billing = context.watch<BillingProvider>();
    final isRealEstate = w.categorySlug == 'real-estate';
    final fee = billing.listingFeePreview ?? 50000;

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('قیمت و ودیعه', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        const SizedBox(height: 2),
        Text('قیمت‌ها را وارد کنید؛ اعداد با ارقام فارسی نمایش داده می‌شوند.', style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 12),

        if (isRealEstate) ...[
          Card(
            child: SwitchListTile(
              title: const Text('اجاره بلندمدت املاک', style: TextStyle(fontSize: 13.5)),
              subtitle: const Text('اجاره ماهانه/سالانه به جای اجاره روزانه اقلام مصرفی', style: TextStyle(fontSize: 10.5)),
              value: w.isLongTerm,
              onChanged: w.setLongTerm,
              secondary: const Icon(Icons.home_work_outlined),
            ),
          ),
          const SizedBox(height: 12),
        ],

        if (w.isLongTerm) ...[
          CurrencyField(label: 'اجاره ماهانه *', initialValue: w.priceMonthly, onChanged: w.setPriceMonthly),
          const SizedBox(height: 10),
          CurrencyField(label: 'اجاره سالانه', hint: 'اختیاری', initialValue: w.priceYearly, onChanged: w.setPriceYearly),
          const SizedBox(height: 10),
          CurrencyField(label: 'ودیعه (پول پیش)', hint: 'اختیاری', suffix: 'تومان', initialValue: w.deposit, onChanged: w.setDeposit),
        ] else ...[
          CurrencyField(label: 'قیمت اجاره روزانه', initialValue: w.priceDaily, onChanged: w.setPriceDaily),
          const SizedBox(height: 10),
          CurrencyField(label: 'قیمت اجاره هفتگی', hint: 'اختیاری', initialValue: w.priceWeekly, onChanged: w.setPriceWeekly),
          const SizedBox(height: 10),
          CurrencyField(label: 'قیمت اجاره ماهانه', hint: 'اختیاری', initialValue: w.priceMonthly, onChanged: w.setPriceMonthly),
          const SizedBox(height: 10),
          CurrencyField(label: 'ودیعه / ضمانت نقدی', hint: 'اختیاری', initialValue: w.deposit, onChanged: w.setDeposit),
        ],

        const SizedBox(height: 14),
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _minDays,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
                onChanged: (v) => w.setMinDays(parsePersianNumber(v)),
                decoration: const InputDecoration(labelText: 'حداقل مدت (روز)', isDense: true),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _maxDays,
                keyboardType: TextInputType.number,
                inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(4)],
                onChanged: (v) => w.setMaxDays(parsePersianNumber(v)),
                decoration: const InputDecoration(labelText: 'حداکثر مدت (روز)', isDense: true),
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        TextField(
          controller: _discount,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(2)],
          onChanged: (v) => w.setDiscountPct(parsePersianNumber(v) ?? 0),
          decoration: const InputDecoration(labelText: 'درصد تخفیف برای اجاره طولانی', suffixText: '٪', isDense: true),
        ),

        const SizedBox(height: 16),
        // ---------- پیش‌نمایش هزینه ثبت ----------
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: scheme.primaryContainer.withValues(alpha: 0.4),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: scheme.primary.withValues(alpha: 0.35)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(Icons.receipt_long_outlined, size: 18, color: scheme.primary),
                  const SizedBox(width: 6),
                  const Text('پیش‌نمایش هزینه ثبت آگهی', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                ],
              ),
              const SizedBox(height: 8),
              _line('هزینه ثبت آگهی در دسته‌ی «${w.categoryInfo?.title ?? 'عمومی'}»', formatToman(fee)),
              _line('کمیسیون اجاره‌گیرنده از مالک', '۰٪'),
              const Divider(height: 14),
              _line('مبلغ قابل پرداخت پس از انتشار', formatToman(fee), bold: true),
              const SizedBox(height: 6),
              Text(
                'پس از ثبت، آگهی بین ۱ تا ۲۴ ساعت بررسی می‌شود و پس از تایید مدیر، در سایت نمایش داده می‌شود.',
                style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant, height: 1.8),
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _line(String label, String value, {bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(child: Text(label, style: TextStyle(fontSize: 11.5, color: bold ? null : null))),
          Text(value, style: TextStyle(fontSize: 11.5, fontWeight: bold ? FontWeight.w800 : FontWeight.w600, color: bold ? const Color(0xFF0F766E) : null)),
        ],
      ),
    );
  }
}
