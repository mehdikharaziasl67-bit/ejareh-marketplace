import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/auth_provider.dart';
import '../providers/chat_provider.dart';
import '../providers/dashboard_provider.dart';
import '../providers/notifications_provider.dart';
import 'foryou/foryou_screen.dart';
import 'home/home_screen.dart';
import 'messages/messages_screen.dart';
import 'dashboard/dashboard_screen.dart';
import 'dashboard/tab_my_listings.dart';
import 'dashboard/tab_requests.dart';
import 'wizard/wizard_screen.dart';
import '../core/auth_guard.dart';

class MainShell extends StatefulWidget {
  /// هندلر بازکردن «حساب من» روی همین پوسته، برای صفحه‌هایی که روی شِل پوش شده‌اند (مثل جزئیات اعلان).
  /// با این کار داشبورد به‌جای پوش‌شدن روی صفحه، تب شِل می‌شود و نوبار باتوم همیشه می‌ماند.
  static void Function(int initialTab)? openAccountHandler;

  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;

  /// نوبار در هر دو حالت کپسول شناور است:
  /// اسکرول به سمت پایین (انتهای فهرست) ← آیکن + نام صفحه؛
  /// بالای فهرست / اسکرول به سمت بالا ← فقط آیکن. حالت پیش‌فرض: فقط آیکن.
  bool _compact = true;

  /// انباشت حرکت اسکرول؛ تغییر حالت درست پس از ۲ پیکسل حرکت کاربر اعمال می‌شود
  double _scrollAccum = 0;

  final _homeKey = GlobalKey<HomeScreenState>();

  /// تب شروع داشبورد هنگام بازشدن «حساب من» از صفحه‌های پوش‌شده (مثلاً ۸ = پروفایل از اعلان امنیتی)
  int _dashboardTab = 0;

  @override
  void initState() {
    super.initState();
    MainShell.openAccountHandler = _openAccountTab;
  }

  @override
  void dispose() {
    if (identical(MainShell.openAccountHandler, _openAccountTab)) {
      MainShell.openAccountHandler = null;
    }
    super.dispose();
  }

  /// بازکردن حساب کاربری (داشبورد) روی شِل: نوبار می‌ماند و کاربر بین صفحه‌ها جابه‌جا می‌شود
  void _openAccountTab(int initialTab) {
    if (!mounted) return;
    setState(() {
      _dashboardTab = initialTab;
      _index = 5;
      _compact = true;
      _scrollAccum = 0;
    });
  }

  // صفحه جستجو با صفحه اصلی یکی است: تب جستجو همان خانه را با فوکوس روی فیلد سرچ نشان می‌دهد
  // صفحات تب‌ها بر اساس نقش: اجاره‌گیرنده ← برای شما / اجاره‌دهنده ← آگهی‌های من و درخواست‌ها
  // حساب کاربری (DashboardScreen، ایندکس ۵) در نوبار نیست و فقط از آواتار هدر خانه باز می‌شود
  List<Widget> _tabs(bool owner) => [
        HomeScreen(
            key: _homeKey,
            searchMode: _index == 2,
            onOpenTab: (i) {
              if (mounted) {
                setState(() {
                  _index = i;
                  if (i == 5) _dashboardTab = 0;
                });
              }
            }),
        owner ? TabMyListings(onBack: () { if (mounted) setState(() => _index = 0); }) : const ForYouScreen(),
        SizedBox.shrink(), // تب جستجو (اجاره‌گیرنده) / جای دکمه‌ی ＋ (اجاره‌دهنده) — در هر دو حالت خانه نمایش داده می‌شود
        owner ? const TabRequests() : SizedBox.shrink(),
        MessagesScreen(),
        DashboardScreen(key: ValueKey(_dashboardTab), initialTab: _dashboardTab),
      ];

