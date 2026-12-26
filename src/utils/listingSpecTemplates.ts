import type { CategoryId, ProductCondition } from '../types/marketplace';

export interface SuggestedSpecField {
  label: string;
  placeholder: string;
  hint: string;
}

export interface ListingSpecProfile {
  key: string;
  profileLabel: string;
  guidanceTitle: string;
  guidanceText: string;
  titlePlaceholder: string;
  descriptionPlaceholder: string;
  showBrandModel: boolean;
  brandLabel: string;
  brandPlaceholder: string;
  modelLabel: string;
  modelPlaceholder: string;
  conditionLabel: string;
  conditionOptions: { value: ProductCondition; label: string }[];
  defaultSpecCount: number;
  suggestedSpecs: SuggestedSpecField[];
}

const DEFAULT_CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: 'نو', label: 'نو' },
  { value: 'در حد نو', label: 'در حد نو' },
  { value: 'کارکرده تمیز', label: 'کارکرده تمیز' },
  { value: 'خوب', label: 'خوب' },
];

const PROPERTY_CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: 'نو', label: 'نوساز / کلیدنخورده' },
  { value: 'در حد نو', label: 'بازسازی‌شده و بسیار تمیز' },
  { value: 'کارکرده تمیز', label: 'تمیز و آماده تحویل' },
  { value: 'خوب', label: 'قابل سکونت / نیازمند هماهنگی' },
];

const VEHICLE_CONDITIONS: { value: ProductCondition; label: string }[] = [
  { value: 'نو', label: 'صفر / مدل بالا' },
  { value: 'در حد نو', label: 'در حد نو و کم‌کارکرد' },
  { value: 'کارکرده تمیز', label: 'سالم و تمیز' },
  { value: 'خوب', label: 'سالم (دارای کارکرد بالاتر)' },
];

function includesAny(text: string, keywords: string[]): boolean {
  return keywords.some((kw) => text.includes(kw));
}

