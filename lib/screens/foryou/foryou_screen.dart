import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/persian_format.dart';
import '../../models/listing.dart';
import '../../providers/auth_provider.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../widgets/avatar_initial.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/listing_card.dart';
import '../../widgets/listing_row.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';
import '../listing_detail_screen.dart';

/// صفحه «برای شما»: پیشنهادهای مخصوص کاربر اجاره‌گیرنده بر اساس شهر انتخابی
/// و پربازدیدترین/محبوب‌ترین آگهی‌ها و فروشگاه‌های اطراف.
class ForYouScreen extends StatefulWidget {
  const ForYouScreen({super.key});

  @override
  State<ForYouScreen> createState() => _ForYouScreenState();
}

class _ForYouScreenState extends State<ForYouScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted) return;
      final market = context.read<MarketplaceProvider>();
      final user = context.read<AuthProvider>().user;
      await market.initCities(lastSearchCity: user?.lastSearchCity, profileCity: user?.city);
      if (!mounted) return;
      if (market.all.isEmpty && !market.loading) market.load();
    });
  }

  List<Listing> _active(MarketplaceProvider m) => m.all.where((l) => l.status == 'active').toList();

  List<Listing> _byViews(List<Listing> xs) => [...xs]..sort((a, b) => b.views.compareTo(a.views));

  List<Listing> _byNewest(List<Listing> xs) =>
      [...xs]..sort((a, b) => (b.createdAt ?? DateTime(2000)).compareTo(a.createdAt ?? DateTime(2000)));

  List<_OwnerInfo> _owners(List<Listing> items) {
    final map = <String, _OwnerInfo>{};
    for (final l in items) {
      final name = l.ownerName.trim();
      if (name.isEmpty) continue;
      final cur = map[name];
      if (cur == null) {
        map[name] = _OwnerInfo(name: name, city: l.city, count: 1, ownerId: l.ownerId);
      } else {
        cur.count++;
      }
    }
    final out = map.values.toList()..sort((a, b) => b.count.compareTo(a.count));
    return out.take(12).toList();
  }

  void _openDetail(Listing l) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: l)));
  }

  void _openOwner(_OwnerInfo o) {
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => _OwnerListingsScreen(ownerName: o.name, ownerId: o.ownerId, city: o.city)),
    );
  }

  Widget _ownerTile(_OwnerInfo o) {
    return SizedBox(
      width: 150,
      child: Material(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(16),
        child: InkWell(
          borderRadius: BorderRadius.circular(16),
          onTap: () => _openOwner(o),
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 10),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                AvatarInitial(name: o.name, radius: 24),
                const SizedBox(height: 8),
                Text(o.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
                const SizedBox(height: 3),
                Text('${toPersianDigits(o.count.toString())} آگهی • ${o.city}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 11.5)),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final authUser = context.watch<AuthProvider>().user;

    final active = _active(market);
    final cities = market.filters.cities;
    final primaryCity = cities.isNotEmpty ? cities.first : (authUser?.city ?? 'ایران');
    final inCity = primaryCity == 'ایران' ? active : active.where((l) => l.city == primaryCity).toList();
    final aroundYou = _byNewest(inCity).take(10).toList();
    final mostInCity = _byViews(inCity).take(10).toList();
    final popular = _byViews(active).take(10).toList();
    final owners = _owners(inCity.isNotEmpty ? inCity : active);

    Widget listingRow(Listing l) => ListingRow(
          listing: l,
          isFavorite: favorites.isFavorite(l.id),
          onToggleFavorite: () => favorites.toggle(l.id),
          onTap: () => _openDetail(l),
        );

    Widget sectionHeader(String title) => SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
            child: SectionHeader(title: title),
          ),
        );

    Widget cardsRow(List<Listing> items) => SliverToBoxAdapter(
          child: SizedBox(
            height: 310,
            child: ListView.separated(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: items.length,
              separatorBuilder: (_, __) => const SizedBox(width: 12),
              itemBuilder: (context, i) {
                final l = items[i];
                return ListingCard(
                  listing: l,
                  horizontal: true,
                  isFavorite: favorites.isFavorite(l.id),
                  onToggleFavorite: () => favorites.toggle(l.id),
                  onTap: () => _openDetail(l),
                );
              },
            ),
          ),
        );

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => market.load(refresh: true),
          child: CustomScrollView(
            slivers: [
              // ---------- سربرگ ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 6),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text('برای شما', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
                      const SizedBox(height: 4),
                      Text('پیشنهادهای اجاره بر اساس شهر «$primaryCity» و محبوب‌ترین آگهی‌ها',
                          style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                    ],
                  ),
                ),
              ),
              if (market.loading && market.all.isEmpty)
                const SliverToBoxAdapter(
                    child: Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: LoadingSkeleton(count: 3)))
              else if (active.isEmpty)
                const SliverToBoxAdapter(
                    child: EmptyState(
                        title: 'فعلاً پیشنهادی برای نمایش نیست',
                        subtitle: 'با انتخاب شهر در صفحه اصلی، پیشنهادهای نزدیک‌تری می‌بینید.'))
              else ...[
                // ---------- اطراف شما ----------
                if (aroundYou.isNotEmpty) ...[
                  sectionHeader('اطراف شما'),
                  cardsRow(aroundYou),
                ],
                // ---------- بیشترین اجاره در شهر انتخابی ----------
                if (mostInCity.isNotEmpty) ...[
                  sectionHeader('بیشترین اجاره در $primaryCity'),
                  SliverList(
                    delegate: SliverChildBuilderDelegate(
                      (context, i) {
                        final l = mostInCity[i];
                        return Column(
                          children: [
                            listingRow(l),
                            if (i < mostInCity.length - 1)
                              Divider(
                                  height: 1,
                                  indent: 16,
                                  endIndent: 16,
                                  color: scheme.outlineVariant.withValues(alpha: 0.5)),
                          ],
                        );
                      },
                      childCount: mostInCity.length,
                    ),
                  ),
                ],
                // ---------- محبوب‌ترین اجاره‌ها ----------
                if (popular.isNotEmpty) ...[
                  sectionHeader('محبوب‌ترین اجاره‌ها'),
                  cardsRow(popular),
                ],
                // ---------- بنگاه‌ها و فروشگاه‌های اطراف ----------
                if (owners.isNotEmpty) ...[
                  sectionHeader('بنگاه‌ها و فروشگاه‌های اطراف'),
                  SliverToBoxAdapter(
                    child: SizedBox(
                      height: 128,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        itemCount: owners.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 12),
                        itemBuilder: (context, i) => _ownerTile(owners[i]),
                      ),
                    ),
                  ),
                ],
              ],
              const SliverToBoxAdapter(child: SizedBox(height: 96)),
            ],
          ),
        ),
      ),
    );
  }
}

