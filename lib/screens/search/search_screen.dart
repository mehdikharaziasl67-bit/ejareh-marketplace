import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/categories.dart';
import '../../core/jalali.dart';
import '../../core/iran_locations.dart';
import '../../core/persian_format.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/listing_card.dart';
import '../../widgets/loading_skeleton.dart';
import '../listing_detail_screen.dart';

class SearchScreen extends StatefulWidget {
  const SearchScreen({super.key});

  @override
  State<SearchScreen> createState() => _SearchScreenState();
}

class _SearchScreenState extends State<SearchScreen> {
  late final TextEditingController _queryController;

  @override
  void initState() {
    super.initState();
    _queryController = TextEditingController(text: context.read<MarketplaceProvider>().filters.query);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final market = context.read<MarketplaceProvider>();
      if (market.all.isEmpty && !market.loading) market.load();
    });
  }

  @override
  void dispose() {
    _queryController.dispose();
    super.dispose();
  }

  Future<void> _openFilterSheet() async {
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (_) => const _FilterSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final results = market.filtered;

    return Scaffold(
      appBar: AppBar(
        title: const Text('جستجو و فیلتر'),
        actions: [
          IconButton(
            tooltip: 'پاک‌کردن فیلترها',
            onPressed: market.filters.hasActiveFilters ? market.clearFilters : null,
            icon: const Icon(Icons.filter_alt_off_outlined),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 10, 14, 6),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _queryController,
                    onChanged: market.setQuery,
                    textInputAction: TextInputAction.search,
                    decoration: InputDecoration(
                      hintText: 'جستجو در عنوان، کالا، شهر یا مالک…',
                      prefixIcon: const Icon(Icons.search),
                      isDense: true,
                      suffixIcon: _queryController.text.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear),
                              onPressed: () {
                                _queryController.clear();
                                market.setQuery('');
                              },
                            )
                          : null,
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                IconButton.filledTonal(tooltip: 'فیلترها', onPressed: _openFilterSheet, icon: const Icon(Icons.tune_rounded)),
              ],
            ),
          ),
          // چیپ‌های فعال
          if (market.filters.hasActiveFilters)
            SizedBox(
              height: 38,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding: const EdgeInsets.symmetric(horizontal: 14),
                children: [
                  if (market.filters.categorySlug != null)
                    _ActiveChip(label: infoForSlug(market.filters.categorySlug).title, onClose: () => market.setCategory(null)),
                  if (market.filters.city != null)
                    _ActiveChip(label: market.filters.city!, onClose: () => market.setProvinceCity(null, null)),
                  if (market.filters.minPrice != null || market.filters.maxPrice != null)
                    _ActiveChip(
                      label: 'بازه قیمت',
                      onClose: () => market.setPriceRange(null, null),
                    ),
                  if (market.filters.verifiedOnly)
                    _ActiveChip(label: 'فقط مالکان احرازشده', onClose: () => market.setVerifiedOnly(false)),
                  if (market.filters.instantOnly)
                    _ActiveChip(label: 'تحویل/ارسال فوری', onClose: () => market.setInstantOnly(false)),
                  if (market.filters.availableDate != null)
                    _ActiveChip(
                      label: 'تاریخ شروع: ${_availableDateLabel(market.filters.availableDate!)}',
                      onClose: () => market.setAvailableDate(null),
                    ),
                ],
              ),
            ),
          // مرتب‌سازی + تعداد نتایج
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 14),
            child: Row(
              children: [
                Text(
                  '${toPersianDigits(results.length.toString())} آگهی',
                  style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant, fontWeight: FontWeight.w600),
                ),
                const Spacer(),
                PopupMenuButton<MarketplaceSort>(
                  onSelected: market.setSort,
                  itemBuilder: (_) => MarketplaceSort.values
                      .map((s) => PopupMenuItem(value: s, child: Text(marketplaceSortLabel(s))))
                      .toList(),
                  child: Row(
                    children: [
                      Text(marketplaceSortLabel(market.filters.sort), style: TextStyle(fontSize: 12, color: scheme.primary, fontWeight: FontWeight.w700)),
                      Icon(Icons.arrow_drop_down, color: scheme.primary),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 4),
          Expanded(
            child: market.loading && market.all.isEmpty
                ? const Padding(padding: EdgeInsets.symmetric(horizontal: 14), child: LoadingSkeleton(count: 4))
                : market.error != null && market.all.isEmpty
                    ? ErrorView(message: market.error!, onRetry: () => market.load(refresh: true))
                    : results.isEmpty
                        ? const EmptyState(
                            icon: Icons.search_off_rounded,
                            title: 'نتیجه‌ای یافت نشد',
                            subtitle: 'فیلترها را تغییر دهید یا عبارت دیگری جستجو کنید.',
                          )
                        : RefreshIndicator(
                            onRefresh: () => market.load(refresh: true),
                            child: GridView.builder(
                              padding: const EdgeInsets.fromLTRB(14, 4, 14, 90),
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                childAspectRatio: 0.6,
                                crossAxisSpacing: 10,
                                mainAxisSpacing: 10,
                              ),
                              itemCount: results.length,
                              itemBuilder: (context, i) {
                                final listing = results[i];
                                return ListingCard(
                                  listing: listing,
                                  isFavorite: favorites.isFavorite(listing.id),
                                  onToggleFavorite: () => favorites.toggle(listing.id),
                                  onTap: () => Navigator.of(context).push(
                                    MaterialPageRoute(builder: (_) => ListingDetailScreen(listing: listing)),
                                  ),
                                );
                              },
                            ),
                          ),
          ),
        ],
      ),
    );
  }
}

