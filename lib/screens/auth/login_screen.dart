import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/app_config.dart';
import '../../core/demo_data.dart';
import '../../core/persian_format.dart';
import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import '../legal/privacy_policy_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();
  final _phoneFocus = FocusNode();
  final _otpFocus = FocusNode();

  bool _otpSent = false;
  bool _busy = false;
  String? _error;
  int _cooldown = 0;
  Timer? _cooldownTimer;

  @override
  void dispose() {
    _phoneController.dispose();
    _otpController.dispose();
    _phoneFocus.dispose();
    _otpFocus.dispose();
    _cooldownTimer?.cancel();
    super.dispose();
  }

  void _startCooldown([int seconds = 120]) {
    _cooldownTimer?.cancel();
    setState(() => _cooldown = seconds);
    _cooldownTimer = Timer.periodic(const Duration(seconds: 1), (timer) {
      if (!mounted) return timer.cancel();
      setState(() {
        _cooldown -= 1;
        if (_cooldown <= 0) timer.cancel();
      });
    });
  }

  String get _phone => toLatinDigits(_phoneController.text).replaceAll(RegExp(r'[^0-9]'), '');

  Future<void> _requestOtp() async {
    final phone = _phone;
    if (!isValidIranPhone(phone)) {
      setState(() => _error = 'شماره موبایل معتبر وارد کنید (مثلاً ۰۹۱۲۳۴۵۶۷۸۹).');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AuthProvider>().requestOtp(phone);
      if (!mounted) return;
      setState(() {
        _otpSent = true;
        _otpController.clear();
      });
      _startCooldown(120);
      _otpFocus.requestFocus();
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = _messageOf(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyOtp() async {
    final code = toLatinDigits(_otpController.text).replaceAll(RegExp(r'[^0-9]'), '');
    if (code.length != 6) {
      setState(() => _error = 'کد ۶ رقمی را کامل وارد کنید.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await context.read<AuthProvider>().verifyOtp(_phone, code);
      // AuthGate به صورت خودکار به اپ اصلی منتقل می‌کند
    } catch (e) {
      if (!mounted) return;
      setState(() => _error = _messageOf(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _messageOf(Object e) {
    final s = e.toString();
    final match = RegExp(r'ApiException\(\d+\): ([^)]+)').firstMatch(s);
    final raw = match != null ? match.group(1)! : s.replaceAll('Exception: ', '');
    final lower = raw.toLowerCase();
    const internalHints = [
      'ملی‌پیامک',
      'ملی پیامک',
      'melipayamak',
      'موجودی',
      'اطلاعات پنل',
      'پنل پیامک',
      'وب‌سرویس',
      'وب سرویس',
      'pattern',
      'الگو',
      'api key',
      'apikey',
      'credential',
      'sms provider',
    ];
    if (internalHints.any((k) => raw.contains(k) || lower.contains(k))) {
      return 'در حال حاضر امکان ارسال کد تایید وجود ندارد. لطفاً چند لحظه دیگر دوباره تلاش کنید.';
    }
    return raw;
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(28, 24, 28, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  const Spacer(),
                  IconButton(
                    tooltip: 'حالت تیره/روشن',
                    onPressed: () => context.read<ThemeProvider>().toggle(),
                    icon: Consumer<ThemeProvider>(
                      builder: (_, theme, __) => Icon(theme.isDark ? Icons.light_mode_outlined : Icons.dark_mode_outlined),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Container(
                width: 88,
                height: 88,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  gradient: LinearGradient(colors: [scheme.primary, const Color(0xFF2DD4BF)]),
                  borderRadius: BorderRadius.circular(26),
                ),
                child: const Text('اجاره', style: TextStyle(fontSize: 30, fontWeight: FontWeight.w900, color: Colors.white)),
              ),
              const SizedBox(height: 18),
              Text(
                _otpSent ? 'کد تایید را وارد کنید' : 'ورود / ثبت‌نام در اجاره',
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              Text(
                _otpSent
                    ? 'کد ۶ رقمی پیامک‌شده به ${toPersianDigits(_phone)} را وارد کنید.'
                    : 'با شماره موبایل ایرانی خود وارد شوید؛ نیازی به رمز عبور ندارید.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 12.5, color: scheme.onSurfaceVariant, height: 1.8),
              ),
              const SizedBox(height: 26),

              if (!_otpSent) ...[
                TextField(
                  controller: _phoneController,
                  focusNode: _phoneFocus,
                  keyboardType: TextInputType.phone,
                  textDirection: TextDirection.ltr,
                  inputFormatters: [
                    FilteringTextInputFormatter.allow(RegExp(r'[0-9۰-۹٠-٩]')),
                    LengthLimitingTextInputFormatter(11),
                  ],
                  decoration: const InputDecoration(
                    labelText: 'شماره موبایل',
                    hintText: '09123456789',
                    prefixIcon: Icon(Icons.phone_iphone_rounded),
                  ),
                  onSubmitted: (_) => _requestOtp(),
                ),
              ] else ...[
                TextField(
                  controller: _otpController,
                  focusNode: _otpFocus,
                  keyboardType: TextInputType.number,
                  textAlign: TextAlign.center,
                  textDirection: TextDirection.ltr,
                  maxLength: 6,
                  inputFormatters: [
                    FilteringTextInputFormatter.allow(RegExp(r'[0-9۰-۹٠-٩]')),
                    LengthLimitingTextInputFormatter(6),
                  ],
                  style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, letterSpacing: 10),
                  decoration: const InputDecoration(
                    labelText: 'کد یک‌بارمصرف',
                    counterText: '',
                    prefixIcon: Icon(Icons.lock_clock_outlined),
                  ),
                  onSubmitted: (_) => _verifyOtp(),
                ),
              ],
              if (_error != null) ...[
                const SizedBox(height: 10),
                Container(
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: scheme.errorContainer.withValues(alpha: 0.7),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(_error!, style: TextStyle(fontSize: 12, color: scheme.onErrorContainer, height: 1.7)),
                ),
              ],
              const SizedBox(height: 18),
              if (_busy) const Center(child: CircularProgressIndicator()) else FilledButton(
                onPressed: _otpSent ? _verifyOtp : _requestOtp,
                child: Text(_otpSent ? 'ورود به اجاره' : 'دریافت کد تایید'),
              ),
              const SizedBox(height: 10),
              if (_otpSent) ...[
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    TextButton(
                      onPressed: () => setState(() {
                        _otpSent = false;
                        _error = null;
                      }),
                      child: const Text('ویرایش شماره'),
                    ),
                    const SizedBox(width: 12),
                    _cooldown > 0
                        ? Text('ارسال مجدد تا ${toPersianDigits(_cooldown.toString())} ثانیه دیگر',
                            style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant))
                        : TextButton(onPressed: _requestOtp, child: const Text('ارسال مجدد کد')),
                  ],
                ),
              ],
              if (kDemoMode) ...[
                const SizedBox(height: 18),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: scheme.primaryContainer.withValues(alpha: 0.35),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: scheme.primary.withValues(alpha: 0.3)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'حالت دمو / تست آفلاین فعال است',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'برای تست سریع بدون بک‌اند، از دکمه‌های زیر استفاده کنید یا شماره ۰۹۱۲۰۰۰۰۰۰۰ و کد ${toPersianDigits(DemoDataStore.demoOtpCode)} را وارد کنید.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 11, height: 1.8, color: scheme.onSurfaceVariant),
                      ),
                      const SizedBox(height: 10),
                      FilledButton.tonalIcon(
                        onPressed: _busy ? null : () => context.read<AuthProvider>().loginDemo(),
                        icon: const Icon(Icons.play_circle_outline_rounded, size: 18),
                        label: const Text('ورود آزمایشی به عنوان کاربر', style: TextStyle(fontSize: 12)),
                      ),
                    ],
                  ),
                ),
              ],
              if (kEnableGoogleLogin) ...[
                const SizedBox(height: 18),
                OutlinedButton.icon(
                  onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text('ورود با گوگل نیازمند پیکربندی Firebase در android/app است.'),
                    ),
                  ),
                  icon: const Icon(Icons.account_circle_outlined),
                  label: const Text('ورود با گوگل'),
                ),
              ],
              const SizedBox(height: 18),
              Wrap(
                alignment: WrapAlignment.center,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text('با ورود به اجاره، ', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant)),
                  InkWell(
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const PrivacyPolicyScreen()),
                    ),
                    child: Text(
                      '«قوانین و حریم خصوصی»',
                      style: TextStyle(fontSize: 11, color: scheme.primary, fontWeight: FontWeight.w700),
                    ),
                  ),
                  Text(' را می‌پذیرید.', style: TextStyle(fontSize: 11, color: scheme.onSurfaceVariant)),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                'کمیسیون اجاره‌گیرنده: ۰٪ — مالکان احرازهویت‌شده — شرایط شفاف',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant, height: 1.8),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
