import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../../core/persian_format.dart';
import '../../../providers/wizard_provider.dart';
import '../../../widgets/osm_map.dart';
import '../../../widgets/verified_badge.dart';

class Step7Preview extends StatelessWidget {
  const Step7Preview({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final w = context.watch<WizardProvider>();
    final categoryTitle = w.categoryInfo?.title ?? '—';

    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Text('بازبینی و انتشار', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        const SizedBox(height: 10),

        // ---------- کارت خلاصه ----------
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      radius: 22,
                      backgroundColor: scheme.primaryContainer,
                      child: Icon(w.categoryInfo?.icon ?? Icons.inventory_2_outlined, color: scheme.primary),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(w.title.isEmpty ? 'بدون عنوان' : w.title, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                          Text('دسته: $categoryTitle', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                        ],
                      ),
                    ),
                  ],
                ),
                const Divider(height: 22),
                if (w.brand.isNotEmpty || w.model.isNotEmpty)
                  _kv(context, 'برند / مدل', [w.brand, w.model].where((s) => s.isNotEmpty).join(' — ')),
                if (w.condition != null) _kv(context, 'وضعیت', w.condition!),
                _kv(context, 'توضیحات', w.description.isEmpty ? '—' : w.description),
                if (w.specs.values.any((v) => v.trim().isNotEmpty)) ...[
                  const SizedBox(height: 6),
                  const Text('مشخصات فنی', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                  ...w.specs.entries
                      .where((e) => e.value.trim().isNotEmpty)
                      .map((e) => _kv(context, e.key, e.value)),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // ---------- قیمت ----------
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(children: [Icon(Icons.payments_outlined, size: 18), SizedBox(width: 6), Text('قیمت و ودیعه', style: TextStyle(fontWeight: FontWeight.w700))]),
                const SizedBox(height: 8),
                if (w.isLongTerm) ...[
                  _kv(context, 'اجاره ماهانه', formatToman(w.priceMonthly)),
                  if (w.priceYearly != null) _kv(context, 'اجاره سالانه', formatToman(w.priceYearly)),
                ] else ...[
                  if (w.priceHourly != null) _kv(context, 'اجاره ساعتی', formatToman(w.priceHourly)),
                  if (w.priceDaily != null) _kv(context, 'اجاره روزانه', formatToman(w.priceDaily)),
                  if (w.priceWeekly != null) _kv(context, 'اجاره هفتگی', formatToman(w.priceWeekly)),
                  if (w.priceMonthly != null) _kv(context, 'اجاره ماهانه', formatToman(w.priceMonthly)),
                ],
                _kv(context, 'ودیعه', (w.deposit ?? 0) > 0 ? formatToman(w.deposit) : 'بدون ودیعه'),
                _kv(context, 'حداقل / حداکثر مدت', '${toPersianDigits((w.minDays ?? 1).toString())} / ${toPersianDigits((w.maxDays ?? 30).toString())} روز'),
                if (w.discountPct > 0) _kv(context, 'تخفیف', '٪${toPersianDigits(w.discountPct.toString())}'),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // ---------- موقعیت ----------
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(children: [Icon(Icons.place_outlined, size: 18), SizedBox(width: 6), Text('موقعیت و تحویل', style: TextStyle(fontWeight: FontWeight.w700))]),
                const SizedBox(height: 8),
                _kv(context, 'استان / شهر', [w.province, w.city].whereType<String>().join(' — ')),
                if (w.neighborhood.isNotEmpty) _kv(context, 'محله', w.neighborhood),
                if (w.latitude != null) _kv(context, 'مختصات', '${w.latitude!.toStringAsFixed(4)} ، ${w.longitude!.toStringAsFixed(4)}'),
                _kv(context, 'تحویل حضوری', w.pickupAvailable ? 'دارد' : 'ندارد'),
                _kv(context, 'ارسال', w.deliveryAvailable ? 'دارد${w.deliveryCost != null ? ' — ${formatToman(w.deliveryCost)}' : ''}' : 'ندارد'),
                if (w.latitude != null && w.longitude != null) ...[
                  const SizedBox(height: 8),
                  RouteLinksRow(lat: w.latitude!, lng: w.longitude!),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // ---------- قوانین ----------
        Card(
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(children: [Icon(Icons.gavel_outlined, size: 18), SizedBox(width: 6), Text('قوانین و تضمین', style: TextStyle(fontWeight: FontWeight.w700))]),
                const SizedBox(height: 8),
                _kv(context, 'سیاست لغو', w.cancellationPolicy ?? '—'),
                _kv(context, 'نوع تضمین', w.guaranteeType ?? '—'),
                _kv(context, 'ضریب دیرکرد', '${toPersianDigits(w.lateFeeMultiplier.toStringAsFixed(1))}×'),
                if (w.declaredValue != null) _kv(context, 'ارزش اعلامی', formatToman(w.declaredValue)),
                if (w.requiredDocuments.isNotEmpty) _kv(context, 'مدارک لازم', w.requiredDocuments.join('، ')),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),

        // ---------- تصاویر ----------
        if (w.photos.isNotEmpty)
          Card(
            child: Padding(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const Text('تصاویر', style: TextStyle(fontWeight: FontWeight.w700)),
                      const SizedBox(width: 6),
                      Text('(${toPersianDigits(w.photos.length.toString())} تصویر)', style: TextStyle(color: scheme.onSurfaceVariant, fontSize: 13)),
                    ],
                  ),
                  const SizedBox(height: 8),
                  SizedBox(
                    height: 84,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: w.photos.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 8),
                      itemBuilder: (context, i) => ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: FutureBuilder<Uint8List>(
                          future: w.photos[i].readAsBytes(),
                          builder: (context, snapshot) => snapshot.hasData
                              ? Image.memory(snapshot.data!, width: 110, height: 84, fit: BoxFit.cover)
                              : Container(width: 110, color: scheme.surfaceContainerHighest),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 14),
        const Row(
          children: [
            Icon(Icons.verified_user_outlined, size: 18, color: Color(0xFF10B981)),
            SizedBox(width: 6),
            Expanded(
              child: Text('با انتشار آگهی، «قوانین و مقررات اجاره» را می‌پذیرید. آگهی پس از بررسی مدیر (بین ۱ تا ۲۴ ساعت) منتشر می‌شود.',
                  style: TextStyle(fontSize: 12.5, height: 1.8)),
            ),
          ],
        ),
        const SizedBox(height: 4),
        const VerifiedBadge(size: 14),
      ],
    );
  }

  Widget _kv(BuildContext context, String key, String value) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 110,
            child: Text(key, style: TextStyle(fontSize: 13, color: Theme.of(context).colorScheme.onSurfaceVariant, height: 1.6)),
          ),
          Expanded(child: Text(value, style: const TextStyle(fontSize: 14, height: 1.7))),
        ],
      ),
    );
  }
}
