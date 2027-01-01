import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/categories.dart';
import '../../../providers/wizard_provider.dart';
import '../../../widgets/currency_field.dart';

class Step6Rules extends StatelessWidget {
  const Step6Rules({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('قوانین اجاره و تضمین', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        const SizedBox(height: 2),
        Text('شرایط اجاره را شفاف کنید تا اختلاف کاهش یابد.', style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 14),

        DropdownButtonFormField<String>(
          initialValue: w.cancellationPolicy,
          decoration: const InputDecoration(labelText: 'سیاست لغو رزرو *'),
          items: kCancellationPolicies.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 14)))).toList(),
          onChanged: w.setCancellationPolicy,
        ),
        const SizedBox(height: 12),
        DropdownButtonFormField<String>(
          initialValue: w.guaranteeType,
          decoration: const InputDecoration(labelText: 'نوع تضمین *'),
          items: kGuaranteeTypes.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 14)))).toList(),
          onChanged: w.setGuaranteeType,
        ),
        const SizedBox(height: 14),

        const Text('ضریب دیرکرد (جریمه روزانه)', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        SegmentedButton<double>(
          segments: const [
            ButtonSegment(value: 1.0, label: Text('۱×')),
            ButtonSegment(value: 1.5, label: Text('۱٫۵×')),
            ButtonSegment(value: 2.0, label: Text('۲×')),
            ButtonSegment(value: 3.0, label: Text('۳×')),
          ],
          selected: {w.lateFeeMultiplier},
          onSelectionChanged: (s) => w.setLateFeeMultiplier(s.first),
        ),
        const SizedBox(height: 4),
        Text('جریمه دیرکرد = ضریب × اجاره روزانه، برای هر روز تأخیر.', style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 14),

        CurrencyField(
          label: 'ارزش اعلامی کالا',
          hint: 'اختیاری — سقف مسئولیت مالک',
          initialValue: w.declaredValue,
          onChanged: w.setDeclaredValue,
        ),
        const SizedBox(height: 14),

        const Text('مدارک مورد نیاز از اجاره‌گیرنده', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
        const SizedBox(height: 6),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: kRequiredDocOptions
              .map((doc) {
                final sel = w.requiredDocuments.contains(doc);
                return FilterChip(
                  label: Text(doc, style: TextStyle(fontSize: 13, fontWeight: sel ? FontWeight.w600 : FontWeight.w400, color: sel ? scheme.onPrimary : scheme.onSurfaceVariant)),
                  selectedColor: scheme.primary,
                  selected: sel,
                  onSelected: (_) => w.toggleRequiredDocument(doc),
                );
              })
              .toList(),
        ),
      ],
    );
  }
}
