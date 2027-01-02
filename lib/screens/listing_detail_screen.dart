import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/categories.dart';
import '../core/jalali.dart';
import '../core/persian_format.dart';
import '../models/chat.dart';
import '../models/listing.dart';
import '../providers/chat_provider.dart';
import '../providers/favorites_provider.dart';
import '../widgets/app_image.dart';
import '../widgets/avatar_initial.dart';
import '../widgets/jalali_range_picker.dart';
import '../widgets/osm_map.dart';
import '../widgets/rating_stars.dart';
import '../widgets/verified_badge.dart';
import '../api/ejareh_api.dart';
import 'messages/chat_screen.dart';
import '../core/auth_guard.dart';

class ListingDetailScreen extends StatefulWidget {
  final Listing listing;
  const ListingDetailScreen({super.key, required this.listing});

  @override
  State<ListingDetailScreen> createState() => _ListingDetailScreenState();
}

class _ListingDetailScreenState extends State<ListingDetailScreen> {
  int _galleryIndex = 0;
  JalaliDateRange _range = const JalaliDateRange();
  bool _hourlyMode = false;
  int _hours = 2;
  bool _requesting = false;
  bool _startingChat = false;
  List<ListingReview> _reviews = [];
  bool _reviewsLoading = false;

  Listing get listing => widget.listing;

  @override
  void initState() {
    super.initState();
    // ثبت بازدید برای آمار مالک — حذف تکراری و بازدید مالک سمت سرور است.
    context.read<EjarehApi>().recordListingView(listing.id);
    _loadReviews();
  }

  Future<void> _loadReviews() async {
    setState(() => _reviewsLoading = true);
    try {
      _reviews = await context.read<EjarehApi>().listListingReviews(listing.id);
    } catch (_) {
      _reviews = [];
    } finally {
      if (mounted) setState(() => _reviewsLoading = false);
    }
  }

  int? get _dailyPrice {
    if (listing.priceDaily != null) return listing.priceDaily;
    if (listing.priceWeekly != null) return (listing.priceWeekly! / 7).round();
    if (listing.priceMonthly != null) return (listing.priceMonthly! / 30).round();
    if (listing.priceYearly != null) return (listing.priceYearly! / 365).round();
    if (listing.priceHourly != null) return listing.priceHourly! * 24;
    return null;
  }

  ({int count, bool hourly, int rent, int discount, int total})? get _quote {
    if (_hourlyMode && (listing.priceHourly ?? 0) > 0) {
      final rent = listing.priceHourly! * _hours;
      final discount = (rent * listing.discountPct) ~/ 100;
      return (count: _hours, hourly: true, rent: rent, discount: discount, total: rent - discount);
    }
    final nights = _range.nights;
    final daily = _dailyPrice;
    if (nights == null || nights <= 0 || daily == null) return null;
    final rent = daily * nights;
    final discount = (rent * listing.discountPct) ~/ 100;
    return (count: nights, hourly: false, rent: rent, discount: discount, total: rent - discount);
  }