class _ActiveChip extends StatelessWidget {
  final String label;
  final VoidCallback onClose;
  const _ActiveChip({required this.label, required this.onClose});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 8),
      child: Chip(
        label: Text(label, style: const TextStyle(fontSize: 11)),
        deleteIcon: const Icon(Icons.close, size: 16),
        onDeleted: onClose,
      ),
    );
  }
}

/// شیت فیلتر کامل: دسته، واحد اجاره، استان/شهر، بازه قیمت، احراز و فوری
class _FilterSheet extends StatefulWidget {
  const _FilterSheet();

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late RentalUnit _unit;
  late bool _verifiedOnly;
  late bool _instantOnly;
  String? _availableDate;
  String? _province;
  String? _city;
  final _minController = TextEditingController();
  final _maxController = TextEditingController();

  @override
  void initState() {
    super.initState();
    final filters = context.read<MarketplaceProvider>().filters;
    _unit = filters.unit;
    _verifiedOnly = filters.verifiedOnly;
    _instantOnly = filters.instantOnly;
    _availableDate = filters.availableDate;
    _province = filters.province;
    _city = filters.city;
    _minController.text = filters.minPrice != null ? toPersianDigits(filters.minPrice.toString()) : '';
    _maxController.text = filters.maxPrice != null ? toPersianDigits(filters.maxPrice.toString()) : '';
  }

  @override
  void dispose() {
    _minController.dispose();
    _maxController.dispose();
    super.dispose();
  }

  Future<void> _pickAvailableDate() async {
    final now = DateTime.now();
    final today = DateTime.utc(now.year, now.month, now.day);
    final last = today.add(const Duration(days: 30));
    var initial = today;
    final stored = _availableDate != null ? DateTime.tryParse(_availableDate!) : null;
    if (stored != null) {
      final s = DateTime.utc(stored.year, stored.month, stored.day);
      if (!s.isBefore(today) && !s.isAfter(last)) initial = s;
    }
    final picked = await showDatePicker(
      context: context,
      initialDate: initial,
      firstDate: today,
      lastDate: last,
      helpText: 'تاریخ شروع مدنظر',
    );
    if (picked == null || !mounted) return;
    setState(() => _availableDate =
        '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}');
  }