export function resolveListingSpecProfile(
  categoryId: CategoryId | '',
  title: string
): ListingSpecProfile {
  const normalizedTitle = title.trim().toLowerCase();

  // REAL ESTATE
  if (categoryId === 'real-estate') {
    if (includesAny(normalizedTitle, ['زمین', 'باغ', 'سوله', 'انبار', 'مغازه', 'تجاری'])) {
      return {
        key: 'real-estate-land',
        profileLabel: 'ملک تجاری / زمین / انبار',
        guidanceTitle: 'راهنمای ثبت مشخصات ملک تجاری و زمین',
        guidanceText:
          'متراژ دقیق، نوع کاربری، انشعابات موجود (آب، برق، گاز) و دسترسی خودرو سنگین یا پارکینگ را بنویسید تا مستأجر سریع‌تر تصمیم بگیرد.',
        titlePlaceholder: 'مثال: سوله بهداشتی ۳۰۰ متری با برق سه‌فاز',
        descriptionPlaceholder:
          'دسترسی به خیابان اصلی، ارتفاع سقف، امکانات بارگیری، وضعیت سند و شرایط بازدید...',
        showBrandModel: false,
        brandLabel: 'نوع ملک',
        brandPlaceholder: 'مثال: سوله صنعتی',
        modelLabel: 'کاربری',
        modelPlaceholder: 'مثال: انبارداری / تجاری',
        conditionLabel: 'وضعیت ملک',
        conditionOptions: PROPERTY_CONDITIONS,
        defaultSpecCount: 4,
        suggestedSpecs: [
          {
            label: 'متراژ / مساحت',
            placeholder: 'مثال: ۳۰۰ متر مربع',
            hint: 'مساحت دقیق زیربنا یا زمین را به متر مربع بنویسید.',
          },
          {
            label: 'نوع کاربری',
            placeholder: 'مثال: تجاری / صنعتی / انبار / باغ',
            hint: 'مشخص کنید ملک برای چه فعالیتی مناسب است.',
          },
          {
            label: 'انشعابات',
            placeholder: 'مثال: آب، برق سه‌فاز، گاز، تلفن',
            hint: 'انشعابات متصل و فعال ملک را فهرست کنید.',
          },
          {
            label: 'ارتفاع سقف / عرض گذر',
            placeholder: 'مثال: ارتفاع ۶ متر / بر ۱۲ متر',
            hint: 'برای انبار، مغازه یا زمین، دسترسی و ارتفاع بسیار مهم است.',
          },
          {
            label: 'پارکینگ و دسترسی',
            placeholder: 'مثال: امکان تردد کامیون و جای پارک ۵ خودرو',
            hint: 'امکانات پارک و رفت‌وآمد را کوتاه توضیح دهید.',
          },
          {
            label: 'سال ساخت',
            placeholder: 'مثال: ۱۴۰۱',
            hint: 'سال ساخت یا آخرین بازسازی بنا را وارد کنید.',
          },
        ],
      };
    }

    if (includesAny(normalizedTitle, ['ویلا', 'سوئیت', 'سوییت', 'اقامتگاه', 'بوم‌گردی', 'کلبه', 'اتاق'])) {
      return {
        key: 'real-estate-stay',
        profileLabel: 'ویلا / سوئیت / اقامتگاه',
        guidanceTitle: 'راهنمای ثبت مشخصات اقامتگاه و ویلا',
        guidanceText:
          'ظرفیت استاندارد، تعداد اتاق خواب، وجود استخر یا پارکینگ و ساعت تحویل/تخلیه بیشترین سؤال مهمانان هستند.',
        titlePlaceholder: 'مثال: ویلا استخردار آبگرم دوخوابه در کردان',
        descriptionPlaceholder:
          'فضای داخلی و حیاط، دسترسی به مرکز شهر، امکانات آشپزخانه، قوانین مهمانی و حیوان خانگی...',
        showBrandModel: false,
        brandLabel: 'نوع اقامتگاه',
        brandPlaceholder: 'مثال: ویلا دوبلکس',
        modelLabel: 'سبک / موقعیت',
        modelPlaceholder: 'مثال: کوهستانی / ساحلی',
        conditionLabel: 'وضعیت نظافت و بنا',
        conditionOptions: PROPERTY_CONDITIONS,
        defaultSpecCount: 4,
        suggestedSpecs: [
          {
            label: 'متراژ زیربنا',
            placeholder: 'مثال: ۱۸۰ متر (با ۵۰۰ متر حیاط)',
            hint: 'متراژ ساختمان و در صورت وجود فضای حیاط را بنویسید.',
          },
          {
            label: 'تعداد اتاق خواب',
            placeholder: 'مثال: ۲ خواب (۱ خواب مستر)',
            hint: 'تعداد اتاق‌ها و تخت‌ها را مشخص کنید.',
          },
          {
            label: 'ظرفیت نفرات',
            placeholder: 'مثال: پایه ۴ نفر (حداکثر ۶ نفر)',
            hint: 'ظرفیت استاندارد و حداکثر مهمان را اعلام کنید.',
          },
          {
            label: 'امکانات ویژه',
            placeholder: 'مثال: استخر آبگرم، باربیکیو، پارکینگ، وای‌فای',
            hint: 'امکاناتی مثل سرمایش/گرمایش، پارکینگ یا استخر را بنویسید.',
          },
          {
            label: 'ساعت تحویل و تخلیه',
            placeholder: 'مثال: ورود ۱۴:۰۰ · خروج ۱۲:۰۰',
            hint: 'زمان‌بندی استاندارد تحویل و تخلیه را درج کنید.',
          },
          {
            label: 'پارکینگ',
            placeholder: 'مثال: جای پارک ۲ خودرو داخل حیاط',
            hint: 'ظرفیت و نوع پارکینگ (مسقف / حیاط) را مشخص کنید.',
          },
        ],
      };
    }

    return {
      key: 'real-estate-residential',
      profileLabel: 'خانه / آپارتمان / دفتر کار',
      guidanceTitle: 'راهنمای ثبت مشخصات ملک',
      guidanceText:
        'در املاک، متراژ، تعداد خواب، طبقه، سال ساخت و وضعیت آسانسور/پارکینگ/انباری شفافیت آگهی را دوچندان می‌کند.',
      titlePlaceholder: 'مثال: آپارتمان ۱۱۰ متری دوخوابه نوساز در سعادت‌آباد',
      descriptionPlaceholder:
        'نورگیری، سیستم گرمایش و سرمایش، بازسازی، دسترسی به مترو یا مراکز خرید و شرایط سکونت...',
      showBrandModel: false,
      brandLabel: 'نوع ملک',
      brandPlaceholder: 'مثال: آپارتمان مسکونی',
      modelLabel: 'جهت / موقعیت',
      modelPlaceholder: 'مثال: شمالی / جنوبی',
      conditionLabel: 'وضعیت بنا',
      conditionOptions: PROPERTY_CONDITIONS,
      defaultSpecCount: 4,
      suggestedSpecs: [
        {
          label: 'متراژ',
          placeholder: 'مثال: ۱۱۰ متر مربع',
          hint: 'متراژ مفید واحد را به متر مربع بنویسید.',
        },
        {
          label: 'تعداد اتاق خواب',
          placeholder: 'مثال: ۲ خواب',
          hint: 'تعداد اتاق‌های خواب یا اتاق کار را وارد کنید.',
        },
        {
          label: 'طبقه و تعداد طبقات',
          placeholder: 'مثال: طبقه ۳ از ۵ (۲ واحدی)',
          hint: 'طبقه واحد و تعداد واحد در هر طبقه را درج کنید.',
        },
        {
          label: 'امکانات (آسانسور / پارکینگ / انباری)',
          placeholder: 'مثال: آسانسور، پارکینگ اختصاصی، انباری، بالکن',
          hint: 'مشخص کنید کدام امکانات همراه واحد هستند.',
        },
        {
          label: 'سال ساخت',
          placeholder: 'مثال: ۱۴۰۲',
          hint: 'سال ساخت ساختمان یا تاریخ بازسازی را بنویسید.',
        },
        {
          label: 'سیستم سرمایش و گرمایش',
          placeholder: 'مثال: داکت اسپلیت و پکیج',
          hint: 'نوع کولر و گرمایش واحد را مشخص کنید.',
        },
      ],
    };
  }

  // VEHICLES
  if (categoryId === 'vehicles') {
    if (includesAny(normalizedTitle, ['موتور', 'اسکوتر', 'دوچرخه'])) {
      return {
        key: 'vehicles-two-wheel',
        profileLabel: 'موتورسیکلت / اسکوتر / دوچرخه',
        guidanceTitle: 'راهنمای ثبت مشخصات دوچرخه و موتور',
        guidanceText:
          'سال ساخت یا مدل، حجم موتور یا توان باتری و لوازم ایمنی همراه (کلاه کاسکت، قفل و...) را حتماً ذکر کنید.',
        titlePlaceholder: 'مثال: اسکوتر برقی شیائومی Pro 2 با شارژر و قفل',
        descriptionPlaceholder:
          'وضعیت باتری یا موتور، حداکثر پیمایش، شرایط استفاده در شهر و لوازم ایمنی همراه...',
        showBrandModel: true,
        brandLabel: 'برند / سازنده',
        brandPlaceholder: 'مثال: Xiaomi / Honda / Giant',
        modelLabel: 'مدل / تیپ',
        modelPlaceholder: 'مثال: Pro 2 / Click 150',
        conditionLabel: 'وضعیت فنی',
        conditionOptions: VEHICLE_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'سال ساخت',
            placeholder: 'مثال: ۱۴۰۲',
            hint: 'سال تولید یا خرید وسیله را بنویسید.',
          },
          {
            label: 'توان / حجم موتور یا باتری',
            placeholder: 'مثال: ۴۵ کیلومتر پیمایش / ۱۵۰ سی‌سی',
            hint: 'قدرت موتور یا ظرفیت باتری در هر بار شارژ را وارد کنید.',
          },
          {
            label: 'تجهیزات ایمنی همراه',
            placeholder: 'مثال: کلاه کاسکت، قفل ضدسرقت، شارژر اصلی',
            hint: 'وسایلی که همراه دستگاه تحویل می‌دهید را مشخص کنید.',
          },
          {
            label: 'رنگ',
            placeholder: 'مثال: مشکی مات',
            hint: 'رنگ بدنه برای شناسایی راحت‌تر هنگام تحویل.',
          },
        ],
      };
    }

    return {
      key: 'vehicles-car',
      profileLabel: 'خودرو و وسایل نقلیه',
      guidanceTitle: 'راهنمای ثبت مشخصات خودرو',
      guidanceText:
        'گیربکس، سوخت، سال ساخت، وضعیت بیمه و سقف کیلومتر مجاز روزانه کمک می‌کند اجاره‌گیرنده بدون ابهام رزرو کند.',
      titlePlaceholder: 'مثال: پژو ۲۰۷ اتوماتیک پانوراما مدل ۱۴۰۲',
      descriptionPlaceholder:
        'وضعیت فنی و بدنه، سقف پیمایش روزانه، شرایط تحویل در فرودگاه یا شهر و هزینه کیلومتر اضافه...',
      showBrandModel: true,
      brandLabel: 'برند / خودروساز',
      brandPlaceholder: 'مثال: Hyundai / Peugeot / Toyota',
      modelLabel: 'تیپ / مدل',
      modelPlaceholder: 'مثال: Elantra 2022 / ۲۰۷ اتومات',
      conditionLabel: 'وضعیت فنی و بدنه',
      conditionOptions: VEHICLE_CONDITIONS,
      defaultSpecCount: 4,
      suggestedSpecs: [
        {
          label: 'سال ساخت',
          placeholder: 'مثال: ۱۴۰۲',
          hint: 'سال تولید خودرو به شمسی یا میلادی.',
        },
        {
          label: 'نوع گیربکس',
          placeholder: 'مثال: اتوماتیک / دنده‌ای',
          hint: 'مشخص کنید خودرو دنده دستی است یا اتومات.',
        },
        {
          label: 'نوع سوخت',
          placeholder: 'مثال: بنزینی / هیبرید / گازوئیل',
          hint: 'نوع سوخت مصرفی خودرو را وارد کنید.',
        },
        {
          label: 'وضعیت بیمه',
          placeholder: 'مثال: بیمه شخص ثالث و بدنه فعال',
          hint: 'اطلاعات کلی بیمه برای اطمینان مستأجر.',
        },
        {
          label: 'محدودیت کیلومتر روزانه',
          placeholder: 'مثال: ۲۵۰ کیلومتر در روز',
          hint: 'سقف مسافت مجاز روزانه و در صورت وجود، هزینه مازاد.',
        },
        {
          label: 'رنگ بدنه',
          placeholder: 'مثال: سفید صدفی',
          hint: 'رنگ ظاهری خودرو.',
        },
        {
          label: 'تعداد سرنشین',
          placeholder: 'مثال: ۵ نفر',
          hint: 'ظرفیت استاندارد سرنشینان خودرو.',
        },
      ],
    };
  }

  // CAMERAS
  if (categoryId === 'cameras') {
    if (includesAny(normalizedTitle, ['پهپاد', 'هلی‌شات', 'هلی شات', 'drone', 'mavic', 'dji mini'])) {
      return {
        key: 'cameras-drone',
        profileLabel: 'پهپاد و هلی‌شات',
        guidanceTitle: 'راهنمای ثبت مشخصات پهپاد',
        guidanceText:
          'تعداد باتری همراه، زمان پرواز هر باتری، رزولوشن فیلم‌برداری و وجود کیف حمل یا گیمبال را دقیق بنویسید.',
        titlePlaceholder: 'مثال: هلی‌شات DJI Mini 4 Pro پکیج Fly More',
        descriptionPlaceholder:
          'لوازم همراه، سلامت ملخ‌ها، شرایط پرواز ایمن و الزام به ارائه کارت ملی یا ضمانت...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: DJI',
        modelLabel: 'مدل',
        modelPlaceholder: 'مثال: Mini 4 Pro / Mavic 3',
        conditionLabel: 'وضعیت دستگاه',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 4,
        suggestedSpecs: [
          {
            label: 'کیفیت فیلم‌برداری',
            placeholder: 'مثال: 4K 60fps HDR',
            hint: 'حداکثر رزولوشن و نرخ فریم دوربین پهپاد.',
          },
          {
            label: 'تعداد باتری و مدت پرواز',
            placeholder: 'مثال: ۳ باتری (هرکدام تا ۳۴ دقیقه)',
            hint: 'مجموع باتری‌هایی که تحویل داده می‌شوند.',
          },
          {
            label: 'وزن پرنده',
            placeholder: 'مثال: ۲۴۹ گرم',
            hint: 'وزن پروازی دستگاه در قوانین حمل اهمیت دارد.',
          },
          {
            label: 'نوع کنترلر و حافظه',
            placeholder: 'مثال: کنترلر صفحه‌دار RC 2 + کارت ۱۲۸ گیگ',
            hint: 'نوع ریموت و وجود کارت حافظه را مشخص کنید.',
          },
        ],
      };
    }

    if (includesAny(normalizedTitle, ['لنز', 'lens', '۷۰-۲۰۰', '۲۴-۷۰', '24-70', '70-200', '50mm'])) {
      return {
        key: 'cameras-lens',
        profileLabel: 'لنز عکاسی و فیلم‌برداری',
        guidanceTitle: 'راهنمای ثبت مشخصات لنز',
        guidanceText:
          'مانت لنز (مثل E-mount یا RF)، دیافراگم و سلامت شیشه/فوکوس مهم‌ترین اطلاعات برای عکاسان است.',
        titlePlaceholder: 'مثال: لنز سونی FE 24-70mm f/2.8 GM II',
        descriptionPlaceholder:
          'سلامت عدسی‌ها، همراه بودن هود و فیلتر UV، کیف حمل و موارد سازگاری...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: Sony / Sigma / Canon',
        modelLabel: 'مدل لنز',
        modelPlaceholder: 'مثال: 24-70mm f/2.8',
        conditionLabel: 'وضعیت شیشه و بدنه',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'مانت (اتصال)',
            placeholder: 'مثال: Sony E / Canon RF / Nikon Z',
            hint: 'مشخص کنید لنز روی چه دوربین‌هایی نصب می‌شود.',
          },
          {
            label: 'دیافراگم و فاصله کانونی',
            placeholder: 'مثال: 24-70mm ثابت f/2.8',
            hint: 'بازه زوم و بازترین دیافراگم لنز.',
          },
          {
            label: 'لوازم همراه',
            placeholder: 'مثال: هود، درپوش جلو و عقب، فیلتر محافظ، کیف',
            hint: 'فیلترها یا محافظ‌های همراه لنز را نام ببرید.',
          },
          {
            label: 'وزن لنز',
            placeholder: 'مثال: ۶۹۵ گرم',
            hint: 'وزن تقریبی برای کار با گیمبال مهم است.',
          },
        ],
      };
    }

    if (includesAny(normalizedTitle, ['گیمبال', 'استابلایزر', 'سه‌پایه', 'سه پایه', 'نور', 'فلاش', 'سافت‌باکس'])) {
      return {
        key: 'cameras-gear',
        profileLabel: 'نورپردازی / گیمبال / سه‌پایه',
        guidanceTitle: 'راهنمای ثبت مشخصات تجهیزات جانبی تصویر',
        guidanceText:
          'تحمل وزن گیمبال یا توان و دمای رنگ نور و وجود پایه/باتری همراه را حتماً درج کنید.',
        titlePlaceholder: 'مثال: گیمبال DJI RS 3 Pro با دستگیره کمکی',
        descriptionPlaceholder:
          'لوازم همراه، سلامت موتور یا لامپ، کابل‌ها و نوع کیف حمل...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: DJI / Godox / Manfrotto',
        modelLabel: 'مدل',
        modelPlaceholder: 'مثال: RS 3 Pro / SL60W',
        conditionLabel: 'وضعیت کالا',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'تحمل وزن / توان خروجی',
            placeholder: 'مثال: ۴.۵ کیلوگرم یا ۲۰۰ وات',
            hint: 'برای گیمبال تحمل وزن و برای نور توان وات را بنویسید.',
          },
          {
            label: 'تغذیه / باتری همراه',
            placeholder: 'مثال: شارژر اصلی + ۲ باتری یا برق مستقیم',
            hint: 'چگونگی تأمین برق در لوکیشن را مشخص کنید.',
          },
          {
            label: 'لوازم جانبی همراه',
            placeholder: 'مثال: پایه، سافت‌باکس، کیف حمل، کابل‌ها',
            hint: 'هر قطعه اضافی که تحویل می‌دهید را فهرست کنید.',
          },
          {
            label: 'وزن / ابعاد',
            placeholder: 'مثال: ۱.۵ کیلوگرم',
            hint: 'وزن کل مجموعه برای جابه‌جایی.',
          },
        ],
      };
    }

    return {
      key: 'cameras-body',
      profileLabel: 'دوربین و تجهیزات عکاسی',
      guidanceTitle: 'راهنمای ثبت مشخصات دوربین',
      guidanceText:
        'نوع مانت، رزولوشن سنسور، لنز و تعداد باتری/کارت حافظه همراه را دقیق وارد کنید تا اجاره‌گیرنده تمام جزئیات را یکجا ببیند.',
      titlePlaceholder: 'مثال: دوربین عکاسی Canon EOS R6 با لنز ۲۴-۱۰۵',
      descriptionPlaceholder:
        'سلامت سنسور و شاتر، تعداد شات تقریبی، لنز و کیف همراه و نکات استفاده...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: Canon / Sony / Nikon',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: EOS R6 / Alpha 7 IV',
      conditionLabel: 'وضعیت ظاهری و فنی',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 4,
      suggestedSpecs: [
        {
          label: 'نوع سنسور و رزولوشن',
          placeholder: 'مثال: فول‌فریم ۳۳ مگاپیکسل',
          hint: 'اندازه سنسور (فول‌فریم / کراپ) و دقت تصویر.',
        },
        {
          label: 'لنز و مانت همراه',
          placeholder: 'مثال: لنز 24-105mm f/4 (مانت RF)',
          hint: 'اگر لنز همراه است مدل آن را بنویسید، وگرنه «فقط بدنه».',
        },
        {
          label: 'تعداد باتری و شارژر',
          placeholder: 'مثال: ۲ باتری اصلی + شارژر دوتایی',
          hint: 'ذکر تعداد باتری برای پروژه‌های فیلم‌برداری ضروری است.',
        },
        {
          label: 'کارت حافظه همراه',
          placeholder: 'مثال: SD 128GB V60 یا بدون رم',
          hint: 'مشخص کنید کارت حافظه تحویل می‌شود یا خیر.',
        },
        {
          label: 'وزن / ابعاد',
          placeholder: 'مثال: ۶۸۰ گرم (فقط بدنه)',
          hint: 'وزن تقریبی بدنه یا کل پکیج.',
        },
      ],
    };
  }

  // ELECTRONICS
  if (categoryId === 'electronics') {
    if (includesAny(normalizedTitle, ['کنسول', 'پلی‌استیشن', 'پلی استیشن', 'ps5', 'ps4', 'xbox', 'ایکس‌باکس', 'نینتندو'])) {
      return {
        key: 'electronics-console',
        profileLabel: 'کنسول بازی',
        guidanceTitle: 'راهنمای ثبت مشخصات کنسول بازی',
        guidanceText:
          'نسخه کنسول، تعداد دسته‌های سالم، بازی‌های نصب‌شده و وجود کابل برق و HDMI مهم‌ترین اطلاعات برای اجاره کنسول هستند.',
        titlePlaceholder: 'مثال: پلی‌استیشن ۵ اسلیم دیجیتال با ۲ دسته و ۵ بازی',
        descriptionPlaceholder:
          'نام بازی‌های نصب‌شده، سلامت دسته‌ها (بدون دریفت)، کیف حمل و شرایط نگهداری...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: Sony / Microsoft',
        modelLabel: 'مدل / نسخه',
        modelPlaceholder: 'مثال: PlayStation 5 Slim',
        conditionLabel: 'وضعیت دستگاه و دسته',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'تعداد دسته همراه',
            placeholder: 'مثال: ۲ عدد DualSense سالم',
            hint: 'تعداد دسته‌ها و سلامت دکمه‌ها/آنالوگ‌ها را بنویسید.',
          },
          {
            label: 'بازی‌های نصب‌شده',
            placeholder: 'مثال: FC 25، GTA V، Mortal Kombat 1',
            hint: 'عنوان بازی‌هایی که روی دستگاه قابل اجرا هستند.',
          },
          {
            label: 'حافظه داخلی',
            placeholder: 'مثال: ۱ ترابایت SSD',
            hint: 'ظرفیت حافظه کنسول.',
          },
          {
            label: 'کابل‌ها و لوازم همراه',
            placeholder: 'مثال: کابل HDMI 2.1، سیم برق، پایه شارژ دسته',
            hint: 'هر وسیله‌ای که تحویل می‌دهید.',
          },
        ],
      };
    }

    if (includesAny(normalizedTitle, ['پروژکتور', 'ویدئو', 'تلویزیون', 'مانیتور', 'نمایشگر'])) {
      return {
        key: 'electronics-display',
        profileLabel: 'نمایشگر / ویدئو پروژکتور',
        guidanceTitle: 'راهنمای ثبت مشخصات نمایشگر و پروژکتور',
        guidanceText:
          'سایز صفحه یا شدت روشنایی (انسی لومن)، رزولوشن و درگاه‌های ورودی (HDMI / Type-C) را درج کنید.',
        titlePlaceholder: 'مثال: ویدئو پروژکتور Epson Full HD مناسب همایش و فیلم',
        descriptionPlaceholder:
          'کیفیت تصویر در فضای روشن، وجود پرده یا پایه همراه، کابل‌ها و قابلیت اتصال بی‌سیم...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: Epson / LG / BenQ',
        modelLabel: 'مدل',
        modelPlaceholder: 'مثال: EB-FH52 / 55C3',
        conditionLabel: 'وضعیت کالا',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'رزولوشن تصویر',
            placeholder: 'مثال: Full HD (1920x1080) یا 4K',
            hint: 'وضوح واقعی خروجی تصویر.',
          },
          {
            label: 'شدت روشنایی / سایز صفحه',
            placeholder: 'مثال: ۴۰۰۰ انسی لومن یا ۵۵ اینچ',
            hint: 'برای پروژکتور شدت نور و برای نمایشگر سایز اینچ را بنویسید.',
          },
          {
            label: 'درگاه‌های ورودی',
            placeholder: 'مثال: 2x HDMI، USB، Wi-Fi',
            hint: 'کابل یا مبدل همراه دستگاه را هم ذکر کنید.',
          },
          {
            label: 'لوازم همراه',
            placeholder: 'مثال: کنترل، کابل HDMI پنج‌متری، کیف حمل',
            hint: 'وجود پرده نمایش یا پایه را مشخص کنید.',
          },
        ],
      };
    }

    return {
      key: 'electronics-computer',
      profileLabel: 'لپ‌تاپ / رایانه / دیجیتال',
      guidanceTitle: 'راهنمای ثبت مشخصات کالای دیجیتال',
      guidanceText:
        'مشخصات سخت‌افزاری (پردازنده، رم، حافظه، گرافیک)، سلامت باتری و لوازم همراه مثل شارژر و کیف را درج کنید.',
      titlePlaceholder: 'مثال: مک‌بوک پرو M3 با رم ۱۶ و حافظه ۵۱۲',
      descriptionPlaceholder:
        'کاربرد مناسب (تدوین، برنامه‌نویسی، همایش)، وضعیت باتری، نرم‌افزارهای نصب‌شده و لوازم همراه...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: Apple / Asus / Lenovo',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: MacBook Pro M3 14"',
      conditionLabel: 'وضعیت دستگاه',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 4,
      suggestedSpecs: [
        {
          label: 'پردازنده (CPU)',
          placeholder: 'مثال: Apple M3 یا Core i7-13700H',
          hint: 'مدل و نسل پردازنده اصلی.',
        },
        {
          label: 'حافظه رم (RAM)',
          placeholder: 'مثال: ۱۶ گیگابایت DDR5',
          hint: 'مقدار حافظه موقت دستگاه.',
        },
        {
          label: 'حافظه داخلی',
          placeholder: 'مثال: ۵۱۲ گیگابایت SSD',
          hint: 'ظرفیت و نوع حافظه ذخیره‌سازی.',
        },
        {
          label: 'کارت گرافیک / سایز صفحه',
          placeholder: 'مثال: RTX 4060 · صفحه ۱۵.۶ اینچ',
          hint: 'در صورت مناسب‌بودن برای تدوین یا گیم، گرافیک را حتماً بنویسید.',
        },
        {
          label: 'سلامت باتری و شارژر',
          placeholder: 'مثال: سلامت ۹۶٪ + شارژر اصلی',
          hint: 'میزان شارژدهی تقریبی در کار عادی.',
        },
      ],
    };
  }

  // EVENTS
  if (categoryId === 'events') {
    if (includesAny(normalizedTitle, ['اسپیکر', 'باند', 'صوت', 'صدا', 'میکسر', 'میکروفون', 'دی‌جی', 'دی جی'])) {
      return {
        key: 'events-audio',
        profileLabel: 'سیستم صوتی و اسپیکر مراسم',
        guidanceTitle: 'راهنمای ثبت مشخصات تجهیزات صوتی',
        guidanceText:
          'توان خروجی (وات)، اندازه ووفر، پوشش فضا (تعداد مهمان) و وجود میکروفون یا پایه کمک می‌کند خریدار بهترین انتخاب را داشته باشد.',
        titlePlaceholder: 'مثال: سیستم صوتی و اسپیکر اکتیو مهمانی ۴۰۰ وات',
        descriptionPlaceholder:
          'مناسب فضای باز یا سالن، امکان اتصال بلوتوث و فلش، کابل‌ها و شرایط نصب و حمل...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: JBL / Behringer / Electro-Voice',
        modelLabel: 'مدل',
        modelPlaceholder: 'مثال: PartyBox 310 / EON 715',
        conditionLabel: 'وضعیت ظاهری و صدا',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 4,
        suggestedSpecs: [
          {
            label: 'توان خروجی (وات)',
            placeholder: 'مثال: ۴۰۰ وات RMS / ۱۲۰۰ وات پیک',
            hint: 'قدرت صدای سیستم و مناسب‌بودن برای فضاهای کوچک یا بزرگ.',
          },
          {
            label: 'مناسب فضای / ظرفیت مهمان',
            placeholder: 'مثال: مناسب تا ۱۰۰ نفر (سالن یا باغ)',
            hint: 'برآورد شما از مساحت یا تعداد مهمانان.',
          },
          {
            label: 'ورودی‌ها و اتصالات',
            placeholder: 'مثال: بلوتوث، AUX، USB، XLR میکروفون',
            hint: 'امکان اتصال گوشی، لپ‌تاپ یا میکسر.',
          },
          {
            label: 'میکروفون و پایه همراه',
            placeholder: 'مثال: ۲ میکروفون بی‌سیم + سه‌پایه باند',
            hint: 'لوازم صوتی اضافه‌ای که تحویل داده می‌شوند.',
          },
          {
            label: 'منبع تغذیه',
            placeholder: 'مثال: باتری داخلی (تا ۱۲ ساعت) یا برق مستقیم',
            hint: 'برای فضای باز بدون پریز برق بسیار مهم است.',
          },
        ],
      };
    }

    return {
      key: 'events-general',
      profileLabel: 'تجهیزات مراسم و مهمانی',
      guidanceTitle: 'راهنمای ثبت مشخصات تجهیزات مراسم',
      guidanceText:
        'تعداد اقلام موجود، جنس و رنگ، ابعاد و امکان نصب یا حمل‌ونقل توسط مالک را به‌روشنی وارد کنید.',
      titlePlaceholder: 'مثال: پکیج میز و صندلی تاشو سفید برای ۵۰ نفر',
      descriptionPlaceholder:
        'ظاهر و تمیزی اقلام، شرایط تحویل/چیدمان، امکان ارسال با وانت یا پیک و نکات مهم...',
      showBrandModel: true,
      brandLabel: 'برند / سازنده',
      brandPlaceholder: 'مثال: متفرقه / کارگاهی',
      modelLabel: 'جنس / سبک',
      modelPlaceholder: 'مثال: فلزی / چوبی / مدرن',
      conditionLabel: 'وضعیت ظاهری',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 3,
      suggestedSpecs: [
        {
          label: 'تعداد اقلام / ظرفیت',
          placeholder: 'مثال: ۵۰ عدد صندلی و ۱۰ عدد میز',
          hint: 'حداقل و حداکثر تعداد قابل اجاره را بنویسید.',
        },
        {
          label: 'ابعاد و جنس',
          placeholder: 'مثال: میز ۱۲۰×۶۰ · بدنه فلزی با روکش سفید',
          hint: 'جنس بدنه، رنگ و اندازه اقلام.',
        },
        {
          label: 'نصب و چیدمان',
          placeholder: 'مثال: چیدمان رایگان یا فقط تحویل درب انبار',
          hint: 'آیا هزینه ارسال/نصب جداگانه است؟',
        },
        {
          label: 'کاربرد مناسب',
          placeholder: 'مثال: تولد، نامزدی، همایش، فضای باز',
          hint: 'مناسب چه نوع مراسم‌هایی است.',
        },
      ],
    };
  }

  // TOOLS
  if (categoryId === 'tools') {
    if (includesAny(normalizedTitle, ['نردبان', 'داربست', 'بالابر', 'جک'])) {
      return {
        key: 'tools-height',
        profileLabel: 'نردبان / داربست / تجهیزات ارتفاع',
        guidanceTitle: 'راهنمای ثبت مشخصات ابزار کار در ارتفاع',
        guidanceText:
          'ارتفاع بازشو، حداکثر تحمل وزن، جنس و ابعاد در حالت بسته (برای حمل در خودرو) بسیار کاربردی است.',
        titlePlaceholder: 'مثال: نردبان تلسکوپی آلومینیومی ۵ متری تاشو',
        descriptionPlaceholder:
          'وضعیت قفل‌ها، پایه‌های ضدلغزش، مناسب حمل با خودرو سواری یا وانت و شرایط ایمنی...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: رونیکس / سفارشی',
        modelLabel: 'مدل / نوع',
        modelPlaceholder: 'مثال: تلسکوپی ۱۲ پله',
        conditionLabel: 'وضعیت ایمنی و فنی',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 3,
        suggestedSpecs: [
          {
            label: 'ارتفاع بازشو / ابعاد',
            placeholder: 'مثال: ۵ متر بازشو (حالت بسته ۱۱۰ سانت)',
            hint: 'ارتفاع نهایی و ابعاد در حالت جمع‌شده.',
          },
          {
            label: 'حداکثر تحمل وزن',
            placeholder: 'مثال: ۱۵۰ کیلوگرم',
            hint: 'برای ایمنی کاربر حتماً درج شود.',
          },
          {
            label: 'جنس بدنه',
            placeholder: 'مثال: آلومینیوم مقاوم / فولادی',
            hint: 'جنس سازه اصلی.',
          },
          {
            label: 'وزن ابزار',
            placeholder: 'مثال: ۱۳ کیلوگرم',
            hint: 'وزن کل برای جابه‌جایی.',
          },
        ],
      };
    }

    return {
      key: 'tools-power',
      profileLabel: 'ابزار برقی و ساختمانی',
      guidanceTitle: 'راهنمای ثبت مشخصات ابزارآلات',
      guidanceText:
        'توان موتور (وات) یا ولتاژ باتری، اقلام مصرفی همراه (مته، صفحه، باتری اضافه) و کاربرد اصلی دستگاه را وارد کنید.',
      titlePlaceholder: 'مثال: دریل چکشی شارژی بوش ۱۸ ولت با ۲ باتری',
      descriptionPlaceholder:
        'کاربرد مناسب (بتن، چوب، فلز)، قدرت، لوازم داخل جعبه و شرایط استفاده ایمن...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: Bosch / Makita / DeWalt / Ronix',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: GSB 18V-50',
      conditionLabel: 'وضعیت فنی ابزار',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 4,
      suggestedSpecs: [
        {
          label: 'توان موتور / ولتاژ',
          placeholder: 'مثال: ۱۲۰۰ وات یا ۱۸ ولت شارژی',
          hint: 'قدرت دستگاه یا ولتاژ باتری آن.',
        },
        {
          label: 'نوع تغذیه',
          placeholder: 'مثال: برقی (۲۲۰ ولت) / شارژی / بنزینی',
          hint: 'نحوه تأمین انرژی ابزار در محیط کار.',
        },
        {
          label: 'لوازم و مته/باتری همراه',
          placeholder: 'مثال: ۲ باتری ۴ آمپر، شارژر سریع، ست مته و کیف',
          hint: 'مشخص کنید لوازم مصرفی همراه هست یا با اجاره‌گیرنده است.',
        },
        {
          label: 'وزن / ابعاد',
          placeholder: 'مثال: ۲.۳ کیلوگرم',
          hint: 'وزن تقریبی دستگاه هنگام کار.',
        },
      ],
    };
  }

  // SPORTS
  if (categoryId === 'sports') {
    if (includesAny(normalizedTitle, ['چادر', 'کمپ', 'کیسه خواب', 'کیسه‌خواب', 'کوله‌پشتی', 'کوله'])) {
      return {
        key: 'sports-camping',
        profileLabel: 'تجهیزات کمپینگ و طبیعت‌گردی',
        guidanceTitle: 'راهنمای ثبت مشخصات لوازم کمپینگ',
        guidanceText:
          'ظرفیت نفرات، وزن بسته‌بندی‌شده و مقاومت در برابر باران یا سرما برای طبیعت‌گردان تعیین‌کننده است.',
        titlePlaceholder: 'مثال: چادر کوهنوردی چهارنفره دوپوش ضدآب',
        descriptionPlaceholder:
          'مناسب چه فصلی است، وجود زیرانداز، میخ و طناب، ابعاد در حالت بسته‌شده و نکات نظافت...',
        showBrandModel: true,
        brandLabel: 'برند',
        brandPlaceholder: 'مثال: Naturehike / Ferrino / Quechua',
        modelLabel: 'مدل',
        modelPlaceholder: 'مثال: Cloud Up 3',
        conditionLabel: 'وضعیت کالا',
        conditionOptions: DEFAULT_CONDITIONS,
        defaultSpecCount: 4,
        suggestedSpecs: [
          {
            label: 'ظرفیت / فصل مناسب',
            placeholder: 'مثال: ۴ نفره · چهارفصل',
            hint: 'تعداد نفرات و مقاومت دمایی یا فصلی.',
          },
          {
            label: 'ضدآب بودن / جنس',
            placeholder: 'مثال: دوپوش ضدآب ۳۰۰۰ میلی‌متر',
            hint: 'میزان مقاومت در برابر باران و باد.',
          },
          {
            label: 'وزن / ابعاد بسته',
            placeholder: 'مثال: ۳.۲ کیلوگرم · بسته ۵۰×۱۸ سانت',
            hint: 'برای حمل در کوله‌پشتی بسیار مهم است.',
          },
          {
            label: 'لوازم همراه',
            placeholder: 'مثال: زیرانداز، میخ، طناب مهاری و کاور حمل',
            hint: 'تکمیل‌بودن تجهیزات نصب را ذکر کنید.',
          },
        ],
      };
    }

    return {
      key: 'sports-general',
      profileLabel: 'تجهیزات ورزشی و تفریحی',
      guidanceTitle: 'راهنمای ثبت مشخصات وسایل ورزشی',
      guidanceText:
        'سایز، مناسب‌بودن برای مبتدی یا حرفه‌ای، جنس بدنه و لوازم ایمنی همراه را مشخص کنید.',
      titlePlaceholder: 'مثال: ست کامل اسکی آلپاین یا دوچرخه کوهستان سایز ۲۷.۵',
      descriptionPlaceholder:
        'مناسب قد/وزن چه افرادی، سلامت فنی و لوازم محافظتی همراه...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: Giant / Salomon / Decathlon',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: Talon 2 / X-Pro',
      conditionLabel: 'وضعیت فنی',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 3,
      suggestedSpecs: [
        {
          label: 'سایز / ابعاد',
          placeholder: 'مثال: لارج (مناسب قد ۱۷۰ تا ۱۸۵)',
          hint: 'سایز دقیق وسیله و بازه قد یا سن مناسب.',
        },
        {
          label: 'سطح کاربری',
          placeholder: 'مثال: مبتدی / نیمه‌حرفه‌ای / حرفه‌ای',
          hint: 'تا اجاره‌گیرنده متوجه تناسب سطح شود.',
        },
        {
          label: 'لوازم ایمنی همراه',
          placeholder: 'مثال: کلاه، عینک، دستکش یا تلمبه',
          hint: 'تجهیزات محافظتی که تحویل داده می‌شود.',
        },
        {
          label: 'وزن',
          placeholder: 'مثال: ۱۲.۵ کیلوگرم',
          hint: 'وزن تقریبی وسیله.',
        },
      ],
    };
  }

  // HOME APPLIANCES
  if (categoryId === 'home-appliances') {
    return {
      key: 'home-appliances',
      profileLabel: 'لوازم خانگی و برقی',
      guidanceTitle: 'راهنمای ثبت مشخصات لوازم خانگی',
      guidanceText:
        'توان مصرفی، ظرفیت دستگاه، نحوه راه‌اندازی و وسایل جانبی همراه (مثل فیلتر، سری‌ها یا پرتافیلتر) را وارد کنید.',
      titlePlaceholder: 'مثال: اسپرسوساز نیمه‌صنعتی نوا یا بخارشوی کارچر',
      descriptionPlaceholder:
        'کاربرد، مصرف برق، سلامت فنی، نحوه شستشو و تحویل تمیز دستگاه...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: DeLonghi / Karcher / Bosch',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: SC3 / EC685',
      conditionLabel: 'وضعیت ظاهری و فنی',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 3,
      suggestedSpecs: [
        {
          label: 'توان مصرفی / فشار',
          placeholder: 'مثال: ۱۹۰۰ وات / ۱۵ بار',
          hint: 'قدرت موتور یا فشار بخار دستگاه.',
        },
        {
          label: 'ظرفیت مخزن / اندازه',
          placeholder: 'مثال: ۱.۵ لیتر یا ۲۰ کیلوگرم',
          hint: 'ظرفیت کاری یا ابعاد دستگاه.',
        },
        {
          label: 'لوازم جانبی همراه',
          placeholder: 'مثال: سری‌های شستشو، تمپر، دفترچه راهنما',
          hint: 'اقلامی که همراه دستگاه تحویل می‌دهید.',
        },
        {
          label: 'وزن / ابعاد',
          placeholder: 'مثال: ۴.۵ کیلوگرم',
          hint: 'برای جابه‌جایی با خودرو سواری.',
        },
      ],
    };
  }

  // OFFICE
  if (categoryId === 'office') {
    return {
      key: 'office',
      profileLabel: 'تجهیزات اداری و همایش',
      guidanceTitle: 'راهنمای ثبت مشخصات تجهیزات اداری',
      guidanceText:
        'مشخصات کلیدی مثل سرعت/ظرفیت، قابلیت شبکه/اتصال و هزینه اقلام مصرفی (کاغذ یا تونر) را بنویسید.',
      titlePlaceholder: 'مثال: پرینتر لیزری رنگی چندکاره HP مناسب نمایشگاه',
      descriptionPlaceholder:
          'مناسب رویدادها و دفاتر موقت، وضعیت تونر یا کابل‌ها، امکان نصب در محل...',
      showBrandModel: true,
      brandLabel: 'برند',
      brandPlaceholder: 'مثال: HP / Canon / Epson',
      modelLabel: 'مدل',
      modelPlaceholder: 'مثال: LaserJet Pro M479',
      conditionLabel: 'وضعیت دستگاه',
      conditionOptions: DEFAULT_CONDITIONS,
      defaultSpecCount: 3,
      suggestedSpecs: [
        {
          label: 'قابلیت‌ها / کاربری',
          placeholder: 'مثال: پرینت، اسکن، کپی دورو رنگی',
          hint: 'توضیح کوتاه درباره امکانات اصلی دستگاه.',
        },
        {
          label: 'سرعت / ظرفیت',
          placeholder: 'مثال: ۲۸ برگ در دقیقه · سینی ۲۵۰ برگی',
          hint: 'مناسب‌بودن برای حجم کار رویداد یا دفتر.',
        },
        {
          label: 'اتصالات',
          placeholder: 'مثال: USB، شبکه LAN، Wi-Fi',
          hint: 'نحوه اتصال به لپ‌تاپ یا شبکه.',
        },
        {
          label: 'لوازم و مواد مصرفی همراه',
          placeholder: 'مثال: کابل برق و USB + تونر پر',
          hint: 'آیا کاغذ/تونر همراه دستگاه است؟',
        },
      ],
    };
  }

  // DEFAULT / OTHER
  return {
    key: 'other',
    profileLabel: 'کالای اجاره‌ای (قابل شخصی‌سازی)',
    guidanceTitle: 'راهنمای ثبت مشخصات دلخواه کالا',
    guidanceText:
      'با نوشتن نام دقیق کالا در بالا و افزودن ویژگی‌های کلیدی (جنس، ابعاد، ظرفیت، اقلام همراه یا نکات فنی)، شانس دریافت درخواست بیشتر می‌شود.',
    titlePlaceholder: 'مثال: نام کامل کالا + ویژگی مهم یا کاربرد اصلی',
    descriptionPlaceholder:
      'وضعیت ظاهری، کاربردهای مناسب، لوازم جانبی همراه و هر نکته‌ای که مستأجر باید قبل از رزرو بداند...',
    showBrandModel: true,
    brandLabel: 'برند / سازنده',
    brandPlaceholder: 'در صورت داشتن برند وارد کنید',
    modelLabel: 'مدل / نوع',
    modelPlaceholder: 'مثال: استاندارد / حرفه‌ای',
    conditionLabel: 'وضعیت کالا',
    conditionOptions: DEFAULT_CONDITIONS,
    defaultSpecCount: 2,
    suggestedSpecs: [
      {
        label: 'ابعاد / وزن',
        placeholder: 'مثال: ۶۰×۴۰ سانت · ۲ کیلوگرم',
        hint: 'اندازه یا وزن برای حمل‌ونقل.',
      },
      {
        label: 'جنس / متریال',
        placeholder: 'مثال: چوب، فلز، پلاستیک فشرده',
        hint: 'در صورت مرتبط بودن با کالا درج کنید.',
      },
      {
        label: 'لوازم جانبی همراه',
        placeholder: 'مثال: کیف حمل، کابل، آداپتور',
        hint: 'همه اقلامی که تحویل می‌دهید.',
      },
      {
        label: 'کاربرد مناسب',
        placeholder: 'مثال: منزل، مراسم، پروژه کاری',
        hint: 'برای چه نیازی مناسب است.',
      },
    ],
  };
}
