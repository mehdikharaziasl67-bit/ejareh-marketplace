import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../core/auth_guard.dart';
import '../providers/auth_provider.dart';

/// سوییچ نقش اجاره‌گیرنده/اجاره‌دهنده (مشترک بین هدر خانه و صفحه پروفایل).
/// حالت مالک بخش شخصی است: کاربر مهمان ابتدا وارد حساب می‌شود.
class RoleToggle extends StatelessWidget {
  const RoleToggle({super.key});

  Future<void> _setRole(BuildContext context, bool owner) async {
    final auth = context.read<AuthProvider>();
    if (owner == auth.isOwnerMode) return;
    if (owner && !auth.isAuthenticated) {
      if (!await requireAuth(context)) return;
    }
    if (!context.mounted) return;
    await auth.setOwnerMode(owner);
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final owner = context.watch<AuthProvider>().isOwnerMode;

    Widget opt(String label, bool active, VoidCallback onTap) => Expanded(
          child: InkWell(
            borderRadius: BorderRadius.circular(999),
            onTap: onTap,
            child: Container(
              padding: const EdgeInsets.symmetric(vertical: 9),
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: active ? Colors.white : Colors.transparent,
                borderRadius: BorderRadius.circular(999),
                boxShadow: active
                    ? [BoxShadow(color: Colors.black.withValues(alpha: 0.08), blurRadius: 6, offset: const Offset(0, 2))]
                    : null,
              ),
              child: Text(label,
                  style: TextStyle(
                      fontSize: 14,
                      fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                      color: active ? scheme.primary : scheme.onSurfaceVariant)),
            ),
          ),
        );

    return Material(
      color: scheme.surfaceContainerHighest,
      borderRadius: BorderRadius.circular(999),
      child: Padding(
        padding: const EdgeInsets.all(4),
        child: Row(
          children: [
            opt('اجاره‌گیرنده', !owner, () => _setRole(context, false)),
            opt('اجاره‌دهنده', owner, () => _setRole(context, true)),
          ],
        ),
      ),
    );
  }
}
