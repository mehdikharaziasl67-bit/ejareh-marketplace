import 'package:flutter/material.dart';

/// آواتار با حرف اول نام (برای کاربران بدون عکس)
class AvatarInitial extends StatelessWidget {
  final String name;
  final double radius;

  const AvatarInitial({super.key, required this.name, this.radius = 22});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final trimmed = name.trim();
    final letter = trimmed.isEmpty ? '?' : trimmed[0];
    return CircleAvatar(
      radius: radius,
      backgroundColor: scheme.primaryContainer,
      foregroundColor: scheme.onPrimaryContainer,
      child: Text(
        letter,
        style: TextStyle(fontSize: radius * 0.85, fontWeight: FontWeight.w800, fontFamily: 'Vazirmatn'),
      ),
    );
  }
}
