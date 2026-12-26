import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../api/ejareh_api.dart';
import '../../models/listing.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/listing_card.dart';
import '../listing_detail_screen.dart';

class TabFavorites extends StatefulWidget {
  const TabFavorites({super.key});

  @override
  State<TabFavorites> createState() => _TabFavoritesState();
}

class _TabFavoritesState extends State<TabFavorites> {
  List<Listing> _fetched = const [];
  String? _fetchedKey;
  String? _loadingKey;

  /// بارگذاری آگهی‌های علاقه‌مند از سرور با پارامتر ids —
  /// تا آگهی‌هایی که در صفحه جاری بازار نیستند هم نمایش داده شوند.
  Future<void> _load(Set<String> ids) async {
    final key = ids.join(',');
    if (_loadingKey == key) return;
    _loadingKey = key;
    try {
      final data = await context.read<EjarehApi>().getMarketplace(ids: ids.toList());
      if (!mounted) return;
      setState(() {
        _fetched = data.listings.where((l) => ids.contains(l.id)).toList();
        _fetchedKey = key;
      });
    } catch (_) {
      if (!mounted) return;
      // در خطا، فیلتر محلی لیست بازار در build استفاده می‌شود
      setState(() => _fetchedKey = key);
    } finally {
      _loadingKey = null;
    }
  }

  @override
  Widget build(BuildContext context) {
    final favorites = context.watch<FavoritesProvider>();
    final market = context.watch<MarketplaceProvider>();
    final key = favorites.ids.join(',');

    if (_fetchedKey != key && favorites.ids.isNotEmpty) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) _load(favorites.ids);
      });
    }

    final List<Listing> favoriteListings = _fetchedKey == key && _fetched.isNotEmpty
        ? _fetched
        : market.all.where((l) => favorites.ids.contains(l.id)).toList();

    if (favorites.ids.isEmpty) {
      return const EmptyState(
        icon: Icons.favorite_border_rounded,
        title: 'علاقه‌مندی‌ای ندارید',
        subtitle: 'با زدن آیکون قلب روی آگهی‌ها، آن‌ها را اینجا ذخیره کنید.',
      );
    }

    if (favoriteListings.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    return RefreshIndicator(
      onRefresh: () => _load(favorites.ids),
      child: GridView.builder(
        padding: const EdgeInsets.all(14),
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 2,
          childAspectRatio: 0.6,
          crossAxisSpacing: 10,
          mainAxisSpacing: 10,
        ),
        itemCount: favoriteListings.length,
        itemBuilder: (context, i) {
          final listing = favoriteListings[i];
          return ListingCard(
            listing: listing,
            isFavorite: true,
            onToggleFavorite: () => favorites.toggle(listing.id),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: listing))),
          );
        },
      ),
    );
  }
}
