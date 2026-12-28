import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';

import '../../core/app_config.dart';
import '../../core/iran_locations.dart';
import '../../core/persian_format.dart';
import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import '../../widgets/confirm_dialog.dart';
import '../../widgets/section_header.dart';
import '../legal/guide_screen.dart';
import '../legal/privacy_policy_screen.dart';

class TabProfile extends StatefulWidget {
  const TabProfile({super.key});

  @override
  State<TabProfile> createState() => _TabProfileState();
}

class _TabProfileState extends State<TabProfile> {
  late final TextEditingController _fullName;
  late final TextEditingController _email;
  late final TextEditingController _nationalCode;
  late final TextEditingController _cardLast4;
  String? _city;
  String? _role;
  bool _smsOptIn = true;
  bool _saving = false;
  bool _kycSaving = false;
  String? _kycError;
  String? _message;

  @override
  void initState() {
    super.initState();
    final user = context.read<AuthProvider>().user;
    _fullName = TextEditingController(text: user?.fullName ?? '');
    _email = TextEditingController(text: user?.email ?? '');
    _city = user?.city;
    _role = user?.role;
    _smsOptIn = user?.smsOptIn ?? true;
    _nationalCode = TextEditingController();
    _cardLast4 = TextEditingController();
  }

  @override
  void dispose() {
    _fullName.dispose();
    _email.dispose();
    _nationalCode.dispose();
    _cardLast4.dispose();
    super.dispose();
  }

