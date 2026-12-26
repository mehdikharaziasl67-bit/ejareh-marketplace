import { asc, desc, eq } from 'drizzle-orm';
import { RENTAL_GUIDES } from '../constants/guides.ts';
import { db } from './index.ts';
import { siteGuides, siteRules, siteSettings } from './schema.ts';

const DEFAULT_RULES: {
  section: 'terms' | 'privacy' | 'safety';
  title: string;
  body: string;
  sortOrder: number;
}[] = [
  {
    section: 'terms',
    title: '۱. جایگاه حقوقی پلتفرم (واسط ثبت آگهی)',
    body: '«اجاره» یک پلتفرم معرفی و ثبت آگهی اجاره کالا، تجهیزات و املاک است و طرف هیچ‌یک از قراردادهای اجاره محسوب نمی‌شود. مالکیت، سلامت فنی، اصالت کالا، دریافت و بازگرداندن ودیعه و تسویه اجاره‌بها مستقیماً میان اجاره‌دهنده و اجاره‌گیرنده انجام می‌شود.',
    sortOrder: 1,
  },
  {
    section: 'terms',
    title: '۲. مدل مالی و تعرفه ثبت آگهی (کارمزد ۰٪ از اجاره)',
    body: 'درآمد پلتفرم صرفاً از هزینه ثابت ثبت آگهی، خدمات ارتقا (نردبان، نشان فوری، تمدید) و بسته‌های ویژه فروشگاه‌ها و املاک تأمین می‌شود. هیچ کارمزد یا درصدی از مبلغ اجاره یا ودیعه توسط سایت دریافت نمی‌گردد.',
    sortOrder: 2,
  },
  {
    section: 'terms',
    title: '۳. نحوه قیمت‌گذاری املاک',
    body: 'در دسته‌بندی املاک، اقامتگاه‌های کوتاه‌مدت (سوئیت، اتاق و ویلا) با نرخ روزانه و املاک بلندمدت (خانه، آپارتمان، زمین، مغازه و...) با نرخ ماهانه نمایش داده می‌شوند. در بازه‌های بیشتر از ۱۲ ماه، محاسبه اجاره‌بها به‌صورت خودکار بر مبنای نرخ سالانه انجام می‌گیرد.',
    sortOrder: 3,
  },
  {
    section: 'terms',
    title: '۴. مسئولیت نگهداری، ضمانت و استفاده از ابزارهای ۵ لایه امنیت',
    body: 'پلتفرم ابزارهای کمکی شامل احراز هویت اختیاری، رسید دیجیتال با کد قرارداد، ثبت عکس وضعیت قبل و بعد از تحویل، یادآوری بازگشت، درخواست تمدید، امتیازدهی دوطرفه و لیست سیاه را فراهم کرده است. با این حال توصیه می‌شود در اجاره کالاهای باارزش، علاوه بر تکمیل صورت‌جلسه تصویری داخل سایت، ضمانت قانونی متناسب (چک صیادی/سفته/مدرک معتبر) مستقیماً میان طرفین اخذ شود.',
    sortOrder: 4,
  },
  {
    section: 'terms',
    title: '۵. آگهی‌های غیرمجاز و مسدودیت حساب',
    body: 'ثبت هرگونه کالای غیرقانونی، آگهی جعلی، قیمت‌گذاری گمراه‌کننده یا سوءاستفاده از اطلاعات کاربران ممنوع است و منجر به حذف آگهی و درج شماره تماس یا کد ملی متخلف در لیست سیاه سیستم خواهد شد.',
    sortOrder: 5,
  },
  {
    section: 'privacy',
    title: 'چه اطلاعاتی ذخیره می‌شود؟',
    body: 'اطلاعات پایه حساب (نام، شهر، شماره موبایل یا ایمیل گوگل)، آگهی‌ها و پیام‌های داخل سامانه، و در صورت درخواست کاربر برای تکمیل احراز هویت، کد ملی و ۴ رقم آخر کارت بانکی (صرفاً برای بررسی مدیریت و جلوگیری از تخلف).',
    sortOrder: 1,
  },
  {
    section: 'privacy',
    title: 'نمایش عمومی و امنیت نشست‌ها',
    body: 'کد ملی، ۴ رقم آخر کارت بانکی، آدرس دقیق و اطلاعات تماس محرمانه هرگز در صفحه عمومی آگهی‌ها نمایش داده نمی‌شوند. نشست‌های ورود با کوکی‌های امن و قابلیت «خروج از همه دستگاه‌ها» محافظت می‌شوند.',
    sortOrder: 2,
  },
  {
    section: 'privacy',
    title: 'عکس‌های صورت‌جلسه و درخواست حذف حساب',
    body: 'تصاویر ثبت‌شده در صورت‌جلسه تحویل و بازگشت فقط برای مالک و اجاره‌گیرنده همان قرارداد قابل مشاهده است. هر کاربر می‌تواند از طریق فرم تماس با پشتیبانی درخواست ویرایش یا حذف اطلاعات حساب خود را ثبت کند.',
    sortOrder: 3,
  },
];