  @override
  Widget build(BuildContext context) {
    final market = context.watch<MarketplaceProvider>();
    final cities = _province == null
        ? <String>[]
        : iranProvinces.firstWhere((p) => p.name == _province).cities;

    return Padding(
      padding: EdgeInsets.fromLTRB(18, 16, 18, MediaQuery.of(context).viewInsets.bottom + 18),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Text('فیلتر جستجو', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                const Spacer(),
                TextButton(onPressed: () { market.clearFilters(); Navigator.pop(context); }, child: const Text('پاک‌کردن همه')),
              ],
            ),
            const SizedBox(height: 8),
            // واحد اجاره
            const _Label('واحد قیمت‌گذاری'),
            SegmentedButton<RentalUnit>(
              segments: const [
                ButtonSegment(value: RentalUnit.daily, label: Text('روزانه'), icon: Icon(Icons.today_outlined, size: 16)),
                ButtonSegment(value: RentalUnit.weekly, label: Text('هفتگی'), icon: Icon(Icons.view_week_outlined, size: 16)),
                ButtonSegment(value: RentalUnit.monthly, label: Text('ماهانه'), icon: Icon(Icons.calendar_month_outlined, size: 16)),
              ],
              selected: {_unit},
              onSelectionChanged: (s) => setState(() => _unit = s.first),
            ),
            const SizedBox(height: 14),
            // دسته‌بندی
            const _Label('دسته‌بندی'),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: kCategoryOrder.map((key) {
                final cat = kCategories[key]!;
                final selected = market.filters.categorySlug == cat.slug;
                return ChoiceChip(
                  label: Text(cat.title, style: const TextStyle(fontSize: 11)),
                  selected: selected,
                  onSelected: (v) => market.setCategory(v ? cat.slug : null),
                );
              }).toList(),
            ),
            const SizedBox(height: 14),
            // استان و شهر
            const _Label('استان و شهر'),
            Row(
              children: [
                Expanded(
                  child: DropdownButtonFormField<String>(
                    initialValue: _province,
                    decoration: const InputDecoration(labelText: 'استان', isDense: true),
                    items: iranProvinces.map((p) => DropdownMenuItem(value: p.name, child: Text(p.name, style: const TextStyle(fontSize: 12)))).toList(),
                    onChanged: (v) => setState(() { _province = v; _city = null; }),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: DropdownButtonFormField<String>(
                    key: ValueKey<String?>('filter-city-$_province'),
                    initialValue: _city,
                    decoration: const InputDecoration(labelText: 'شهر', isDense: true),
                    items: cities.map((c) => DropdownMenuItem(value: c, child: Text(c, style: const TextStyle(fontSize: 12)))).toList(),
                    onChanged: _province == null ? null : (v) => setState(() => _city = v),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 14),
            // بازه قیمت
            _Label('بازه قیمت (${rentalUnitLabel(_unit)})'),
            Row(
              children: [
                Expanded(child: TextField(controller: _minController, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'حداقل', suffixText: 'تومان', isDense: true))),
                const Padding(padding: EdgeInsets.symmetric(horizontal: 8), child: Text('تا')),
                Expanded(child: TextField(controller: _maxController, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'حداکثر', suffixText: 'تومان', isDense: true))),
              ],
            ),
            const SizedBox(height: 14),
            // تاریخ شروع مدنظر (فیلتر availableDate سرور: آگهی‌های آزاد در این تاریخ)
            const _Label('تاریخ شروع مدنظر'),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.calendar_today_outlined),
              title: Text(_availableDate == null ? 'انتخاب تاریخ شمسی' : _availableDateLabel(_availableDate!)),
              subtitle: _availableDate == null ? null : const Text('آگهی‌های آزاد در این تاریخ نمایش داده می‌شوند.', style: TextStyle(fontSize: 10.5)),
              trailing: _availableDate == null
                  ? const Icon(Icons.chevron_left)
                  : IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => _availableDate = null)),
              onTap: _pickAvailableDate,
            ),
            const SizedBox(height: 14),
            // گزینه‌های تکمیلی
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط مالکان احرازشده', style: TextStyle(fontSize: 13)),
              value: _verifiedOnly,
              onChanged: (v) => setState(() => _verifiedOnly = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط آگهی‌های دارای ارسال/تحویل فوری', style: TextStyle(fontSize: 13)),
              value: _instantOnly,
              onChanged: (v) => setState(() => _instantOnly = v),
            ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed: () {
                market.setUnit(_unit);
                market.setProvinceCity(_province, _city);
                market.setPriceRange(parsePersianNumber(_minController.text), parsePersianNumber(_maxController.text));
                market.setVerifiedOnly(_verifiedOnly);
                market.setInstantOnly(_instantOnly);
                market.setAvailableDate(_availableDate);
                Navigator.pop(context);
              },
              child: const Text('اعمال فیلترها'),
            ),
          ],
        ),
      ),
    );
  }
}

/// برچسب جلالی تاریخ ISO میلادی (برای نمایش فیلتر تاریخ)
String _availableDateLabel(String iso) {
  final dt = DateTime.tryParse(iso);
  if (dt == null) return iso;
  return JalaliDate.toPersianDigits(JalaliDate.fromGregorian(dt).toMediumString());
}

class _Label extends StatelessWidget {
  final String text;
  const _Label(this.text);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Text(text, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Theme.of(context).colorScheme.onSurfaceVariant)),
    );
  }
}
