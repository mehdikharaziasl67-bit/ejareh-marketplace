import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/chat_provider.dart';
import '../providers/notifications_provider.dart';
import 'foryou/foryou_screen.dart';
import 'home/home_screen.dart';
import 'messages/messages_screen.dart';
import 'dashboard/dashboard_screen.dart';
import 'wizard/wizard_screen.dart';
import '../core/auth_guard.dart';

class MainShell extends StatefulWidget {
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

  // صفحه جستجو با صفحه اصلی یکی است: تب جستجو همان خانه را با فوکوس روی فیلد سرچ نشان می‌دهد
  late final List<Widget> _tabs = [
    HomeScreen(key: _homeKey),
    const ForYouScreen(),
    SizedBox.shrink(), // تب جستجو: خانه نمایش داده می‌شود (این اسلات در IndexedStack دیده نمی‌شود)
    SizedBox.shrink(), // جای دکمه‌ی ثبت آگهی
    MessagesScreen(),
    DashboardScreen(),
  ];

  Future<void> _openWizard() async {
    if (!await requireAuth(context)) return;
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
    final unread = context.watch<ChatProvider>().unreadTotal;
    final bottomInset = MediaQuery.paddingOf(context).bottom;
    const anim = Duration(milliseconds: 280);

    return Scaffold(
      // بدنه پشت نوبار شناور امتداد می‌یابد؛ فقط کپسول نوبار و زمینه‌ی صفحه زیرش دیده می‌شود
      extendBody: true,
      body: NotificationListener<ScrollNotification>(
        onNotification: _handleScroll,
        child: IndexedStack(index: _index == 2 || _index == 3 ? 0 : _index, children: _tabs),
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
                  _navItem(1, Icons.auto_awesome_outlined, Icons.auto_awesome, 'برای شما', scheme),
                  _navItem(2, Icons.search_outlined, Icons.search_rounded, 'جستجو', scheme, weight: 2),
                  Expanded(child: _centerCta(scheme)),
                  _navItem(4, Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'پیام‌ها', scheme, badge: unread, weight: 2),
                  _navItem(5, Icons.person_outline_rounded, Icons.person_rounded, 'حساب من', scheme),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _centerCta(ColorScheme scheme) {
    return Center(
      child: GestureDetector(
        onTap: _openWizard,
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 260),
          curve: Curves.easeInOut,
          width: _compact ? 48 : 58,
          height: _compact ? 48 : 58,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(colors: [scheme.primary, const Color(0xFF2DD4BF)]),
            boxShadow: [BoxShadow(color: scheme.primary.withValues(alpha: 0.4), blurRadius: 12, offset: const Offset(0, 4))],
          ),
          child: Icon(Icons.add_rounded, color: Colors.white, size: _compact ? 28 : 32),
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
          // پیام‌ها و حساب من شخصی‌اند: مهمان به صفحه ورود می‌رود
          if ((index == 4 || index == 5) && !await requireAuth(context)) return;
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