export async function getSiteSettingsRow() {
  const [existing] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  if (existing) return existing;
  const [created] = await db
    .insert(siteSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [refetched] = await db.select().from(siteSettings).where(eq(siteSettings.id, 1));
  return refetched;
}

export async function updateSiteSettingsRow(patch: {
  heroTitle?: string;
  heroSubtitle?: string;
  announcementText?: string;
  announcementEnabled?: boolean;
  supportEmail?: string;
  supportPhone?: string;
  supportHours?: string;
  footerAbout?: string;
}) {
  await getSiteSettingsRow();
  const [updated] = await db
    .update(siteSettings)
    .set({
      ...(patch.heroTitle !== undefined ? { heroTitle: patch.heroTitle } : {}),
      ...(patch.heroSubtitle !== undefined ? { heroSubtitle: patch.heroSubtitle } : {}),
      ...(patch.announcementText !== undefined ? { announcementText: patch.announcementText } : {}),
      ...(patch.announcementEnabled !== undefined
        ? { announcementEnabled: patch.announcementEnabled }
        : {}),
      ...(patch.supportEmail !== undefined ? { supportEmail: patch.supportEmail } : {}),
      ...(patch.supportPhone !== undefined ? { supportPhone: patch.supportPhone } : {}),
      ...(patch.supportHours !== undefined ? { supportHours: patch.supportHours } : {}),
      ...(patch.footerAbout !== undefined ? { footerAbout: patch.footerAbout } : {}),
      updatedAt: new Date(),
    })
    .where(eq(siteSettings.id, 1))
    .returning();
  return updated;
}

async function ensureRulesSeeded() {
  const existing = await db.select({ id: siteRules.id }).from(siteRules).limit(1);
  if (existing.length > 0) return;
  await db.insert(siteRules).values(
    DEFAULT_RULES.map((r) => ({
      section: r.section,
      title: r.title,
      body: r.body,
      sortOrder: r.sortOrder,
      isActive: true,
    }))
  );
}

async function ensureGuidesSeeded() {
  const existing = await db.select({ id: siteGuides.id }).from(siteGuides).limit(1);
  if (existing.length > 0) return;
  await db
    .insert(siteGuides)
    .values(
      RENTAL_GUIDES.map((g) => ({
        slug: g.slug,
        title: g.title,
        categoryLabel: g.categoryLabel,
        readTime: g.readTime,
        summary: g.summary,
        searchCategoryId: g.searchCategoryId ?? null,
        sections: g.sections,
        published: true,
      }))
    )
    .onConflictDoNothing();
}

/**
 * Seeds default rules/guides explicitly (called from seed scripts).
 * Read paths intentionally do NOT seed: hidden writes on GET requests caused
 * first-hit-after-deploy races and surprising duplicate insert attempts.
 */
export async function seedDefaultCmsContent(): Promise<void> {
  await Promise.all([ensureRulesSeeded(), ensureGuidesSeeded()]);
}

export async function getPublicCmsPayload() {
  const [settings, rulesRows, guidesRows] = await Promise.all([
    getSiteSettingsRow(),
    db
      .select()
      .from(siteRules)
      .where(eq(siteRules.isActive, true))
      .orderBy(asc(siteRules.sortOrder), asc(siteRules.id)),
    db
      .select()
      .from(siteGuides)
      .where(eq(siteGuides.published, true))
      .orderBy(desc(siteGuides.updatedAt), desc(siteGuides.id)),
  ]);

  return {
    settings: {
      heroTitle: settings.heroTitle,
      heroSubtitle: settings.heroSubtitle,
      announcementText: settings.announcementText,
      announcementEnabled: settings.announcementEnabled,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      supportHours: settings.supportHours,
      footerAbout: settings.footerAbout,
      updatedAt: settings.updatedAt.toLocaleDateString('fa-IR'),
    },
    rules: rulesRows.map((r) => ({
      id: String(r.id),
      section: r.section as 'terms' | 'privacy' | 'safety',
      title: r.title,
      body: r.body,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
    })),
    guides: guidesRows.map((g) => ({
      id: String(g.id),
      slug: g.slug,
      title: g.title,
      categoryLabel: g.categoryLabel,
      readTime: g.readTime,
      summary: g.summary,
      searchCategoryId: g.searchCategoryId ?? undefined,
      sections: g.sections ?? [],
      published: g.published,
    })),
  };
}

export async function getAdminCmsPayload() {
  const [settings, rulesRows, guidesRows] = await Promise.all([
    getSiteSettingsRow(),
    db.select().from(siteRules).orderBy(asc(siteRules.section), asc(siteRules.sortOrder), asc(siteRules.id)),
    db.select().from(siteGuides).orderBy(desc(siteGuides.updatedAt), desc(siteGuides.id)),
  ]);

  return {
    settings: {
      heroTitle: settings.heroTitle,
      heroSubtitle: settings.heroSubtitle,
      announcementText: settings.announcementText,
      announcementEnabled: settings.announcementEnabled,
      supportEmail: settings.supportEmail,
      supportPhone: settings.supportPhone,
      supportHours: settings.supportHours,
      footerAbout: settings.footerAbout,
    },
    rules: rulesRows.map((r) => ({
      id: String(r.id),
      section: r.section as 'terms' | 'privacy' | 'safety',
      title: r.title,
      body: r.body,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
    })),
    guides: guidesRows.map((g) => ({
      id: String(g.id),
      slug: g.slug,
      title: g.title,
      categoryLabel: g.categoryLabel,
      readTime: g.readTime,
      summary: g.summary,
      searchCategoryId: g.searchCategoryId ?? undefined,
      sections: g.sections ?? [],
      published: g.published,
      updatedAt: g.updatedAt.toLocaleDateString('fa-IR'),
    })),
  };
}

export async function createSiteRule(input: {
  section: 'terms' | 'privacy' | 'safety';
  title: string;
  body: string;
  sortOrder?: number;
  isActive?: boolean;
}) {
  const [created] = await db
    .insert(siteRules)
    .values({
      section: input.section,
      title: input.title.trim(),
      body: input.body.trim(),
      sortOrder: input.sortOrder ?? 0,
      isActive: input.isActive ?? true,
    })
    .returning();
  return created;
}

export async function updateSiteRule(
  ruleId: number,
  patch: {
    section?: 'terms' | 'privacy' | 'safety';
    title?: string;
    body?: string;
    sortOrder?: number;
    isActive?: boolean;
  }
) {
  const [updated] = await db
    .update(siteRules)
    .set({
      ...(patch.section !== undefined ? { section: patch.section } : {}),
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.body !== undefined ? { body: patch.body.trim() } : {}),
      ...(patch.sortOrder !== undefined ? { sortOrder: patch.sortOrder } : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      updatedAt: new Date(),
    })
    .where(eq(siteRules.id, ruleId))
    .returning();
  return updated ?? null;
}

export async function deleteSiteRule(ruleId: number) {
  const [deleted] = await db.delete(siteRules).where(eq(siteRules.id, ruleId)).returning();
  return deleted ?? null;
}

export async function createSiteGuide(input: {
  slug: string;
  title: string;
  categoryLabel: string;
  readTime: string;
  summary: string;
  searchCategoryId?: string | null;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
  published?: boolean;
}) {
  const [created] = await db
    .insert(siteGuides)
    .values({
      slug: input.slug.trim().toLowerCase(),
      title: input.title.trim(),
      categoryLabel: input.categoryLabel.trim(),
      readTime: input.readTime.trim(),
      summary: input.summary.trim(),
      searchCategoryId: input.searchCategoryId?.trim() || null,
      sections: input.sections,
      published: input.published ?? true,
    })
    .returning();
  return created;
}

export async function updateSiteGuide(
  guideId: number,
  patch: {
    slug?: string;
    title?: string;
    categoryLabel?: string;
    readTime?: string;
    summary?: string;
    searchCategoryId?: string | null;
    sections?: { heading: string; paragraphs: string[]; bullets?: string[] }[];
    published?: boolean;
  }
) {
  const [updated] = await db
    .update(siteGuides)
    .set({
      ...(patch.slug !== undefined ? { slug: patch.slug.trim().toLowerCase() } : {}),
      ...(patch.title !== undefined ? { title: patch.title.trim() } : {}),
      ...(patch.categoryLabel !== undefined ? { categoryLabel: patch.categoryLabel.trim() } : {}),
      ...(patch.readTime !== undefined ? { readTime: patch.readTime.trim() } : {}),
      ...(patch.summary !== undefined ? { summary: patch.summary.trim() } : {}),
      ...(patch.searchCategoryId !== undefined
        ? { searchCategoryId: patch.searchCategoryId?.trim() || null }
        : {}),
      ...(patch.sections !== undefined ? { sections: patch.sections } : {}),
      ...(patch.published !== undefined ? { published: patch.published } : {}),
      updatedAt: new Date(),
    })
    .where(eq(siteGuides.id, guideId))
    .returning();
  return updated ?? null;
}

export async function deleteSiteGuide(guideId: number) {
  const [deleted] = await db.delete(siteGuides).where(eq(siteGuides.id, guideId)).returning();
  return deleted ?? null;
}