  Future<void> _requestBooking() async {
    if (!await requireAuth(context)) return;
    final quote = _quote;
    if (quote == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('ابتدا مدت اجاره را انتخاب کنید.')));
      return;
    }
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('ثبت درخواست اجاره'),
        content: Text(
          quote.hourly
              ? 'مدت اجاره: ${toPersianDigits(quote.count.toString())} ساعت\n'
                  'مبلغ اجاره: ${formatToman(quote.total)}\n'
                  'ودیعه: ${formatToman(listing.deposit)}\n'
                  'کمیسیون اجاره‌گیرنده: ۰٪\n\n'
                  'درخواست برای مالک ارسال می‌شود.'
              : 'از ${jalaliRangeLabel(_range)}\n'
                  'مبلغ اجاره: ${formatToman(quote.total)}\n'
                  'ودیعه: ${formatToman(listing.deposit)}\n'
                  'کمیسیون اجاره‌گیرنده: ۰٪\n\n'
                  'درخواست برای مالک ارسال می‌شود.',
          style: const TextStyle(height: 1.9),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ارسال درخواست')),
        ],
      ),
    );
    if (confirmed != true) return;
    if (!mounted) return;
    final api = context.read<EjarehApi>();
    setState(() => _requesting = true);
    try {
      // قرارداد سرور: لیبل جلالی کامل + تعداد روز؛ قیمت نهایی را سرور حساب می‌کند.
      // اجاره ساعتی: همان روز + واحد/ساعات جدا ارسال می‌شود تا سرور ساعتی حساب کند.
      final today = JalaliDate.fromGregorian(DateTime.now());
      await api.createRequest(
        listingId: listing.id,
        startDateLabel: JalaliDate.toPersianDigits((_range.start ?? today).toMediumString()),
        endDateLabel: JalaliDate.toPersianDigits((_range.end ?? today).toMediumString()),
        days: quote.hourly ? 1 : quote.count,
        hours: quote.hourly ? quote.count : null,
        rentalUnit: quote.hourly ? 'hourly' : null,
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (ctx) => AlertDialog(
          icon: const Icon(Icons.check_circle, color: Color(0xFF10B981), size: 44),
          title: const Text('درخواست شما ارسال شد'),
          content: const Text('مالک پس از بررسی، وضعیت درخواست را به‌روز می‌کند. نتیجه از طریق اعلان به شما اطلاع داده می‌شود.'),
          actions: [FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('متوجه شدم'))],
        ),
      );
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_messageOf(e))));
    } finally {
      if (mounted) setState(() => _requesting = false);
    }
  }

  Future<void> _startChat() async {
    if (!await requireAuth(context)) return;
    setState(() => _startingChat = true);
    try {
      final conversation = await context.read<EjarehApi>().createConversation(listing.id);
      if (!mounted) return;
      context.read<ChatProvider>().loadConversations();
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => ChatScreen(conversation: conversation)));
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_messageOf(e))));
    } finally {
      if (mounted) setState(() => _startingChat = false);
    }
  }

  Future<void> _report() async {
    final messenger = ScaffoldMessenger.of(context);
    final reason = await showDialog<String>(
      context: context,
      builder: (ctx) {
        final reasons = ['کلاهبرداری / آگهی جعلی', 'قیمت غیرواقعی', 'کالا مطابق آگهی نبود', 'عدم پاسخگویی مالک', 'سایر'];
        return SimpleDialog(
          title: const Text('گزارش تخلف آگهی'),
          children: reasons
              .map((r) => SimpleDialogOption(onPressed: () => Navigator.pop(ctx, r), child: Text(r, style: const TextStyle(fontSize: 15))))
              .toList(),
        );
      },
    );
    if (reason == null || !mounted) return;
    try {
      await context.read<EjarehApi>().submitSafetyReport(listingId: listing.id, reason: reason);
      messenger.showSnackBar(const SnackBar(content: Text('گزارش شما ثبت شد؛ تیم امنیت اجاره بررسی می‌کند.')));
    } catch (e) {
      messenger.showSnackBar(SnackBar(content: Text(_messageOf(e))));
    }
  }

  Future<void> _addReview() async {
    if (!await requireAuth(context)) return;
    double rating = 5;
    final controller = TextEditingController();
    final saved = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setState) => AlertDialog(
          title: const Text('ثبت نظر درباره مالک/کالا'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(
                  5,
                  (i) => IconButton(
                    onPressed: () => setState(() => rating = (i + 1).toDouble()),
                    icon: Icon(i < rating ? Icons.star_rounded : Icons.star_outline_rounded, color: const Color(0xFFF59E0B), size: 32),
                  ),
                ),
              ),
                TextField(controller: controller, maxLines: 3, decoration: const InputDecoration(hintText: 'تجربه‌ی اجاره‌تان را بنویسید…')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
            FilledButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('ثبت نظر')),
          ],
        ),
      ),
    );
    if (saved == true && controller.text.trim().isNotEmpty) {
      if (!mounted) return;
      try {
        await context.read<EjarehApi>().createReview(listing.id, rating, controller.text.trim());
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('نظر شما ثبت شد.')));
          _loadReviews();
        }
      } catch (e) {
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_messageOf(e))));
      }
    }
  }

  String _messageOf(Object e) {
    final s = e.toString();
    final match = RegExp(r'ApiException\(\d+\): ([^)]+)').firstMatch(s);
    if (match != null) return match.group(1)!;
    return s.replaceAll('Exception: ', '');
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final favorites = context.watch<FavoritesProvider>();
    final quote = _quote;
    // روزهای غیرفعال سایت آفست نسبت به امروزند (۰..۲۷)؛ به ISO تقویم تبدیل می‌شوند
    final todayJ = JalaliDate.fromGregorian(DateTime.now());
    final unavailable = <String>{
      ...listing.unavailableDates,
      for (final off in listing.unavailableDayOffsets)
        if (off >= 0 && off < 28) todayJ.addDays(off).toIso(),
    };

    return Scaffold(
      body: CustomScrollView(
        slivers: [
          // ---------- گالری ----------
          SliverAppBar(
            expandedHeight: 280,
            pinned: true,
            backgroundColor: scheme.surface,
            actions: [
              IconButton(
                onPressed: () => favorites.toggle(listing.id),
                icon: Icon(favorites.isFavorite(listing.id) ? Icons.favorite_rounded : Icons.favorite_border_rounded, color: favorites.isFavorite(listing.id) ? const Color(0xFFF43F5E) : null),
              ),
              IconButton(onPressed: _report, icon: const Icon(Icons.flag_outlined)),
            ],
            flexibleSpace: FlexibleSpaceBar(
              background: Stack(
                fit: StackFit.expand,
                children: [
                  if (listing.images.isEmpty)
                    Container(color: scheme.surfaceContainerHighest, child: Icon(Icons.image_outlined, size: 64, color: scheme.outline))
                  else
                    PageView.builder(
                      itemCount: listing.images.length,
                      onPageChanged: (i) => setState(() => _galleryIndex = i),
                      itemBuilder: (context, i) => GestureDetector(
                        onTap: () => _openFullscreen(i),
                        child: AppImage(imageUrl: listing.images[i], fit: BoxFit.cover, width: double.infinity),
                      ),
                    ),
                  if (listing.images.length > 1)
                    Positioned(
                      bottom: 10,
                      left: 0,
                      right: 0,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(
                          listing.images.length,
                          (i) => Container(
                            width: _galleryIndex == i ? 16 : 6,
                            height: 6,
                            margin: const EdgeInsets.symmetric(horizontal: 2),
                            decoration: BoxDecoration(color: Colors.white.withValues(alpha: _galleryIndex == i ? 0.95 : 0.5), borderRadius: BorderRadius.circular(3)),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
          // ---------- محتوا ----------
          SliverList(
            delegate: SliverChildListDelegate([
              Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // عنوان و دسته
                    Row(
                      children: [
                        Chip(label: Text(infoForSlug(listing.categorySlug).title, style: const TextStyle(fontSize: 13))),
                        const Spacer(),
                        if (listing.isUrgent)
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                            decoration: BoxDecoration(color: const Color(0xFFF43F5E), borderRadius: BorderRadius.circular(8)),
                            child: const Text('فوری', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w700)),
                          ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Text(listing.title, style: const TextStyle(fontSize: 21, fontWeight: FontWeight.w700, height: 1.5)),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Icon(Icons.location_on_outlined, size: 15, color: scheme.onSurfaceVariant),
                        const SizedBox(width: 4),
                        Expanded(child: Text([listing.province, listing.city, listing.neighborhood].whereType<String>().where((s) => s.isNotEmpty).join('، '), style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant))),
                      ],
                    ),
                    const SizedBox(height: 14),
                    // ---------- کارت مالک ----------
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(
                          children: [
                            AvatarInitial(name: listing.ownerName, radius: 24),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Flexible(child: Text(listing.ownerName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15))),
                                      if (listing.ownerVerified) ...[const SizedBox(width: 6), const VerifiedBadge(compact: true)],
                                    ],
                                  ),
                                  const SizedBox(height: 3),
                                  RatingStars(rating: listing.ownerRating, count: listing.ownerRatingCount > 0 ? listing.ownerRatingCount : listing.reviewCount),
                                ],
                              ),
                            ),
                            FilledButton.tonalIcon(
                              onPressed: _startingChat ? null : _startChat,
                              style: FilledButton.styleFrom(
                                minimumSize: const Size(0, 40),
                                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                              ),
                              icon: _startingChat
                                  ? const SizedBox(width: 14, height: 14, child: CircularProgressIndicator(strokeWidth: 2))
                                  : const Icon(Icons.chat_bubble_outline_rounded, size: 17),
                              label: const Text('گفتگو'),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 14),
                    // ---------- قیمت و ودیعه ----------
                    const _SectionTitle(icon: Icons.payments_outlined, title: 'هزینه اجاره'),
                    const SizedBox(height: 6),
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(14),
                      decoration: BoxDecoration(color: scheme.primaryContainer.withValues(alpha: 0.35), borderRadius: BorderRadius.circular(14)),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (listing.priceHourly != null) _priceRow('اجاره ساعتی', listing.priceHourly!),
                          if (listing.priceDaily != null) _priceRow('اجاره روزانه', listing.priceDaily!),
                          if (listing.priceWeekly != null) _priceRow('اجاره هفتگی', listing.priceWeekly!),
                          if (listing.priceMonthly != null) _priceRow('اجاره ماهانه', listing.priceMonthly!),
                          if (listing.priceYearly != null) _priceRow('اجاره سالانه', listing.priceYearly!),
                          if (listing.isLongTerm) const SizedBox.shrink(),
                          const Divider(height: 14),
                          _priceRow('ودیعه', listing.deposit, suffix: ' (قابل استرداد)'),
                          if (listing.discountPct > 0)
                            Padding(
                              padding: const EdgeInsets.only(top: 4),
                              child: Text('٪${toPersianDigits(listing.discountPct.toString())} تخفیف برای اجاره طولانی', style: const TextStyle(color: Color(0xFFF43F5E), fontSize: 13, fontWeight: FontWeight.w600)),
                            ),
                          const SizedBox(height: 6),
                          const Row(
                            children: [
                              Icon(Icons.percent_rounded, size: 14, color: Color(0xFF047857)),
                              SizedBox(width: 4),
                              Text('کمیسیون اجاره‌گیرنده: ۰٪', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Color(0xFF047857))),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    // ---------- تقویم و محاسبه ----------
                    if (listing.priceHourly != null && listing.priceHourly! > 0 && !listing.isLongTerm) ...[
                      const _SectionTitle(icon: Icons.schedule_rounded, title: 'مدت اجاره'),
                      const SizedBox(height: 6),
                      SegmentedButton<bool>(
                        segments: const [
                          ButtonSegment(value: false, label: Text('روزانه')),
                          ButtonSegment(value: true, label: Text('ساعتی')),
                        ],
                        selected: {_hourlyMode},
                        onSelectionChanged: (v) => setState(() => _hourlyMode = v.first),
                      ),
                      const SizedBox(height: 6),
                    ],
                    if (_hourlyMode) ...[
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: scheme.outlineVariant)),
                        child: Row(
                          children: [
                            IconButton(
                              onPressed: _hours > 1 ? () => setState(() => _hours--) : null,
                              icon: const Icon(Icons.remove_circle_outline_rounded),
                            ),
                            Expanded(
                              child: Text(
                                '${toPersianDigits(_hours.toString())} ساعت',
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                              ),
                            ),
                            IconButton(
                              // حداکثر ۲۴ ساعت در حالت ساعتی (بیش از یک روز، روزانه حساب می‌شود)
                              onPressed: _hours < 24 ? () => setState(() => _hours++) : null,
                              icon: const Icon(Icons.add_circle_outline_rounded),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                    ] else ...[
                    const _SectionTitle(icon: Icons.calendar_month_outlined, title: 'انتخاب تاریخ و محاسبه هزینه'),
                    const SizedBox(height: 6),
                    InkWell(
                      borderRadius: BorderRadius.circular(12),
                      onTap: () async {
                        final result = await showJalaliRangePicker(
                          context,
                          initialStart: _range.start,
                          initialEnd: _range.end,
                          unavailableIso: unavailable,
                          minNights: listing.minDays,
                          maxNights: listing.maxDays,
                        );
                        if (result != null) setState(() => _range = result);
                      },
                      child: Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(borderRadius: BorderRadius.circular(12), border: Border.all(color: scheme.outlineVariant)),
                        child: Row(
                          children: [
                            Icon(Icons.date_range_rounded, color: scheme.primary),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                _range.start == null ? 'انتخاب بازه تاریخ اجاره (تقویم شمسی)' : jalaliRangeLabel(_range),
                                style: TextStyle(fontSize: 14.5, fontWeight: FontWeight.w600, color: _range.start == null ? scheme.onSurfaceVariant : scheme.onSurface),
                              ),
                            ),
                            const Icon(Icons.edit_calendar_outlined, size: 19),
                          ],
                        ),
                      ),
                    ),
                    ],
                    if (quote != null) ...[
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(color: scheme.surfaceContainerHighest.withValues(alpha: 0.4), borderRadius: BorderRadius.circular(12)),
                        child: Column(
                          children: [
                            _priceRow(
                                quote.hourly
                                    ? 'اجاره ساعتی (${toPersianDigits(quote.count.toString())} ساعت)'
                                    : 'اجاره (${toPersianDigits(quote.count.toString())} شب)',
                                quote.rent),
                            if (quote.discount > 0) _priceRow('تخفیف', -quote.discount, suffix: ''),
                            const Divider(height: 12),
                            _priceRow('جمع کل اجاره', quote.total, bold: true),
                            _priceRow('ودیعه', listing.deposit, suffix: ' (قابل استرداد)'),
                          ],
                        ),
                      ),
                    ],
                    const SizedBox(height: 16),
                    // ---------- مشخصات فنی ----------
                    if (listing.description.isNotEmpty) ...[
                      const _SectionTitle(icon: Icons.subject_outlined, title: 'توضیحات'),
                      const SizedBox(height: 4),
                      Text(listing.description, style: const TextStyle(fontSize: 15, height: 2)),
                      const SizedBox(height: 14),
                    ],
                    if (listing.specs.isNotEmpty || listing.brand != null || listing.model != null) ...[
                      const _SectionTitle(icon: Icons.tune_outlined, title: 'مشخصات فنی'),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          if (listing.brand != null) _specChip('برند', listing.brand!),
                          if (listing.model != null) _specChip('مدل', listing.model!),
                          if (listing.condition != null) _specChip('وضعیت', listing.condition!),
                          ...listing.specs.entries.map((e) => _specChip(e.key, e.value)),
                        ],
                      ),
                      const SizedBox(height: 14),
                    ],
                    // ---------- قوانین ----------
                    const _SectionTitle(icon: Icons.gavel_outlined, title: 'قوانین اجاره'),
                    const SizedBox(height: 6),
                    if (listing.cancellationPolicy != null) _policyRow(Icons.event_busy_outlined, 'لغو رزرو', listing.cancellationPolicy!),
                    if (listing.guaranteeType != null) _policyRow(Icons.verified_user_outlined, 'تضمین', listing.guaranteeType!),
                    _policyRow(Icons.timer_off_outlined, 'ضریب دیرکرد', '${toPersianDigits(listing.lateFeeMultiplier.toStringAsFixed(1))}× اجاره روزانه'),
                    if (listing.declaredValue != null) _policyRow(Icons.inventory_2_outlined, 'ارزش اعلامی کالا', formatToman(listing.declaredValue)),
                    if (listing.requiredDocuments.isNotEmpty) _policyRow(Icons.badge_outlined, 'مدارک لازم', listing.requiredDocuments.join('، ')),
                    const SizedBox(height: 14),
                    // ---------- نقشه ----------
                    const _SectionTitle(icon: Icons.map_outlined, title: 'موقعیت تقریبی روی نقشه'),
                    const SizedBox(height: 8),
                    if (listing.lat != null && listing.lng != null) ...[
                      OsmMapPicker(initialLat: listing.lat, initialLng: listing.lng, readOnly: true, showSearch: false, height: 220),
                      const SizedBox(height: 8),
                      RouteLinksRow(lat: listing.lat!, lng: listing.lng!),
                    ] else
                      Text('موقعیت مکانی برای این آگهی ثبت نشده است.', style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant)),
                    const SizedBox(height: 16),
                    // ---------- نظرات ----------
                    Row(
                      children: [
                        Expanded(child: _SectionTitle(icon: Icons.reviews_outlined, title: 'نظرات (${toPersianDigits(_reviews.length.toString())})')),
                        TextButton.icon(onPressed: _addReview, icon: const Icon(Icons.rate_review_outlined, size: 17), label: const Text('ثبت نظر')),
                      ],
                    ),
                    if (_reviewsLoading)
                      const Padding(padding: EdgeInsets.all(12), child: Center(child: CircularProgressIndicator()))
                    else if (_reviews.isEmpty)
                      Text('هنوز نظری ثبت نشده است.', style: TextStyle(fontSize: 14, color: scheme.onSurfaceVariant))
                    else
                      ..._reviews.map((review) => ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: AvatarInitial(name: review.authorName, radius: 17),
                            title: Row(children: [Flexible(child: Text(review.authorName, maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600))), const SizedBox(width: 6), RatingStars(rating: review.rating, starSize: 12)]),
                            subtitle: Text(review.comment, style: const TextStyle(fontSize: 14, height: 1.8)),
                          )),
                    const SizedBox(height: 110), // فاصله برای دکمه ثابت پایین
                  ],
                ),
              ),
            ]),
          ),
        ],
      ),
      // ---------- دکمه درخواست ثابت پایین ----------
      bottomNavigationBar: SafeArea(
        top: false,
        child: Container(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
          decoration: BoxDecoration(
            color: Theme.of(context).scaffoldBackgroundColor,
            border: Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5))),
          ),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(_dailyPrice != null ? 'روزانه ${formatToman(_dailyPrice)} تومان' : 'قیمت توافقی',
                        style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: scheme.primary)),
                    Text('ودیعه: ${formatToman(listing.deposit)}', style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant)),
                  ],
                ),
              ),
              FilledButton(
                onPressed: _requesting ? null : _requestBooking,
                style: FilledButton.styleFrom(minimumSize: const Size(180, 52)),
                child: _requesting
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4, color: Colors.white))
                    : const Text('درخواست اجاره'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _openFullscreen(int index) {
    Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => Scaffold(
          backgroundColor: Colors.black,
          body: SafeArea(
            child: Stack(
              children: [
                PageView.builder(
                  controller: PageController(initialPage: index),
                  itemCount: listing.images.length,
                  itemBuilder: (_, i) => InteractiveViewer(
                    minScale: 1,
                    maxScale: 5,
                    child: Center(child: AppImage(imageUrl: listing.images[i], fit: BoxFit.contain)),
                  ),
                ),
                Positioned(
                  top: 8,
                  right: 8,
                  child: IconButton(icon: const Icon(Icons.close, color: Colors.white), onPressed: () => Navigator.pop(context)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _priceRow(String label, int? value, {String suffix = '', bool bold = false}) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: Row(
        children: [
          Expanded(child: Text(label, style: TextStyle(fontSize: 14, color: bold ? null : Theme.of(context).colorScheme.onSurfaceVariant, height: 1.6))),
          Text('${formatToman(value)}$suffix', style: TextStyle(fontSize: bold ? 16 : 14, fontWeight: bold ? FontWeight.w700 : FontWeight.w500, color: bold ? Theme.of(context).colorScheme.primary : null)),
        ],
      ),
    );
  }

  Widget _specChip(String key, String value) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(color: Theme.of(context).colorScheme.surfaceContainerHighest.withValues(alpha: 0.45), borderRadius: BorderRadius.circular(10)),
        child: Text('$key: $value', style: const TextStyle(fontSize: 13)),
      );

  Widget _policyRow(IconData icon, String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Icon(icon, size: 17, color: Theme.of(context).colorScheme.primary),
            const SizedBox(width: 8),
            Expanded(
              child: RichText(
                text: TextSpan(
                  style: TextStyle(fontSize: 14, height: 1.8, color: Theme.of(context).colorScheme.onSurface),
                  children: [TextSpan(text: '$label: ', style: const TextStyle(fontWeight: FontWeight.w600)), TextSpan(text: value)],
                ),
              ),
            ),
          ],
        ),
      );
}

class _SectionTitle extends StatelessWidget {
  final IconData icon;
  final String title;
  const _SectionTitle({required this.icon, required this.title});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Icon(icon, size: 18, color: Theme.of(context).colorScheme.primary),
        const SizedBox(width: 6),
        Text(title, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
      ],
    );
  }
}
