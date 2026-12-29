import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/categories.dart';
import '../../core/search_city.dart';
import '../../models/listing.dart';
import '../../providers/auth_provider.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../widgets/city_picker_sheet.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/listing_card.dart';
import '../../widgets/listing_row.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/section_header.dart';
import '../listing_detail_screen.dart';
import '../notifications_screen.dart';
import '../search/search_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _queryController = TextEditingController();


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

  Future<void> _openCityPicker() async {
    final market = context.read<MarketplaceProvider>();
    final result = await showCityPicker(context, appliedCities: market.filters.cities);
    if (result == null || !mounted) return;
    market.setCities(result);
  }

  @override
  void dispose() {
    _queryController.dispose();
    super.dispose();
  }

  /// ریل دسته‌ها: اول از دسته‌های واقعی سرور (پاسخ marketplace)، وگرنه فهرست ثابت اپ.
  /// دسته‌ی ناشناخته از سرور نادیده گرفته می‌شود تا با داده‌ی جدید سایت هم نسوزد.
  List<({AppCategory cat, String title})> _railCategories(MarketplaceProvider market) {
    final fromServer = <({AppCategory cat, String title})>[];
    for (final c in market.serverCategories) {
      final appCat = categoryFromSlug(c['id']?.toString());
      if (appCat == null) continue;
      final name = c['name']?.toString();
      fromServer.add((
        cat: appCat,
        title: (name != null && name.isNotEmpty) ? name : kCategories[appCat]!.title,
      ));
    }
    if (fromServer.isNotEmpty) return fromServer;
    return [
      for (final a in kCategoryOrder) (cat: a, title: kCategories[a]!.title),
    ];
  }

  void _openSearch({String? city, String? categorySlug}) {
    final market = context.read<MarketplaceProvider>();
    if (categorySlug != null) market.setCategory(categorySlug);
    if (city != null) market.setCities([city]);
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SearchScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final notifications = context.watch<NotificationsProvider>();
    // بازیابی انتخاب شهر ذخیره‌شده در پروفایل پس از لاگین (هم‌تراز سایت)
    final authUser = context.watch<AuthProvider>().user;
    if (authUser != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        market.initCities(lastSearchCity: authUser.lastSearchCity, profileCity: authUser.city);
      });
    }
    final nearbyListings = market.nearbyListings;
    final newestCount = market.newest.length;
    final firstChunkCount = newestCount > 3 ? 3 : newestCount;
    Widget newestRow(Listing listing, bool showDivider) => Column(
          children: [
            ListingRow(
              listing: listing,
              isFavorite: favorites.isFavorite(listing.id),
              onToggleFavorite: () => favorites.toggle(listing.id),
              onTap: () => _openDetail(listing),
            ),
            if (showDivider)
              Divider(
                height: 1,
                indent: 16,
                endIndent: 16,
                color: scheme.outlineVariant.withValues(alpha: 0.5),
              ),
          ],
        );

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            // ---------- نوار بالا و جستجو (ثابت در بالای صفحه) ----------
            const Padding(
              padding: EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Row(
                children: [
                  Text('اجاره', style: TextStyle(fontSize: 26, fontWeight: FontWeight.w900, color: Color(0xFF0F766E))),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 6, 16, 8),
              child: Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _queryController,
                      textInputAction: TextInputAction.search,
                      onSubmitted: (v) {
                        market.setQuery(v);
                        _openSearch();
                      },
                      decoration: InputDecoration(
                        hintText: 'جستجوی آگهی، کالا یا شهر…',
                        prefixIcon: const Icon(Icons.search),
                        suffixIcon: _queryController.text.isNotEmpty
                            ? IconButton(icon: const Icon(Icons.clear), onPressed: () { _queryController.clear(); market.setQuery(''); })
                            : null,
                        isDense: true,
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Material(
                    color: scheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(14),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                        child: Badge(
                          isLabelVisible: notifications.unreadCount > 0,
                          label: Text(notifications.unreadCount.toString()),
                          child: const Icon(Icons.notifications_none_rounded),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: RefreshIndicator(
                onRefresh: () async {
                  await market.load(refresh: true);
                  await notifications.load();
                },
                child: CustomScrollView(
                  slivers: [
              // ---------- انتخاب موقعیت (مخفی‌شونده هنگام اسکرول به پایین) ----------
              SliverAppBar(
                floating: true,
                snap: true,
                pinned: false,
                automaticallyImplyLeading: false,
                backgroundColor: Theme.of(context).scaffoldBackgroundColor,
                surfaceTintColor: Colors.transparent,
                elevation: 0,
                scrolledUnderElevation: 0,
                toolbarHeight: 68,
                titleSpacing: 16,
                title: Material(
                  color: scheme.primaryContainer.withValues(alpha: 0.32),
                  borderRadius: BorderRadius.circular(14),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(14),
                    onTap: _openCityPicker,
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: scheme.primary.withValues(alpha: 0.2)),
                      ),
                      child: Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(6),
                            decoration: BoxDecoration(
                              color: scheme.primary.withValues(alpha: 0.12),
                              shape: BoxShape.circle,
                            ),
                            child: Icon(Icons.location_on_rounded, size: 18, color: scheme.primary),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: Text(
                              citySelectionLabel(market.filters.cities),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: scheme.primary),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              // ---------- دسته‌بندی‌ها ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 14),
                  child: SizedBox(
                    height: 100, // فضای کافی برای متن دولاینی دسته‌ها با فونت بزرگ‌تر
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: _railCategories(market).length,
                      separatorBuilder: (_, __) => const SizedBox(width: 14),
                      itemBuilder: (context, i) {
                        final rail = _railCategories(market)[i];
                        final cat = rail.cat;
                        return InkWell(
                          onTap: () => _openSearch(categorySlug: kCategories[cat]!.slug),
                          borderRadius: BorderRadius.circular(14),
                          child: SizedBox(
                            width: 74,
                            child: Column(
                              children: [
                                Container(
                                  width: 54,
                                  height: 54,
                                  decoration: BoxDecoration(
                                    color: scheme.surfaceContainerHighest,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: Icon(kCategories[cat]!.icon, color: scheme.primary, size: 26),
                                ),
                                const SizedBox(height: 5),
                                Text(rail.title,
                                    maxLines: 2,
                                    textAlign: TextAlign.center,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 11.5, height: 1.4)),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ),
              ),
              // ---------- آگهی‌های ویژه ----------
              if (market.featured.isNotEmpty) ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
                    child: SectionHeader(title: 'آگهی‌های ویژه و نردبان', actionLabel: 'همه', onAction: _openSearch),
                  ),
                ),
                SliverToBoxAdapter(
                  child: SizedBox(
                    height: 310,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: market.featured.length,
                      separatorBuilder: (_, __) => const SizedBox(width: 12),
                      itemBuilder: (context, i) {
                        final listing = market.featured[i];
                        return ListingCard(
                          listing: listing,
                          horizontal: true,
                          isFavorite: favorites.isFavorite(listing.id),
                          onToggleFavorite: () => favorites.toggle(listing.id),
                          onTap: () => _openDetail(listing),
                        );
                      },
                    ),
                  ),
                ),
              ],
              // ---------- فهرست آگهی‌ها (کاروسل همسایه‌ها در وسط فهرست) ----------
              if (market.loading && market.all.isEmpty)
                const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: LoadingSkeleton(count: 2)))
              else if (market.error != null && market.all.isEmpty)
                SliverToBoxAdapter(child: ErrorView(message: market.error!, onRetry: () => market.load(refresh: true)))
              else if (market.newest.isEmpty)
                const SliverToBoxAdapter(child: EmptyState(title: 'هنوز آگهی فعالی ثبت نشده است', subtitle: 'اولین نفری باشید که آگهی ثبت می‌کند!'))
              else ...[
                SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, i) => newestRow(market.newest[i], i < newestCount - 1),
                    childCount: firstChunkCount,
                  ),
                ),
                if (nearbyListings.isNotEmpty) ...[
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(16, 20, 16, 8),
                      child: SectionHeader(title: 'آگهی‌های شهرهای همجوار'),
                    ),
                  ),
                  SliverToBoxAdapter(
                    child: SizedBox(
                      height: 310,
                      child: ListView.separated(
                        scrollDirection: Axis.horizontal,
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        itemCount: nearbyListings.length,
                        separatorBuilder: (_, __) => const SizedBox(width: 12),
                        itemBuilder: (context, i) {
                          final listing = nearbyListings[i];
                          return ListingCard(
                            listing: listing,
                            horizontal: true,
                            isFavorite: favorites.isFavorite(listing.id),
                            onToggleFavorite: () => favorites.toggle(listing.id),
                            onTap: () => _openDetail(listing),
                          );
                        },
                      ),
                    ),
                  ),
                ],
                if (newestCount > firstChunkCount)
                  SliverList(
                    delegate: SliverChildBuilderDelegate(
                      (context, i) {
                        final overall = firstChunkCount + i;
                        return newestRow(market.newest[overall], overall < newestCount - 1);
                      },
                      childCount: newestCount - firstChunkCount,
                    ),
                  ),
              ],
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _openDetail(Listing listing) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: listing)));
  }
}

