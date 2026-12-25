import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/listing_card.dart';
import '../listing_detail_screen.dart';

class TabFavorites extends StatelessWidget {
  const TabFavorites({super.key});

  @override
  Widget build(BuildContext context) {
    final favorites = context.watch<FavoritesProvider>();
    final market = context.watch<MarketplaceProvider>();

    final favoriteListings = market.all.where((l) => favorites.ids.contains(l.id)).toList();

    if (favoriteListings.isEmpty) {
      return const EmptyState(
        icon: Icons.favorite_border_rounded,
        title: 'علاقه‌مندی‌ای ندارید',
        subtitle: 'با زدن آیکون قلب روی آگهی‌ها، آن‌ها را اینجا ذخیره کنید.',
      );
    }

    return GridView.builder(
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
    );
  }
}
