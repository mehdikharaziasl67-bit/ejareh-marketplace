import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/categories.dart';
import '../../core/iran_locations.dart';
import '../../models/listing.dart';
import '../../models/app_settings.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../providers/theme_provider.dart';
import '../../api/ejareh_api.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/listing_card.dart';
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
  List<CmsGuide>? _guides;

  static const _fallbackGuides = [
    CmsGuide(id: 'g1', title: 'چطور آگهی مطمئن پیدا کنم؟', summary: 'همیشه مالک احرازشده انتخاب کنید و قبل از تحویل، کالا را بررسی کنید.'),
    CmsGuide(id: 'g2', title: 'ودیعه و امنیت پرداخت', summary: 'مبلغ ودیعه را فقط پس از تحویل و کنترل کالا پرداخت کنید.'),
    CmsGuide(id: 'g3', title: 'لغو رزرو چه قوانین دارد؟', summary: 'سیاست لغو هر آگهی توسط مالک تعیین می‌شود؛ قبل از رزرو بخوانید.'),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final market = context.read<MarketplaceProvider>();
      if (market.all.isEmpty && !market.loading) market.load();
    });
    _loadGuides();
  }

  Future<void> _loadGuides() async {
    try {
      final guides = (await context.read<EjarehApi>().getCms()).guides;
      if (mounted) setState(() => _guides = guides.isNotEmpty ? guides.take(3).toList() : _fallbackGuides);
    } catch (_) {
      if (mounted) setState(() => _guides = _fallbackGuides);
    }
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
    if (city != null) market.setProvinceCity(null, city);
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SearchScreen()));
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final notifications = context.watch<NotificationsProvider>();

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () async {
            await market.load(refresh: true);
            await context.read<NotificationsProvider>().load();
          },
          child: CustomScrollView(
            slivers: [
              // ---------- نوار بالا ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                  child: Row(
                    children: [
                      const Text('اجاره', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: Color(0xFF0F766E))),
                      const Spacer(),
                      IconButton(
                        onPressed: () => context.read<ThemeProvider>().toggle(),
                        icon: Icon(Theme.of(context).brightness == Brightness.dark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
                      ),
                      IconButton(
                        onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
                        icon: Badge(
                          isLabelVisible: notifications.unreadCount > 0,
                          label: Text(notifications.unreadCount.toString()),
                          child: const Icon(Icons.notifications_none_rounded),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              // ---------- جستجوی اصلی ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 6, 16, 0),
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
                      _CityButton(onPicked: (city) => _openSearch(city: city)),
                    ],
                  ),
                ),
              ),
              // ---------- نوار اعتماد ----------
              SliverToBoxAdapter(
                child: Container(
                  margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 10),
                  decoration: BoxDecoration(
                    color: scheme.primaryContainer.withValues(alpha: 0.45),
                    borderRadius: BorderRadius.circular(14),
                  ),
                  child: const Row(
                    mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                    children: [
                      _TrustItem(icon: Icons.percent_rounded, text: 'کمیسیون اجاره‌گیرنده ۰٪'),
                      _TrustItem(icon: Icons.verified_user_outlined, text: 'مالکان احرازهویت‌شده'),
                      _TrustItem(icon: Icons.description_outlined, text: 'شرایط شفاف آگهی'),
                    ],
                  ),
                ),
              ),
              // ---------- دسته‌بندی‌ها ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 6),
                  child: SectionHeader(title: 'دسته‌بندی‌ها'),
                ),
              ),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 92,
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
                                  style: const TextStyle(fontSize: 9.5, height: 1.4)),
                            ],
                          ),
                        ),
                      );
                    },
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
                    height: 285,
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
              // ---------- جدیدترین‌ها ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
                  child: SectionHeader(title: 'جدیدترین آگهی‌ها', actionLabel: 'نمایش همه', onAction: _openSearch),
                ),
              ),
              if (market.loading && market.all.isEmpty)
                const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: LoadingSkeleton(count: 2)))
              else if (market.error != null && market.all.isEmpty)
                SliverToBoxAdapter(child: ErrorView(message: market.error!, onRetry: () => market.load(refresh: true)))
              else if (market.newest.isEmpty)
                const SliverToBoxAdapter(child: EmptyState(title: 'هنوز آگهی فعالی ثبت نشده است', subtitle: 'اولین نفری باشید که آگهی ثبت می‌کند!'))
              else
                SliverPadding(
                  padding: const EdgeInsets.symmetric(horizontal: 16),
                  sliver: SliverGrid(
                    gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                      crossAxisCount: 2,
                      childAspectRatio: 0.62,
                      crossAxisSpacing: 12,
                      mainAxisSpacing: 12,
                    ),
                    delegate: SliverChildBuilderDelegate(
                      (context, i) {
                        final listing = market.newest[i];
                        return ListingCard(
                          listing: listing,
                          isFavorite: favorites.isFavorite(listing.id),
                          onToggleFavorite: () => favorites.toggle(listing.id),
                          onTap: () => _openDetail(listing),
                        );
                      },
                      childCount: market.newest.length,
                    ),
                  ),
                ),
              // ---------- شهرهای محبوب ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 22, 16, 8),
                  child: const SectionHeader(title: 'شهرهای محبوب'),
                ),
              ),
              SliverToBoxAdapter(
                child: SizedBox(
                  height: 38,
                  child: ListView(
                    scrollDirection: Axis.horizontal,
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    children: popularCities
                        .map((city) => Padding(
                              padding: const EdgeInsets.only(left: 8),
                              child: ActionChip(
                                label: Text(city),
                                onPressed: () => _openSearch(city: city),
                              ),
                            ))
                        .toList(),
                  ),
                ),
              ),
              // ---------- راهنمای اجاره ----------
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(16, 22, 16, 8),
                  child: const SectionHeader(title: 'راهنمای اجاره'),
                ),
              ),
              if (_guides == null)
                const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: LoadingSkeleton(count: 1, height: 64)))
              else
                SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, i) {
                      final guide = _guides![i];
                      return Card(
                        margin: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                        child: ListTile(
                          leading: const Icon(Icons.menu_book_outlined, color: Color(0xFF0F766E)),
                          title: Text(guide.title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                          subtitle: guide.summary != null
                              ? Text(guide.summary!, style: const TextStyle(fontSize: 11, height: 1.7))
                              : null,
                        ),
                      );
                    },
                    childCount: _guides!.length,
                  ),
                ),
              const SliverToBoxAdapter(child: SizedBox(height: 28)),
            ],
          ),
        ),
      ),
    );
  }

  void _openDetail(Listing listing) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: listing)));
  }
}

