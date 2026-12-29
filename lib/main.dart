import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'app/theme.dart';
import 'api/api_client.dart';
import 'api/ejareh_api.dart';
import 'providers/auth_provider.dart';
import 'providers/billing_provider.dart';
import 'providers/chat_provider.dart';
import 'providers/dashboard_provider.dart';
import 'providers/favorites_provider.dart';
import 'providers/marketplace_provider.dart';
import 'providers/notifications_provider.dart';
import 'providers/theme_provider.dart';
import 'providers/wizard_provider.dart';
import 'screens/auth/login_screen.dart';
import 'screens/main_shell.dart';
import 'screens/splash_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  final client = ApiClient();
  final api = EjarehApi(client);
  runApp(EjarehApp(client: client, api: api));
}

class EjarehApp extends StatelessWidget {
  final ApiClient client;
  final EjarehApi api;

  const EjarehApp({super.key, required this.client, required this.api});

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        Provider<EjarehApi>(create: (_) => api),
        ChangeNotifierProvider(create: (_) => ThemeProvider()),
        ChangeNotifierProvider(create: (_) => AuthProvider(client, api)),
        ChangeNotifierProvider(create: (_) => MarketplaceProvider(api)),
        ChangeNotifierProvider(create: (_) => FavoritesProvider(api)),
        ChangeNotifierProvider(create: (_) => WizardProvider(api)),
        ChangeNotifierProvider(create: (_) => BillingProvider(api)),
        ChangeNotifierProvider(create: (_) => ChatProvider(api)),
        ChangeNotifierProvider(create: (_) => NotificationsProvider(api)),
        ChangeNotifierProvider(create: (_) => DashboardProvider(api)),
      ],
      child: Consumer<ThemeProvider>(
        builder: (context, theme, _) => MaterialApp(
          title: 'اجاره — بازار اجاره وسایل و املاک',
          debugShowCheckedModeBanner: false,
          locale: const Locale('fa'),
          supportedLocales: const [Locale('fa'), Locale('en')],
          localizationsDelegates: const [
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          theme: EjarehTheme.light(),
          darkTheme: EjarehTheme.dark(),
          themeMode: theme.mode,
          builder: (context, child) => Directionality(
            textDirection: TextDirection.rtl,
            child: child ?? const SizedBox.shrink(),
          ),
          home: const AuthGate(),
        ),
      ),
    );
  }
}

class AuthGate extends StatefulWidget {
  const AuthGate({super.key});

  @override
  State<AuthGate> createState() => _AuthGateState();
}

class _AuthGateState extends State<AuthGate> with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    // bootstrap بعد از اولین فریم تا Providerها حاضر باشند
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      context.read<AuthProvider>().bootstrap().then((_) {
        if (!mounted) return;
        final auth = context.read<AuthProvider>();
        if (auth.isAuthenticated) {
          context.read<MarketplaceProvider>().load();
          context.read<NotificationsProvider>().load();
        }
      });
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed || !mounted) return;
    final auth = context.read<AuthProvider>();
    if (!auth.isAuthenticated) return;
    // بازگشت از درگاه پرداخت (مرورگر خارجی) یا از پس‌زمینه: به‌روزرسانی صورتحساب، اعلان‌ها و داشبورد
    context.read<BillingProvider>().load();
    context.read<NotificationsProvider>().load();
    context.read<DashboardProvider>().load();
  }

  @override
  Widget build(BuildContext context) {
    return Consumer<AuthProvider>(
      builder: (context, auth, _) {
        switch (auth.status) {
          case AuthStatus.unknown:
            return const SplashScreen();
          case AuthStatus.unauthenticated:
            return const LoginScreen();
          case AuthStatus.authenticated:
            return const MainShell();
        }
      },
    );
  }
}
