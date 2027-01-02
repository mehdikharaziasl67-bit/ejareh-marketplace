import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/categories.dart';
import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/listing_row.dart';
import '../../widgets/loading_skeleton.dart';
import '../listing_detail_screen.dart';

/// نمایش شیت فیلتر آگهی‌ها؛ مشترک بین صفحه جستجو و صفحه اصلی یکپارچه
Future<void> showListingFilterSheet(BuildContext context) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    builder: (_) => const _FilterSheet(),
  );
}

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

  Future<void> _openFilterSheet() => showListingFilterSheet(context);

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final results = market.filtered;

    return Scaffold(
      body: SafeArea(
        child: Column(
        children: [
          // بالای فیلد جستجو چیزی نیست؛ برگشت و پاک‌کردن فیلترها کنار فیلدند
          Padding(
            padding: const EdgeInsets.fromLTRB(6, 8, 14, 6),
            child: Row(
              children: [
                const BackButton(),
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

                IconButton(
                  tooltip: 'پاک‌کردن فیلترها',
                  onPressed: market.filters.hasActiveFilters ? market.clearFilters : null,
                  icon: const Icon(Icons.filter_alt_off_outlined),
                ),
              ],
            ),
          ),
          // دکمه فیلتر + چیپ‌های فعال (مثل دیوار)
          SizedBox(
            height: 42,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              children: [
                Padding(
                  padding: const EdgeInsets.only(left: 8),
                  child: Material(
                    color: market.filters.activeFilterCount > 0
                        ? Theme.of(context).colorScheme.primary.withValues(alpha: 0.10)
                        : scheme.surface,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(10),
                      side: BorderSide(
                          color: market.filters.activeFilterCount > 0
                              ? Theme.of(context).colorScheme.primary
                              : scheme.outlineVariant),
                    ),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: _openFilterSheet,
                      child: SizedBox(
                        height: 36,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 12),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              Icon(Icons.tune_rounded, size: 16, color: market.filters.activeFilterCount > 0 ? Theme.of(context).colorScheme.primary : scheme.onSurface),
                              const SizedBox(width: 6),
                              Text(
                                market.filters.activeFilterCount > 0
                                    ? '${toPersianDigits(market.filters.activeFilterCount.toString())} فیلتر'
                                    : 'فیلتر',
                                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w500, color: market.filters.activeFilterCount > 0 ? Theme.of(context).colorScheme.primary : scheme.onSurface),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
                if (market.filters.categorySlug != null)
                  _ActiveChip(
                    label: infoForSlug(market.filters.categorySlug).title,
                    icon: infoForSlug(market.filters.categorySlug).icon,
                    primary: true,
                    onClose: () => market.setCategory(null),
                  ),
                if (market.filters.subcategory != null)
                  _ActiveChip(label: market.filters.subcategory!, onClose: () => market.setSubcategory(null)),
                ...market.filters.specFilters.entries.map(
                  (e) => _ActiveChip(label: '${e.key}: ${e.value}', onClose: () => market.removeSpecFilter(e.key)),
                ),
                if (market.filters.maxDeposit != null)
                  _ActiveChip(label: 'ودیعه تا ${toPersianDigits(market.filters.maxDeposit!.toString())} تومان', onClose: () => market.setMaxDeposit(null)),
                if (market.filters.condition != null)
                  _ActiveChip(label: market.filters.condition!, onClose: () => market.setCondition(null)),
                if (market.filters.minPrice != null || market.filters.maxPrice != null)
                  _ActiveChip(label: 'بازه قیمت', onClose: () => market.setPriceRange(null, null)),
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
          // چیپ‌های سریع
          SizedBox(
            height: 42,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 14),
              children: [
                _QuickChip(
                  label: 'جدیدترین',
                  icon: Icons.fiber_new_outlined,
                  selected: market.filters.sort == MarketplaceSort.newest,
                  onSelected: (v) => market.setSort(v ? MarketplaceSort.newest : MarketplaceSort.promoted),
                ),
                _QuickChip(
                  label: 'ارزان‌ترین',
                  icon: Icons.price_change_outlined,
                  selected: market.filters.sort == MarketplaceSort.cheapest,
                  onSelected: (v) => market.setSort(v ? MarketplaceSort.cheapest : MarketplaceSort.promoted),
                ),
                _QuickChip(
                  label: 'گران‌ترین',
                  icon: Icons.payments_outlined,
                  selected: market.filters.sort == MarketplaceSort.mostExpensive,
                  onSelected: (v) => market.setSort(v ? MarketplaceSort.mostExpensive : MarketplaceSort.promoted),
                ),
                _QuickChip(
                  label: 'ویژه',
                  icon: Icons.star_rounded,
                  selected: market.filters.featuredOnly,
                  onSelected: market.setFeaturedOnly,
                ),
                _QuickChip(
                  label: 'دارای تصویر',
                  icon: Icons.photo_outlined,
                  selected: market.filters.hasImageOnly,
                  onSelected: market.setHasImageOnly,
                ),
                _QuickChip(
                  label: 'تحویل فوری',
                  icon: Icons.bolt_rounded,
                  selected: market.filters.instantOnly,
                  onSelected: market.setInstantOnly,
                ),
                _QuickChip(
                  label: 'مالک احراز‌شده',
                  icon: Icons.verified_rounded,
                  selected: market.filters.verifiedOnly,
                  onSelected: market.setVerifiedOnly,
                ),
                _QuickChip(
                  label: 'اجاره ساعتی',
                  icon: Icons.schedule_rounded,
                  selected: market.filters.unit == RentalUnit.hourly,
                  onSelected: (v) { if (v) market.setUnit(RentalUnit.hourly); },
                ),
                _QuickChip(
                  label: 'اجاره روزانه',
                  icon: Icons.today_outlined,
                  selected: market.filters.unit == RentalUnit.daily,
                  onSelected: (v) { if (v) market.setUnit(RentalUnit.daily); },
                ),
                _QuickChip(
                  label: 'اجاره هفتگی',
                  icon: Icons.view_week_outlined,
                  selected: market.filters.unit == RentalUnit.weekly,
                  onSelected: (v) { if (v) market.setUnit(RentalUnit.weekly); },
                ),
                _QuickChip(
                  label: 'اجاره ماهانه',
                  icon: Icons.calendar_month_outlined,
                  selected: market.filters.unit == RentalUnit.monthly,
                  onSelected: (v) { if (v) market.setUnit(RentalUnit.monthly); },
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
                  style: TextStyle(fontSize: 15.5, color: scheme.onSurface, fontWeight: FontWeight.w700),
                ),
                const Spacer(),
                PopupMenuButton<MarketplaceSort>(
                  onSelected: market.setSort,
                  itemBuilder: (_) => MarketplaceSort.values
                      .map((s) => PopupMenuItem(value: s, child: Text(marketplaceSortLabel(s))))
                      .toList(),
                  child: Row(
                    children: [
                      Text(marketplaceSortLabel(market.filters.sort), style: TextStyle(fontSize: 15.5, color: scheme.primary, fontWeight: FontWeight.w600)),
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
                            child: ListView.separated(
                              padding: const EdgeInsets.fromLTRB(0, 2, 0, 90),
                              itemCount: results.length + (market.hasMorePages ? 1 : 0),
                              separatorBuilder: (context, index) => Divider(
                                height: 1,
                                indent: 16,
                                endIndent: 16,
                                color: scheme.outlineVariant.withValues(alpha: 0.5),
                              ),
                              itemBuilder: (context, i) {
                                if (i >= results.length) {
                                  return Padding(
                                    padding: const EdgeInsets.symmetric(vertical: 18),
                                    child: Column(
                                      children: [
                                        Text(
                                          'صفحه ${toPersianDigits(market.currentPage.toString())} از ${toPersianDigits(market.totalPages.toString())}',
                                          style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant),
                                        ),
                                        const SizedBox(height: 10),
                                        if (market.loadingMore)
                                          const SizedBox(
                                            width: 22,
                                            height: 22,
                                            child: CircularProgressIndicator(strokeWidth: 2.5),
                                          )
                                        else
                                          OutlinedButton(
                                            onPressed: market.loadMore,
                                            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 44)),
                                            child: const Text('نمایش بیشتر'),
                                          ),
                                      ],
                                    ),
                                  );
                                }
                                final listing = results[i];
                                return ListingRow(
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
      ),
    );
  }
}

/// چیپ سریع بالای نتایج (فوری، احراز، واحد اجاره)
class _QuickChip extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool selected;
  final ValueChanged<bool> onSelected;
  const _QuickChip({required this.label, required this.icon, required this.selected, required this.onSelected});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.only(left: 8),
      child: FilterChip(
        avatar: Icon(icon, size: 15, color: selected ? Theme.of(context).colorScheme.primary : scheme.onSurfaceVariant),
        label: Text(label, style: TextStyle(fontSize: 14, fontWeight: selected ? FontWeight.w600 : FontWeight.w500, color: selected ? Theme.of(context).colorScheme.primary : scheme.onSurfaceVariant)),
        selectedColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.10),
        selected: selected,
        showCheckmark: false,
        visualDensity: VisualDensity.compact,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
        side: BorderSide(color: selected ? Theme.of(context).colorScheme.primary : scheme.outlineVariant),
        onSelected: onSelected,
      ),
    );
  }
}

class _ActiveChip extends StatelessWidget {
  final String label;
  final VoidCallback onClose;
  final IconData? icon;
  final bool primary; // چیپ فیلتر فعال: بوردر، فونت و آیکون سبز (#0F766E)
  const _ActiveChip({required this.label, required this.onClose, this.icon, this.primary = false});

  @override
  Widget build(BuildContext context) {
    // چیپ فیلتر فعال: بوردر، فونت و آیکون سبز روی پس‌زمینه‌ی سبز بسیار روشن
    final green = Theme.of(context).colorScheme.primary;
    final fg = green;
    return Padding(
      padding: const EdgeInsets.only(left: 8),
      child: Container(
        height: 36,
        padding: const EdgeInsets.symmetric(horizontal: 10),
        decoration: BoxDecoration(
          color: green.withValues(alpha: 0.10),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: green),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (icon != null) ...[
              Icon(icon, size: 16, color: fg),
              const SizedBox(width: 6),
            ],
            Text(
              label,
              style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w500, color: fg),
            ),
            const SizedBox(width: 4),
            InkWell(
              onTap: onClose,
              borderRadius: BorderRadius.circular(12),
              child: SizedBox(
                width: 24,
                height: 24,
                child: Icon(Icons.close, size: 16, color: fg),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
class _FilterSheet extends StatefulWidget {
  const _FilterSheet();

  @override
  State<_FilterSheet> createState() => _FilterSheetState();
}

class _FilterSheetState extends State<_FilterSheet> {
  late RentalUnit _unit;
  late bool _verifiedOnly;
  late bool _instantOnly;
  late bool _hasImageOnly;
  late bool _featuredOnly;
  String? _availableDate;
  String? _condition;
  final _minController = TextEditingController();
  final _maxController = TextEditingController();
  final _depositController = TextEditingController();
  final Map<String, TextEditingController> _specCtrls = {};

  @override
  void initState() {
    super.initState();
    final filters = context.read<MarketplaceProvider>().filters;
    _unit = filters.unit;
    _verifiedOnly = filters.verifiedOnly;
    _instantOnly = filters.instantOnly;
    _hasImageOnly = filters.hasImageOnly;
    _featuredOnly = filters.featuredOnly;
    _availableDate = filters.availableDate;
    _condition = filters.condition;
    _minController.text = filters.minPrice != null ? toPersianDigits(filters.minPrice.toString()) : '';
    _maxController.text = filters.maxPrice != null ? toPersianDigits(filters.maxPrice.toString()) : '';
    _depositController.text = filters.maxDeposit != null ? toPersianDigits(filters.maxDeposit.toString()) : '';
    _syncSpecControllers(filters.categorySlug, filters.specFilters);
  }

  @override
  void dispose() {
    _minController.dispose();
    _maxController.dispose();
    _depositController.dispose();
    for (final c in _specCtrls.values) {
      c.dispose();
    }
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

  /// ساخت/بازسازی کنترلرهای ورودی مشخصات فنی برای دسته انتخاب‌شده
  void _syncSpecControllers(String? slug, Map<String, String> initial) {
    for (final c in _specCtrls.values) {
      c.dispose();
    }
    _specCtrls.clear();
    if (slug == null) return;
    for (final f in infoForSlug(slug).specFields) {
      _specCtrls[f.key] = TextEditingController(text: initial[f.key] ?? '');
    }
  }

  /// فیلد یک مشخصه فنی: ورود دستی + گزینه‌های آماده (انتخاب یا تایپ)
  Widget _specField(CategorySpecField field) {
    final ctrl = _specCtrls[field.key];
    if (ctrl == null) return const SizedBox.shrink();
    final presets = specOptionsFor(field.key);
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          TextField(
            controller: ctrl,
            decoration: InputDecoration(
              labelText: field.key,
              hintText: field.hint,
              isDense: true,
              suffixIcon: ctrl.text.isNotEmpty
                  ? IconButton(
                      icon: const Icon(Icons.close, size: 18),
                      tooltip: 'پاک‌کردن',
                      onPressed: () => setState(() => ctrl.text = ''),
                    )
                  : null,
            ),
            onChanged: (_) => setState(() {}),
          ),
          if (presets.isNotEmpty) ...[
            const SizedBox(height: 6),
            Wrap(
              spacing: 6,
              runSpacing: 6,
              children: presets.map((opt) {
                final selected = ctrl.text.trim() == opt;
                return ChoiceChip(
                  label: Text(opt, style: TextStyle(fontSize: 13.5, color: selected ? Theme.of(context).colorScheme.primary : Theme.of(context).colorScheme.onSurfaceVariant)),
                  selectedColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.10),
                  side: BorderSide(color: selected ? Theme.of(context).colorScheme.primary : const Color(0xFFCBD5E1)),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  selected: selected,
                  onSelected: (v) => setState(() => ctrl.text = v ? opt : ''),
                );
              }).toList(),
            ),
          ],
        ],
      ),
    );
  }

  /// فیلترهای پیش‌نویس فعلی شیت برای شمارش زنده نتایج (دسته و زیردسته زنده روی پروایدر اعمال شده‌اند)
  MarketplaceFilters _draftFilters(MarketplaceProvider market) {
    final f = market.filters.copy();
    f
      ..unit = _unit
      ..verifiedOnly = _verifiedOnly
      ..instantOnly = _instantOnly
      ..hasImageOnly = _hasImageOnly
      ..featuredOnly = _featuredOnly
      ..availableDate = _availableDate
      ..condition = _condition
      ..minPrice = parsePersianNumber(_minController.text)
      ..maxPrice = parsePersianNumber(_maxController.text)
      ..maxDeposit = parsePersianNumber(_depositController.text)
      ..specFilters = {
        for (final e in _specCtrls.entries)
          if (e.value.text.trim().isNotEmpty) e.key: e.value.text.trim(),
      };
    return f;
  }

  @override
  Widget build(BuildContext context) {
    final market = context.watch<MarketplaceProvider>();

    return Padding(
      padding: EdgeInsets.fromLTRB(18, 16, 18, MediaQuery.of(context).viewInsets.bottom + 18),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                const Text('فیلتر جستجو', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w700)),
                const Spacer(),
                TextButton(onPressed: () { market.clearFilters(); Navigator.pop(context); }, child: const Text('پاک‌کردن همه')),
              ],
            ),
            const SizedBox(height: 8),
            // واحد اجاره
            const _Label('واحد قیمت‌گذاری'),
            SegmentedButton<RentalUnit>(
              style: ButtonStyle(
                side: WidgetStateProperty.resolveWith((states) => BorderSide(
                    color: states.contains(WidgetState.selected)
                        ? Theme.of(context).colorScheme.primary
                        : const Color(0xFFCBD5E1))),
                backgroundColor: WidgetStateProperty.resolveWith((states) =>
                    states.contains(WidgetState.selected) ? Theme.of(context).colorScheme.primary.withValues(alpha: 0.10) : null),
                foregroundColor: WidgetStateProperty.resolveWith(
                    (states) => states.contains(WidgetState.selected) ? Theme.of(context).colorScheme.primary : null),
              ),
              segments: const [
                ButtonSegment(value: RentalUnit.hourly, label: Text('ساعتی'), icon: Icon(Icons.schedule_rounded, size: 16)),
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
                  label: Text(cat.title, style: TextStyle(fontSize: 13, color: selected ? Theme.of(context).colorScheme.primary : Theme.of(context).colorScheme.onSurfaceVariant)),
                  selectedColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.10),
                  side: BorderSide(color: selected ? Theme.of(context).colorScheme.primary : const Color(0xFFCBD5E1)),
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  selected: selected,
                  onSelected: (v) {
                    market.setCategory(v ? cat.slug : null);
                    setState(() => _syncSpecControllers(v ? cat.slug : null, const {}));
                  },
                );
              }).toList(),
            ),
            if (market.filters.categorySlug != null &&
                infoForSlug(market.filters.categorySlug).subcategories.isNotEmpty) ...[
              const SizedBox(height: 14),
              const _Label('زیردسته'),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: infoForSlug(market.filters.categorySlug).subcategories.map((sub) {
                  final selected = market.filters.subcategory == sub;
                  return ChoiceChip(
                    label: Text(sub, style: TextStyle(fontSize: 13.5, color: selected ? Theme.of(context).colorScheme.primary : Theme.of(context).colorScheme.onSurfaceVariant)),
                    selectedColor: Theme.of(context).colorScheme.primary.withValues(alpha: 0.10),
                    side: BorderSide(color: selected ? Theme.of(context).colorScheme.primary : const Color(0xFFCBD5E1)),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                    selected: selected,
                    onSelected: (v) => market.setSubcategory(v ? sub : null),
                  );
                }).toList(),
              ),
            ],
            if (market.filters.categorySlug != null) ...[
              const SizedBox(height: 14),
              const _Label('مشخصات فنی (اختیاری)'),
              const SizedBox(height: 4),
              ...infoForSlug(market.filters.categorySlug).specFields.map(_specField),
            ],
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
            // حداکثر ودیعه
            const _Label('حداکثر ودیعه'),
            TextField(controller: _depositController, keyboardType: TextInputType.number, decoration: const InputDecoration(hintText: 'بدون محدودیت', suffixText: 'تومان', isDense: true)),
            const SizedBox(height: 14),
            // وضعیت کالا
            const _Label('وضعیت کالا'),
            DropdownButtonFormField<String>(
              initialValue: _condition,
              decoration: const InputDecoration(labelText: 'وضعیت', isDense: true),
              items: [
                const DropdownMenuItem<String>(value: null, child: Text('همه وضعیت‌ها', style: TextStyle(fontSize: 14))),
                ...kConditions.map((c) => DropdownMenuItem<String>(value: c, child: Text(c, style: const TextStyle(fontSize: 14)))),
              ],
              onChanged: (v) => setState(() => _condition = v),
            ),
            const SizedBox(height: 14),
            // تاریخ شروع مدنظر (فیلتر availableDate سرور: آگهی‌های آزاد در این تاریخ)
            const _Label('تاریخ شروع مدنظر'),
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.calendar_today_outlined),
              title: Text(_availableDate == null ? 'انتخاب تاریخ شمسی' : _availableDateLabel(_availableDate!)),
              subtitle: _availableDate == null ? null : const Text('آگهی‌های آزاد در این تاریخ نمایش داده می‌شوند.', style: TextStyle(fontSize: 12.5)),
              trailing: _availableDate == null
                  ? const Icon(Icons.chevron_left)
                  : IconButton(icon: const Icon(Icons.close), onPressed: () => setState(() => _availableDate = null)),
              onTap: _pickAvailableDate,
            ),
            const SizedBox(height: 14),
            // گزینه‌های تکمیلی
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط مالکان احرازشده', style: TextStyle(fontSize: 15)),
              value: _verifiedOnly,
              onChanged: (v) => setState(() => _verifiedOnly = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط آگهی‌های دارای ارسال/تحویل فوری', style: TextStyle(fontSize: 15)),
              value: _instantOnly,
              onChanged: (v) => setState(() => _instantOnly = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط آگهی‌های دارای تصویر', style: TextStyle(fontSize: 15)),
              value: _hasImageOnly,
              onChanged: (v) => setState(() => _hasImageOnly = v),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('فقط آگهی‌های ویژه (فوری، پله یا نردبان)', style: TextStyle(fontSize: 15)),
              value: _featuredOnly,
              onChanged: (v) => setState(() => _featuredOnly = v),
            ),
            const SizedBox(height: 8),
            AnimatedBuilder(
              animation: Listenable.merge(<Listenable>[_minController, _maxController, _depositController, ..._specCtrls.values]),
              builder: (context, _) {
                final count = market.countFor(_draftFilters(market));
                return FilledButton(
                  onPressed: () {
                    market.setUnit(_unit);
                    market.setMaxDeposit(parsePersianNumber(_depositController.text));
                    market.setCondition(_condition);
                    market.setPriceRange(parsePersianNumber(_minController.text), parsePersianNumber(_maxController.text));
                    market.setVerifiedOnly(_verifiedOnly);
                    market.setInstantOnly(_instantOnly);
                    market.setHasImageOnly(_hasImageOnly);
                    market.setFeaturedOnly(_featuredOnly);
                    market.setAvailableDate(_availableDate);
                    market.setSpecFilters(_draftFilters(market).specFilters);
                    Navigator.pop(context);
                  },
                  child: Text('نمایش نتایج (${toPersianDigits(count.toString())} آگهی)'),
                );
              },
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
      child: Text(text, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.onSurfaceVariant)),
    );
  }
}