class _OwnerInfo {
  final String name;
  final String city;
  final String? ownerId;
  int count;
  _OwnerInfo({required this.name, required this.city, required this.count, this.ownerId});
}

/// فهرست آگهی‌های یک بنگاه/فروشگاه
class _OwnerListingsScreen extends StatelessWidget {
  final String ownerName;
  final String? ownerId;
  final String city;

  const _OwnerListingsScreen({required this.ownerName, this.ownerId, required this.city});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final items = market.all
        .where((l) =>
            l.status == 'active' &&
            ((ownerId != null && ownerId!.isNotEmpty && l.ownerId == ownerId) || l.ownerName == ownerName))
        .toList();

    return Scaffold(
      appBar: AppBar(title: Text(ownerName)),
      body: items.isEmpty
          ? const EmptyState(title: 'آگهی فعالی از این فروشگاه نیست', subtitle: 'بعداً دوباره بررسی کنید.')
          : ListView.separated(
              padding: const EdgeInsets.symmetric(vertical: 8),
              itemCount: items.length,
              separatorBuilder: (_, __) =>
                  Divider(height: 1, indent: 16, endIndent: 16, color: scheme.outlineVariant.withValues(alpha: 0.5)),
              itemBuilder: (context, i) {
                final l = items[i];
                return ListingRow(
                  listing: l,
                  isFavorite: favorites.isFavorite(l.id),
                  onToggleFavorite: () => favorites.toggle(l.id),
                  onTap: () => Navigator.of(context)
                      .push(MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: l))),
                );
              },
            ),
    );
  }
}
