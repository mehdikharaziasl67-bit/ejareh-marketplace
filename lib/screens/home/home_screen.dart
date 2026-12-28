import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/categories.dart';
import '../../core/iran_locations.dart';
import '../../core/persian_format.dart';
import '../../models/listing.dart';
import '../../models/app_settings.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../api/ejareh_api.dart';
import '../../widgets/app_image.dart';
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
  static const _cityPrefKey = 'ejareh_selected_city';
  final _queryController = TextEditingController();
  List<CmsGuide>? _guides;
  String? _selectedCity;

  static const _fallbackGuides = [
    CmsGuide(id: 'g1', title: 'چطور آگهی مطمئن پیدا کنم؟', summary: 'همیشه مالک احرازشده انتخاب کنید و قبل از تحویل، کالا را بررسی کنید.'),
    CmsGuide(id: 'g2', title: 'ودیعه و امنیت پرداخت', summary: 'مبلغ ودیعه را فقط پس از تحویل و کنترل کالا پرداخت کنید.'),
    CmsGuide(id: 'g3', title: 'لغو رزرو چه قوانین دارد؟', summary: 'سیاست لغو هر آگهی توسط مالک تعیین می‌شود؛ قبل از رزرو بخوانید.'),
  ];

  @override
  void initState() {
    super.initState();
    _restoreCity();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final market = context.read<MarketplaceProvider>();
      if (market.all.isEmpty && !market.loading) market.load();
    });
    _loadGuides();
  }

  Future<void> _restoreCity() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString(_cityPrefKey);
    if (saved != null && saved.isNotEmpty) {
      if (mounted) setState(() => _selectedCity = saved);
      return;
    }
    await _detectCityFromGps();
  }

  Future<void> _detectCityFromGps() async {
    try {
      final enabled = await Geolocator.isLocationServiceEnabled();
      if (!enabled) return;
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission == LocationPermission.denied ||
          permission == LocationPermission.deniedForever) {
        return;
      }
      final pos = await Geolocator.getCurrentPosition(
        desiredAccuracy: LocationAccuracy.low,
        timeLimit: const Duration(seconds: 6),
      );
      final uri = Uri.parse(
        'https://nominatim.openstreetmap.org/reverse?format=json&lat=${pos.latitude}&lon=${pos.longitude}&accept-language=fa',
      );
      final res = await http
          .get(uri, headers: const {'User-Agent': 'ejareh-marketplace-app'})
          .timeout(const Duration(seconds: 5));
      if (res.statusCode != 200) return;
      final data = jsonDecode(res.body) as Map<String, dynamic>;
      final addr = data['address'] as Map<String, dynamic>?;
      final detected = (addr?['city'] ?? addr?['town'] ?? addr?['county'] ?? addr?['state'])
          ?.toString()
          .trim();
      if (detected != null && detected.isNotEmpty && mounted) {
        await _setSelectedCity(detected);
      }
    } catch (_) {
      // اگر GPS خاموش یا اینترنت در دسترس نباشد، حالت «همه شهرها» فعال می‌ماند
    }
  }

  Future<void> _setSelectedCity(String? city) async {
    setState(() => _selectedCity = (city == null || city.isEmpty) ? null : city);
    final prefs = await SharedPreferences.getInstance();
    if (_selectedCity == null) {
      await prefs.remove(_cityPrefKey);
    } else {
      await prefs.setString(_cityPrefKey, _selectedCity!);
    }
  }

  Future<void> _pickCity() async {
    final city = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (sheetContext) => const _ProvinceCityPicker(),
    );
    if (city != null) {
      await _setSelectedCity(city);
    }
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
        child: Column(
          children: [
            // ---------- نوار بالا و جستجو (ثابت در بالای صفحه) ----------
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: const Row(
                children: [
                  Text('اجاره', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w900, color: Color(0xFF0F766E))),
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
                    onTap: _pickCity,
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
                            child: RichText(
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              text: TextSpan(
                                style: TextStyle(fontSize: 13, fontFamily: 'Vazirmatn', color: scheme.onSurface),
                                children: [
                                  TextSpan(
                                    text: 'شهر فعال: ',
                                    style: TextStyle(color: scheme.onSurfaceVariant, fontWeight: FontWeight.w500),
                                  ),
                                  TextSpan(
                                    text: _selectedCity ?? 'همه شهرها',
                                    style: TextStyle(color: scheme.primary, fontWeight: FontWeight.w800),
                                  ),
                                ],
                              ),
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
                SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, i) {
                      final listing = market.newest[i];
                      return Column(
                        children: [
                          _NewestListingRow(
                            listing: listing,
                            isFavorite: favorites.isFavorite(listing.id),
                            onToggleFavorite: () => favorites.toggle(listing.id),
                            onTap: () => _openDetail(listing),
                          ),
                          if (i < market.newest.length - 1)
                            Divider(
                              height: 1,
                              indent: 16,
                              endIndent: 16,
                              color: scheme.outlineVariant.withValues(alpha: 0.5),
                            ),
                        ],
                      );
                    },
                    childCount: market.newest.length,
                  ),
                ),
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

/// ردیف تک‌ستونه جدیدترین آگهی‌ها: جزئیات در راست، تصویر در چپ
class _NewestListingRow extends StatelessWidget {
  final Listing listing;
  final bool isFavorite;
  final VoidCallback onToggleFavorite;
  final VoidCallback onTap;

  const _NewestListingRow({
    required this.listing,
    required this.isFavorite,
    required this.onToggleFavorite,
    required this.onTap,
  });

  String _priceText() {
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
                    style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, height: 1.5),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    _priceText(),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800, color: scheme.primary),
                  ),
                  if (listing.deposit > 0) ...[
                    const SizedBox(height: 3),
                    Text(
                      'ودیعه: ${formatToman(listing.deposit)}',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant),
                    ),
                  ],
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(Icons.location_on_outlined, size: 13, color: scheme.onSurfaceVariant),
                      const SizedBox(width: 3),
                      Expanded(
                        child: Text(
                          location,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(width: 12),
            // دومین فرزند در RTL در سمت چپ نمایش داده می‌شود (تصویر)
            Stack(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(12),
                  child: SizedBox(
                    width: 112,
                    height: 112,
                    child: cover != null && cover.isNotEmpty
                        ? AppImage(imageUrl: cover, fit: BoxFit.cover)
                        : Container(
                            color: scheme.surfaceContainerHighest,
                            child: Icon(Icons.image_outlined, color: scheme.onSurfaceVariant, size: 28),
                          ),
                  ),
                ),
                Positioned(
                  top: 6,
                  left: 6,
                  child: InkWell(
                    onTap: onToggleFavorite,
                    child: Container(
                      padding: const EdgeInsets.all(5),
                      decoration: BoxDecoration(
                        color: Colors.black.withValues(alpha: 0.45),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(
                        isFavorite ? Icons.favorite_rounded : Icons.favorite_border_rounded,
                        size: 16,
                        color: isFavorite ? const Color(0xFFF43F5E) : Colors.white,
                      ),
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
