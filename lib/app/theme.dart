import 'package:flutter/material.dart';

/// هویت بصری «اجاره»:
/// Primary Teal #0F766E (روشن) / #14B8A6 & #2DD4BF (تیره و اکسنت)
/// سطوح: روشن #F7FCFA / #FFFFFF — تیره #0B1120 / #111827
/// وضعیت‌ها: Amber (در انتظار)، Sky (در بررسی)، Emerald (تایید)، Rose (رد/هشدار)
class EjarehTheme {
  static const seed = Color(0xFF0F766E);

  static const statusPending = Color(0xFFF59E0B);
  static const statusReview = Color(0xFF0EA5E9);
  static const statusVerified = Color(0xFF10B981);
  static const statusRejected = Color(0xFFF43F5E);

  static const lightScaffold = Color(0xFFF7FCFA);
  static const darkScaffold = Color(0xFF0B1120);
  static const darkSurface = Color(0xFF111827);

  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: seed,
      brightness: Brightness.light,
      primary: const Color(0xFF0F766E),
      onPrimary: Colors.white,
      secondary: const Color(0xFF14B8A6),
      surface: Colors.white,
      error: const Color(0xFFF43F5E),
    );
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      colorScheme: scheme,
      scaffoldBackgroundColor: lightScaffold,
      fontFamily: 'Vazirmatn',
      textTheme: _textTheme(scheme),
      appBarTheme: const AppBarTheme(
        backgroundColor: Colors.white,
        foregroundColor: Color(0xFF0F172A),
        elevation: 0,
        scrolledUnderElevation: 0.5,
        centerTitle: true,
        titleTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 20, color: Color(0xFF0F172A)),
      ),
      cardTheme: CardThemeData(
        color: Colors.white,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFFDCEBE5)),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: const Color(0xFFEFF7F3),
        selectedColor: const Color(0xFF0F766E),
        secondarySelectedColor: const Color(0xFF0F766E),
        secondaryLabelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, fontWeight: FontWeight.w600, color: Colors.white),
        // رنگ متن چیپِ انتخاب‌نشده صریح و تیره است تا روی پس‌زمینهٔ روشنِ چیپ خوانا بماند
        labelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, color: Color(0xFF334155)),
        side: BorderSide.none,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      ),
      inputDecorationTheme: _inputTheme(scheme, const Color(0xFFDCEBE5), Colors.white),
      filledButtonTheme: _filledButton(),
      outlinedButtonTheme: _outlinedButton(scheme),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: Colors.white,
        selectedItemColor: Color(0xFF0F766E),
        unselectedItemColor: Color(0xFF64748B),
        showUnselectedLabels: true,
        type: BottomNavigationBarType.fixed,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        indicatorColor: const Color(0xFFCCFBF1),
        labelTextStyle: WidgetStateProperty.all(
          const TextStyle(fontFamily: 'Vazirmatn', fontSize: 13),
        ),
      ),
      dividerTheme: const DividerThemeData(color: Color(0xFFDCEBE5), thickness: 1),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: const Color(0xFF0F172A),
        contentTextStyle: const TextStyle(fontFamily: 'Vazirmatn', color: Colors.white),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        titleTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 19, fontWeight: FontWeight.w700, color: scheme.onSurface),
        contentTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 15, height: 1.7, color: scheme.onSurfaceVariant),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: scheme.surface,
        modalBackgroundColor: scheme.surface,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: scheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        elevation: 6,
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 15),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 17),
        ),
      ),
      listTileTheme: ListTileThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        iconColor: scheme.onSurfaceVariant,
        textColor: scheme.onSurface,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: scheme.primary,
        unselectedLabelColor: scheme.onSurfaceVariant,
        indicatorColor: scheme.primary,
        indicatorSize: TabBarIndicatorSize.label,
        labelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 15, fontWeight: FontWeight.w700),
        unselectedLabelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 15),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: ButtonStyle(
          shape: WidgetStateProperty.all(RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
          side: WidgetStateProperty.all(BorderSide(color: scheme.outlineVariant)),
        ),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Colors.white : scheme.onSurfaceVariant),
        trackColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? scheme.primary : scheme.surfaceContainerHighest),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? scheme.primary : scheme.onSurfaceVariant),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: scheme.primary,
        linearTrackColor: scheme.primary.withValues(alpha: 0.15),
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(color: scheme.onSurface, borderRadius: BorderRadius.circular(10)),
        textStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 13, color: scheme.surface),
        waitDuration: const Duration(milliseconds: 400),
      ),

    );
  }

  static ThemeData dark() {
    final scheme = ColorScheme.fromSeed(
      seedColor: seed,
      brightness: Brightness.dark,
      primary: const Color(0xFF14B8A6),
      onPrimary: const Color(0xFF042F2E),
      secondary: const Color(0xFF2DD4BF),
      surface: darkSurface,
      error: const Color(0xFFFB7185),
    );
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: scheme,
      scaffoldBackgroundColor: darkScaffold,
      fontFamily: 'Vazirmatn',
      textTheme: _textTheme(scheme),
      appBarTheme: const AppBarTheme(
        backgroundColor: darkScaffold,
        foregroundColor: Color(0xFFF1F5F9),
        elevation: 0,
        centerTitle: true,
        titleTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 20, color: Color(0xFFF1F5F9)),
      ),
      cardTheme: CardThemeData(
        color: darkSurface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(16),
          side: const BorderSide(color: Color(0xFF1F2937)),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: const Color(0xFF1F2937),
        selectedColor: const Color(0xFF14B8A6),
        secondaryLabelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, fontWeight: FontWeight.w600, color: Color(0xFF042F2E)),
        labelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, color: Color(0xFFE2E8F0)),
        side: BorderSide.none,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      ),
      inputDecorationTheme: _inputTheme(scheme, const Color(0xFF1F2937), darkSurface),
      filledButtonTheme: _filledButton(),
      outlinedButtonTheme: _outlinedButton(scheme),
      bottomNavigationBarTheme: const BottomNavigationBarThemeData(
        backgroundColor: darkSurface,
        selectedItemColor: Color(0xFF2DD4BF),
        unselectedItemColor: Color(0xFF94A3B8),
        showUnselectedLabels: true,
        type: BottomNavigationBarType.fixed,
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: darkSurface,
        indicatorColor: const Color(0xFF134E4A),
        labelTextStyle: WidgetStateProperty.all(
          const TextStyle(fontFamily: 'Vazirmatn', fontSize: 13, color: Color(0xFFE2E8F0)),
        ),
      ),
      dividerTheme: const DividerThemeData(color: Color(0xFF1F2937), thickness: 1),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: const Color(0xFFE2E8F0),
        contentTextStyle: const TextStyle(fontFamily: 'Vazirmatn', color: Color(0xFF0F172A)),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
      ),
      dialogTheme: DialogThemeData(
        backgroundColor: scheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        titleTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 19, fontWeight: FontWeight.w700, color: scheme.onSurface),
        contentTextStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 15, height: 1.7, color: scheme.onSurfaceVariant),
      ),
      bottomSheetTheme: BottomSheetThemeData(
        backgroundColor: scheme.surface,
        modalBackgroundColor: scheme.surface,
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
      ),
      popupMenuTheme: PopupMenuThemeData(
        color: scheme.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        elevation: 6,
      ),
      textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 15),
        ),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          elevation: 0,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 17),
        ),
      ),
      listTileTheme: ListTileThemeData(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
        iconColor: scheme.onSurfaceVariant,
        textColor: scheme.onSurface,
      ),
      tabBarTheme: TabBarThemeData(
        labelColor: scheme.primary,
        unselectedLabelColor: scheme.onSurfaceVariant,
        indicatorColor: scheme.primary,
        indicatorSize: TabBarIndicatorSize.label,
        labelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 15, fontWeight: FontWeight.w700),
        unselectedLabelStyle: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 15),
      ),
      segmentedButtonTheme: SegmentedButtonThemeData(
        style: ButtonStyle(
          shape: WidgetStateProperty.all(RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
          side: WidgetStateProperty.all(BorderSide(color: scheme.outlineVariant)),
        ),
      ),
      switchTheme: SwitchThemeData(
        thumbColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? Colors.white : scheme.onSurfaceVariant),
        trackColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? scheme.primary : scheme.surfaceContainerHighest),
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected) ? scheme.primary : scheme.onSurfaceVariant),
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(4)),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: scheme.primary,
        linearTrackColor: scheme.primary.withValues(alpha: 0.15),
      ),
      tooltipTheme: TooltipThemeData(
        decoration: BoxDecoration(color: scheme.onSurface, borderRadius: BorderRadius.circular(10)),
        textStyle: TextStyle(fontFamily: 'Vazirmatn', fontSize: 13, color: scheme.surface),
        waitDuration: const Duration(milliseconds: 400),
      ),

    );
  }

  /// فونت و مقیاس سایز دقیقاً هم‌تراز سایت وب: Vazirmatn (وزن‌های ۴۰۰ تا ۸۰۰)
  /// با اندازه و ارتفاع خط مقیاس Tailwind وب (xs=۱۲، sm=۱۴، base=۱۶، lg=۱۸، xl=۲۰، 2xl=۲۴، 3xl=۳۰)
  /// همه اندازه‌ها برای خوانایی ۲ واحد بزرگ‌تر از مقیاس وب هستند
  static TextTheme _textTheme(ColorScheme scheme) => TextTheme(
        displayLarge: TextStyle(fontFamily: 'Vazirmatn', fontSize: 32, height: 1.2, fontWeight: FontWeight.w700, color: scheme.onSurface),
        displayMedium: TextStyle(fontFamily: 'Vazirmatn', fontSize: 26, height: 1.33, fontWeight: FontWeight.w700, color: scheme.onSurface),
        displaySmall: TextStyle(fontFamily: 'Vazirmatn', fontSize: 22, height: 1.4, fontWeight: FontWeight.w600, color: scheme.onSurface),
        headlineLarge: TextStyle(fontFamily: 'Vazirmatn', fontSize: 32, height: 1.2, fontWeight: FontWeight.w700, color: scheme.onSurface),
        headlineMedium: TextStyle(fontFamily: 'Vazirmatn', fontSize: 26, height: 1.33, fontWeight: FontWeight.w700, color: scheme.onSurface),
        headlineSmall: TextStyle(fontFamily: 'Vazirmatn', fontSize: 22, height: 1.4, fontWeight: FontWeight.w600, color: scheme.onSurface),
        titleLarge: TextStyle(fontFamily: 'Vazirmatn', fontSize: 20, height: 1.55, fontWeight: FontWeight.w600, color: scheme.onSurface),
        titleMedium: TextStyle(fontFamily: 'Vazirmatn', fontSize: 18, height: 1.5, fontWeight: FontWeight.w500, color: scheme.onSurface),
        titleSmall: TextStyle(fontFamily: 'Vazirmatn', fontSize: 16, height: 1.43, fontWeight: FontWeight.w500, color: scheme.onSurface),
        bodyLarge: TextStyle(fontFamily: 'Vazirmatn', fontSize: 18, height: 1.5, fontWeight: FontWeight.w300, color: scheme.onSurface),
        bodyMedium: TextStyle(fontFamily: 'Vazirmatn', fontSize: 16, height: 1.43, fontWeight: FontWeight.w300, color: scheme.onSurface),
        bodySmall: TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, height: 1.33, fontWeight: FontWeight.w300, color: scheme.onSurfaceVariant),
        labelLarge: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 16, height: 1.43, fontWeight: FontWeight.w500),
        labelMedium: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 14, height: 1.33, fontWeight: FontWeight.w400),
        labelSmall: const TextStyle(fontFamily: 'Vazirmatn', fontSize: 13, height: 1.45, fontWeight: FontWeight.w400),
      );

  static InputDecorationTheme _inputTheme(ColorScheme scheme, Color borderColor, Color fill) =>
      InputDecorationTheme(
        filled: true,
        fillColor: fill,
        hintStyle: TextStyle(fontFamily: 'Vazirmatn', color: scheme.onSurfaceVariant, fontSize: 16),
        labelStyle: TextStyle(fontFamily: 'Vazirmatn', color: scheme.onSurfaceVariant, fontSize: 16),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: borderColor),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.primary, width: 1.6),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.error),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: scheme.error, width: 1.6),
        ),
      );

  static FilledButtonThemeData _filledButton() => FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size.fromHeight(52),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w600, fontSize: 17),
        ),
      );

  static OutlinedButtonThemeData _outlinedButton(ColorScheme scheme) => OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(48),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          side: BorderSide(color: scheme.primary),
          textStyle: const TextStyle(fontFamily: 'Vazirmatn', fontWeight: FontWeight.w500),
        ),
      );
}