class _TrustItem extends StatelessWidget {
  final IconData icon;
  final String text;
  const _TrustItem({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 18, color: const Color(0xFF0F766E)),
        const SizedBox(height: 3),
        Text(text, textAlign: TextAlign.center, style: const TextStyle(fontSize: 8.5, fontWeight: FontWeight.w600, color: Color(0xFF115E59))),
      ],
    );
  }
}

/// انتخابگر استان/شهر گروه‌بندی‌شده
class _CityButton extends StatelessWidget {
  final ValueChanged<String> onPicked;
  const _CityButton({required this.onPicked});

  Future<void> _open(BuildContext context) async {
    final city = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => const _ProvinceCityPicker(),
    );
    if (city != null) onPicked(city);
  }

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Theme.of(context).colorScheme.surfaceContainerHighest,
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => _open(context),
        child: const Padding(
          padding: EdgeInsets.symmetric(horizontal: 12, vertical: 12),
          child: Icon(Icons.location_city_rounded),
        ),
      ),
    );
  }
}

class _ProvinceCityPicker extends StatefulWidget {
  const _ProvinceCityPicker();

  @override
  State<_ProvinceCityPicker> createState() => _ProvinceCityPickerState();
}

class _ProvinceCityPickerState extends State<_ProvinceCityPicker> {
  String _query = '';
  String? _expanded;

  @override
  Widget build(BuildContext context) {
    final q = _query.trim();
    final provinces = iranProvinces
        .where((p) => q.isEmpty || p.name.contains(q) || p.cities.any((c) => c.contains(q)))
        .toList();
    return Padding(
      padding: EdgeInsets.fromLTRB(16, 16, 16, MediaQuery.of(context).viewInsets.bottom + 16),
      child: SizedBox(
        height: MediaQuery.of(context).size.height * 0.72,
        child: Column(
          children: [
            TextField(
              autofocus: true,
              onChanged: (v) => setState(() => _query = v),
              decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'جستجوی استان یا شهر…'),
            ),
            const SizedBox(height: 10),
            Expanded(
              child: ListView.builder(
                itemCount: provinces.length,
                itemBuilder: (context, i) {
                  final province = provinces[i];
                  final cities = q.isEmpty ? province.cities : province.cities.where((c) => c.contains(q)).toList();
                  return ExpansionTile(
                    initiallyExpanded: _expanded == province.name || q.isNotEmpty,
                    onExpansionChanged: (v) => setState(() => _expanded = v ? province.name : null),
                    title: Text('استان ${province.name}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                    leading: const Icon(Icons.map_outlined, size: 20),
                    children: cities
                        .map((c) => ListTile(
                              dense: true,
                              title: Text(c, style: const TextStyle(fontSize: 12)),
                              trailing: const Icon(Icons.chevron_left, size: 18),
                              onTap: () => Navigator.of(context).pop(c),
                            ))
                        .toList(),
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}
