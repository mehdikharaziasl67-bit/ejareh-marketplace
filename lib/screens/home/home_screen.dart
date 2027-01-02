import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/auth_guard.dart';
import '../../core/categories.dart';
import '../../core/jalali.dart';
import '../../core/persian_format.dart';
import '../../core/recent_searches.dart';
import '../../core/search_city.dart';
import '../../models/listing.dart';
import '../../models/request.dart';
import '../../models/listing_stats.dart';
import '../../providers/auth_provider.dart';
import '../../providers/dashboard_provider.dart';
import '../../providers/favorites_provider.dart';
import '../../providers/marketplace_provider.dart';
import '../../providers/notifications_provider.dart';
import '../../providers/billing_provider.dart';
import '../../providers/chat_provider.dart';
import '../../widgets/app_image.dart';
import '../../widgets/avatar_initial.dart';
import '../../widgets/city_picker_sheet.dart';
import '../../widgets/empty_state.dart';
import '../../widgets/error_view.dart';
import '../../widgets/listing_card.dart';
import '../../widgets/listing_row.dart';
import '../../widgets/loading_skeleton.dart';
import '../../widgets/role_toggle.dart';
import '../../widgets/section_header.dart';
import '../billing/billing_screen.dart';
import '../dashboard/income_screen.dart';
import '../listing_detail_screen.dart';
import '../main_shell.dart';
import '../notifications_screen.dart';
import '../search/search_screen.dart';
import '../wizard/wizard_screen.dart';

class HomeScreen extends StatefulWidget {
  /// بازکردن یک تب از نوبار توسط صفحه (آواتار ← حساب من، گفتگو ← پیام‌ها)
  final void Function(int index)? onOpenTab;

  /// فقط وقتی تب «جستجو»ی نوبار فعال است true است؛ ردیف چیپ‌های سریع فقط در صفحهٔ جستجو دیده می‌شود
  final bool searchMode;

  const HomeScreen({super.key, this.onOpenTab, this.searchMode = false});

  @override
  State<HomeScreen> createState() => HomeScreenState();
}

class HomeScreenState extends State<HomeScreen> {
  final _queryController = TextEditingController();
  final _searchFocus = FocusNode();
  final _scrollController = ScrollController();
  bool _hasQuery = false;
  List<String> _recentSearches = const [];
  bool _showAll = false;
  MyIncomeTrend? _income;
  late final AuthProvider _auth;
  bool? _lastOwnerMode;
  bool _filterScrollDown = false;
  double _filterAccum = 0;
  double _lastScrollPixels = 0;


