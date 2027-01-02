import 'package:flutter/material.dart';

import '../core/persian_format.dart';
import '../models/listing.dart';
import 'app_image.dart';

/// ردیف تک‌ستونه‌ی آگهی (صفحه اصلی و نتایج جستجو):
/// جزئیات در سمت راست و تصویر ۱۳۰×۱۳۰ در سمت چپ.
class ListingRow extends StatelessWidget {
  final Listing listing;
  final bool isFavorite;
  final VoidCallback onToggleFavorite;
  final VoidCallback onTap;

  const ListingRow({
    super.key,
    required this.listing,
    required this.isFavorite,
    required this.onToggleFavorite,
    required this.onTap,
  });

  String _priceText() {
    if (listing.priceHourly != null && listing.priceHourly! > 0) {
      return 'اجاره ساعتی: ${formatToman(listing.priceHourly!)}';
    }
    if (listing.priceDaily != null && listing.priceDaily! > 0) {
      return 'اجاره روزانه: ${formatToman(listing.priceDaily!)}';
    }
    if (listing.priceMonthly != null && listing.priceMonthly! > 0) {
      return 'اجاره ماهانه: ${formatToman(listing.priceMonthly!)}';
    }
    if (listing.priceWeekly != null && listing.priceWeekly! > 0) {
      return 'اجاره هفتگی: ${formatToman(listing.priceWeekly!)}';
    }
    if (listing.priceYearly != null && listing.priceYearly! > 0) {
      return 'اجاره سالانه: ${formatToman(listing.priceYearly!)}';
    }
    return 'توافقی';
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final cover = listing.images.isNotEmpty ? listing.images.first : null;
    final location = [listing.province, listing.city, listing.neighborhood]
        .whereType<String>()
        .where((s) => s.isNotEmpty)
        .join('، ');

    return InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // در RTL اولین فرزند در سمت راست نمایش داده می‌شود (جزئیات)
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    listing.title,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 17.5, fontWeight: FontWeight.w700, height: 1.45),
                  ),
                  const SizedBox(height: 7),
                  Text(
                    _priceText(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 16.5, fontWeight: FontWeight.w700, color: scheme.primary),
                  ),
                  if ((listing.deposit ?? 0) > 0) ...[
                    const SizedBox(height: 4),
                    Text(
                      'ودیعه: ${formatToman(listing.deposit)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: scheme.onSurfaceVariant),
                    ),
                  ],
                  const SizedBox(height: 7),
                  Row(
                    children: [
                      Icon(Icons.location_on_outlined, size: 15, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 14.5, color: scheme.onSurfaceVariant),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            // دومین فرزند در RTL در سمت چپ نمایش داده می‌شود (تصویر ۱۳۰×۱۳۰)
            Stack(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(16),
                  child: SizedBox(
                    width: 130,
                    height: 130,
                    child: cover != null && cover.isNotEmpty
                        ? AppImage(imageUrl: cover, width: 130, height: 130, fit: BoxFit.cover)
                        : Container(
                            color: scheme.surfaceContainerHighest,
                            child: Icon(Icons.image_outlined, color: scheme.onSurfaceVariant, size: 30),
                          ),
                  ),
                ),
                Positioned(
                  top: 6,
                  left: 6,
                  child: InkWell(
                    onTap: onToggleFavorite,
                    child: Container(
                      padding: const EdgeInsets.all(6),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.45),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                        size: 18,
                        color: isFavorite ? const Color(0xFFF43F5E) : Colors.white,
                      ),
                    ),
                  ),
                ),
                // نشان امتیاز مالک (پایین چپ تصویر)
                if (listing.ownerRating > 0)
                  Positioned(
                    bottom: 6,
                    left: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.star_rounded, size: 11, color: Color(0xFFFB923C)),
                          const SizedBox(width: 3),
                          Text(
                            toPersianDigits(listing.ownerRating.toStringAsFixed(1)).replaceAll('.', '٫'),
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white),
                          ),
                        ],
                      ),
                    ),
                  ),
                // نشان تعداد عکس (پایین راست تصویر)
                if (listing.images.length > 1)
                  Positioned(
                    bottom: 6,
                    right: 6,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.55),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.photo_camera_outlined, size: 11, color: Colors.white),
                          const SizedBox(width: 3),
                          Text(
                            toPersianDigits(listing.images.length.toString()),
                            style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.white),
                          ),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
