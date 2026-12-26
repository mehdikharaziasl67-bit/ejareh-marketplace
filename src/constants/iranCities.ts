export interface IranCityInfo {
  name: string;
  province: string;
  lat: number;
  lng: number;
  zoom?: number;
  neighborhoods?: string[];
}

export const IRAN_CITIES: IranCityInfo[] = [
  // تهران
  {
    name: 'تهران',
    province: 'تهران',
    lat: 35.6892,
    lng: 51.389,
    zoom: 12,
    neighborhoods: [
      'سعادت‌آباد',
      'شهرک غرب',
      'پونک',
      'صادقیه',
      'جنت‌آباد',
      'ونک',
      'جردن',
      'زعفرانیه',
      'نیاوران',
      'تجریش',
      'پاسداران',
      'تهرانپارس',
      'نارمک',
      'یوسف‌آباد',
      'امیرآباد',
      'انقلاب',
      'ستارخان',
      'مرزداران',
      'چیتگر',
      'پیروزی',
    ],
  },
  { name: 'اسلامشهر', province: 'تهران', lat: 35.5446, lng: 51.2302, zoom: 13 },
  { name: 'شهریار', province: 'تهران', lat: 35.6598, lng: 51.0578, zoom: 13 },
  { name: 'قدس', province: 'تهران', lat: 35.7214, lng: 51.109, zoom: 13 },
  { name: 'ملارد', province: 'تهران', lat: 35.6659, lng: 50.9767, zoom: 13 },
  { name: 'پاکدشت', province: 'تهران', lat: 35.4795, lng: 51.6861, zoom: 13 },
  { name: 'ورامین', province: 'تهران', lat: 35.3242, lng: 51.6457, zoom: 13 },
  { name: 'پردیس', province: 'تهران', lat: 35.744, lng: 51.8152, zoom: 13 },
  { name: 'پرند', province: 'تهران', lat: 35.4833, lng: 50.95, zoom: 13 },
  { name: 'رباط‌کریم', province: 'تهران', lat: 35.4846, lng: 51.0829, zoom: 13 },
  { name: 'دماوند', province: 'تهران', lat: 35.7178, lng: 52.065, zoom: 13 },
  { name: 'لواسان', province: 'تهران', lat: 35.8195, lng: 51.6295, zoom: 13 },
  { name: 'شهرری', province: 'تهران', lat: 35.5935, lng: 51.4344, zoom: 13 },
  { name: 'فیروزکوه', province: 'تهران', lat: 35.7568, lng: 52.7706, zoom: 13 },

  // البرز
  {
    name: 'کرج',
    province: 'البرز',
    lat: 35.84,
    lng: 50.9391,
    zoom: 12,
    neighborhoods: ['گوهردشت', 'عظیمیه', 'جهانشهر', 'مهرشهر', 'فردیس', 'باغستان', 'مهرویلا', 'گلشهر'],
  },
  { name: 'فردیس', province: 'البرز', lat: 35.724, lng: 50.9776, zoom: 13 },
  { name: 'نظرآباد', province: 'البرز', lat: 35.9541, lng: 50.6061, zoom: 13 },
  { name: 'هشتگرد', province: 'البرز', lat: 35.9619, lng: 50.68, zoom: 13 },
  { name: 'محمدشهر', province: 'البرز', lat: 35.7631, lng: 50.9172, zoom: 13 },

  // اصفهان
  {
    name: 'اصفهان',
    province: 'اصفهان',
    lat: 32.6539,
    lng: 51.666,
    zoom: 12,
    neighborhoods: ['چهارباغ', 'جلفا', 'مرداویج', 'سپاهان‌شهر', 'ملک‌شهر', 'شیخ صدوق', 'حکیم نظامی', 'دروازه شیراز'],
  },
  { name: 'کاشان', province: 'اصفهان', lat: 33.985, lng: 51.41, zoom: 13 },
  { name: 'نجف‌آباد', province: 'اصفهان', lat: 32.6344, lng: 51.3668, zoom: 13 },
  { name: 'خمینی‌شهر', province: 'اصفهان', lat: 32.6856, lng: 51.5361, zoom: 13 },
  { name: 'شاهین‌شهر', province: 'اصفهان', lat: 32.8579, lng: 51.5529, zoom: 13 },
  { name: 'شهرضا', province: 'اصفهان', lat: 32.0089, lng: 51.8668, zoom: 13 },
  { name: 'فولادشهر', province: 'اصفهان', lat: 32.4902, lng: 51.4214, zoom: 13 },
  { name: 'زرین‌شهر', province: 'اصفهان', lat: 32.3897, lng: 51.3766, zoom: 13 },

  // فارس
  {
    name: 'شیراز',
    province: 'فارس',
    lat: 29.5918,
    lng: 52.5837,
    zoom: 12,
    neighborhoods: ['معالی‌آباد', 'قدوسی غربی', 'صدرا', 'عفیف‌آباد', 'ستارخان', 'فرهنگ‌شهر', 'ملاصدرا', 'ارم'],
  },
  { name: 'مرودشت', province: 'فارس', lat: 29.8742, lng: 52.8025, zoom: 13 },
  { name: 'جهرم', province: 'فارس', lat: 28.5, lng: 53.5605, zoom: 13 },
  { name: 'کازرون', province: 'فارس', lat: 29.6195, lng: 51.6541, zoom: 13 },
  { name: 'فسا', province: 'فارس', lat: 28.9383, lng: 53.6482, zoom: 13 },
  { name: 'لار', province: 'فارس', lat: 27.6835, lng: 54.3414, zoom: 13 },
  { name: 'داراب', province: 'فارس', lat: 28.7519, lng: 54.5444, zoom: 13 },
  { name: 'صدرا', province: 'فارس', lat: 29.8116, lng: 52.4995, zoom: 13 },

  // خراسان رضوی
  {
    name: 'مشهد',
    province: 'خراسان رضوی',
    lat: 36.2605,
    lng: 59.6168,
    zoom: 12,
    neighborhoods: ['وکیل‌آباد', 'احمدآباد', 'سجاد', 'الهیه', 'قاسم‌آباد', 'هاشمیه', 'کوهسنگی', 'معلم'],
  },
  { name: 'نیشابور', province: 'خراسان رضوی', lat: 36.2133, lng: 58.7958, zoom: 13 },
  { name: 'سبزوار', province: 'خراسان رضوی', lat: 36.2126, lng: 57.6819, zoom: 13 },
  { name: 'تربت حیدریه', province: 'خراسان رضوی', lat: 35.274, lng: 59.2195, zoom: 13 },
  { name: 'قوچان', province: 'خراسان رضوی', lat: 37.106, lng: 58.5095, zoom: 13 },
  { name: 'کاشمر', province: 'خراسان رضوی', lat: 35.2383, lng: 58.4656, zoom: 13 },

  // آذربایجان شرقی
  {
    name: 'تبریز',
    province: 'آذربایجان شرقی',
    lat: 38.0962,
    lng: 46.2738,
    zoom: 12,
    neighborhoods: ['ولیعصر', 'ائل‌گلی', 'آبرسان', 'رشدیه', 'زعفرانیه', 'باغمیشه', 'نصف راه', 'منظریه'],
  },
  { name: 'مراغه', province: 'آذربایجان شرقی', lat: 37.3921, lng: 46.2391, zoom: 13 },
  { name: 'مرند', province: 'آذربایجان شرقی', lat: 38.4329, lng: 45.7749, zoom: 13 },
  { name: 'میانه', province: 'آذربایجان شرقی', lat: 37.421, lng: 47.715, zoom: 13 },
  { name: 'اهر', province: 'آذربایجان شرقی', lat: 38.4774, lng: 47.0699, zoom: 13 },
  { name: 'بناب', province: 'آذربایجان شرقی', lat: 37.3404, lng: 46.0561, zoom: 13 },

  // آذربایجان غربی
  {
    name: 'ارومیه',
    province: 'آذربایجان غربی',
    lat: 37.5527,
    lng: 45.0761,
    zoom: 12,
    neighborhoods: ['استادان', 'بند', 'امام', 'دانشکده', 'سعدی', 'شیخ‌تپه'],
  },
  { name: 'خوی', province: 'آذربایجان غربی', lat: 38.5503, lng: 44.9521, zoom: 13 },
  { name: 'میاندوآب', province: 'آذربایجان غربی', lat: 36.9694, lng: 46.1096, zoom: 13 },
  { name: 'مهاباد', province: 'آذربایجان غربی', lat: 36.7631, lng: 45.7222, zoom: 13 },
  { name: 'بوکان', province: 'آذربایجان غربی', lat: 36.521, lng: 46.2089, zoom: 13 },

  // گیلان
  {
    name: 'رشت',
    province: 'گیلان',
    lat: 37.2808,
    lng: 49.5832,
    zoom: 12,
    neighborhoods: ['گلسار', 'منظریه', 'معلم', 'شهرداری', 'مطهری', 'لاکان', 'دیلمان'],
  },
  { name: 'بندر انزلی', province: 'گیلان', lat: 37.4732, lng: 49.4578, zoom: 13 },
  { name: 'لاهیجان', province: 'گیلان', lat: 37.2071, lng: 50.0034, zoom: 13 },
  { name: 'لنگرود', province: 'گیلان', lat: 37.197, lng: 50.1535, zoom: 13 },
  { name: 'آستارا', province: 'گیلان', lat: 38.4291, lng: 48.872, zoom: 13 },
  { name: 'تالش', province: 'گیلان', lat: 37.8016, lng: 48.9066, zoom: 13 },
  { name: 'فومن', province: 'گیلان', lat: 37.224, lng: 49.3125, zoom: 13 },

  // مازندران
  {
    name: 'ساری',
    province: 'مازندران',
    lat: 36.5633,
    lng: 53.0601,
    zoom: 12,
    neighborhoods: ['فرهنگ', 'قارن', 'پیوندی', 'امیرمازندرانی', 'فرح‌آباد'],
  },
  { name: 'بابل', province: 'مازندران', lat: 36.5513, lng: 52.6789, zoom: 13 },
  { name: 'آمل', province: 'مازندران', lat: 36.4696, lng: 52.3507, zoom: 13 },
  { name: 'قائم‌شهر', province: 'مازندران', lat: 36.4631, lng: 52.86, zoom: 13 },
  { name: 'بابلسر', province: 'مازندران', lat: 36.7025, lng: 52.6576, zoom: 13 },
  { name: 'چالوس', province: 'مازندران', lat: 36.655, lng: 51.4204, zoom: 13 },
  { name: 'نوشهر', province: 'مازندران', lat: 36.6489, lng: 51.4962, zoom: 13 },
  { name: 'رامسر', province: 'مازندران', lat: 36.9025, lng: 50.659, zoom: 13 },
  { name: 'تنکابن', province: 'مازندران', lat: 36.8163, lng: 50.8738, zoom: 13 },
  { name: 'نور', province: 'مازندران', lat: 36.5735, lng: 52.0138, zoom: 13 },
  { name: 'محمودآباد', province: 'مازندران', lat: 36.6319, lng: 52.2629, zoom: 13 },
  { name: 'بهشهر', province: 'مازندران', lat: 36.6923, lng: 53.5526, zoom: 13 },

  // خوزستان
  {
    name: 'اهواز',
    province: 'خوزستان',
    lat: 31.3183,
    lng: 48.6706,
    zoom: 12,
    neighborhoods: ['کیانپارس', 'زیتون کارمندی', 'گلستان', 'پادادشهر', 'کوروش', 'امانیه'],
  },
  { name: 'آبادان', province: 'خوزستان', lat: 30.3392, lng: 48.3043, zoom: 13 },
  { name: 'خرمشهر', province: 'خوزستان', lat: 30.4397, lng: 48.1664, zoom: 13 },
  { name: 'دزفول', province: 'خوزستان', lat: 32.3811, lng: 48.4058, zoom: 13 },
  { name: 'بندر ماهشهر', province: 'خوزستان', lat: 30.5589, lng: 49.1981, zoom: 13 },
  { name: 'اندیمشک', province: 'خوزستان', lat: 32.46, lng: 48.3593, zoom: 13 },
  { name: 'بهبهان', province: 'خوزستان', lat: 30.5959, lng: 50.2417, zoom: 13 },
  { name: 'شوشتر', province: 'خوزستان', lat: 32.0455, lng: 48.8567, zoom: 13 },

  // قم
  {
    name: 'قم',
    province: 'قم',
    lat: 34.6401,
    lng: 50.8764,
    zoom: 12,
    neighborhoods: ['سالاریه', 'صفاشهر', 'زنبیل‌آباد', 'پردیسان', 'بلوار امین', 'باجک'],
  },

  // کرمانشاه
  {
    name: 'کرمانشاه',
    province: 'کرمانشاه',
    lat: 34.3142,
    lng: 47.065,
    zoom: 12,
    neighborhoods: ['نوبهار', 'گلستان', 'الهیه', 'کسری', 'فرهنگیان', 'مسکن'],
  },
  { name: 'اسلام‌آباد غرب', province: 'کرمانشاه', lat: 34.1094, lng: 46.5275, zoom: 13 },

  // کرمان
  {
    name: 'کرمان',
    province: 'کرمان',
    lat: 30.2839,
    lng: 57.0834,
    zoom: 12,
    neighborhoods: ['هزارویک‌شب', 'جمهوری', 'آزادی', 'شفا', 'جهاد', 'پارادیس'],
  },
  { name: 'سیرجان', province: 'کرمان', lat: 29.452, lng: 55.6814, zoom: 13 },
  { name: 'رفسنجان', province: 'کرمان', lat: 30.4067, lng: 55.9939, zoom: 13 },
  { name: 'جیرفت', province: 'کرمان', lat: 28.6781, lng: 57.7406, zoom: 13 },
  { name: 'بم', province: 'کرمان', lat: 29.106, lng: 58.357, zoom: 13 },

  // یزد
  {
    name: 'یزد',
    province: 'یزد',
    lat: 31.8974,
    lng: 54.3569,
    zoom: 12,
    neighborhoods: ['صفائیه', 'آزادشهر', 'بلوار جمهوری', 'کاشانی', 'امامشهر'],
  },
  { name: 'میبد', province: 'یزد', lat: 32.2501, lng: 54.0166, zoom: 13 },
  { name: 'اردکان', province: 'یزد', lat: 32.31, lng: 54.0175, zoom: 13 },

  // هرمزگان
  {
    name: 'بندرعباس',
    province: 'هرمزگان',
    lat: 27.1832,
    lng: 56.2666,
    zoom: 12,
    neighborhoods: ['گلشهر', 'رسالت', 'داماهی', 'سورو', 'آزادگان', 'امام‌شهر'],
  },
  { name: 'کیش', province: 'هرمزگان', lat: 26.5325, lng: 53.9868, zoom: 13 },
  { name: 'قشم', province: 'هرمزگان', lat: 26.9581, lng: 56.2719, zoom: 13 },
  { name: 'میناب', province: 'هرمزگان', lat: 27.131, lng: 57.0872, zoom: 13 },
  { name: 'بندر لنگه', province: 'هرمزگان', lat: 26.5579, lng: 54.8807, zoom: 13 },

  // بوشهر
  {
    name: 'بوشهر',
    province: 'بوشهر',
    lat: 28.9234,
    lng: 50.8203,
    zoom: 12,
    neighborhoods: ['بهمنی', 'عاشوری', 'سنگی', 'باغ زهرا', 'صلح‌آباد'],
  },
  { name: 'برازجان', province: 'بوشهر', lat: 29.2671, lng: 51.2159, zoom: 13 },
  { name: 'بندر گناوه', province: 'بوشهر', lat: 29.5791, lng: 50.517, zoom: 13 },
  { name: 'عسلویه', province: 'بوشهر', lat: 27.4761, lng: 52.6075, zoom: 13 },

  // قزوین
  {
    name: 'قزوین',
    province: 'قزوین',
    lat: 36.2688,
    lng: 50.0041,
    zoom: 12,
    neighborhoods: ['نوروزیان', 'مینودر', 'پونک', 'خیام', 'فردوسی'],
  },
  { name: 'تاکستان', province: 'قزوین', lat: 36.0696, lng: 49.6959, zoom: 13 },

  // مرکزی
  {
    name: 'اراک',
    province: 'مرکزی',
    lat: 34.0954,
    lng: 49.7013,
    zoom: 12,
    neighborhoods: ['جهانپناه', 'عباس‌آباد', 'ملک', 'خرم', 'هپکو'],
  },
  { name: 'ساوه', province: 'مرکزی', lat: 35.0213, lng: 50.3566, zoom: 13 },
  { name: 'خمین', province: 'مرکزی', lat: 33.6422, lng: 50.0789, zoom: 13 },

  // همدان
  {
    name: 'همدان',
    province: 'همدان',
    lat: 34.7989,
    lng: 48.515,
    zoom: 12,
    neighborhoods: ['سعیدیه', 'اعتمادیه', 'متخصصین', 'استادان', 'بوعلی'],
  },
  { name: 'ملایر', province: 'همدان', lat: 34.2969, lng: 48.8235, zoom: 13 },
  { name: 'نهاوند', province: 'همدان', lat: 34.1883, lng: 48.3769, zoom: 13 },

  // لرستان
  { name: 'خرم‌آباد', province: 'لرستان', lat: 33.4878, lng: 48.3558, zoom: 12 },
  { name: 'بروجرد', province: 'لرستان', lat: 33.8973, lng: 48.7516, zoom: 13 },
  { name: 'دورود', province: 'لرستان', lat: 33.4933, lng: 49.075, zoom: 13 },

  // گلستان
  {
    name: 'گرگان',
    province: 'گلستان',
    lat: 36.8427,
    lng: 54.4439,
    zoom: 12,
    neighborhoods: ['ناهارخوران', 'عدالت', 'صیاد شیرازی', 'گلشهر', 'شالیکوبی'],
  },
  { name: 'گنبد کاووس', province: 'گلستان', lat: 37.25, lng: 55.1672, zoom: 13 },
  { name: 'علی‌آباد کتول', province: 'گلستان', lat: 36.9084, lng: 54.8686, zoom: 13 },

  // سمنان
  { name: 'سمنان', province: 'سمنان', lat: 35.5769, lng: 53.392, zoom: 12 },
  { name: 'شاهرود', province: 'سمنان', lat: 36.4182, lng: 54.9763, zoom: 13 },
  { name: 'دامغان', province: 'سمنان', lat: 36.1683, lng: 54.348, zoom: 13 },
  { name: 'گرمسار', province: 'سمنان', lat: 35.2182, lng: 52.3409, zoom: 13 },

  // زنجان
  { name: 'زنجان', province: 'زنجان', lat: 36.6736, lng: 48.4787, zoom: 12 },
  { name: 'ابهر', province: 'زنجان', lat: 36.1468, lng: 49.218, zoom: 13 },

  // اردبیل
  { name: 'اردبیل', province: 'اردبیل', lat: 38.2498, lng: 48.2933, zoom: 12 },
  { name: 'پارس‌آباد', province: 'اردبیل', lat: 39.6482, lng: 47.9174, zoom: 13 },
  { name: 'مشگین‌شهر', province: 'اردبیل', lat: 38.3989, lng: 47.682, zoom: 13 },

  // کردستان
  { name: 'سنندج', province: 'کردستان', lat: 35.3219, lng: 46.9862, zoom: 12 },
  { name: 'سقز', province: 'کردستان', lat: 36.2499, lng: 46.2735, zoom: 13 },
  { name: 'مریوان', province: 'کردستان', lat: 35.5269, lng: 46.176, zoom: 13 },
  { name: 'بانه', province: 'کردستان', lat: 35.9975, lng: 45.8853, zoom: 13 },

  // ایلام
  { name: 'ایلام', province: 'ایلام', lat: 33.6374, lng: 46.4227, zoom: 12 },
  { name: 'دهلران', province: 'ایلام', lat: 32.6941, lng: 47.2679, zoom: 13 },

  // چهارمحال و بختیاری
  { name: 'شهرکرد', province: 'چهارمحال و بختیاری', lat: 32.3256, lng: 50.8644, zoom: 12 },
  { name: 'بروجن', province: 'چهارمحال و بختیاری', lat: 31.9652, lng: 51.2873, zoom: 13 },

  // کهگیلویه و بویراحمد
  { name: 'یاسوج', province: 'کهگیلویه و بویراحمد', lat: 30.6684, lng: 51.588, zoom: 12 },
  { name: 'دهدشت', province: 'کهگیلویه و بویراحمد', lat: 30.7937, lng: 50.565, zoom: 13 },
  { name: 'دوگنبدان (گچساران)', province: 'کهگیلویه و بویراحمد', lat: 30.3586, lng: 50.7981, zoom: 13 },

  // خراسان جنوبی
  { name: 'بیرجند', province: 'خراسان جنوبی', lat: 32.8663, lng: 59.2211, zoom: 12 },
  { name: 'قاین', province: 'خراسان جنوبی', lat: 33.7265, lng: 59.1844, zoom: 13 },
  { name: 'طبس', province: 'خراسان جنوبی', lat: 33.5959, lng: 56.9244, zoom: 13 },

  // خراسان شمالی
  { name: 'بجنورد', province: 'خراسان شمالی', lat: 37.4747, lng: 57.329, zoom: 12 },
  { name: 'شیروان', province: 'خراسان شمالی', lat: 37.3967, lng: 57.9295, zoom: 13 },
  { name: 'اسفراین', province: 'خراسان شمالی', lat: 37.0765, lng: 57.5101, zoom: 13 },

  // سیستان و بلوچستان
  { name: 'زاهدان', province: 'سیستان و بلوچستان', lat: 29.4963, lng: 60.8629, zoom: 12 },
  { name: 'چابهار', province: 'سیستان و بلوچستان', lat: 25.2919, lng: 60.643, zoom: 13 },
  { name: 'زابل', province: 'سیستان و بلوچستان', lat: 31.0287, lng: 61.5012, zoom: 13 },
  { name: 'ایرانشهر', province: 'سیستان و بلوچستان', lat: 27.2025, lng: 60.6848, zoom: 13 },
];

export const IRAN_PROVINCES: string[] = Array.from(new Set(IRAN_CITIES.map((c) => c.province)));

export function getCityInfo(cityName: string): IranCityInfo {
  const normalized = cityName.trim();
  return (
    IRAN_CITIES.find((c) => c.name === normalized) ||
    IRAN_CITIES.find((c) => c.name.includes(normalized) || normalized.includes(c.name)) ||
    IRAN_CITIES[0]
  );
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Finds the nearest Iranian city for a given GPS coordinate.
 * If the user is outside Iran (e.g. using a VPN or abroad, > 350km from any Iranian city),
 * returns `withinIran: false` alongside the closest city so the UI can warn cleanly.
 */
export function findNearestIranCity(lat: number, lng: number): {
  city: IranCityInfo;
  distanceKm: number;
  withinIran: boolean;
} {
  let best = IRAN_CITIES[0];
  let bestDist = Infinity;
  for (const city of IRAN_CITIES) {
    const d = haversineKm(lat, lng, city.lat, city.lng);
    if (d < bestDist) {
      bestDist = d;
      best = city;
    }
  }
  return {
    city: best,
    distanceKm: bestDist,
    withinIran: bestDist <= 350,
  };
}
