import 'json_helpers.dart';
import 'listing.dart';

/// پاسخ GET /api/marketplace
class MarketplaceData {
  final List<Listing> listings;
  final List<Map<String, dynamic>> owners;
  final List<Map<String, dynamic>> categories;

  const MarketplaceData({
    this.listings = const [],
    this.owners = const [],
    this.categories = const [],
  });

  factory MarketplaceData.fromJson(dynamic json) {
    final m = asMap(json);
    final rawListings = asList(m['listings'] ?? m['items']);
    final rawOwners = asList(m['owners']);
    final rawCategories = asList(m['categories']);
    return MarketplaceData(
      listings: rawListings
          .map((e) => Listing.fromJson(asMap(e)))
          .toList(),
      owners: rawOwners.map(asMap).toList(),
      categories: rawCategories.map(asMap).toList(),
    );
  }

  MarketplaceData copyWith({List<Listing>? listings}) => MarketplaceData(
        listings: listings ?? this.listings,
        owners: owners,
        categories: categories,
      );
}
