import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface RedirectRuleRuntime {
  fromPath: string;
  toPath: string;
  statusCode: number;
  isActive: boolean;
}

interface RuntimeSeoStore {
  robotsTxt: string;
  sitemapXml: string;
  redirects: RedirectRuleRuntime[];
  updatedAt: string | null;
}

function readPublicFallback(filename: string, defaultContent: string): string {
  try {
    const filePath = path.resolve(__dirname, 'public', filename);
    if (fs.existsSync(filePath)) {
      return fs.readFileSync(filePath, 'utf-8');
    }
  } catch {
    // Fallback to default content
  }
  return defaultContent;
}

const runtimeSeoStore: RuntimeSeoStore = {
  robotsTxt: readPublicFallback(
    'robots.txt',
    `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /login\nDisallow: /cart\nDisallow: /checkout\nDisallow: /api/\n\nSitemap: https://amir-mobile-store.codenameamir.ir/sitemap.xml\n`
  ),
  sitemapXml: readPublicFallback(
    'sitemap.xml',
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>https://amir-mobile-store.codenameamir.ir/</loc>\n    <changefreq>daily</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`
  ),
  redirects: [],
  updatedAt: null,
};

const SEO_GENERATION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    seoTitle: {
      type: Type.STRING,
      description: 'عنوان سئو به زبان فارسی با طول ایده‌آل ۴۵ تا ۶۰ کاراکتر شامل نام محصول یا دسته و فروشگاه موبایل امیر',
    },
    seoDescription: {
      type: Type.STRING,
      description: 'توضیحات متا به زبان فارسی با طول ۱۲۵ تا ۱۵۸ کاراکتر، جذاب و حاوی مزیت خرید، گارانتی و قیمت روز',
    },
    seoContentFa: {
      type: Type.STRING,
      description: 'محتوای تخصصی سئوشده به زبان فارسی شامل معرفی، راهنمای خرید و نکات کلیدی در ۲ تا ۳ پاراگراف روان',
    },
    ogTitle: {
      type: Type.STRING,
      description: 'عنوان کوتاه و خوانا برای اشتراک‌گذاری در شبکه‌های اجتماعی (Open Graph)',
    },
    ogDescription: {
      type: Type.STRING,
      description: 'توضیح مختصر برای پیش‌نمایش لینک در تلگرام، لینکدین و توییتر (حداکثر ۱۴۰ کاراکتر)',
    },
    twitterTitle: {
      type: Type.STRING,
      description: 'عنوان کارت توییتر (Twitter Card)',
    },
    twitterDescription: {
      type: Type.STRING,
      description: 'توضیح کارت توییتر',
    },
    imageAlt: {
      type: Type.STRING,
      description: 'متن جایگزین (Alt Text) توصیفی و استاندارد به فارسی برای تصویر اصلی',
    },
    focusKeywords: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '۴ تا ۶ عبارت کلیدی جستجوی کاربران ایرانی (فارسی و انگلیسی)',
    },
    suggestedSlug: {
      type: Type.STRING,
      description: 'نامک URL استاندارد انگلیسی با حروف کوچک و خط تیره (kebab-case)',
    },
  },
  required: [
    'seoTitle',
    'seoDescription',
    'seoContentFa',
    'ogTitle',
    'ogDescription',
    'twitterTitle',
    'twitterDescription',
    'imageAlt',
    'focusKeywords',
    'suggestedSlug',
  ],
};

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  // Prevent indexing of internal API routes
  app.use('/api', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });

  // Dynamic robots.txt & sitemap.xml endpoints
  app.get('/robots.txt', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(runtimeSeoStore.robotsTxt);
  });

  app.get('/sitemap.xml', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.status(200).send(runtimeSeoStore.sitemapXml);
  });

  // Sync admin panel SEO artifacts (robots.txt, sitemap.xml, redirects) with local runtime server
  app.post('/api/local-seo/sync', (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    if (typeof body.robotsTxt === 'string' && body.robotsTxt.trim()) {
      runtimeSeoStore.robotsTxt = body.robotsTxt;
    }
    if (typeof body.sitemapXml === 'string' && body.sitemapXml.trim()) {
      runtimeSeoStore.sitemapXml = body.sitemapXml;
    }
    if (Array.isArray(body.redirects)) {
      runtimeSeoStore.redirects = body.redirects
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r) => ({
          fromPath: String(r.fromPath || '').trim(),
          toPath: String(r.toPath || '').trim(),
          statusCode: Number(r.statusCode) === 302 ? 302 : 301,
          isActive: r.isActive !== false,
        }))
        .filter((r) => r.fromPath.startsWith('/') && r.toPath.length > 0);
    }
    runtimeSeoStore.updatedAt = new Date().toISOString();
    res.json({ ok: true, updatedAt: runtimeSeoStore.updatedAt });
  });

  // Server-side Gemini SEO content generator (keeps GEMINI_API_KEY strictly on server)
  app.post('/api/gemini/seo', async (req: Request, res: Response) => {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      res.status(503).json({
        error:
          'کلید سرویس هوش مصنوعی (GEMINI_API_KEY) روی سرور تنظیم نشده است. لطفاً متغیر محیطی GEMINI_API_KEY را در سرور مقداردهی کنید.',
      });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const targetType =
      body.targetType === 'category' ||
      body.targetType === 'brand' ||
      body.targetType === 'post'
        ? body.targetType
        : 'product';
    const nameFa = typeof body.nameFa === 'string' ? body.nameFa.trim() : '';
    const nameEn = typeof body.nameEn === 'string' ? body.nameEn.trim() : '';
    const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const specsSummary = typeof body.specsSummary === 'string' ? body.specsSummary.trim() : '';
    const existingDescription =
      typeof body.existingDescription === 'string' ? body.existingDescription.trim() : '';
    const slug = typeof body.slug === 'string' ? body.slug.trim() : '';
    const price = typeof body.price === 'number' && Number.isFinite(body.price) ? body.price : null;

    if (!nameFa) {
      res.status(400).json({ error: 'عنوان فارسی برای تولید محتوای سئو الزامی است.' });
      return;
    }

    const targetLabelFa =
      targetType === 'category'
        ? 'دسته‌بندی محصولات'
        : targetType === 'brand'
          ? 'صفحه اختصاصی برند'
          : targetType === 'post'
            ? 'مقاله تخصصی وبلاگ'
            : 'صفحه محصول فروشگاه اینترنتی موبایل';

    const prompt = [
      `شما متخصص سئو فروشگاه اینترنتی «فروشگاه موبایل امیر» هستید.`,
      `برای یک ${targetLabelFa} محتوای سئویی دقیق، طبیعی و غیرتبلیغاتی به زبان فارسی استاندارد تولید کنید.`,
      `محدودیت‌های دقیق:`,
      `- seoTitle: بین ۴۰ تا ۶۰ کاراکتر، بدون علامت تعجب یا عبارات اغراق‌آمیز`,
      `- seoDescription: بین ۱۲۰ تا ۱۵۸ کاراکتر، شامل اطلاعات کاربردی خرید (مانند گارانتی، رجیستری و بررسی مشخصات)`,
      `- seoContentFa: حدود ۱۶۰ تا ۲۶۰ کلمه، روان، دقیق، مناسب خریدار واقعی موبایل و بدون زیاده‌گویی`,
      `- imageAlt: توصیف روشن و کوتاه تصویر برای دسترس‌پذیری و گوگل ایمیجز`,
      `- suggestedSlug: فقط حروف کوچک انگلیسی، اعداد و خط تیره`,
      ``,
      `اطلاعات ورودی:`,
      `- نوع صفحه: ${targetLabelFa}`,
      `- عنوان فارسی: ${nameFa}`,
      nameEn ? `- عنوان انگلیسی: ${nameEn}` : '',
      brand ? `- برند: ${brand}` : '',
      category ? `- دسته‌بندی: ${category}` : '',
      slug ? `- نامک فعلی: ${slug}` : '',
      price && price > 0 ? `- قیمت فروش: ${price.toLocaleString('en-US')} تومان` : '',
      specsSummary ? `- مشخصات فنی: ${specsSummary}` : '',
      existingDescription ? `- توضیحات فعلی: ${existingDescription}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          temperature: 0.5,
          responseMimeType: 'application/json',
          responseSchema: SEO_GENERATION_SCHEMA,
        },
      });

      const rawText = (response.text || '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'پاسخ خالی از سرویس تولید محتوای هوش مصنوعی دریافت شد.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        seo: {
          seoTitle: String(parsed.seoTitle || '').trim(),
          seoDescription: String(parsed.seoDescription || '').trim(),
          seoContentFa: String(parsed.seoContentFa || '').trim(),
          ogTitle: String(parsed.ogTitle || parsed.seoTitle || '').trim(),
          ogDescription: String(parsed.ogDescription || parsed.seoDescription || '').trim(),
          twitterTitle: String(parsed.twitterTitle || parsed.ogTitle || parsed.seoTitle || '').trim(),
          twitterDescription: String(
            parsed.twitterDescription || parsed.ogDescription || parsed.seoDescription || ''
          ).trim(),
          imageAlt: String(parsed.imageAlt || nameFa).trim(),
          focusKeywords: Array.isArray(parsed.focusKeywords)
            ? parsed.focusKeywords.map((k) => String(k).trim()).filter(Boolean)
            : [],
          suggestedSlug: sanitizeSlug(String(parsed.suggestedSlug || slug || nameEn || '')),
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطای غیرمنتظره در ارتباط با Gemini API';
      console.error('[/api/gemini/seo] Error:', msg);
      res.status(502).json({
        error: `خطا در تولید محتوای سئو توسط هوش مصنوعی: ${msg}`,
      });
    }
  });

  // Active server-side redirect rules middleware (301/302)
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const cleanPath = req.path.length > 1 ? req.path.replace(/\/+$/, '') : req.path;
    const match = runtimeSeoStore.redirects.find(
      (r) => r.isActive && r.fromPath === cleanPath && r.toPath !== cleanPath
    );
    if (match) {
      res.redirect(match.statusCode === 302 ? 302 : 301, match.toPath);
      return;
    }
    next();
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (!req.path.startsWith('/api') && !req.path.includes('.')) {
        res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        index: false,
      })
    );
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Endpoint not found' });
        return;
      }
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Amir Mobile Store Admin server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
