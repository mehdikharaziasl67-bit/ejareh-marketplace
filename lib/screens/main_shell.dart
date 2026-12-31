import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/chat_provider.dart';
import '../providers/notifications_provider.dart';
import 'home/home_screen.dart';
import 'search/search_screen.dart';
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

  /// حالت فشرده نوبار: هنگام اسکرول به پایین، نوار به کپسول شناور فقط-آیکونی تبدیل می‌شود
  bool _compact = false;

  static const _tabs = [
    HomeScreen(),
    SearchScreen(),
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
      final pixels = n.metrics.pixels;
      bool target = _compact;
      if (pixels <= 40) {
        target = false; // نزدیک بالای فهرست: همیشه نوار کامل
      } else if (pixels > 140) {
        target = true; // عمق صفحه: کپسول شناور
      } else if (delta > 3) {
        target = true; // اسکرول به سمت انتها (انگشت به بالا)
      } else if (delta < -3) {
        target = false; // اسکرول به سمت ابتدا (انگشت به پایین)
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
      body: NotificationListener<ScrollNotification>(
        onNotification: _handleScroll,
        child: IndexedStack(index: _index == 2 ? 0 : _index, children: _tabs),
      ),
      bottomNavigationBar: AnimatedContainer(
        duration: anim,
        curve: Curves.easeInOut,
        clipBehavior: Clip.antiAlias,
        margin: _compact
            ? EdgeInsets.fromLTRB(44, 0, 44, 12 + bottomInset)
            : EdgeInsets.zero,
        decoration: BoxDecoration(
          color: Theme.of(context).bottomNavigationBarTheme.backgroundColor,
          borderRadius: _compact ? BorderRadius.circular(999) : null,
          border: _compact
              ? Border.all(color: scheme.outlineVariant.withValues(alpha: 0.5))
              : Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5))),
          boxShadow: _compact
              ? [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.14),
                    blurRadius: 20,
                    offset: const Offset(0, 6),
                  ),
                ]
              : const [],
        ),
        child: Padding(
          padding: EdgeInsets.only(bottom: _compact ? 0 : bottomInset),
          child: AnimatedSize(
            duration: anim,
            curve: Curves.easeInOut,
            alignment: Alignment.bottomCenter,
            child: SizedBox(
              height: _compact ? 58 : 66,
              child: Row(
                children: [
                  _navItem(0, Icons.home_outlined, Icons.home_rounded, 'خانه', scheme),
                  _navItem(1, Icons.search_outlined, Icons.search_rounded, 'جستجو', scheme, weight: 2),
                  Expanded(child: _centerCta(scheme)),
                  _navItem(3, Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'پیام‌ها', scheme, badge: unread, weight: 2),
                  _navItem(4, Icons.person_outline_rounded, Icons.person_rounded, 'حساب من', scheme),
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
          if ((index == 3 || index == 4) && !await requireAuth(context)) return;
          if (!mounted) return;
          setState(() {
            _index = index;
            _compact = false; // با تعویض تب، نوار کامل برمی‌گردد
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
                      child: Text(label, style: TextStyle(fontSize: 12, color: color, fontWeight: selected ? FontWeight.w600 : FontWeight.w300)),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
