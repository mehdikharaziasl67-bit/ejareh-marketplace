import 'package:flutter/material.dart';

import '../../core/app_config.dart';

/// صفحه‌ی قوانین استفاده و سیاست حریم خصوصی (الزامی برای تایید در کافه‌بازار).
class PrivacyPolicyScreen extends StatelessWidget {
  const PrivacyPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(
        title: const Text('قوانین و حریم خصوصی'),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
        children: [
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: scheme.primaryContainer.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: scheme.primary.withValues(alpha: 0.25)),
            ),
            child: const Text(
              'شفافیت و حفظ حریم خصوصی کاربران در اپلیکیشن «اجاره» برای ما اولویت اول است. در این صفحه توضیح می‌دهیم چه اطلاعاتی، با چه هدفی و چگونه نگهداری می‌شود.',
              style: TextStyle(fontSize: 12.5, height: 1.9),
            ),
          ),
          const SizedBox(height: 16),
          const _PolicySection(
            title: '۱. اطلاعاتی که جمع‌آوری می‌شود',
            body:
                '• شماره تلفن همراه: صرفاً برای ورود امن با کد یک‌بارمصرف (OTP) و اطلاع‌رسانی وضعیت درخواست‌های اجاره.\n'
                '• اطلاعات پروفایل (نام، شهر، ایمیل اختیاری): برای نمایش بهتر آگهی‌ها و تسهیل ارتباط بین اجاره‌دهنده و اجاره‌گیرنده.\n'
                '• اطلاعات احراز هویت (کد ملی و ۴ رقم آخر کارت بانکی): فقط برای دریافت نشان «احراز شده (KYC)» و افزایش امنیت معاملات. اجاره به هیچ عنوان رمز کارت، CVV2 یا موجودی حساب شما را دریافت نمی‌کند.\n'
                '• تصاویر انتخابی: صرفاً برای بارگذاری عکس کالا در آگهی‌ها، مستندات تحویل/بازگشت یا رسید پرداخت.\n'
                '• موقعیت مکانی (GPS): فقط با اجازه‌ی شما برای ثبت موقعیت تقریبی آگهی (با شعاع حریم خصوصی ۳۵۰ متر) و هرگز بدون رضایت شما در پس‌زمینه ثبت نمی‌شود.',
          ),
          const _PolicySection(
            title: '۲. نحوه استفاده و حفاظت از داده‌ها',
            body:
                '• اطلاعات هویتی و مالی (مانند کد ملی و رسید کارت‌به‌کارت) به‌صورت عمومی در آگهی‌ها نمایش داده نمی‌شود.\n'
                '• داده‌ها روی سرور امن نگهداری شده و دسترسی به اطلاعات احراز هویت و پرداخت صرفاً محدود به کاربر و مدیران مجاز سامانه است.\n'
                '• هیچ‌گونه اطلاعات شخصی کاربران به اشخاص ثالث فروخته یا اجاره داده نمی‌شود.',
          ),
          const _PolicySection(
            title: '۳. قوانین ثبت آگهی و پرداخت‌ها',
            body:
                '• ثبت آگهی کالاهای غیرقانونی، ممنوعه یا خلاف قوانین جمهوری اسلامی ایران در «اجاره» اکیداً ممنوع است و توسط تیم نظارت حذف می‌شود.\n'
                '• کمیسیون اجاره‌گیرنده در پلتفرم «اجاره» صفر درصد است. هزینه‌های پرداختی صرفاً بابت خدمات ثبت آگهی، نردبان، پله یا تمدید آگهی است.\n'
                '• در صورت بروز اختلاف یا تخلف، کاربران می‌توانند از دکمه‌ی «گزارش تخلف» داخل هر آگهی استفاده کنند.',
          ),
          const _PolicySection(
            title: '۴. شرایط لغو، بازگشت و مسئولیت معاملات',
            body:
                '• کاربران موظف‌اند پیش از تحویل و تحویل‌گرفتن کالا، چک‌لیست سلامت و شرایط مندرج در آگهی را بررسی و در اپ ثبت کنند.\n'
                '• مسئولیت صحت اطلاعات آگهی و تحویل کالا بر عهده‌ی طرفین معامله است و «اجاره» بستر شفاف‌سازی و ثبت سوابق را فراهم می‌کند.',
          ),
          const _PolicySection(
            title: '۵. خروج از حساب و حذف حساب کاربری',
            body:
                '• شما در هر زمان می‌توانید از بخش «حساب من ← نشست و امنیت» از حساب خود خارج شوید یا درخواست «حذف حساب کاربری» ثبت کنید.\n'
                '• با ثبت درخواست حذف حساب کاربری، نشست شما غیرفعال شده و اطلاعات شخصی شما طبق ضوابط قانونی سامانه حذف یا ناشناس‌سازی می‌شود.',
          ),
          _PolicySection(
            title: '۶. تماس با پشتیبانی',
            body:
                'برای هرگونه سوال، گزارش تخلف، پیگیری حذف اطلاعات یا پشتیبانی فنی با ما در ارتباط باشید:\n'
                'ایمیل پشتیبانی: $kSupportEmail'
                '${kPrivacyPolicyUrl.isNotEmpty ? '\nنسخه آنلاین سیاست حریم خصوصی: $kPrivacyPolicyUrl' : ''}',
          ),
        ],
      ),
    );
  }
}

class _PolicySection extends StatelessWidget {
  final String title;
  final String body;

  const _PolicySection({required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontSize: 13.5, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            Text(body, style: const TextStyle(fontSize: 12, height: 2.0)),
          ],
        ),
      ),
    );
  }
}
