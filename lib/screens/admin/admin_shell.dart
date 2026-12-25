import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import 'tab_overview.dart';
import 'tab_moderation.dart';
import 'tab_orders.dart';
import 'tab_users.dart';
import 'tab_requests.dart';
import 'tab_discounts_sms.dart';
import 'tab_cms.dart';
import 'tab_settings.dart';
import 'tab_blacklist.dart';

/// کنسول مدیریت «اجاره» — فقط برای کاربران با isAdmin == true
class AdminShell extends StatelessWidget {
  const AdminShell({super.key});

  static const _tabs = [
    Tab(icon: Icon(Icons.dashboard_outlined, size: 18), text: 'نمای کلی'),
    Tab(icon: Icon(Icons.fact_check_outlined, size: 18), text: 'آگهی‌ها و گزارش‌ها'),
    Tab(icon: Icon(Icons.account_balance_outlined, size: 18), text: 'سفارش‌ها و مالی'),
    Tab(icon: Icon(Icons.group_outlined, size: 18), text: 'کاربران و KYC'),
    Tab(icon: Icon(Icons.assignment_outlined, size: 18), text: 'درخواست‌ها'),
    Tab(icon: Icon(Icons.discount_outlined, size: 18), text: 'تخفیف و پیامک'),
    Tab(icon: Icon(Icons.article_outlined, size: 18), text: 'محتوا و قوانین'),
    Tab(icon: Icon(Icons.settings_outlined, size: 18), text: 'تنظیمات و تعرفه‌ها'),
    Tab(icon: Icon(Icons.block_outlined, size: 18), text: 'لیست سیاه'),
  ];

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return DefaultTabController(
      length: _tabs.length,
      child: Scaffold(
        appBar: AppBar(
          title: Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(color: const Color(0xFFF43F5E), borderRadius: BorderRadius.circular(6)),
                child: const Text('ADMIN', style: TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w900, letterSpacing: 1.5)),
              ),
              const SizedBox(width: 8),
              const Text('پنل مدیریت اجاره', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
            ],
          ),
          actions: [
            IconButton(
              tooltip: 'حالت تیره/روشن',
              onPressed: () => context.read<ThemeProvider>().toggle(),
              icon: Consumer<ThemeProvider>(
                builder: (_, theme, __) => Icon(theme.isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
              ),
            ),
            IconButton(
              tooltip: 'خروج از حساب مدیریت',
              icon: Icon(Icons.logout, color: scheme.error),
              onPressed: () => _confirmLogout(context),
            ),
          ],
          bottom: TabBar(
            isScrollable: true,
            tabAlignment: TabAlignment.start,
            labelStyle: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700),
            unselectedLabelStyle: const TextStyle(fontSize: 10.5),
            dividerColor: Colors.transparent,
            tabs: _tabs,
          ),
        ),
        body: const TabBarView(
          children: [
            AdminOverviewTab(),
            AdminModerationTab(),
            AdminOrdersTab(),
            AdminUsersTab(),
            AdminRequestsTab(),
            AdminDiscountsSmsTab(),
            AdminCmsTab(),
            AdminSettingsTab(),
            AdminBlacklistTab(),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmLogout(BuildContext context) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('خروج از پنل مدیریت'),
        content: const Text('از حساب مدیریت خارج می‌شوید؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('انصراف')),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: Theme.of(context).colorScheme.error), onPressed: () => Navigator.pop(ctx, true), child: const Text('خروج')),
        ],
      ),
    );
    if (confirmed == true && context.mounted) {
      await context.read<AuthProvider>().logout();
    }
  }
}
