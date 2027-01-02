import 'package:flutter/material.dart';

import 'persian_format.dart';

/// دسته‌بندی‌های اصلی اپ «اجاره»
enum AppCategory {
  cameras,
  tools,
  vehicles,
  realEstate,
  electronics,
  events,
  other,
  sports,
  office,
  appliances,
}

class CategoryInfo {
  final String slug;
  final String title;
  final IconData icon;
  /// قالب‌های مشخصات فنی تطبیقی (کلید پیش‌فرض، نوع ورودی)
  final List<CategorySpecField> specFields;
  /// زیر‌دسته‌های این دسته (انتخاب اختیاری در ثبت آگهی و فیلتر جستجو)
  final List<String> subcategories;
  const CategoryInfo({
    required this.slug,
    required this.title,
    required this.icon,
    required this.specFields,
    this.subcategories = const [],
  });
}

/// کلید مشخصه‌ی «زیردسته» در specs آگهی (ثبت در ویزارد، فیلتر در جستجو)
const String kSubcategorySpecKey = 'زیردسته';

/// گزینه‌های آماده برای بعضی مشخصه‌های فنی؛ کاربر می‌تواند انتخاب کند یا دستی وارد کند
const Map<String, List<String>> kSpecFieldOptions = {
  'نوع دوربین': ['DSLR', 'بدون میرور', 'کامپکت', 'آنالوگ'],
  'رزولوشن': ['12MP', '24MP', '33MP', '45MP', '61MP'],
  'مانت لنز': ['Canon EF', 'Canon RF', 'Nikon F', 'Sony E', 'Fujifilm X'],
  'فیلمبرداری': ['Full HD', '4K', '6K', '8K'],
  'نوع عملکرد': ['برقی', 'شارژی', 'دستی'],
  'نوع سوخت': ['بنزین', 'گازوئیل', 'برقی', 'دوگانه‌سوز'],
  'گیربکس': ['اتوماتیک', 'دستی'],
  'تعداد اتاق': ['۱ اتاق', '۲ اتاق', '۳ اتاق', '۴ اتاق', '۵ اتاق و بیشتر'],
  'آسانسور': ['دارد', 'ندارد'],
  'پارکینگ': ['دارد', 'ندارد'],
  'نوع سند': ['شش‌دانگ', 'اجاره‌نامه', 'قولنامه‌ای'],
  'رنگ': ['سفید', 'مشکی', 'نقره‌ای', 'خاکستری', 'آبی', 'قرمز'],
  'سایز': ['XS', 'S', 'M', 'L', 'XL'],
  'وضعیت سرویس': ['سرویس‌شده', 'جدید'],
};

/// گزینه‌های آماده‌ی یک مشخصه (در صورت وجود)
List<String> specOptionsFor(String key) => kSpecFieldOptions[key] ?? const [];

class CategorySpecField {
  final String key;
  final String hint;
  const CategorySpecField(this.key, this.hint);
}