  Future<void> _openWizard() async {
    if (!await requireAuth(context)) return;
    if (!mounted) return;
    final auth = context.read<AuthProvider>();
    if (!auth.isOwnerMode) await auth.setOwnerMode(true);
    if (!mounted) return;
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => const WizardScreen(), fullscreenDialog: true),
    );
    if (created == true && mounted) {
      await context.read<NotificationsProvider>().load();
    }
  }

  bool _handleScroll(ScrollNotification n) {
    if (n.metrics.axis != Axis.vertical) return false;
    if (n is ScrollUpdateNotification) {
      final delta = n.scrollDelta ?? 0;
      bool target = _compact;
      _scrollAccum += delta;
      // تغییر حالت بلافاصله، درست پس از ۲ پیکسل اسکرول کاربر در هر جهت
      if (_scrollAccum > 2) {
        target = false; // اسکرول به سمت پایین: آیکن + نام صفحه
        _scrollAccum = 0;
      } else if (_scrollAccum < -2) {
        target = true; // اسکرول به سمت بالا: فقط آیکن
        _scrollAccum = 0;
      }
      if (target != _compact) {
        setState(() => _compact = target);
      }
    }
    return false;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final isOwner = context.watch<AuthProvider>().isOwnerMode;
    final pendingRequests =
        context.watch<DashboardProvider>().incomingRequests.where((r) => r.status == 'pending').length;
    final unread = context.watch<ChatProvider>().unreadTotal;
    final bottomInset = MediaQuery.paddingOf(context).bottom;
    const anim = Duration(milliseconds: 280);

    return Scaffold(
      // بدنه پشت نوبار شناور امتداد می‌یابد؛ فقط کپسول نوبار و زمینه‌ی صفحه زیرش دیده می‌شود
      extendBody: true,
      body: NotificationListener<ScrollNotification>(
        onNotification: _handleScroll,
        child: IndexedStack(index: _index == 2 ? 0 : _index, children: _tabs(isOwner)),
      ),
      bottomNavigationBar: AnimatedContainer(
        duration: anim,
        curve: Curves.easeInOut,
        clipBehavior: Clip.antiAlias,
        margin: EdgeInsets.fromLTRB(_compact ? 44 : 20, 0, _compact ? 44 : 20, 12 + bottomInset),
        decoration: BoxDecoration(
          color: Theme.of(context).bottomNavigationBarTheme.backgroundColor,
          borderRadius: BorderRadius.circular(24),
          border: Border.all(color: scheme.outlineVariant.withValues(alpha: 0.5)),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: 0.14),
              blurRadius: 20,
              offset: const Offset(0, 6),
            ),
          ],
        ),
        child: Padding(
          padding: const EdgeInsets.all(2),
          child: AnimatedSize(
            duration: anim,
            curve: Curves.easeInOut,
            alignment: Alignment.bottomCenter,
            child: SizedBox(
              height: _compact ? 58 : 72,
              child: Row(
                children: [
                  _navItem(0, Icons.home_outlined, Icons.home_rounded, 'خانه', scheme),
                  if (isOwner) ...[
                    _navItem(1, Icons.shopping_bag_outlined, Icons.shopping_bag_rounded, 'آگهی‌های من', scheme),
                    _ctaNavItem(scheme),
                    _navItem(3, Icons.fact_check_outlined, Icons.fact_check_rounded, 'درخواست‌ها', scheme, badge: pendingRequests),
                    _navItem(4, Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'پیام‌ها', scheme, badge: unread),
                  ] else ...[
                    _navItem(1, Icons.auto_awesome_outlined, Icons.auto_awesome, 'برای شما', scheme),
                    _navItem(2, Icons.search_outlined, Icons.search_rounded, 'جستجو', scheme),
                    _navItem(4, Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'پیام‌ها', scheme, badge: unread),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  /// گزینه «ثبت آگهی» در مرکز نوبار: دایره با علامت + و برچسب زیر آن (هم‌ریتم بقیه گزینه‌ها)
  Widget _ctaNavItem(ColorScheme scheme) {
    return Expanded(
      child: InkWell(
        borderRadius: BorderRadius.circular(999),
        onTap: _openWizard,
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            AnimatedContainer(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeInOut,
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: scheme.surface,
                border: Border.all(color: scheme.primary, width: 2),
                boxShadow: [BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 6, offset: const Offset(0, 2))],
              ),
              child: Icon(Icons.add_rounded, color: scheme.primary, size: 24),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeInOut,
              alignment: Alignment.topCenter,
              child: _compact
                  ? const SizedBox.shrink()
                  : Padding(
                      padding: const EdgeInsets.only(top: 2),
                      child: Text('ثبت آگهی', maxLines: 1, softWrap: false, style: TextStyle(fontSize: 12, height: 1.3, color: scheme.primary, fontWeight: FontWeight.w600)),
                    ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _navItem(
    int index,
    IconData outline,
    IconData filled,
    String label,
    ColorScheme scheme, {
    int badge = 0,
    int weight = 1,
  }) {
    final selected = _index == index;
    final color = selected ? scheme.primary : scheme.onSurfaceVariant;
    return Expanded(
      flex: weight,
      child: InkWell(
        onTap: () async {
          // پیام‌ها شخصی است: مهمان به صفحه ورود می‌رود (حساب من در نوبار نیست؛ از آواتار هدر خانه باز می‌شود)
          if (index == 4 && !await requireAuth(context)) return;
          if (!mounted) return;
          if (index == 2) {
            // تب جستجو همان صفحه اصلی است: خانه را نشان بده و روی فیلد جستجو فوکوس کن
            setState(() {
              _index = 2;
              _compact = true;
              _scrollAccum = 0;
            });
            WidgetsBinding.instance.addPostFrameCallback((_) => _homeKey.currentState?.focusSearch());
            return;
          }
          setState(() {
            _index = index;
            _compact = true; // با تعویض تب، حالت پیش‌فرض (فقط آیکن) برمی‌گردد
            _scrollAccum = 0;
          });
        },
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Container(
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: selected ? scheme.primaryContainer.withValues(alpha: 0.55) : Colors.transparent,
              ),
              child: Badge(
                isLabelVisible: badge > 0,
                label: Text(badge > 99 ? '۹۹+' : badge.toString(), style: const TextStyle(fontSize: 11)),
                child: Icon(selected ? filled : outline, color: color, size: 22),
              ),
            ),
            AnimatedSize(
              duration: const Duration(milliseconds: 220),
              curve: Curves.easeInOut,
              alignment: Alignment.topCenter,
              child: _compact
                  ? const SizedBox.shrink()
                  : Padding(
                      padding: const EdgeInsets.only(top: 1),
                      child: Text(label, maxLines: 1, softWrap: false, overflow: TextOverflow.visible, style: TextStyle(fontSize: 12, height: 1.3, color: color, fontWeight: selected ? FontWeight.w600 : FontWeight.w300)),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
