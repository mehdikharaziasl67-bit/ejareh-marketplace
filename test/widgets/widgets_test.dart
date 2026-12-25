import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:ejareh_marketplace/widgets/empty_state.dart';
import 'package:ejareh_marketplace/widgets/rating_stars.dart';
import 'package:ejareh_marketplace/widgets/section_header.dart';
import 'package:ejareh_marketplace/widgets/verified_badge.dart';

void main() {
  Widget wrap(Widget child) => MaterialApp(
        locale: const Locale('fa'),
        home: Directionality(
          textDirection: TextDirection.rtl,
          child: Scaffold(body: child),
        ),
      );

  testWidgets('SectionHeader عنوان فارسی را نمایش می‌دهد', (tester) async {
    await tester.pumpWidget(wrap(const SectionHeader(title: 'آگهی‌های برتر')));
    expect(find.text('آگهی‌های برتر'), findsOneWidget);
  });

  testWidgets('EmptyState عنوان و زیرنویس را نشان می‌دهد', (tester) async {
    await tester.pumpWidget(wrap(const EmptyState(
      icon: Icons.search_off_rounded,
      title: 'چیزی پیدا نشد',
      subtitle: 'عبارت دیگری جستجو کنید.',
    )));
    expect(find.text('چیزی پیدا نشد'), findsOneWidget);
    expect(find.text('عبارت دیگری جستجو کنید.'), findsOneWidget);
  });

  testWidgets('VerifiedBadge نشان «احراز شده» می‌سازد', (tester) async {
    await tester.pumpWidget(wrap(const VerifiedBadge()));
    expect(find.byIcon(Icons.verified), findsOneWidget);
    expect(find.text('احراز شده'), findsOneWidget);
  });

  testWidgets('RatingStars عدد امتیاز را نشان می‌دهد', (tester) async {
    await tester.pumpWidget(wrap(const RatingStars(rating: 4.5, count: 27)));
    expect(find.textContaining('4.5'), findsOneWidget);
  });
}