  Future<void> _saveProfile() async {
    setState(() { _saving = true; _message = null; });
    try {
      await context.read<AuthProvider>().updateProfile(
            fullName: _fullName.text.trim(),
            city: _city,
            email: _email.text.trim().isEmpty ? null : _email.text.trim(),
            role: _role,
            smsOptIn: _smsOptIn,
          );
      if (mounted) setState(() => _message = 'پروفایل ذخیره شد.');
    } catch (e) {
      if (mounted) setState(() => _message = _msg(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _submitKyc() async {
    final code = toLatinDigits(_nationalCode.text.trim());
    final last4 = toLatinDigits(_cardLast4.text.trim());
    setState(() => _kycError = null);
    if (!isValidNationalCode(code)) {
      setState(() => _kycError = 'کد ملی ۱۰ رقمی با رقم کنترلی معتبر وارد کنید.');
      return;
    }
    if (!isValidCardLast4(last4)) {
      setState(() => _kycError = '۴ رقم آخر کارت را درست وارد کنید (نمی‌تواند ۰۰۰۰ باشد).');
      return;
    }
    setState(() => _kycSaving = true);
    try {
      await context.read<AuthProvider>().submitKyc(
          fullName: _fullName.text.trim(), nationalCode: code, bankCardLast4: last4);
      if (mounted) {
        setState(() {
          _kycError = null;
          _message = 'احراز هویت شما ثبت شد و در انتظار بررسی مدیر است.';
        });
      }
    } catch (e) {
      if (mounted) setState(() => _kycError = _msg(e));
    } finally {
      if (mounted) setState(() => _kycSaving = false);
    }
  }

  String _msg(Object e) => e.toString().replaceAll(RegExp(r'ApiException\(\d+\): '), '');

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final auth = context.watch<AuthProvider>();
    final theme = context.watch<ThemeProvider>();
    final user = auth.user;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const SectionHeader(title: 'اطلاعات پروفایل'),
        TextField(controller: _fullName, decoration: const InputDecoration(labelText: 'نام و نام‌خانوادگی')),
        const SizedBox(height: 10),
        TextField(controller: _email, keyboardType: TextInputType.emailAddress, textDirection: TextDirection.ltr, decoration: const InputDecoration(labelText: 'ایمیل (اختیاری)', hintText: 'name@example.com')),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _city,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'شهر محل سکونت'),
          items: iranProvinces.expand((p) => p.cities).map((c) => DropdownMenuItem(value: c, child: Text(c))).toList(),
          onChanged: (v) => setState(() => _city = v),
        ),
        const SizedBox(height: 10),
        DropdownButtonFormField<String>(
          initialValue: _role,
          isExpanded: true,
          decoration: const InputDecoration(labelText: 'نقش شما در اجاره'),
          items: const [
            DropdownMenuItem(value: 'renter', child: Text('اجاره‌گیرنده')),
            DropdownMenuItem(value: 'owner', child: Text('مالک / اجاره‌دهنده')),
            DropdownMenuItem(value: 'both', child: Text('هر دو (اجاره‌دهنده و اجاره‌گیرنده)')),
          ],
          onChanged: (v) => setState(() => _role = v),
        ),
        const SizedBox(height: 6),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          title: const Text('دریافت پیامک‌های سامانه', style: TextStyle(fontSize: 13)),
          value: _smsOptIn,
          onChanged: (v) => setState(() => _smsOptIn = v),
        ),
        if (_message != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(_message!, style: TextStyle(fontSize: 11.5, color: scheme.primary, fontWeight: FontWeight.w600))),
        _saving
            ? const Center(child: Padding(padding: EdgeInsets.all(8), child: CircularProgressIndicator()))
            : FilledButton.icon(onPressed: _saveProfile, icon: const Icon(Icons.save_outlined), label: const Text('ذخیره پروفایل')),
        const SizedBox(height: 20),

        // ---------- احراز هویت (KYC) ----------
        const SectionHeader(title: 'احراز هویت (KYC)'),
        Card(
          color: (user?.kycStatus == 'verified') ? const Color(0xFF10B981).withValues(alpha: 0.08) : null,
          child: Padding(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Icon(
                      user?.kycStatus == 'verified' ? Icons.verified_rounded : Icons.badge_outlined,
                      color: user?.kycStatus == 'verified' ? const Color(0xFF10B981) : scheme.primary,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        user?.kycStatus == 'verified'
                            ? 'احراز هویت شما تایید شده است.'
                            : user?.kycStatus == 'pending'
                                ? 'احراز هویت شما در انتظار بررسی مدیر است.'
                                : 'برای افزایش اعتماد، احراز هویت کنید (کد ملی + ۴ رقم کارت).',
                        style: const TextStyle(fontSize: 11.5, height: 1.8),
                      ),
                    ),
                  ],
                ),
                if (user?.kycStatus != 'verified') ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: _nationalCode,
                    keyboardType: TextInputType.number,
                    textDirection: TextDirection.ltr,
                    maxLength: 10,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(labelText: 'کد ملی (۱۰ رقم)', counterText: ''),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _cardLast4,
                    keyboardType: TextInputType.number,
                    textDirection: TextDirection.ltr,
                    maxLength: 4,
                    inputFormatters: [FilteringTextInputFormatter.digitsOnly],
                    decoration: const InputDecoration(labelText: '۴ رقم آخر کارت بانکی', counterText: ''),
                  ),
                  if (_kycError != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_kycError!, style: TextStyle(fontSize: 11, color: scheme.error))),
                  const SizedBox(height: 10),
                  _kycSaving
                      ? const Center(child: CircularProgressIndicator())
                      : SizedBox(width: double.infinity, child: FilledButton.tonalIcon(onPressed: _submitKyc, icon: const Icon(Icons.gpp_good_outlined), label: const Text('ارسال برای احراز هویت'))),
                ],
              ],
            ),
          ),
        ),
        const SizedBox(height: 20),

        // ---------- ظاهر ----------
        const SectionHeader(title: 'ظاهر برنامه'),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          secondary: Icon(theme.isDark ? Icons.dark_mode_rounded : Icons.light_mode_outlined),
          title: const Text('حالت تیره', style: TextStyle(fontSize: 13)),
          value: theme.isDark,
          onChanged: (_) => theme.toggle(),
        ),
        const SizedBox(height: 20),

        // ---------- قوانین و خروج ----------
        const SectionHeader(title: 'نشست و امنیت'),
        OutlinedButton.icon(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => const GuideScreen()),
          ),
          icon: const Icon(Icons.menu_book_outlined),
          label: const Text('راهنمای اجاره'),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: () => Navigator.of(context).push(
            MaterialPageRoute(builder: (_) => const PrivacyPolicyScreen()),
          ),
          icon: const Icon(Icons.policy_outlined),
          label: const Text('قوانین استفاده و حریم خصوصی'),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          onPressed: () => _logout(context, allDevices: false),
          icon: const Icon(Icons.logout),
          label: const Text('خروج از حساب'),
        ),
        const SizedBox(height: 8),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(foregroundColor: scheme.error, side: BorderSide(color: scheme.error)),
          onPressed: () => _logout(context, allDevices: true),
          icon: const Icon(Icons.phonelink_erase_outlined),
          label: const Text('خروج از همه دستگاه‌ها'),
        ),
        const SizedBox(height: 8),
        TextButton.icon(
          style: TextButton.styleFrom(foregroundColor: scheme.error),
          onPressed: _saving ? null : () => _deleteAccount(context),
          icon: const Icon(Icons.delete_forever_outlined, size: 19),
          label: const Text('حذف حساب کاربری'),
        ),
        const SizedBox(height: 24),
        Text(
          kDemoMode ? 'نسخه ۱٫۰٫۰ (حالت دمو) • اجاره — بازار اجاره وسایل و املاک' : 'نسخه ۱٫۰٫۰ • اجاره — بازار اجاره وسایل و املاک',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 10.5, color: scheme.onSurfaceVariant),
        ),
        const SizedBox(height: 20),
      ],
    );
  }

  Future<void> _logout(BuildContext context, {required bool allDevices}) async {
    final ok = await showConfirmDialog(
      context,
      title: allDevices ? 'خروج از همه دستگاه‌ها' : 'خروج از حساب',
      message: allDevices ? 'در تمام دستگاه‌ها از حساب خارج می‌شوید. ادامه می‌دهید؟' : 'از حساب خارج می‌شوید؟',
      confirmLabel: 'خروج',
      destructive: true,
    );
    if (ok == true && context.mounted) {
      await context.read<AuthProvider>().logout(allDevices: allDevices);
    }
  }

  Future<void> _deleteAccount(BuildContext context) async {
    final auth = context.read<AuthProvider>();
    final ok = await showConfirmDialog(
      context,
      title: 'حذف حساب کاربری',
      message: 'با تایید این گزینه، حساب کاربری و نشست شما حذف خواهد شد و این عملیات قابل بازگشت نیست. آیا مطمئن هستید؟',
      confirmLabel: 'حذف حساب',
      destructive: true,
    );
    if (ok != true || !mounted) return;
    setState(() {
      _saving = true;
      _message = null;
    });
    try {
      await auth.deleteAccount();
    } catch (e) {
      if (mounted) setState(() => _message = _msg(e));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }
}
