import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../providers/auth_provider.dart';
import '../screens/auth/login_screen.dart';

/// مهمان فقط مرور می‌کند؛ برای بخش‌های شخصی و عملیات نیازمند ورود،
/// صفحه ورود باز می‌شود. اگر کاربر وارد شده باشد true برمی‌گردد.
Future<bool> requireAuth(BuildContext context) async {
  final auth = context.read<AuthProvider>();
  if (auth.isAuthenticated) return true;
  if (!context.mounted) return false;
  await Navigator.of(context).push(
    MaterialPageRoute(builder: (_) => const LoginScreen()),
  );
  return context.mounted && context.read<AuthProvider>().isAuthenticated;
}