  @override
  void initState() {
    super.initState();
    _queryController.addListener(_onQueryTextChanged);
    _scrollController.addListener(_onScrollForFilter);
    _searchFocus.addListener(_onSearchFocusChanged);
    _loadRecentSearches();
    _auth = context.read<AuthProvider>();
    _lastOwnerMode = _auth.isOwnerMode;
    _auth.addListener(_onAuthRoleChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && context.read<AuthProvider>().isOwnerMode) _loadOwnerData();
    });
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
    _auth.removeListener(_onAuthRoleChanged);
    _queryController.removeListener(_onQueryTextChanged);
    _scrollController.removeListener(_onScrollForFilter);
    _searchFocus.removeListener(_onSearchFocusChanged);
    _queryController.dispose();
    _searchFocus.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  void _onQueryTextChanged() {
    final has = _queryController.text.trim().isNotEmpty;
    if (!mounted) return;
    if (has != _hasQuery || (!has && _showAll)) {
      setState(() {
        _hasQuery = has;
        if (!has) _showAll = false;
      });
    }
  }

  void _onSearchFocusChanged() {
    if (mounted) setState(() {});
  }

  Future<void> _loadRecentSearches() async {
    final items = await loadRecentSearches();
    if (!mounted) return;
    setState(() => _recentSearches = items);
  }

  Future<void> _saveRecentSearch(String term) async {
    if (term.trim().isEmpty) return;
    final items = await addRecentSearch(term);
    if (!mounted) return;
    setState(() => _recentSearches = items);
  }

  void _applySearchTerm(String term) {
    final t = term.trim();
    if (t.isEmpty) return;
    _queryController.value = TextEditingValue(text: t, selection: TextSelection.collapsed(offset: t.length));
    context.read<MarketplaceProvider>().setQuery(t);
    _saveRecentSearch(t);
    _searchFocus.unfocus();
  }

  /// نرمال‌سازی برای پیشنهادها: ی/ک عربی، نیم‌فاصله و بزرگی حروف
  String _normalizeForSuggestions(String v) => v
      .trim()
      .toLowerCase()
      .replaceAll('ي', 'ی')
      .replaceAll('ك', 'ک')
      .replaceAll('\u200C', ' ')
      .replaceAll(RegExp(r'\s+'), ' ');

  /// پنل پیشنهادها زیر فیلد جستجو: جستجوهای اخیر (خالی) یا عبارت جاری + مطابقت از آگهی‌های بارگذاری‌شده
  Widget _searchSuggestionsPanel(MarketplaceProvider market) {
    final q = _queryController.text.trim();
    final entries = <({String text, bool recent})>[];
    if (q.isEmpty) {
      for (final r in _recentSearches) {
        entries.add((text: r, recent: true));
      }
    } else {
      entries.add((text: q, recent: false));
      final nq = _normalizeForSuggestions(q);
      final seen = <String>{_normalizeForSuggestions(q)};
      for (final l in market.all) {
        for (final v in [l.title, l.brand ?? '', l.city, l.subcategory ?? '']) {
          final t = v.trim();
          if (t.isEmpty) continue;
          final nv = _normalizeForSuggestions(t);
          if (!nv.contains(nq) || !seen.add(nv)) continue;
          entries.add((text: t, recent: false));
          if (entries.length >= 6) break;
        }
        if (entries.length >= 6) break;
      }
    }
    if (entries.isEmpty) return const SizedBox.shrink();
    final scheme = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(top: 8),
      decoration: BoxDecoration(
        color: scheme.surfaceContainerHighest,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
      ),
      child: Column(
        children: [
          if (q.isEmpty && _recentSearches.isNotEmpty)
            Padding(
              padding: const EdgeInsets.fromLTRB(12, 8, 4, 0),
              child: Row(
                children: [
                  Text('جستجوهای اخیر', style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant, fontWeight: FontWeight.w600)),
                  const Spacer(),
                  TextButton(
                    onPressed: () async {
                      await clearRecentSearches();
                      if (mounted) setState(() => _recentSearches = const []);
                    },
                    child: const Text('پاک کردن', style: TextStyle(fontSize: 12.5)),
                  ),
                ],
              ),
            ),
          for (var i = 0; i < entries.length; i++) ...[
            InkWell(
              borderRadius: BorderRadius.circular(14),
              onTap: () => _applySearchTerm(entries[i].text),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                child: Row(
                  children: [
                    Icon(entries[i].recent ? Icons.history_rounded : Icons.search_rounded, size: 18, color: scheme.onSurfaceVariant),
                    const SizedBox(width: 10),
                    Expanded(child: Text(entries[i].text, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5))),
                  ],
                ),
              ),
            ),
            if (i < entries.length - 1)
              Divider(height: 1, indent: 40, endIndent: 12, color: scheme.outlineVariant.withValues(alpha: 0.5)),
          ],
        ],
      ),
    );
  }

  /// جهت اسکرول برای پنهان/نمایان‌شدن دکمه فیلتر: پایین ← مخفی، بالا ← نمایان (پس از ۲ پیکسل)
  void _onScrollForFilter() {
    if (!_scrollController.hasClients) return;
    final px = _scrollController.position.pixels;
    final d = px - _lastScrollPixels;
    _lastScrollPixels = px;
    _filterAccum += d;
    bool? down;
    if (_filterAccum > 2) {
      down = true;
      _filterAccum = 0;
    } else if (_filterAccum < -2) {
      down = false;
      _filterAccum = 0;
    }
    if (down != null && down != _filterScrollDown && mounted) {
      final d = down;
      setState(() => _filterScrollDown = d);
    }
  }

  void _scrollToTop() {
    if (_scrollController.hasClients) {
      _scrollController.animateTo(0, duration: const Duration(milliseconds: 300), curve: Curves.easeInOut);
    }
  }

  /// فوکوس روی فیلد جستجو (از تب جستجو در نوبار)
  void focusSearch() {
    if (!mounted) return;
    if (context.read<AuthProvider>().isOwnerMode) return;
    _scrollToTop();
    _searchFocus.requestFocus();
  }

  Widget _cityButton(MarketplaceProvider market, ColorScheme scheme) {
    return Material(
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
                child: Icon(Icons.location_on_rounded, size: 18, color: scheme.onPrimaryContainer),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  citySelectionLabel(market.filters.cities),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: scheme.onPrimaryContainer),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// چیپ دسته‌ی انتخاب‌شده به‌جای ویجت شهر؛ با دکمه‌ی × از انتخاب دسته خارج می‌شویم
  Widget _categoryChip(MarketplaceProvider market, ColorScheme scheme) {
    final info = infoForSlug(market.filters.categorySlug);
    return Material(
      color: scheme.primaryContainer.withValues(alpha: 0.32),
      borderRadius: BorderRadius.circular(14),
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
              child: Icon(info.icon, size: 18, color: scheme.onPrimaryContainer),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                info.title,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: scheme.onPrimaryContainer),
              ),
            ),
            IconButton(
              icon: const Icon(Icons.close, size: 18),
              color: scheme.onPrimaryContainer,
              visualDensity: VisualDensity.compact,
              padding: EdgeInsets.zero,
              constraints: const BoxConstraints(minWidth: 28, minHeight: 28),
              tooltip: 'حذف دسته‌بندی',
              onPressed: () => market.setCategory(null),
            ),
          ],
        ),
      ),
    );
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



  void _onAuthRoleChanged() {
    if (!mounted) return;
    final owner = _auth.isOwnerMode;
    if (_lastOwnerMode != null && owner != _lastOwnerMode) {
      if (owner) _loadOwnerData();
      _scrollToTop();
    }
    _lastOwnerMode = owner;
  }

  Future<void> _loadOwnerData() async {
    final dash = context.read<DashboardProvider>();
    final uid = context.read<AuthProvider>().user?.id;
    await dash.load(myUserId: uid);
    if (!mounted) return;
    try {
      final payload = await dash.api.getMyListingStatsPayload();
      if (mounted) setState(() => _income = payload.income);
    } catch (_) {/* کارت درآمد با «۰ تومان» می‌ماند */}
  }

  // آواتار هدر تنها ورودی حساب کاربری است (حساب من از نوبار حذف شده است)
  Future<void> _openProfileTab() async {
    final auth = context.read<AuthProvider>();
    if (!auth.isAuthenticated && !await requireAuth(context)) return;
    if (!mounted) return;
    widget.onOpenTab?.call(5);
  }


  Widget _ownerStat(String value, String label, IconData icon) {
    final scheme = Theme.of(context).colorScheme;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 6),
        decoration: BoxDecoration(
          color: scheme.surface,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
        ),
        child: Column(
          children: [
            Container(
              width: 36,
              height: 36,
              decoration: BoxDecoration(shape: BoxShape.circle, color: scheme.primary.withValues(alpha: 0.10)),
              child: Icon(icon, size: 18, color: scheme.primary),
            ),
            const SizedBox(height: 8),
            Text(value, style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: scheme.onSurface)),
            const SizedBox(height: 2),
            Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
          ],
        ),
      ),
    );
  }

  /// بازکردن یک تب داشبورد روی شِل اصلی (نوبار می‌ماند)؛ مثلاً آمار (۲)، صورتحساب (۵)، پروفایل (۸)
  void _openAccountTab(int tab) {
    final open = MainShell.openAccountHandler;
    if (open != null) {
      open(tab);
    } else {
      widget.onOpenTab?.call(5);
    }
  }

  Future<void> _openWizardFromHome() async {
    if (!await requireAuth(context)) return;
    if (!mounted) return;
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => const WizardScreen(), fullscreenDialog: true),
    );
    if (created == true && mounted) {
      _loadOwnerData();
      context.read<NotificationsProvider>().load();
    }
  }

  /// برچسب+مقدار سفید روی کارت درآمد گرادیانی (امسال/مجموع کل)
  Widget _incomeMini(String label, String value) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.85))),
        const SizedBox(height: 3),
        Text(value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            softWrap: false,
            style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: Colors.white)),
      ],
    );
  }

  /// نسخهٔ خوانای یک رنگ روی پس‌زمینهٔ هم‌رنگِ کم‌رنگش: روشن ← تیره‌تر، تیره ← روشن‌تر
  Color _readableOnTint(Color c) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Color.lerp(c, dark ? Colors.white : Colors.black, dark ? 0.28 : 0.22)!;
  }

  /// ردیف «نیازمند توجه» در کارت اقدامات لازم خانهٔ مالک
  Widget _attentionRow(ColorScheme scheme, IconData icon, String label, int count, VoidCallback onTap) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 9),
        child: Row(
          children: [
            Container(
              width: 34,
              height: 34,
              decoration: BoxDecoration(shape: BoxShape.circle, color: scheme.primary.withValues(alpha: 0.10)),
              child: Icon(icon, size: 18, color: scheme.primary),
            ),
            const SizedBox(width: 10),
            Expanded(child: Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600))),
            Text(toPersianDigits(count.toString()), style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: scheme.primary)),
            const SizedBox(width: 4),
            Icon(Icons.chevron_left, size: 18, color: scheme.onSurfaceVariant),
          ],
        ),
      ),
    );
  }

  /// کاشی دسترسی سریع خانهٔ مالک (هم‌تناسب با کارت‌های آمار سریع)
  Widget _quickTile(ColorScheme scheme, IconData icon, String label, VoidCallback onTap) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
          decoration: BoxDecoration(
            color: scheme.surface,
            borderRadius: BorderRadius.circular(16),
            border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
          ),
          child: Column(
            children: [
              Container(
                width: 38,
                height: 38,
                decoration: BoxDecoration(shape: BoxShape.circle, color: scheme.primary.withValues(alpha: 0.10)),
                child: Icon(icon, size: 20, color: scheme.primary),
              ),
              const SizedBox(height: 7),
              Text(label, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
            ],
          ),
        ),
      ),
    );
  }

  String _statusLabel(String s) => switch (s) {
        'active' => 'فعال',
        'pending_review' => 'در انتظار بررسی',
        'pending_payment' => 'در انتظار پرداخت',
        'paused' => 'متوقف',
        'rejected' => 'رد شده',
        _ => s,
      };

  String _ownerPriceText(Listing l) {
    if (l.priceHourly != null && l.priceHourly! > 0) return 'اجاره ساعتی: ${formatToman(l.priceHourly)}';
    if (l.priceDaily != null && l.priceDaily! > 0) return 'اجاره روزانه: ${formatToman(l.priceDaily)}';
    if (l.priceMonthly != null && l.priceMonthly! > 0) return 'اجاره ماهانه: ${formatToman(l.priceMonthly)}';
    if (l.priceWeekly != null && l.priceWeekly! > 0) return 'اجاره هفتگی: ${formatToman(l.priceWeekly)}';
    if (l.priceYearly != null && l.priceYearly! > 0) return 'اجاره سالانه: ${formatToman(l.priceYearly)}';
    return 'توافقی';
  }

  String _requestTime(String? iso) {
    if (iso == null || iso.isEmpty) return '';
    final dt = DateTime.tryParse(iso);
    if (dt == null) return '';
    final diff = DateTime.now().difference(dt);
    if (diff.isNegative) return '';
    if (diff.inMinutes < 60) {
      final m = diff.inMinutes < 1 ? 1 : diff.inMinutes;
      return '${toPersianDigits(m.toString())} دقیقه پیش';
    }
    if (diff.inHours < 24) return '${toPersianDigits(diff.inHours.toString())} ساعت پیش';
    if (diff.inDays == 1) return 'دیروز';
    if (diff.inDays < 30) return '${toPersianDigits(diff.inDays.toString())} روز پیش';
    return '';
  }

  Widget _requestCard(DashboardProvider dash, RentalRequest r, ColorScheme scheme) {
    final who = (r.renterName != null && r.renterName!.trim().isNotEmpty)
        ? r.renterName!
        : ((r.counterpartyName != null && r.counterpartyName!.trim().isNotEmpty) ? r.counterpartyName! : 'درخواست‌کننده');
    final time = _requestTime(r.createdAt);
    final days = r.days;
    final duration = (days != null && days > 0)
        ? (days >= 30 && days % 30 == 0
            ? '، به مدت ${toPersianDigits((days ~/ 30).toString())} ماه'
            : '، به مدت ${toPersianDigits(days.toString())} روز')
        : '';
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 10),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: scheme.surface,
          border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.7)),
          borderRadius: BorderRadius.circular(18),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Expanded(child: Text(who, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
                if (time.isNotEmpty) ...[
                  const SizedBox(width: 8),
                  Icon(Icons.schedule_outlined, size: 13, color: scheme.onSurfaceVariant),
                  const SizedBox(width: 3),
                  Text(time, style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                ],
              ],
            ),
            const SizedBox(height: 5),
            Text('درخواست اجاره «${r.listingTitle ?? 'آگهی'}»$duration',
                style: TextStyle(fontSize: 13.5, height: 1.7, color: scheme.onSurfaceVariant)),
            if (r.totalPrice != null && r.totalPrice! > 0) ...[
              const SizedBox(height: 3),
              Row(
                children: [
                  Icon(Icons.payments_outlined, size: 14, color: scheme.onSurfaceVariant),
                  const SizedBox(width: 4),
                  Text('مبلغ کل: ${formatToman(r.totalPrice)}', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                ],
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: FilledButton.icon(
                    onPressed: () => dash.updateRequestStatus(r.id, 'approved'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                    ),
                    icon: const Icon(Icons.check_rounded, size: 17),
                    label: const Text('تأیید درخواست', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () => widget.onOpenTab?.call(4),
                    style: OutlinedButton.styleFrom(
                      minimumSize: const Size(0, 44),
                      foregroundColor: scheme.onSurface,
                      side: BorderSide(color: scheme.outlineVariant),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(999)),
                    ),
                    icon: const Icon(Icons.chat_bubble_outline_rounded, size: 16),
                    label: const Text('گفتگو', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }


  Widget _ownerListingRow(Listing l, ColorScheme scheme) {
    final cover = l.images.isNotEmpty ? l.images.first : null;
    final stColor = l.status == 'active' ? scheme.primary : (scheme.brightness == Brightness.dark ? const Color(0xFFFBBF24) : const Color(0xFFB45309));
    return InkWell(
      onTap: () => _openDetail(l),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                          child: Text(l.title,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, height: 1.5))),
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                        decoration: BoxDecoration(
                            color: stColor.withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: stColor.withValues(alpha: 0.35))),
                        child: Text(_statusLabel(l.status), maxLines: 1, overflow: TextOverflow.ellipsis, softWrap: false,
                            style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: stColor)),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 10,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(Icons.visibility_outlined, size: 14, color: scheme.onSurfaceVariant),
                          const SizedBox(width: 4),
                          Text('${toPersianDigits(l.views.toString())} بازدید', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                        ],
                      ),
                      if (l.ownerRating > 0)
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.star_rounded, size: 14, color: Color(0xFFF59E0B)),
                            const SizedBox(width: 4),
                            Text('${toPersianDigits(l.ownerRating.toStringAsFixed(1)).replaceAll('.', '٫')} امتیاز مالک',
                                style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                          ],
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(_ownerPriceText(l),
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: scheme.primary)),
                ],
              ),
            ),
            const SizedBox(width: 12),
            ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: SizedBox(
                width: 92,
                height: 92,
                child: cover != null && cover.isNotEmpty
                    ? AppImage(imageUrl: cover, width: 92, height: 92, fit: BoxFit.cover)
                    : Container(
                        color: scheme.surfaceContainerHighest,
                        child: Icon(Icons.image_outlined, color: scheme.onSurfaceVariant, size: 26)),
              ),
            ),
          ],
        ),
      ),
    );
  }


  /// محتوای صفحه اصلی مالک: درآمد، آمار، درخواست‌های جدید، آگهی‌های فعال من
  List<Widget> _ownerSliverList(DashboardProvider dash, ColorScheme scheme,
      {int unreadChats = 0, int pendingOrders = 0, int adCredits = 0, String? kycStatus}) {
    if (dash.loading && dash.myListings.isEmpty) {
      return const [
        SliverToBoxAdapter(
            child: Padding(padding: EdgeInsets.fromLTRB(16, 18, 16, 0), child: LoadingSkeleton(count: 3))),
        SliverToBoxAdapter(child: SizedBox(height: 96)),
      ];
    }
    final activeMine = dash.myListings.where((l) => l.status == 'active').toList();
    final pendingMine =
        dash.myListings.where((l) => l.status == 'pending_review' || l.status == 'pending_payment').toList();
    final mineShown = [...activeMine, ...pendingMine];
    final newRequests = dash.incomingRequests.where((r) => r.status == 'pending').take(3).toList();
    final totalViews = dash.myListings.fold<int>(0, (s, l) => s + l.views);
    // روند درآمد واقعی (۶ ماه اخیر) برای میله‌های کارت درآمد
    final incomeSeries = _income?.series ?? const <IncomeTrendBucket>[];
    final recentIncome = incomeSeries.length > 6 ? incomeSeries.sublist(incomeSeries.length - 6) : incomeSeries;
    final maxIncome = recentIncome.fold<int>(0, (m, b) => b.amount > m ? b.amount : m);
    final thisYearIncome = incomeForJalaliYear(_income, JalaliDate.fromGregorian(DateTime.now()).year);
    // مجموع سهمیه‌های رایگان ارتقا از متای آگهی‌ها
    var freeQuota = 0;
    for (final l in dash.myListings) {
      final m = dash.metaFor(l.id);
      freeQuota += (m?.freePelleRemaining ?? 0) + (m?.freeLadderRemaining ?? 0) + (m?.freeUrgentRemaining ?? 0);
    }
    // پربازدیدترین آگهی
    Listing? topViewed;
    for (final l in dash.myListings) {
      if (l.views > 0 && (topViewed == null || l.views > topViewed!.views)) topViewed = l;
    }
    // فعالیت‌های اخیر (تکمیل/لغو/رد)، تازه‌ترین اول
    final recentActivity = [...dash.requestHistory]
      ..sort((a, b) {
        final da = DateTime.tryParse(a.createdAt ?? '') ?? DateTime.fromMillisecondsSinceEpoch(0);
        final db = DateTime.tryParse(b.createdAt ?? '') ?? DateTime.fromMillisecondsSinceEpoch(0);
        return db.compareTo(da);
      });
    final activityShown = recentActivity.take(3).toList();
    (String, Color) activityMeta(RentalRequest r) => switch (r.status) {
          'completed' => ('تکمیل‌شده', const Color(0xFF10B981)),
          'cancelled' => ('لغوشده', const Color(0xFF64748B)),
          'rejected' => ('ردشده', const Color(0xFFF43F5E)),
          _ => (r.status, scheme.onSurfaceVariant),
        };

    Widget header(String t) => SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
            child: SectionHeader(title: t),
          ),
        );

    return [
      // کارت درآمد ماه (لمس ← صفحهٔ درآمد من: ماهانه/سالانه/هر آگهی)
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 16, 0),
          child: InkWell(
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const IncomeScreen())),
            borderRadius: BorderRadius.circular(20),
            child: Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                gradient: LinearGradient(colors: [scheme.primary, const Color(0xFF115E59)]),
                borderRadius: BorderRadius.circular(20),
                boxShadow: [BoxShadow(color: scheme.primary.withValues(alpha: 0.25), blurRadius: 16, offset: const Offset(0, 6))],
              ),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('درآمد اجاره این ماه',
                                style: TextStyle(fontSize: 13.5, color: Colors.white.withValues(alpha: 0.9))),
                            const SizedBox(height: 8),
                            Text(_income == null ? '…' : formatToman(_income!.thisMonthAmount),
                                style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800, color: Colors.white)),
                            if (_income?.growthPercent != null) ...[
                              const SizedBox(height: 4),
                              Text(
                                '${_income!.growthPercent! >= 0 ? '▲' : '▼'} ${formatPercent(_income!.growthPercent!.abs())} نسبت به ماه قبل',
                                style: TextStyle(fontSize: 12, color: Colors.white.withValues(alpha: 0.85)),
                              ),
                            ],
                          ],
                        ),
                      ),
                      const SizedBox(width: 12),
                      SizedBox(
                        height: 44,
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            for (final b in recentIncome)
                              Container(
                                width: 7,
                                height: b.amount == 0 ? 6.0 : 6 + 34 * b.amount / maxIncome,
                                margin: const EdgeInsets.only(left: 4),
                                decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(3)),
                              ),
                            if (recentIncome.isEmpty)
                              for (final h in [10.0, 16.0, 12.0, 20.0])
                                Container(
                                  width: 7,
                                  height: h,
                                  margin: const EdgeInsets.only(left: 4),
                                  decoration: BoxDecoration(color: Colors.white.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(3)),
                                ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 14),
                  Container(height: 1, color: Colors.white.withValues(alpha: 0.25)),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(child: _incomeMini('امسال', _income == null ? '…' : formatToman(thisYearIncome))),
                      const SizedBox(width: 10),
                      Expanded(child: _incomeMini('مجموع کل', _income == null ? '…' : formatToman(_income!.totalAllTime))),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
      // نیازمند توجه (فقط وقتی موردی هست)
      if (dash.pendingCount > 0 || dash.rejectedCount > 0 || pendingOrders > 0 || unreadChats > 0) ...[
        header('نیازمند توجه'),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 4),
              decoration: BoxDecoration(
                color: scheme.surface,
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
              ),
              child: Column(
                children: [
                  if (dash.pendingCount > 0)
                    _attentionRow(scheme, Icons.hourglass_top_rounded, 'آگهی در انتظار بررسی/پرداخت', dash.pendingCount, () => widget.onOpenTab?.call(1)),
                  if (dash.rejectedCount > 0) ...[
                    if (dash.pendingCount > 0) const Divider(height: 1),
                    _attentionRow(scheme, Icons.block_outlined, 'آگهی ردشده', dash.rejectedCount, () => widget.onOpenTab?.call(1)),
                  ],
                  if (pendingOrders > 0) ...[
                    if (dash.pendingCount > 0 || dash.rejectedCount > 0) const Divider(height: 1),
                    _attentionRow(scheme, Icons.receipt_long_outlined, 'فاکتور باز پرداخت', pendingOrders,
                        () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BillingScreen()))),
                  ],
                  if (unreadChats > 0) ...[
                    if (dash.pendingCount > 0 || dash.rejectedCount > 0 || pendingOrders > 0) const Divider(height: 1),
                    _attentionRow(scheme, Icons.chat_bubble_outline_rounded, 'پیام خوانده‌نشده', unreadChats, () => widget.onOpenTab?.call(4)),
                  ],
                ],
              ),
            ),
          ),
        ),
      ],
      // اعتبار آگهی و سهمیه‌های رایگان ارتقا
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: scheme.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
            ),
            child: Row(
              children: [
                Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(shape: BoxShape.circle, color: scheme.primary.withValues(alpha: 0.10)),
                  child: Icon(Icons.confirmation_number_outlined, size: 22, color: scheme.primary),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('اعتبار آگهی شما', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                      const SizedBox(height: 2),
                      Text('${toPersianDigits(adCredits.toString())} اعتبار', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                      if (freeQuota > 0) ...[
                        const SizedBox(height: 2),
                        Text('${toPersianDigits(freeQuota.toString())} سهمیهٔ رایگان ارتقا (پله/فوری/نردبان)',
                            maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                      ] else if (adCredits == 0)
                        ...[
                          const SizedBox(height: 2),
                          Text('برای ثبت آگهی جدید اعتبار بخرید', style: TextStyle(fontSize: 12, color: scheme.onSurfaceVariant)),
                        ],
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                OutlinedButton(
                  onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BillingScreen())),
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 40), padding: const EdgeInsets.symmetric(horizontal: 14)),
                  child: const Text('خرید اعتبار'),
                ),
              ],
            ),
          ),
        ),
      ),
      // وضعیت احراز هویت
      if (kycStatus == 'verified')
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 0),
            child: Row(
              children: [
                Icon(Icons.verified_rounded, size: 18, color: scheme.primary),
                const SizedBox(width: 6),
                Text('حساب شما احراز هویت شده است', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: scheme.primary)),
              ],
            ),
          ),
        )
      else
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
            child: Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: scheme.primaryContainer.withValues(alpha: 0.35),
                borderRadius: BorderRadius.circular(16),
                border: Border.all(color: scheme.primary.withValues(alpha: 0.25)),
              ),
              child: Row(
                children: [
                  Icon(kycStatus == 'rejected' ? Icons.error_outline_rounded : Icons.verified_user_outlined,
                      size: 26, color: kycStatus == 'rejected' ? scheme.error : scheme.onPrimaryContainer),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          kycStatus == 'pending'
                              ? 'احراز هویت شما در انتظار بررسی است'
                              : kycStatus == 'rejected'
                                  ? 'احراز هویت شما رد شده است'
                                  : 'برای اعتماد بیشتر احراز هویت کنید',
                          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          kycStatus == 'pending'
                              ? 'پس از بررسی مدیر، وضعیت اینجا به‌روز می‌شود.'
                              : kycStatus == 'rejected'
                                  ? 'اطلاعات را بررسی و دوباره ثبت کنید.'
                                  : 'کد ملی و ۴ رقم کارت بانکی لازم است.',
                          style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant),
                        ),
                      ],
                    ),
                  ),
                  if (kycStatus != 'pending')
                    TextButton(
                      onPressed: () => _openAccountTab(8),
                      child: Text(kycStatus == 'rejected' ? 'تلاش دوباره' : 'احراز هویت'),
                    ),
                ],
              ),
            ),
          ),
        ),
      // آمار سریع
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Row(
            children: [
              _ownerStat(toPersianDigits(totalViews.toString()), 'بازدید آگهی‌ها', Icons.visibility_outlined),
              const SizedBox(width: 10),
              _ownerStat(toPersianDigits(newRequests.length.toString()), 'درخواست جدید', Icons.star_rounded),
              const SizedBox(width: 10),
              _ownerStat(toPersianDigits(dash.activeCount.toString()), 'آگهی فعال', Icons.shield_outlined),
            ],
          ),
        ),
      ),
      // دسترسی سریع
      header('دسترسی سریع'),
      SliverToBoxAdapter(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
          child: Row(
            children: [
              _quickTile(scheme, Icons.add_circle_outline_rounded, 'ثبت آگهی', () => _openWizardFromHome()),
              const SizedBox(width: 10),
              _quickTile(scheme, Icons.bar_chart_rounded, 'آمار آگهی‌ها', () => _openAccountTab(2)),
              const SizedBox(width: 10),
              _quickTile(scheme, Icons.receipt_long_outlined, 'صورت‌حساب', () => _openAccountTab(5)),
              const SizedBox(width: 10),
              _quickTile(scheme, Icons.history_rounded, 'تاریخچه', () => _openAccountTab(4)),
            ],
          ),
        ),
      ),
      // درخواست‌های جدید
      if (newRequests.isNotEmpty) ...[
        header('درخواست‌های جدید'),
        SliverList(
          delegate: SliverChildBuilderDelegate(
            (context, i) => _requestCard(dash, newRequests[i], scheme),
            childCount: newRequests.length,
          ),
        ),
      ],
      // آگهی‌های فعال من
      header('آگهی‌های فعال من'),
      if (mineShown.isEmpty)
        const SliverToBoxAdapter(
            child: EmptyState(title: 'هنوز آگهی فعالی ندارید', subtitle: 'با دکمه + اولین آگهی‌تان را ثبت کنید.'))
      else
        SliverList(
          delegate: SliverChildBuilderDelegate(
            (context, i) {
              final l = mineShown[i];
              return Column(
                children: [
                  _ownerListingRow(l, scheme),
                  if (i < mineShown.length - 1)
                    Divider(height: 1, indent: 16, endIndent: 16, color: scheme.outlineVariant.withValues(alpha: 0.5)),
                ],
              );
            },
            childCount: mineShown.length,
          ),
        ),
      // پربازدیدترین آگهی شما
      if (topViewed != null) ...[
        header('پربازدیدترین آگهی شما'),
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 0),
            child: InkWell(
              onTap: () => _openDetail(topViewed!),
              borderRadius: BorderRadius.circular(16),
              child: Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: scheme.surface,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.6)),
                ),
                child: Row(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: topViewed!.images.isEmpty
                          ? Container(width: 64, height: 64, color: scheme.surfaceContainerHighest, child: const Icon(Icons.image_outlined))
                          : AppImage(imageUrl: topViewed!.images.first, width: 64, height: 64),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(topViewed!.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700, height: 1.5)),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              Icon(Icons.visibility_outlined, size: 14, color: scheme.onSurfaceVariant),
                              const SizedBox(width: 4),
                              Text('${toPersianDigits(topViewed!.views.toString())} بازدید', style: TextStyle(fontSize: 13, color: scheme.onSurfaceVariant)),
                            ],
                          ),
                          const SizedBox(height: 2),
                          Text(_ownerPriceText(topViewed!), style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: scheme.primary)),
                        ],
                      ),
                    ),
                    Icon(Icons.chevron_left, size: 20, color: scheme.onSurfaceVariant),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
      // فعالیت‌های اخیر
      if (activityShown.isNotEmpty) ...[
        SliverToBoxAdapter(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 20, 16, 4),
            child: SectionHeader(title: 'فعالیت‌های اخیر', actionLabel: 'همه', onAction: () => _openAccountTab(4)),
          ),
        ),
        SliverList(
          delegate: SliverChildBuilderDelegate(
            (context, i) {
              final r = activityShown[i];
              final (label, color) = activityMeta(r);
              final fg = _readableOnTint(color);
              return InkWell(
                onTap: () => _openAccountTab(4),
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
                  child: Row(
                    children: [
                      ClipRRect(
                        borderRadius: BorderRadius.circular(10),
                        child: (r.listingImage != null && r.listingImage!.isNotEmpty)
                            ? AppImage(imageUrl: r.listingImage!, width: 48, height: 48)
                            : Container(
                                width: 48,
                                height: 48,
                                color: scheme.surfaceContainerHighest,
                                child: Icon(Icons.handshake_outlined, size: 20, color: fg),
                              ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(r.listingTitle ?? 'درخواست اجاره', maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600)),
                            const SizedBox(height: 2),
                            Text(_requestTime(r.createdAt), style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant)),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                        decoration: BoxDecoration(
                          color: color.withValues(alpha: 0.12),
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: color.withValues(alpha: 0.35)),
                        ),
                        child: Text(label, style: TextStyle(fontSize: 11.5, fontWeight: FontWeight.w700, color: fg)),
                      ),
                    ],
                  ),
                ),
              );
            },
            childCount: activityShown.length,
          ),
        ),
      ],
      const SliverToBoxAdapter(child: SizedBox(height: 96)),
    ];
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final market = context.watch<MarketplaceProvider>();
    final favorites = context.watch<FavoritesProvider>();
    final notifications = context.watch<NotificationsProvider>();
    // بازیابی انتخاب شهر ذخیره‌شده در پروفایل پس از لاگین (هم‌تراز سایت)
    final auth = context.watch<AuthProvider>();
    final authUser = auth.user;
    final isOwner = auth.isOwnerMode;
    final dash = context.watch<DashboardProvider>();
    final chat = context.watch<ChatProvider>();
    final billing = context.watch<BillingProvider>();
    if (authUser != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        market.initCities(lastSearchCity: authUser.lastSearchCity, profileCity: authUser.city);
      });
    }
    // حالت نتایج سرچ روی همین صفحه: عبارت/دسته/فیلتر فعال باشد یا «همه» زده شده باشد
    final f = market.filters;
    final hasSearchFilters = f.query.trim().isNotEmpty ||
        f.categorySlug != null ||
        f.subcategory != null ||
        f.specFilters.isNotEmpty ||
        f.maxDeposit != null ||
        f.condition != null ||
        f.minPrice != null ||
        f.maxPrice != null ||
        f.verifiedOnly ||
        f.instantOnly ||
        f.hasImageOnly ||
        f.featuredOnly ||
        f.sort != MarketplaceSort.promoted ||
        f.availableDate != null;
    final showResults = _showAll || hasSearchFilters;
    final resultList = showResults ? market.filtered : market.newest;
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

    Widget quickChip(String label, IconData icon, bool selected, VoidCallback onTap) => Padding(
          padding: const EdgeInsets.only(left: 8),
          child: FilterChip(
            avatar: Icon(icon, size: 15, color: selected ? scheme.primary : scheme.onSurfaceVariant),
            label: Text(label, style: TextStyle(fontSize: 14, fontWeight: selected ? FontWeight.w600 : FontWeight.w500, color: selected ? scheme.primary : scheme.onSurfaceVariant)),
            selectedColor: scheme.primary.withValues(alpha: 0.10),
            selected: selected,
            showCheckmark: false,
            visualDensity: VisualDensity.compact,
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            side: BorderSide(color: selected ? scheme.primary : scheme.outlineVariant),
            onSelected: (_) => onTap(),
          ),
        );

    return Scaffold(
      body: SafeArea(
        child: Column(
          children: [
            // ---------- هدر: آواتار (حساب کاربری) + سوییچ نقش + اعلان ----------
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
              child: Row(
                children: [
                  Material(
                    shape: const CircleBorder(),
                    clipBehavior: Clip.antiAlias,
                    child: InkWell(
                      onTap: _openProfileTab,
                      child: authUser != null
                          ? AvatarInitial(name: (authUser.fullName != null && authUser.fullName!.trim().isNotEmpty) ? authUser.fullName!.trim() : 'کاربر', radius: 19)
                          : Container(
                              width: 38,
                              height: 38,
                              decoration: BoxDecoration(color: scheme.surfaceContainerHighest, shape: BoxShape.circle),
                              child: Icon(Icons.person_outline_rounded, size: 20, color: scheme.onSurfaceVariant),
                            ),
                    ),
                  ),
                  const SizedBox(width: 10),
                  const Expanded(child: RoleToggle()),
                  const SizedBox(width: 10),
                  Material(
                    color: scheme.surfaceContainerHighest,
                    borderRadius: BorderRadius.circular(14),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => Navigator.of(context)
                          .push(MaterialPageRoute(builder: (_) => const NotificationsScreen())),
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
            // ---------- فیلد جستجو (فقط حالت اجاره‌گیرنده) ----------
            if (!isOwner)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 0, 16, 8),
                child: Column(
                  children: [
                    TextField(
                      controller: _queryController,
                      focusNode: _searchFocus,
                      textInputAction: TextInputAction.search,
                      onChanged: (v) => market.setQuery(v),
                      onSubmitted: (v) {
                        _saveRecentSearch(v);
                        _searchFocus.unfocus();
                      },
                      decoration: InputDecoration(
                        hintText: 'جستجوی آگهی، کالا یا شهر…',
                        prefixIcon: const Icon(Icons.search),
                        suffixIcon: _queryController.text.isNotEmpty
                            ? IconButton(
                                icon: const Icon(Icons.clear),
                                onPressed: () {
                                  _queryController.clear();
                                  market.setQuery('');
                                })
                            : null,
                        isDense: true,
                      ),
                    ),
                    if (_searchFocus.hasFocus) _searchSuggestionsPanel(market),
                  ],
                ),
              ),
            Expanded(
              child: isOwner
                  ? RefreshIndicator(
                      onRefresh: _loadOwnerData,
                      child: CustomScrollView(
                        slivers: _ownerSliverList(dash, scheme, unreadChats: chat.unreadTotal, pendingOrders: billing.pendingOrders.length, adCredits: authUser?.adCredits ?? 0, kycStatus: authUser?.kycStatus),
                      ),
                    )
                  : RefreshIndicator(
                onRefresh: () async {
                  await market.load(refresh: true);
                  await notifications.load();
                },
                child: CustomScrollView(
                  controller: _scrollController,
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
                title: Row(
                  children: [
                    Expanded(
                      child: market.filters.categorySlug != null
                          ? _categoryChip(market, scheme)
                          : _cityButton(market, scheme),
                    ),
                    if (_hasQuery && !_filterScrollDown) ...[
                      const SizedBox(width: 8),
                      Material(
                        color: scheme.surfaceContainerHighest,
                        borderRadius: BorderRadius.circular(14),
                        child: InkWell(
                          borderRadius: BorderRadius.circular(14),
                          onTap: () => showListingFilterSheet(context),
                          child: const Padding(
                            padding: EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            child: Icon(Icons.tune_rounded),
                          ),
                        ),
                      ),
                    ],
                  ],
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
                          onTap: () { market.setCategory(kCategories[cat]!.slug); _scrollToTop(); },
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
              // ---------- فیلترهای سریع (فقط صفحهٔ جستجو) ----------
              if (widget.searchMode)
              SliverToBoxAdapter(
                child: Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: SizedBox(
                    height: 42,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      padding: const EdgeInsets.symmetric(horizontal: 8),
                      children: [
                        quickChip('جدیدترین', Icons.fiber_new_outlined, f.sort == MarketplaceSort.newest,
                            () => market.setSort(f.sort == MarketplaceSort.newest ? MarketplaceSort.promoted : MarketplaceSort.newest)),
                        quickChip('ارزان‌ترین', Icons.price_change_outlined, f.sort == MarketplaceSort.cheapest,
                            () => market.setSort(f.sort == MarketplaceSort.cheapest ? MarketplaceSort.promoted : MarketplaceSort.cheapest)),
                        quickChip('گران‌ترین', Icons.payments_outlined, f.sort == MarketplaceSort.mostExpensive,
                            () => market.setSort(f.sort == MarketplaceSort.mostExpensive ? MarketplaceSort.promoted : MarketplaceSort.mostExpensive)),
                        quickChip('ویژه', Icons.star_rounded, f.featuredOnly, () => market.setFeaturedOnly(!f.featuredOnly)),
                        quickChip('دارای تصویر', Icons.photo_outlined, f.hasImageOnly, () => market.setHasImageOnly(!f.hasImageOnly)),
                        quickChip('تحویل فوری', Icons.bolt_rounded, f.instantOnly, () => market.setInstantOnly(!f.instantOnly)),
                        quickChip('مالک احراز‌شده', Icons.verified_rounded, f.verifiedOnly, () => market.setVerifiedOnly(!f.verifiedOnly)),
                      ],
                    ),
                  ),
                ),
              ),
              // ---------- آگهی‌های ویژه ----------
              if (!showResults && market.featured.isNotEmpty) ...[
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 18, 16, 8),
                    child: SectionHeader(title: 'آگهی‌های ویژه و نردبان', actionLabel: 'همه', onAction: () { setState(() => _showAll = true); _scrollToTop(); }),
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
              // ---------- سربرگ حالت «همه» (خروج به نمای اول خانه) ----------
              if (_showAll && !hasSearchFilters)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 2),
                    child: Row(
                      children: [
                        const Expanded(child: Text('همه آگهی‌ها', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600))),
                        IconButton(
                          icon: const Icon(Icons.close, size: 20),
                          tooltip: 'بازگشت به نمای خانه',
                          onPressed: () => setState(() => _showAll = false),
                        ),
                      ],
                    ),
                  ),
                ),
              // ---------- هدر نتایج: تعداد + مرتب‌سازی ----------
              if (showResults)
                SliverToBoxAdapter(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
                    child: Row(
                      children: [
                        Text('${toPersianDigits(resultList.length.toString())} آگهی',
                            style: TextStyle(fontSize: 15.5, color: scheme.onSurface, fontWeight: FontWeight.w700)),
                        const Spacer(),
                        PopupMenuButton<MarketplaceSort>(
                          onSelected: market.setSort,
                          itemBuilder: (_) => MarketplaceSort.values
                              .map((s) => PopupMenuItem(value: s, child: Text(marketplaceSortLabel(s))))
                              .toList(),
                          child: Row(
                            children: [
                              Text(marketplaceSortLabel(f.sort), style: TextStyle(fontSize: 15.5, color: scheme.primary, fontWeight: FontWeight.w600)),
                              Icon(Icons.arrow_drop_down, color: scheme.primary),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              // ---------- فهرست آگهی‌ها ----------
              if (market.loading && market.all.isEmpty)
                const SliverToBoxAdapter(child: Padding(padding: EdgeInsets.symmetric(horizontal: 16), child: LoadingSkeleton(count: 2)))
              else if (market.error != null && market.all.isEmpty)
                SliverToBoxAdapter(child: ErrorView(message: market.error!, onRetry: () => market.load(refresh: true)))
              else if (resultList.isEmpty)
                SliverToBoxAdapter(child: showResults
                    ? const EmptyState(title: 'نتیجه‌ای پیدا نشد', subtitle: 'عبارت یا فیلتر دیگری را امتحان کنید.')
                    : const EmptyState(title: 'هنوز آگهی فعالی ثبت نشده است', subtitle: 'اولین نفری باشید که آگهی ثبت می‌کند!'))
              else
                SliverList(
                  delegate: SliverChildBuilderDelegate(
                    (context, i) => newestRow(resultList[i], i < resultList.length - 1),
                    childCount: resultList.length,
                  ),
                ),
              const SliverToBoxAdapter(child: SizedBox(height: 96)),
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

