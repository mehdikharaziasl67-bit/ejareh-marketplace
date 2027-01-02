import 'package:flutter/material.dart';

import '../core/persian_format.dart';
import '../models/listing.dart';
import 'app_image.dart';
import 'verified_badge.dart';

class ListingCard extends StatelessWidget {
  final Listing listing;
  final bool isFavorite;
  final VoidCallback onTap;
  final VoidCallback? onToggleFavorite;
  final bool horizontal; // حالت ریل افقی (عرض ثابت)

  const ListingCard({
    super.key,
    required this.listing,
    this.isFavorite = false,
    required this.onTap,
    this.onToggleFavorite,
    this.horizontal = false,
  });

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final card = Material(
      color: Theme.of(context).cardTheme.color ?? scheme.surface,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.6)),
      ),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            _ImageSection(listing: listing, isFavorite: isFavorite, onToggleFavorite: onToggleFavorite),
            Padding(
              padding: const EdgeInsets.all(10),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    listing.title,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                  if (_promotionBadges.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Wrap(spacing: 4, runSpacing: 4, children: _promotionBadges),
                  ],
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          _priceLine(),
                          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: scheme.primary),
                        ),
                      ),
                      if (listing.discountPct > 0)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                          decoration: BoxDecoration(color: const Color(0xFFF43F5E).withValues(alpha: 0.12), borderRadius: BorderRadius.circular(999)),
                          child: Text('٪${toPersianDigits(listing.discountPct.toString())} تخفیف',
                              style: const TextStyle(fontSize: 12, color: Color(0xFFF43F5E), fontWeight: FontWeight.w600)),
                        ),
                    ],
                  ),
                  if (listing.deposit != null && listing.deposit! > 0)
                    Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text('ودیعه: ${formatToman(listing.deposit)}',
                          style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                    ),
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(Icons.location_on_outlined, size: 12, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 2),
                      Expanded(
                        child: Text(
                          [listing.province, listing.city, listing.neighborhood].whereType<String>().where((s) => s.isNotEmpty).join('، '),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant),
                        ),
                      ),
                      if (listing.ownerVerified) const VerifiedBadge(compact: true),
                    ],
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
    if (horizontal) {
      return SizedBox(width: 220, child: card);
    }
    return card;
  }

  /// نشان‌های تبلیغاتی — هم‌تراز وب: پله (کهربایی)، نردبان ۲۴ ساعته (فیروزه‌ای)، فوری (صورتی)
  List<Widget> get _promotionBadges {
    final badges = <Widget>[];
    // نشان‌های توپر هم‌تراز سایت (متن سفید روی رنگ)
    Widget badge(IconData icon, String text, Color color) => Container(
          padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(999),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, size: 10, color: Colors.white),
              const SizedBox(width: 3),
              Text(text, style: const TextStyle(fontSize: 12, color: Colors.white, fontWeight: FontWeight.w600)),
            ],
          ),
        );
    if (listing.isPelle) badges.add(badge(Icons.push_pin_outlined, 'پله', const Color(0xFFF59E0B))); // amber-500 سایت
    final ladderedAt = listing.ladderedAt;
    final ladderActive = listing.isLadder && ladderedAt != null && DateTime.now().difference(ladderedAt).inHours < 24;
    if (ladderActive) badges.add(badge(Icons.trending_up_rounded, 'نردبان', const Color(0xFF0D9488))); // teal-600 سایت
    if (listing.isUrgent) badges.add(badge(Icons.bolt_rounded, 'فوری', const Color(0xFFE11D48)));
    return badges;
  }

  String _priceLine() {
    final parts = <String>[];
    if (listing.isLongTerm) {
      parts.add('${formatToman(listing.priceMonthly)} / ماه');
      return parts.first;
    }
    if (listing.priceHourly != null) return '${formatToman(listing.priceHourly)} / ساعت';
    if (listing.priceDaily != null) return '${formatToman(listing.priceDaily)} / روز';
    if (listing.priceWeekly != null) return '${formatToman(listing.priceWeekly)} / هفته';
    if (listing.priceMonthly != null) return '${formatToman(listing.priceMonthly)} / ماه';
    return 'قیمت توافقی';
  }
}

class _ImageSection extends StatelessWidget {
  final Listing listing;
  final bool isFavorite;
  final VoidCallback? onToggleFavorite;

  const _ImageSection({required this.listing, required this.isFavorite, this.onToggleFavorite});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Stack(
      children: [
        AspectRatio(
          aspectRatio: 4 / 3,
          child: listing.images.isEmpty
              ? _fallback(scheme)
              : AppImage(
                  imageUrl: listing.images.first,
                  fit: BoxFit.cover,
                  width: double.infinity,
                ),
        ),
        if (onToggleFavorite != null)
          Positioned(
            top: 6,
            left: 6,
            child: Material(
              color: Colors.black.withValues(alpha: 0.35),
              shape: const CircleBorder(),
              child: IconButton(
                iconSize: 20,
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 36, minHeight: 36),
                icon: Icon(isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                    color: isFavorite ? const Color(0xFFFB7185) : Colors.white),
                onPressed: onToggleFavorite,
              ),
            ),
          ),
      ],
    );
  }

  Widget _fallback(ColorScheme scheme) => Container(
        color: scheme.surfaceContainerHighest,
        child: Center(child: Icon(Icons.image_outlined, size: 40, color: scheme.outline)),
      );
}
