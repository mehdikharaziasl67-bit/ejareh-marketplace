import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/chat_provider.dart';
import '../providers/notifications_provider.dart';
import 'home/home_screen.dart';
import 'search/search_screen.dart';
import 'messages/messages_screen.dart';
import 'dashboard/dashboard_screen.dart';
import 'wizard/wizard_screen.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;

  static const _tabs = [
    HomeScreen(),
    SearchScreen(),
    SizedBox.shrink(), // جای دکمه‌ی ثبت آگهی
    MessagesScreen(),
    DashboardScreen(),
  ];

  Future<void> _openWizard() async {
    final created = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => const WizardScreen(), fullscreenDialog: true),
    );
    if (created == true && mounted) {
      await context.read<NotificationsProvider>().load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final unread = context.watch<ChatProvider>().unreadTotal;

    return Scaffold(
      body: IndexedStack(index: _index == 2 ? 0 : _index, children: _tabs),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: Theme.of(context).bottomNavigationBarTheme.backgroundColor,
          border: Border(top: BorderSide(color: scheme.outlineVariant.withValues(alpha: 0.5))),
        ),
        child: SafeArea(
          top: false,
          child: SizedBox(
            height: 64,
            child: Row(
              children: [
                _navItem(0, Icons.home_outlined, Icons.home_rounded, 'خانه', scheme),
                _navItem(1, Icons.search_rounded, Icons.search_rounded, 'جستجو', scheme, weight: 2),
                Expanded(child: _centerCta(scheme)),
                _navItem(3, Icons.chat_bubble_outline_rounded, Icons.chat_bubble_rounded, 'پیام‌ها', scheme, badge: unread, weight: 2),
                Expanded(child: _navItem(4, Icons.person_outline_rounded, Icons.person_rounded, 'حساب من', scheme)),
              ],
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
        child: Container(
          width: 58,
          height: 58,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: LinearGradient(colors: [scheme.primary, const Color(0xFF2DD4BF)]),
            boxShadow: [BoxShadow(color: scheme.primary.withValues(alpha: 0.4), blurRadius: 12, offset: const Offset(0, 4))],
          ),
          child: const Icon(Icons.add_rounded, color: Colors.white, size: 32),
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
        onTap: () => setState(() => _index = index),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Badge(
              isLabelVisible: badge > 0,
              label: Text(badge > 99 ? '۹۹+' : badge.toString(), style: const TextStyle(fontSize: 9)),
              child: Icon(selected ? filled : outline, color: color, size: 23),
            ),
            const SizedBox(height: 2),
            Text(label, style: TextStyle(fontSize: 10, color: color, fontWeight: selected ? FontWeight.w700 : FontWeight.w400)),
          ],
        ),
      ),
    );
  }
}