const Map<AppCategory, CategoryInfo> kCategories = {
  AppCategory.cameras: CategoryInfo(
    slug: 'cameras',
    title: 'دوربین و عکاسی',
    icon: Icons.photo_camera_outlined,
    subcategories: [
      'دوربین عکاسی',
      'دوربین فیلم‌برداری',
      'لنز',
      'تجهیزات نور',
      'سه‌پایه و پایه',
      'تجهیزات صدا',
      'گیمبال و استابلایزر',
    ],
    specFields: [
      CategorySpecField('نوع دوربین', 'مثلاً DSLR / بدون میرور'),
      CategorySpecField('رزولوشن', 'مثلاً 24MP'),
      CategorySpecField('نوع لنز', 'مثلاً 24-70mm'),
      CategorySpecField('مانت لنز', 'مثلاً Canon EF'),
      CategorySpecField('فیلمبرداری', 'مثلاً 4K'),
    ],
  ),
  AppCategory.tools: CategoryInfo(
    slug: 'tools',
    title: 'ابزار و تجهیزات فنی',
    icon: Icons.construction_outlined,
    subcategories: [
      'ابزار برقی',
      'ابزار شارژی',
      'ابزار دستی',
      'ابزار باغبانی',
      'تجهیزات جوشکاری',
      'نردبان و داربست',
      'کمپرسور و پمپ باد',
    ],
    specFields: [
      CategorySpecField('نوع ابزار', 'مثلاً دریل / بتن‌کن'),
      CategorySpecField('نوع عملکرد', 'برقی / شارژی / دستی'),
      CategorySpecField('توان', 'مثلاً 800 وات'),
      CategorySpecField('گارانتی', 'مثلاً ۶ ماه شرکتی'),
    ],
  ),
  AppCategory.vehicles: CategoryInfo(
    slug: 'vehicles',
    title: 'خودرو و وسایل نقلیه',
    icon: Icons.directions_car_filled_outlined,
    subcategories: [
      'خودروی سواری',
      'خودروی باری و وانت',
      'موتورسیکلت',
      'دوچرخه',
      'ماشین‌آلات راه‌سازی',
      'تریلر و کمپرسی',
    ],
    specFields: [
      CategorySpecField('نوع وسیله', 'خودرو / موتور / اسکوتر'),
      CategorySpecField('سال ساخت', 'مثلاً ۱۴۰۲'),
      CategorySpecField('کارکرد', 'مثلاً ۱۲٬۰۰۰ کیلومتر'),
      CategorySpecField('نوع سوخت', 'بنزین / گازوئیل / برقی'),
      CategorySpecField('گیربکس', 'اتوماتیک / دستی'),
    ],
  ),
  AppCategory.realEstate: CategoryInfo(
    slug: 'real-estate',
    title: 'املاک و اجاره',
    icon: Icons.apartment_outlined,
    subcategories: [
      'آپارتمان',
      'خانه و ویلا',
      'سوئیت',
      'مغازه و فضای تجاری',
      'دفتر کار',
      'اتاق و خوابگاه',
    ],
    specFields: [
      CategorySpecField('متراژ', 'مثلاً ۹۵ متر'),
      CategorySpecField('تعداد اتاق', 'مثلاً ۲ اتاق'),
      CategorySpecField('طبقه', 'مثلاً ۴ از ۸'),
      CategorySpecField('آسانسور', 'دارد / ندارد'),
      CategorySpecField('پارکینگ', 'دارد / ندارد'),
      CategorySpecField('نوع سند', 'شش‌دانگ / اجاره‌نامه'),
    ],
  ),
  AppCategory.electronics: CategoryInfo(
    slug: 'electronics',
    title: 'الکترونیک و گجت',
    icon: Icons.devices_other_outlined,
    subcategories: [
      'گوشی موبایل و تبلت',
      'لپ‌تاپ و کامپیوتر',
      'تلویزیون و سیستم صوتی',
      'کنسول بازی',
      'دوربین مداربسته',
      'گجت هوشمند',
    ],
    specFields: [
      CategorySpecField('نوع دستگاه', 'مثلاً لپ‌تاپ / پروژکتور'),
      CategorySpecField('حافظه', 'مثلاً 512GB SSD'),
      CategorySpecField('رنگ', 'مثلاً خاکستری'),
      CategorySpecField('گارانتی', 'مثلاً ۱۸ ماه'),
    ],
  ),
  AppCategory.events: CategoryInfo(
    slug: 'events',
    title: 'تجهیزات مراسم و همایش',
    icon: Icons.celebration_outlined,
    subcategories: [
      'سیستم صوتی',
      'نورپردازی مراسم',
      'میز و صندلی',
      'تجهیزات کنفرانس',
      'وسایل پذیرایی',
      'صحنه و سازه',
    ],
    specFields: [
      CategorySpecField('نوع تجهیزات', 'مثلاً پاورمیکروفون / نور'),
      CategorySpecField('تعداد', 'مثلاً ۲ دستگاه'),
      CategorySpecField('توان/ظرفیت', 'مثلاً ۵۰۰ وات'),
    ],
  ),
  AppCategory.other: CategoryInfo(
    slug: 'other',
    title: 'سایر',
    icon: Icons.folder_open_outlined,
    subcategories: [
      'تجهیزات عمومی',
      'اقلام مناسبتی',
      'سایر اقلام',
    ],
    specFields: [
      CategorySpecField('نوع وسیله', 'مثلاً چادر / کولر گازی ۱۲V'),
      CategorySpecField('ظرفیت', 'مثلاً ۴ نفره'),
      CategorySpecField('وزن', 'مثلاً ۱۲ کیلوگرم'),
    ],
  ),
  AppCategory.sports: CategoryInfo(
    slug: 'sports',
    title: 'ورزشی و تفریحی',
    icon: Icons.sports_soccer_outlined,
    subcategories: [
      'دوچرخه',
      'تجهیزات کوهنوردی و کمپینگ',
      'وسایل ورزشی',
      'تجهیزات آبی و قایق',
      'اسکوتر و اسکیت',
    ],
    specFields: [
      CategorySpecField('نوع ورزش', 'مثلاً تنیس / کوهنوردی'),
      CategorySpecField('سایز', 'مثلاً L'),
      CategorySpecField('برند', 'مثلاً Wilson'),
    ],
  ),
  AppCategory.office: CategoryInfo(
    slug: 'office',
    title: 'اداری و کسب‌وکار',
    icon: Icons.business_center_outlined,
    subcategories: [
      'مبلمان اداری',
      'پرینتر و اسکنر',
      'تجهیزات کنفرانس اداری',
      'میز و صندلی کار',
      'تجهیزات شبکه و سرور',
    ],
    specFields: [
      CategorySpecField('نوع تجهیزات', 'مثلاً چاپگر / فکس'),
      CategorySpecField('مدل', 'مثلاً Canon IR'),
      CategorySpecField('وضعیت سرویس', 'سرویس‌شده / جدید'),
    ],
  ),
  AppCategory.appliances: CategoryInfo(
    slug: 'home-appliances',
    title: 'لوازم خانگی و سایر',
    icon: Icons.kitchen_outlined,
    subcategories: [
      'یخچال و فریزر',
      'ماشین لباسشویی و ظرفشویی',
      'اجاق و فر',
      'وسایل برقی آشپزخانه',
      'جاروبرقی و تجهیزات نظافت',
    ],
    specFields: [
      CategorySpecField('نوع دستگاه', 'مثلاً یخچال / چرخ‌خیاطی'),
      CategorySpecField('مدل', 'مثلاً سامسونگ RT62'),
      CategorySpecField('سال ساخت', 'مثلاً ۱۴۰۱'),
    ],
  ),
};

