import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/categories.dart';
import '../../../providers/wizard_provider.dart';

class Step1Category extends StatelessWidget {
  const Step1Category({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('چه چیزی را برای اجاره می‌گذاری؟', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        const SizedBox(height: 4),
        Text('دسته‌بندی را انتخاب کنید؛ قالب مشخصات فنی متناسب پیشنهاد می‌شود.',
            style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
        const SizedBox(height: 14),
        GridView.count(
          crossAxisCount: 2,
          mainAxisSpacing: 10,
          crossAxisSpacing: 10,
          childAspectRatio: 1.55,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          children: kCategoryOrder.map((key) {
            final cat = kCategories[key]!;
            final selected = w.categorySlug == cat.slug;
            return InkWell(
              onTap: () => w.selectCategory(cat.slug),
              borderRadius: BorderRadius.circular(16),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 160),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: selected ? scheme.primaryContainer : scheme.surfaceContainerHighest.withValues(alpha: 0.45),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: selected ? scheme.primary : Colors.transparent, width: 1.6),
                ),
                child: Row(
                  children: [
                    Container(
                      width: 46,
                      height: 46,
                      decoration: BoxDecoration(
                        color: selected ? scheme.primary : scheme.surface,
                        borderRadius: BorderRadius.circular(13),
                      ),
                      child: Icon(cat.icon, color: selected ? scheme.onPrimary : scheme.primary, size: 24),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Text(cat.title, style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: scheme.onSurface, height: 1.5)),
                    ),
                    if (selected) Icon(Icons.check_circle_rounded, color: scheme.primary),
                  ],
                ),
              ),
            );
          }).toList(),
        ),
        if (w.categoryInfo != null && w.categoryInfo!.subcategories.isNotEmpty) ...[
          const SizedBox(height: 18),
          const Text('نوع وسیله / زیردسته (اختیاری)', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: w.categoryInfo!.subcategories.map((sub) {
              final selected = w.specs[kSubcategorySpecKey] == sub;
              return ChoiceChip(
                label: Text(sub, style: TextStyle(fontSize: 14.5, fontWeight: selected ? FontWeight.w600 : FontWeight.w400, color: selected ? Colors.white : scheme.onSurfaceVariant)),
                selectedColor: const Color(0xFF0F766E),
                selected: selected,
                onSelected: (v) => w.setSpec(kSubcategorySpecKey, v ? sub : ''),
              );
            }).toList(),
          ),
        ],
        const SizedBox(height: 10),
        Text(
          'دسته «املاک و اجاره» حالت اجاره بلندمدت (ماهانه/سالانه) را هم فعال می‌کند.',
          style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}
