import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:provider/provider.dart';

import 'app/theme.dart';
import 'api/api_client.dart';
import 'api/ejareh_api.dart';
import 'core/app_navigator.dart';
import 'core/background_message_check.dart';
import 'core/message_watch_service.dart';
import 'core/notification_service.dart';
import 'providers/auth_provider.dart';
import 'providers/billing_provider.dart';
import 'providers/chat_provider.dart';
import 'providers/dashboard_provider.dart';
import 'providers/favorites_provider.dart';
import 'providers/marketplace_provider.dart';
import 'providers/notifications_provider.dart';
import 'providers/wizard_provider.dart';
import 'screens/auth/login_screen.dart';
import 'screens/main_shell.dart';
import 'screens/splash_screen.dart';
import 'widgets/message_alert_banner.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  // ضربه روی نوتیفیکیشن پیام: اگر سرویس پایش آماده بود گفتگو را باز کن،
  // وگرنه شناسه ذخیره می‌شود تا بعد از ورود کاربر گفتگو باز شود.
  ChatNotificationService.onMessageTap = (conversationId) {
    final watch = MessageWatchService.instance;
    if (watch != null) {
      watch.openConversation(conversationId);
    } else {
      ChatNotificationService.pendingConversationId = conversationId;
    }
  };
  await ChatNotificationService.ensureInitialized();
  // چک دوره‌ای پیام‌ها در پس‌زمینه (حتی وقتی اپ بسته است)
  unawaited(registerBackgroundChatCheck());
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
        ChangeNotifierProvider(create: (_) => AuthProvider(client, api)),
        ChangeNotifierProvider(create: (_) => MarketplaceProvider(api)),
        ChangeNotifierProvider(create: (_) => FavoritesProvider(api)),
        ChangeNotifierProvider(create: (_) => WizardProvider(api)),
        ChangeNotifierProvider(create: (_) => BillingProvider(api)),
        ChangeNotifierProvider(create: (_) => ChatProvider(api)),
        ChangeNotifierProvider(create: (_) => NotificationsProvider(api)),
        ChangeNotifierProvider(create: (_) => DashboardProvider(api)),
      ],
      // تم همیشه خودکار و هم‌گام با روشن/تیره سیستم گوشی است؛ تعویض دستی تم در هیچ صفحه‌ای وجود ندارد.
      child: MaterialApp(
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
        themeMode: ThemeMode.system,
        navigatorKey: rootNavigatorKey,
        builder: (context, child) => Directionality(
          textDirection: TextDirection.rtl,
          child: Stack(
            children: [
              child ?? const SizedBox.shrink(),
              const MessageAlertBanner(),
            ],
          ),
        ),
        home: const AuthGate(),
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
  AuthProvider? _auth;

  void _onAuthChanged() {
    if (!mounted) return;
    final auth = _auth;
    if (auth == null) return;
    if (auth.isAuthenticated) {
      if (MessageWatchService.instance == null) {
        final watch = MessageWatchService(
          api: context.read<EjarehApi>(),
          chatProvider: context.read<ChatProvider>(),
        );
        MessageWatchService.instance = watch;
        watch.start();
        ChatNotificationService.requestPermissionOnce();
      }
    } else {
      context.read<FavoritesProvider>().clear();
      final watch = MessageWatchService.instance;
      if (watch != null) {
        MessageWatchService.instance = null;
        watch.stop();
      }
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _auth = context.read<AuthProvider>();
    _auth!.addListener(_onAuthChanged);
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
    _auth?.removeListener(_onAuthChanged);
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
    // پیام‌های رسیده هنگام دوری از اپ فوراً بررسی و هشدار داده شوند
    MessageWatchService.instance?.pollNow();
  }

  @override
  Widget build(BuildContext context) {
    return Consumer<AuthProvider>(
      builder: (context, auth, _) {
        switch (auth.status) {
          case AuthStatus.unknown:
            return const SplashScreen();
          case AuthStatus.unauthenticated:
            // سشن منقضی‌شده: مستقیم صفحه ورود با موبایل (رفتار مختص اپ موبایل، متفاوت از سایت)
            if (auth.sessionExpired) return const LoginScreen();
            return const MainShell(); // مهمانِ بدون سشن: فقط مرور؛ بخش‌های شخصی با گارد ورود باز می‌شوند
          case AuthStatus.authenticated:
            return const MainShell();
        }
      },
    );
  }
}