const List<AppCategory> kCategoryOrder = [
  AppCategory.cameras,
  AppCategory.tools,
  AppCategory.vehicles,
  AppCategory.realEstate,
  AppCategory.electronics,
  AppCategory.events,
  AppCategory.other,
  AppCategory.sports,
  AppCategory.office,
  AppCategory.appliances,
];

AppCategory? categoryFromSlug(String? slug) {
  if (slug == null) return null;
  for (final entry in kCategories.entries) {
    if (entry.value.slug == slug) return entry.key;
  }
  return null;
}

CategoryInfo infoForSlug(String? slug) =>
    kCategories[categoryFromSlug(slug) ?? AppCategory.appliances]!;

/// وضعیت سلامت کالا
const List<String> kConditions = [
  'نو',
  'در حد نو',
  'کارکرده تمیز',
  'خوب',
];

/// نوع گارانتی/تضمین
const List<String> kGuaranteeTypes = [
  'بدون تضمین',
  'کارت ملی + سفته',
  'مبلغ ودیعه نقدی',
  'ضمانت پرداخت در صورت آسیب',
];

/// مدارک لازم از اجاره‌گیرنده
const List<String> kRequiredDocOptions = [
  'کارت ملی',
  'گواهینامه رانندگی',
  'سند ملک / اجاره‌نامه',
  'فیش حقوقی یا گواهی اشتغال',
  'چک صیادی',
  'سفته حسن انجام کار',
];

/// سیاست لغو (گزینه‌ی اول همان پیش‌فرض سرور است)
const List<String> kCancellationPolicies = [
  'لغو رایگان تا ۲۴ ساعت قبل از تحویل',
  'لغو تا ۱۲ ساعت قبل با کسر بخشی از مبلغ',
  'غیرقابل استرداد پس از تایید',
];

/// نوع تصویر آگهی در سایت (artType) بر اساس دسته — مجموعه‌ی مجاز سرور محدود است
String artTypeForCategory(String? slug) {
  switch (slug) {
    case 'cameras':
      return 'camera';
    case 'tools':
      return 'drill';
    case 'vehicles':
      return 'vehicle';
    case 'real-estate':
      return 'villa';
    case 'events':
      return 'speaker';
    case 'sports':
      return 'bike';
    case 'home-appliances':
      return 'espresso';
    case 'electronics':
    case 'office':
    case 'other':
    default:
      return 'laptop';
  }
}

/// واحدهای قیمت‌گذاری
enum RentalUnit { hourly, daily, weekly, monthly }

String rentalUnitLabel(RentalUnit u) {
  switch (u) {
    case RentalUnit.hourly:
      return 'ساعتی';
    case RentalUnit.daily:
      return 'روزانه';
    case RentalUnit.weekly:
      return 'هفتگی';
    case RentalUnit.monthly:
      return 'ماهانه';
  }
}

/// نوع سفارش برای پنل مدیریت/صورت‌حساب
class OrderTypeInfo {
  final String type;
  final String title;
  const OrderTypeInfo(this.type, this.title);
}

const List<OrderTypeInfo> kOrderTypes = [
  OrderTypeInfo('listing_fee', 'هزینه ثبت آگهی'),
  OrderTypeInfo('ladder', 'نردبان (بالانشینی موقت)'),
  OrderTypeInfo('pelle', 'پله (جایگاه ویژه)'),
  OrderTypeInfo('urgent', 'آگهی فوری'),
  OrderTypeInfo('renew', 'تمدید آگهی'),
  // تعداد آگهی بسته‌ها ثابت نیست و پویا از settings سرور می‌آید (نگاه کنید به orderTypeTitle)
  OrderTypeInfo('package_pro', 'بسته حرفه‌ای'),
  OrderTypeInfo('package_agency', 'بسته آژانسی'),
];

/// عنوان نوع سفارش؛ برای بسته‌ها تعداد آگهی از settings سرور
/// (`proPackageListings` / `agencyPackageListings`) به‌صورت پویا نمایش داده می‌شود.
String orderTypeTitle(String type, {int? proPackageListings, int? agencyPackageListings}) {
  if (type == 'package_pro' && proPackageListings != null) {
    return 'بسته حرفه‌ای (${toPersianDigits(proPackageListings.toString())} آگهی)';
  }
  if (type == 'package_agency' && agencyPackageListings != null) {
    return 'بسته آژانسی (${toPersianDigits(agencyPackageListings.toString())} آگهی)';
  }
  for (final o in kOrderTypes) {
    if (o.type == type) return o.title;
  }
  return type;
}
