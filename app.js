(() => {
  'use strict';

  /* ==========================================================================
     1. Configuration
     ========================================================================== */

  const CONSULTANT_NAME = 'أ. محمود إبراهيم';
  const WHATSAPP_INTL = '201282972300';
  const WHATSAPP_LOCAL = '01282972300';
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  const PASTED_LABEL = 'نص ملصوق';

  // Local copies: nothing is fetched from a CDN at runtime.
  const VENDOR = {
    pdfjs: 'assets/vendor/pdf.min.js',
    pdfjsWorker: 'assets/vendor/pdf.worker.min.js',
    mammoth: 'assets/vendor/mammoth.browser.min.js',
    tesseract: 'assets/vendor/tesseract/tesseract.min.js',
    tesseractWorker: 'assets/vendor/tesseract/worker.min.js',
    tesseractCore: 'assets/vendor/tesseract',
    tesseractLang: 'assets/vendor/tesseract/lang',
  };

  // صور السيرة: بتتقرأ بـ OCR جوه المتصفح (عربي + إنجليزي)، والمكتبة مش بتتحمّل غير لما حد يرفع صورة.
  const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'webp'];

  /* Usage numbers — our own Cloudflare Function (functions/api) with the
     site's D1 database. No cookies, no localStorage, no IP fingerprinting: a
     visit is one page load and nothing is kept in the browser. Every call is
     fire-and-forget, so the analyzer is never held up. */
  const STATS = {
    statsUrl: '/api/stats',
    hitUrl: '/api/hit',
    timeoutMs: 6000,
  };

  const PAGE_PARAMS = new URLSearchParams(window.location.search);
  /* Team traffic never counts. Opening the site once with ?internal=1 stores the
     flag in this browser, so every later normal visit is skipped too. The flag
     stays until the browser data is cleared, or until the site is opened with
     ?internal=0. The version beacon's ?v=… reload never counts either. */
  const INTERNAL_KEY = 'masar-cv:internal';
  const INTERNAL_PARAM = PAGE_PARAMS.get('internal');
  let internalStored = false;
  try {
    if (INTERNAL_PARAM === '1') localStorage.setItem(INTERNAL_KEY, '1');
    else if (INTERNAL_PARAM === '0') localStorage.removeItem(INTERNAL_KEY);
    internalStored = localStorage.getItem(INTERNAL_KEY) === '1';
  } catch (error) {
    /* storage blocked: the parameter alone decides */
  }
  const SKIP_COUNT = INTERNAL_PARAM === '1' || internalStored || PAGE_PARAMS.has('v');

  /* A random local id so the dashboard can tell visits from visitors and see
     who came back. It is random, it never leaves this browser except as a
     hashed value, it is not used to follow anyone across sites, and it holds
     no personal data. If storage is blocked the page still works: that visit
     is simply counted without an id. */
  const VISITOR_KEY = 'masar-cv:vid';
  const VISITOR_PATTERN = /^[a-z0-9-]{8,64}$/i;
  let visitorId = null;

  function makeVisitorId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return window.crypto.randomUUID();
      }
    } catch (error) {
      /* fall through */
    }
    const bytes = new Uint8Array(16);
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
      }
    } catch (error) {
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    return Array.prototype.map.call(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function readVisitorId() {
    if (visitorId) return visitorId;
    try {
      const stored = localStorage.getItem(VISITOR_KEY);
      if (stored && VISITOR_PATTERN.test(stored)) {
        visitorId = stored;
        return visitorId;
      }
    } catch (error) {
      /* storage blocked: use a per-page id */
    }
    visitorId = makeVisitorId();
    try {
      localStorage.setItem(VISITOR_KEY, visitorId);
    } catch (error) {
      /* nothing to do: the id just does not survive this page */
    }
    return visitorId;
  }

  function sendHit(kind) {
    if (SKIP_COUNT) return;
    try {
      fetch(STATS.hitUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ t: kind, r: document.referrer || '', v: readVisitorId() }),
        cache: 'no-store',
        keepalive: true,
      }).catch(() => {});
    } catch (error) {
      /* numbers must never affect the page */
    }
  }

  function formatNumber(value) {
    try {
      return new Intl.NumberFormat('en-US').format(value);
    } catch (error) {
      return String(value);
    }
  }

  function mountStats() {
    const footer = document.querySelector('.footer-inner');
    if (!footer) return;
    const slot = document.createElement('div');
    slot.className = 'footer-visits';
    footer.appendChild(slot);

    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), STATS.timeoutMs) : null;
    fetch(STATS.statsUrl, { signal: controller ? controller.signal : undefined, cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!data) {
          slot.remove();
          return;
        }
        const visits = Number(data.visits);
        const analyses = Number(data.analyses);
        const parts = [];
        if (Number.isFinite(visits)) parts.push(`زيارة للموقع: <bdi dir="ltr">${formatNumber(visits)}</bdi>`);
        if (Number.isFinite(analyses)) parts.push(`فحص سيرة ذاتية: <bdi dir="ltr">${formatNumber(analyses)}</bdi>`);
        if (!parts.length) {
          slot.remove();
          return;
        }
        slot.innerHTML = parts.join(' <span aria-hidden="true">·</span> ');
      })
      .catch(() => {
        if (slot.parentNode) slot.remove();
      })
      .finally(() => {
        if (timer) clearTimeout(timer);
      });
  }

  /* ==========================================================================
     2. Sample CVs
     ========================================================================== */

  const SAMPLES = {
    strong: {
      fileName: 'Omar-Khaled-Frontend-CV.pdf',
      role: 'Frontend Developer',
      name: 'عمر خالد',
      jd: 'Frontend Developer with 3+ years experience in React, TypeScript, JavaScript, HTML, CSS, REST APIs, Git, responsive design, performance optimization, Agile, unit testing.',
      text: `Omar Khaled
Cairo, Egypt | omar.khaled.dev@gmail.com | +20 100 555 0198
linkedin.com/in/omarkhaled | github.com/omarkhaled

PROFESSIONAL SUMMARY
Results-driven Frontend Developer with 4 years of experience building scalable web applications using React, TypeScript, and modern CSS. Improved core web vitals and conversion rates across high-traffic SaaS platforms.

WORK EXPERIENCE
Senior Frontend Developer | NileTech Solutions | 2022 - Present
- Architected and built 12+ reusable React and TypeScript UI components, reducing feature delivery time by 35%.
- Optimized bundle size and caching strategies, improving page load speed by 48% and serving 120,000+ monthly users.
- Collaborated with backend teams to integrate REST APIs and implemented automated unit testing with 85% coverage.
- Mentored 3 junior engineers in Agile sprints, Git workflows, and responsive design best practices.

Frontend Developer | Delta Digital | 2020 - 2022
- Developed responsive landing pages and customer dashboards using JavaScript, HTML5, and CSS3, increasing lead submissions by 28%.
- Resolved 90+ cross-browser compatibility bugs and streamlined QA handoffs.

EDUCATION
B.Sc. in Computer Science | Cairo University | 2016 - 2020

TECHNICAL SKILLS
React, TypeScript, JavaScript, HTML5, CSS3, REST APIs, Git, Agile, Performance Optimization, Responsive Design, SQL, Figma

CERTIFICATIONS & LANGUAGES
Meta Front-End Developer Certificate (2023)
Arabic (Native), English (Fluent)`,
    },
    weak: {
      fileName: 'cv (1) final.pdf',
      role: 'موظف مبيعات وخدمة عملاء',
      name: 'كريم علي',
      jd: 'Sales Representative with experience in CRM, negotiation, lead generation, customer service, Excel, targets, closing deals, communication skills.',
      text: `Kareem
cool_boy_99@hotmail.com

i am a hard worker and fast learner team player looking for a good opportunity in any company. I worked very hard in my previous job and I always try my best to help people.

worked on selling products
responsible for answering phone calls
helped customers in the shop
done some the the excel sheets

faculty of commerce`,
    },
    arabic: {
      fileName: 'Sara-Mansour-HR-CV.pdf',
      role: 'أخصائية موارد بشرية',
      name: 'سارة منصور',
      jd: 'أخصائي موارد بشرية لديه خبرة في التوظيف، المقابلات الشخصية، شؤون العاملين، الرواتب، تقييم الأداء، Excel، قانون العمل المصري، التدريب والتطوير.',
      text: `سارة منصور
القاهرة، مصر | sara.mansour@gmail.com | 01012345678
linkedin.com/in/saramansour

نبذة عني
أخصائية موارد بشرية بخبرة 3 سنوات في التوظيف واستقطاب الكفاءات وشؤون العاملين داخل شركات متوسطة وكبيرة، مع شغف ببناء بيئة عمل منظمة وتحسين تجربة الموظفين.

الخبرات العملية
أخصائية موارد بشرية | شركة النور للتجارة | 2022 - حتى الآن
- أدرت دورة التوظيف الكاملة وتعيين أكثر من 65 موظفاً في أقسام المبيعات والتشغيل خلال عام واحد.
- قللت مدة إغلاق الوظائف الشاغرة بنسبة 30% عبر تطوير قنوات الاستقطاب وإجراء المقابلات الشخصية المنظمة.
- نظمت ملفات شؤون العاملين وراجعت الحضور والانصراف والرواتب لـ 180 موظفاً بدقة 99%.
- شاركت في تصميم برامج التدريب والتطوير وتقييم الأداء الربع سنوي.

منسقة موارد بشرية | شركة المتحدة | 2021 - 2022
- ساهمت في تنسيق المقابلات وإعداد عقود العمل والتأمينات الاجتماعية وفقاً لقانون العمل المصري.
- طورت تقارير شهرية باستخدام Excel لمتابعة معدلات دوران الموظفين.

التعليم
بكالوريوس تجارة (إدارة أعمال) | جامعة عين شمس | 2020

المهارات
التوظيف، المقابلات الشخصية، شؤون العاملين، الرواتب، Excel، قانون العمل المصري، التواصل الفعال، التدريب والتطوير، اللغة الإنجليزية جيد جداً`,
    },
  };

  /* ==========================================================================
     3. Dictionaries
     ========================================================================== */

  const STOP_WORDS = new Set([
    // English
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'have', 'has', 'are', 'was', 'were',
    'been', 'being', 'you', 'our', 'their', 'they', 'them', 'about', 'into', 'over', 'after', 'before', 'more',
    'less', 'than', 'then', 'when', 'where', 'what', 'which', 'who', 'how', 'why', 'can', 'could', 'should',
    'would', 'may', 'might', 'must', 'also', 'such', 'other', 'some', 'any', 'all', 'each', 'every', 'both',
    'between', 'through', 'during', 'using', 'used', 'use', 'work', 'working', 'ability', 'strong', 'good',
    'excellent', 'experience', 'years', 'year', 'role', 'position', 'job', 'company', 'team', 'looking',
    'seeking', 'required', 'requirements', 'preferred', 'plus', 'responsibilities', 'include', 'including',
    'knowledge', 'understanding', 'skills', 'skill', 'familiar', 'minimum', 'degree', 'bachelor', 'master',
    'related', 'field', 'based', 'per', 'day', 'week', 'month', 'high', 'new', 'well', 'make', 'made', 'very',
    'just', 'like', 'need', 'needs', 'etc', 'not', 'but', 'its', 'out', 'off', 'via', 'within', 'across',
    'under', 'above', 'while', 'since', 'until', 'only', 'one', 'two', 'three', 'years', 'plus',
    'in', 'of', 'to', 'as', 'at', 'by', 'or', 'an', 'on', 'we', 'it', 'is', 'be', 'do', 'if', 'so', 'no', 'up',
    'our', 'who', 'whom', 'its', 'her', 'his', 'him', 'she', 'he', 'us', 'me', 'my', 'was', 'were',
    // Arabic
    'في', 'من', 'إلى', 'الى', 'على', 'عن', 'مع', 'هذا', 'هذه', 'ذلك', 'تلك', 'التي', 'الذي', 'الذين', 'او',
    'أو', 'ثم', 'كما', 'لكن', 'بل', 'حتى', 'منذ', 'خلال', 'عند', 'لدى', 'لدي', 'لديه', 'لديها', 'أن', 'إن',
    'كان', 'كانت', 'يكون', 'تكون', 'تم', 'قد', 'لا', 'لم', 'لن', 'ما', 'هو', 'هي', 'هم', 'نحن', 'أنا', 'أنت',
    'بشكل', 'جميع', 'كل', 'بعض', 'غير', 'بين', 'بعد', 'قبل', 'حول', 'ضد', 'دون', 'وفق', 'وفقا', 'وفقاً',
    'مثل', 'أي', 'أية', 'ذات', 'خبرة', 'سنوات', 'سنة', 'عام', 'عمل', 'وظيفة', 'مطلوب', 'شركة', 'فريق',
    'قدرة', 'القدرة', 'إجادة', 'مهارات', 'مهارة', 'مجال', 'مؤهل', 'درجة', 'عالي', 'جيد', 'جداً', 'جدا',
    'ممتاز', 'لديه', 'يجب', 'يفضل', 'يشترط', 'المطلوب', 'المهام', 'المسؤوليات',
  ]);

  const ACTION_VERBS_EN = [
    'achieved', 'administered', 'analyzed', 'architected', 'automated', 'built', 'closed', 'collaborated',
    'conducted', 'coordinated', 'created', 'decreased', 'delivered', 'designed', 'developed', 'directed',
    'drove', 'engineered', 'enhanced', 'established', 'exceeded', 'executed', 'expanded', 'generated', 'grew',
    'implemented', 'improved', 'increased', 'initiated', 'integrated', 'launched', 'led', 'managed', 'mentored',
    'negotiated', 'optimized', 'orchestrated', 'organized', 'oversaw', 'planned', 'prepared', 'produced',
    'reduced', 'resolved', 'restructured', 'revamped', 'saved', 'scaled', 'spearheaded', 'streamlined',
    'supervised', 'supported', 'trained', 'transformed', 'upgraded', 'validated',
  ];

  const ACTION_VERBS_AR = [
    'أدرت', 'إدارة', 'طورت', 'تطوير', 'صممت', 'تصميم', 'نفذت', 'تنفيذ', 'حققت', 'تحقيق', 'زدت', 'زيادة',
    'قللت', 'تقليل', 'حسنت', 'تحسين', 'بنيت', 'بناء', 'حللت', 'تحليل', 'أطلقت', 'إطلاق', 'ساهمت', 'نظمت',
    'تنظيم', 'دربت', 'تدريب', 'أشرفت', 'إشراف', 'أنشأت', 'إنشاء', 'قدت', 'قيادة', 'خفضت', 'تخفيض', 'رفعت',
    'رفع', 'ابتكرت', 'عالجت', 'تابعت', 'أعددت', 'إعداد', 'نسقت', 'تنسيق', 'خططت', 'تخطيط', 'راجعت',
    'مراجعة', 'توليت', 'ساعدت', 'سلمت', 'شاركت', 'فحصت', 'أنجزت',
  ];

  const WEAK_PHRASES = [
    { re: /\bresponsible for\b/i, label: 'responsible for', fix: 'بدل "responsible for" ابدأ بفعل قوي + نتيجة: "Managed 30+ daily requests reducing wait time by 20%"' },
    { re: /\bworked on\b/i, label: 'worked on', fix: 'بدل "worked on" وضّح دورك الفعلي: "Built / Developed / Coordinated..."' },
    { re: /\bhard\s*worker\b/i, label: 'hard worker', fix: 'احذف الوصف العام وأثبت التزامك بإنجاز رقمي مثل تحقيق التارجت بنسبة 110%' },
    { re: /\bfast\s*learner\b/i, label: 'fast learner', fix: 'بدل "fast learner" اذكر أداة أو مهارة تعلمتها وطبقتها في مشروع فعلي' },
    { re: /\bteam\s*player\b/i, label: 'team player', fix: 'بدل "team player" اكتب مثال تعاون: "Collaborated with a 6-member team to deliver..."' },
    { re: /\bdone some\b|\bdid some\b/i, label: 'done some', fix: 'عبارة ضعيفة جداً — استبدلها بـ "Prepared / Created / Maintained" مع عدد أو نتيجة' },
    { re: /\bhelped\b/i, label: 'helped', fix: 'بدل "helped" استخدم فعل أدق مثل "Assisted / Supported / Resolved" مع النتيجة' },
    { re: /العمل تحت الضغط|تحمل ضغط العمل/, label: 'العمل تحت الضغط / تحمل ضغط العمل', fix: 'عبارة مستهلكة جداً في السوق المصري — استبدلها بمثال حقيقي: "إدارة أكثر من 40 طلب يومياً بدقة 98%"' },
    { re: /باحث عن عمل/, label: 'باحث عن عمل', fix: 'اكتب نبذة مهنية تحدد تخصصك وقيمتك للشركة بدل "باحث عن عمل"' },
    { re: /مسؤول عن/, label: 'مسؤول عن', fix: 'بدل "مسؤول عن" ابدأ بفعل إنجاز: "أدرت / نفذت / حققت..." مع رقم واضح' },
    { re: /شخص طموح/, label: 'شخص طموح', fix: 'استبدلها بهدف مهني محدد أو إنجاز عملي يوضح طموحك' },
    { re: /العمل ضمن فريق|روح الفريق/, label: 'العمل ضمن فريق / روح الفريق', fix: 'اذكر موقف تعاون فعلي وحجم الفريق والنتيجة بدلاً من الجملة العامة' },
    { re: /سريع التعلم/, label: 'سريع التعلم', fix: 'اذكر أداة أو كورس أو برنامج تعلمته وطبقته فعلياً في الشغل أو مشروع التخرج' },
    { re: /أجيد التعامل مع الكمبيوتر|استخدام النت|ممتاز في استخدام النت/, label: 'أجيد التعامل مع الكمبيوتر / النت', fix: 'معلومة بديهية اليوم — استبدلها بمهارات محددة مثل Excel (Pivot Tables, VLOOKUP) أو Google Workspace' },
    { re: /أرغب في العمل لديكم|سأكون إضافة لفريقكم|براتب مجزي/, label: 'أرغب في العمل لديكم / براتب مجزي', fix: 'احذف عبارات الاستجداء أو طلب الراتب من الـ CV وركّز على ما ستضيفه للشركة' },
  ];

  // Egyptian + regional job market skills dictionary (deduplicated)
  const GENERAL_SKILLS = [
    // Office & Data
    'excel', 'pivot table', 'vlookup', 'xlookup', 'word', 'powerpoint', 'office', 'google sheets', 'power bi', 'tableau', 'looker', 'data analysis', 'sql', 'postgresql', 'mysql', 'mongodb', 'reporting',
    // Accounting, Finance & Egyptian Tax
    'accounting', 'bookkeeping', 'taxation', 'finance', 'budgeting', 'auditing', 'cost accounting', 'quickbooks', 'peachtree', 'sage', 'odoo', 'sap', 'erp', 'cma', 'acca', 'ifrs', 'socpa',
    'المحاسبة', 'المالية', 'القيود اليومية', 'شجرة الحسابات', 'القوائم المالية', 'ميزان المراجعة', 'الفاتورة الإلكترونية', 'الإيصال الإلكتروني', 'بوابة الضرائب', 'ضريبة القيمة المضافة', 'كسب العمل', 'الخصم والتحصيل', 'التسويات البنكية', 'المراجعة الداخلية', 'التكاليف', 'الخزينة', 'العهد', 'الضرائب', 'تقارير مالية',
    // HR & Admin (Egypt)
    'hr', 'recruitment', 'talent acquisition', 'payroll', 'onboarding', 'performance appraisal', 'employee relations', 'kpis', 'okrs', 'admin', 'office management',
    'موارد بشرية', 'التوظيف', 'استقطاب الكفاءات', 'شؤون العاملين', 'كعب العمل', 'مسوغات التعيين', 'التأمينات الاجتماعية', 'استمارة 1', 'استمارة 6', 'الرواتب', 'قانون العمل المصري', 'تقييم الأداء', 'التدريب والتطوير', 'المقابلات', 'سكرتارية', 'أرشفة', 'إدارة المكاتب',
    // Sales, Telesales, Real Estate, Medical Rep & Call Center
    'sales', 'telesales', 'cold calling', 'lead generation', 'closing deals', 'account management', 'b2b', 'b2c', 'negotiation', 'crm', 'salesforce', 'hubspot', 'real estate', 'medical rep', 'customer service', 'customer support', 'technical support', 'call center', 'bpo', 'zendesk',
    'المبيعات', 'التارجت', 'تيليسيلز', 'تلي سيلز', 'مبيعات خارجية', 'مبيعات داخلية', 'عقارات', 'مندوب دعاية', 'صيدليات', 'كول سنتر', 'خدمة العملاء', 'التفاوض', 'التواصل', 'إدارة فرق',
    // Digital Marketing, Content, E-commerce & Creative
    'digital marketing', 'marketing', 'media buying', 'meta ads', 'facebook ads', 'instagram ads', 'tiktok ads', 'snapchat ads', 'google ads', 'google analytics', 'ga4', 'seo', 'sem', 'social media', 'content writing', 'copywriting', 'moderation', 'shopify', 'woocommerce', 'salla', 'zid',
    'figma', 'ui/ux', 'photoshop', 'illustrator', 'premiere', 'after effects', 'capcut', 'canva',
    'التسويق', 'التسويق الإلكتروني', 'ميديا باير', 'مودريشن', 'كتابة المحتوى', 'إدارة الصفحات', 'تحليل المنافسين', 'تصميم جرافيك', 'مونتاج',
    // Engineering, Contracting & Quality (Egypt)
    'autocad', 'revit', 'bim', 'primavera', 'ms project', 'etabs', 'sap2000', 'safe', 'civil 3d', 'navisworks', 'solidworks', 'matlab', 'plc', 'scada', 'qa/qc', 'hse', 'iso', 'lean', 'six sigma',
    'مكتب فني', 'تنفيذ مواقع', 'حصر كميات', 'مستخلصات', 'مقاولات', 'جودة', 'سلامة وصحة مهنية', 'إدارة المشاريع',
    // Tech & Software
    'python', 'django', 'fastapi', 'javascript', 'typescript', 'react', 'next.js', 'node.js', 'java', 'spring boot', 'c#', '.net', 'c++', 'php', 'laravel', 'flutter', 'dart', 'html', 'css', 'tailwind', 'git', 'github', 'rest api', 'aws', 'azure', 'docker', 'kubernetes', 'agile', 'scrum', 'jira', 'testing', 'selenium', 'cypress', 'qa',
    'برمجة',
    // Supply Chain, Logistics, Healthcare, Legal & Languages
    'supply chain', 'logistics', 'procurement', 'inventory', 'import', 'export', 'customs clearance', 'english', 'french', 'german',
    'مشتريات', 'تخليص جمركي', 'شحن دولي', 'استيراد وتصدير', 'سلاسل الإمداد', 'تخطيط الإنتاج', 'إدارة المخازن', 'اللوجستيات', 'صيدلة', 'تمريض', 'شؤون قانونية', 'صياغة عقود', 'محاماة', 'تدريس', 'ترجمة', 'تدقيق لغوي',
  ];

  // Normal Arabic CV indicator keywords for reversed-text detection
  const AR_PROBE_WORDS = ['خبرة', 'خبرات', 'مهارات', 'تعليم', 'التعليم', 'العملية', 'المهارات', 'نبذة', 'ملخص', 'بكالوريوس', 'جامعة', 'شركة', 'القاهرة', 'مصر', 'التوظيف', 'المبيعات', 'المحاسبة', 'التسويق', 'شهادات', 'دورات', 'مشاريع', 'التواصل', 'موظف', 'إدارة', 'الرواتب'];

  // Common misspellings that show up in Arabic and English CVs.
  const COMMON_TYPOS = [
    { re: /انشاء\s*الله|ان\s*شاء\s*الله/, label: 'إن شاء الله' },
    { re: /(^|\s)الي(\s|$)/, label: 'إلى' },
    { re: /(^|\s)ده(\s|$)|(^|\s)دى(\s|$)/, label: 'ده / دى (عامية)' },
    { re: /مسئول/, label: 'مسؤول' },
    { re: /إنترفيو|انترفيو/, label: 'مقابلة' },
    { re: /\brecieve|\brecieved\b/i, label: 'receive' },
    { re: /\bseperate|\bseperated\b/i, label: 'separate' },
    { re: /\bmanagment|\bmanagemen\b/i, label: 'management' },
    { re: /\bbuisness\b/i, label: 'business' },
    { re: /\baccomodation|\baccomodation\b/i, label: 'accommodation' },
    { re: /\bresponsable\b/i, label: 'responsible' },
  ];

  const ARABIC_MARKS = /[\u064B-\u0652\u0653-\u0655\u0670\u0640\u06D6-\u06ED]/g;

  /* ==========================================================================
     4. Small helpers
     ========================================================================== */

  const $ = (id) => document.getElementById(id);

  function showToast(message) {
    const el = $('toast');
    el.textContent = message;
    el.classList.remove('hidden');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function showError(message) {
    const el = $('errorBanner');
    el.textContent = message;
    el.classList.remove('hidden');
  }

  function hideError() {
    $('errorBanner').classList.add('hidden');
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function truncate(str, max = 95) {
    const s = String(str || '').trim().replace(/\s+/g, ' ');
    return s.length > max ? `${s.slice(0, max)}…` : s;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  /* ==========================================================================
     5. Text normalisation and tokenisation
     ========================================================================== */

  function normalizeText(text) {
    return text
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  /* Arabic normalisation: unify alef/teh-marbuta/alef-maqsura, drop diacritics
     and tatweel, then peel the definite article and the attached و/ف/ب/ك/ل. */
  function normalizeArabic(word) {
    return word
      .replace(ARABIC_MARKS, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/[ىئ]/g, 'ي')
      .replace(/ؤ/g, 'و');
  }

  const ARABIC_LETTER = /[\u0600-\u06FF]/;

  function stemArabic(word) {
    let s = word;
    // و / ف (conjunction) — only when a real word remains
    if (s.length > 5 && /^[وف]/.test(s)) s = s.slice(1);
    // ب / ك / ل (preposition or prefix)
    if (s.length > 5 && /^[بكل]/.test(s)) s = s.slice(1);
    // ال (definite article)
    if (s.length > 4 && s.startsWith('ال')) s = s.slice(2);
    // a second pass handles forms like "وبالتطوير" and "للتوظيف"
    if (s.length > 5 && /^[وف]/.test(s)) s = s.slice(1);
    if (s.length > 5 && /^[بكل]/.test(s)) s = s.slice(1);
    if (s.length > 4 && s.startsWith('ال')) s = s.slice(2);
    return s;
  }

  function normalizeToken(raw) {
    const lower = raw.toLowerCase();
    const base = ARABIC_LETTER.test(lower) ? normalizeArabic(lower) : lower;
    return {
      raw,
      norm: base,
      stem: ARABIC_LETTER.test(base) ? stemArabic(base) : base,
    };
  }

  /* Words, not substrings: split on everything that is not a letter, digit or
     the few symbols that belong to technology names (c++, c#, node.js). */
  function tokenize(text) {
    const found = String(text).match(/[\p{L}\p{N}][\p{L}\p{N}+#._-]*/gu) || [];
    return found
      .map((t) => t.replace(/[._-]+$/, ''))
      .filter(Boolean);
  }

  function isStopWord(token) {
    return STOP_WORDS.has(token.norm) || STOP_WORDS.has(token.stem) || STOP_WORDS.has(token.raw.toLowerCase());
  }

  function isMeaningfulToken(token) {
    if (!token.norm) return false;
    if (!/\p{L}/u.test(token.norm)) return false;     // pure numbers and symbols ("3+", "2024")
    if (token.norm.length < 2) return false;          // single letters ("ب", "i")
    if (isStopWord(token)) return false;
    return true;
  }

  /* Latin folds: "APIs" should match "api", "HTML5" should match "html". */
  function foldLatin(word) {
    if (/^[a-z]{3,}\d+$/.test(word)) return word.replace(/\d+$/, '');
    if (/^[a-z]{4,}s$/.test(word)) return word.slice(0, -1);
    return word;
  }

  /* Arabic feminine ending: "أخصائية" should match "أخصائي". */
  function foldArabic(word) {
    return word.length > 4 && word.endsWith('ه') ? word.slice(0, -1) : word;
  }

  function buildTokenIndex(text) {
    const index = new Set();
    for (const raw of tokenize(text)) {
      const token = normalizeToken(raw);
      if (!token.norm) continue;
      index.add(token.norm);
      index.add(token.stem);
      index.add(foldLatin(token.norm));
      index.add(foldArabic(token.norm));
      index.add(foldArabic(token.stem));
    }
    return index;
  }

  // Reverse only Arabic character sequences per line so English words & numbers stay untouched
  function reverseArabicRuns(rawText) {
    return rawText
      .split('\n')
      .map((line) => line.replace(/[\u0600-\u06FF]+/g, (seg) => [...seg].reverse().join('')))
      .join('\n');
  }

  // Detect common PDF Arabic text extraction failures (reversed, spaced/isolated letters, corrupted CMap)
  function inspectArabicTextIntegrity(rawText) {
    const replacementCount = (rawText.match(/\uFFFD/g) || []).length;
    if (replacementCount >= 4) {
      return {
        issue: 'corrupted',
        title: 'تنبيه: حروف غير مفهومة داخل ملف الـ PDF (خط تالف)',
        desc: `تم رصد ${replacementCount} رمز تالف أثناء استخراج النص. ده معناه إن خط الملف بيطلع مشفر في أنظمة الـ ATS — الأفضل تصديره من Word أو Google Docs أو لصق النص يدوياً.`,
      };
    }

    const arChars = (rawText.match(/[\u0600-\u06FF]/g) || []).length;
    if (arChars < 20) return null;

    // 1. Disconnected / spaced Arabic letters (e.g. "ا ل خ ب ر ة")
    const spacedMatches = rawText.match(/(?:[\u0600-\u06FF][ \t]+){4,}[\u0600-\u06FF]/g) || [];
    if (spacedMatches.length >= 2 || (spacedMatches[0] && spacedMatches[0].replace(/[ \t]+/g, '').length >= 8)) {
      return {
        issue: 'spaced',
        title: 'تنبيه: الحروف العربية مفككة ومتباعدة في الملف',
        desc: 'تم استخراج الحروف العربية منفصلة بمسافات (مشكلة مشهورة في PDF المصممة على Canva أو Illustrator). أغلب أنظمة الـ ATS مش هتقرأ الكلمات صح — الأفضل إعادة تصديره من Word أو لصق النص يدوياً.',
      };
    }

    // 2. Reversed Arabic words (e.g. "ةريبخ" instead of "خبرة")
    let normalHits = 0;
    let reversedHits = 0;
    for (const w of AR_PROBE_WORDS) {
      if (rawText.includes(w)) normalHits++;
      const rev = [...w].reverse().join('');
      if (rev !== w && rawText.includes(rev)) reversedHits++;
    }
    if (reversedHits >= 2 && reversedHits > normalHits) {
      return {
        issue: 'reversed',
        title: 'تنبيه: النص العربي مستخرج معكوساً من ملف الـ PDF',
        desc: `رصدنا كلمات عربية معكوسة (${reversedHits} كلمة) — ده بيحصل غالباً في بعض ملفات PDF العربية. اضغط الزر ده عشان نعكس الحروف ونعيد التحليل بدقة، مع توصية بإعادة تصدير الملف من Word للـ ATS.`,
      };
    }

    return null;
  }

  function buildPhraseIndex(text) {
    const words = tokenize(text).map((w) => foldLatin(normalizeToken(w).norm));
    return ` ${words.join(' ')} `;
  }

  function hasToken(index, word) {
    const token = normalizeToken(word);
    return index.has(token.norm)
      || index.has(token.stem)
      || index.has(foldLatin(token.norm))
      || index.has(foldArabic(token.norm))
      || index.has(foldArabic(token.stem));
  }

  function hasSkill(index, phraseIndex, skill) {
    const words = tokenize(skill);
    if (words.length === 1) return hasToken(index, words[0]);
    const phrase = words.map((w) => foldLatin(normalizeToken(w).norm)).join(' ');
    return phraseIndex.includes(` ${phrase} `);
  }

  /* Keywords from a job ad: real words, deduplicated by stem, one-letter and
     stopword tokens dropped, displayed exactly as the advertiser wrote them. */
  function extractKeywords(jobDescription) {
    const byStem = new Map();
    for (const raw of tokenize(jobDescription)) {
      const token = normalizeToken(raw);
      if (!isMeaningfulToken(token)) continue;
      const key = foldLatin(token.stem);
      const entry = byStem.get(key);
      if (entry) entry.count += 1;
      else byStem.set(key, { display: raw, norm: token.norm, stem: key, count: 1 });
    }
    return [...byStem.values()]
      .sort((a, b) => b.count - a.count || b.display.length - a.display.length)
      .slice(0, 22);
  }

  /* ==========================================================================
     6. File parsing (100% in the browser)
     ========================================================================== */

  const scriptPromises = new Map();

  function loadScriptOnce(src) {
    if (scriptPromises.has(src)) return scriptPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = () => resolve();
      el.onerror = () => {
        scriptPromises.delete(src);
        reject(new Error('تعذر تحميل أداة قراءة الملف. جرّب تحديث الصفحة أو الصق النص مباشرة.'));
      };
      document.head.appendChild(el);
    });
    scriptPromises.set(src, promise);
    return promise;
  }

  async function ensurePdfjs() {
    if (!window.pdfjsLib) await loadScriptOnce(VENDOR.pdfjs);
    if (window.pdfjsLib) window.pdfjsLib.GlobalWorkerOptions.workerSrc = VENDOR.pdfjsWorker;
    return window.pdfjsLib;
  }

  async function ensureMammoth() {
    if (!window.mammoth) await loadScriptOnce(VENDOR.mammoth);
    return window.mammoth;
  }

  /* Rebuilds lines from pdf.js text items and flags two-column pages, which
     ATS parsers often read in the wrong order. */
  async function readPdf(file) {
    const pdfjsLib = await ensurePdfjs();
    if (!pdfjsLib) throw new Error('تعذر تحميل قارئ ملفات PDF. جرّب تبويب "لصق النص مباشرة".');

    const buffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
    const pages = [];
    let multiColumnPages = 0;

    for (let i = 1; i <= pdf.numPages; i += 1) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale: 1 });
      const content = await page.getTextContent();
      const lineBuckets = new Map();
      let leftColCount = 0;
      let rightColCount = 0;
      const midX = viewport.width / 2;

      for (const item of content.items) {
        const str = (item.str || '').trim();
        if (!str) continue;
        const x = item.transform[4];
        const y = Math.round(item.transform[5] / 5) * 5;
        if (!lineBuckets.has(y)) lineBuckets.set(y, []);
        lineBuckets.get(y).push({ x, str });
        if (item.width > 12 && str.length > 3) {
          if (x < midX - 60 && x + item.width < midX + 5) leftColCount += 1;
          else if (x > midX + 20) rightColCount += 1;
        }
      }

      let splitLines = 0;
      for (const items of lineBuckets.values()) {
        if (items.length < 2) continue;
        items.sort((a, b) => a.x - b.x);
        for (let j = 1; j < items.length; j += 1) {
          const gap = items[j].x - items[j - 1].x;
          if (gap > viewport.width * 0.4 && items[j - 1].str.length > 4 && items[j].str.length > 4) {
            splitLines += 1;
            break;
          }
        }
      }
      if (splitLines >= 5 && leftColCount >= 6 && rightColCount >= 6) multiColumnPages += 1;

      const sortedYs = [...lineBuckets.keys()].sort((a, b) => b - a);
      const rebuiltLines = sortedYs.map((y) => {
        const items = lineBuckets.get(y);
        const joined = items.map((p) => p.str).join(' ');
        const arabicChars = (joined.match(/[\u0600-\u06FF]/g) || []).length;
        const latinChars = (joined.match(/[a-zA-Z]/g) || []).length;
        items.sort((a, b) => (arabicChars > latinChars ? b.x - a.x : a.x - b.x));
        return items.map((p) => p.str).join(' ');
      });
      pages.push(rebuiltLines.join('\n'));
    }

    return { text: pages.join('\n\n'), pageCount: pdf.numPages, multiColumnPages };
  }

  async function ensureTesseract() {
    if (!window.Tesseract) await loadScriptOnce(VENDOR.tesseract);
    return window.Tesseract;
  }

  /* Scales the photo down to something OCR handles fast, on a white background
     so transparent PNGs stay readable. Nothing leaves the browser. */
  async function prepareImageForOcr(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('تعذر فتح الصورة. جرّب صورة أوضح أو ارفع نسخة PDF أو Word.'));
        el.src = url;
      });
      const maxSide = 1800;
      const scale = Math.min(1, maxSide / Math.max(image.naturalWidth, image.naturalHeight));
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(image, 0, 0, width, height);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /* OCR محلي بالكامل: ملفات Tesseract من assets/vendor/ فقط، مفيش أي طلب لسيرفر
     خارجي. لو النتيجة ضعيفة بنقول للمستخدم بصراحة بدل ما نطلّع تقرير من نص متقطّع. */
  async function readImageOcr(file, onProgress) {
    const report = (percent, label) => {
      if (typeof onProgress === 'function') onProgress(percent, label);
    };

    report(4, 'بنجهز صورتك...');
    const Tesseract = await ensureTesseract();
    if (!Tesseract) throw new Error('تعذر تحميل قارئ الصور. جرّب رفع نسخة PDF أو Word.');

    const image = await prepareImageForOcr(file);

    const result = await Tesseract.recognize(image, 'ara+eng', {
      workerPath: VENDOR.tesseractWorker,
      corePath: VENDOR.tesseractCore,
      langPath: VENDOR.tesseractLang,
      workerBlobURL: false,
      gzip: true,
      logger: (message) => {
        const part = typeof message.progress === 'number' ? message.progress : 0;
        if (message.status === 'loading tesseract core') report(6 + part * 12, 'بنجهز قارئ الصور...');
        else if (message.status === 'loading language traineddata') report(18 + part * 26, 'بنحمّل اللغة العربية والإنجليزية...');
        else if (message.status === 'initializing api') report(44 + part * 8, 'بنجهز القراءة...');
        else if (message.status === 'recognizing text') report(52 + part * 42, 'بنقرأ صورتك...');
      },
    });

    const text = String(result?.data?.text || '').replace(/\r/g, '');
    const confidence = Number(result?.data?.confidence || 0);
    const letters = (text.match(/[\u0600-\u06FFa-zA-Z]/g) || []).length;

    if (text.trim().length < 120 || letters < 90) {
      throw new Error('مش قادرين نقرأ السيرة من الصورة دي. جرّب صورة أوضح وبإضاءة أحسن، أو ارفع نسخة PDF أو Word.');
    }
    if (confidence > 0 && confidence < 55) {
      throw new Error('جودة قراءة الصورة ضعيفة (' + Math.round(confidence) + '%)، والتقرير منها مش هيكون دقيق. ارفع نسخة PDF أو Word بدالها، أو صورة أوضح.');
    }

    report(98, 'بنحلل النص...');
    return { text, pageCount: null, multiColumnPages: 0, ocrConfidence: Math.round(confidence) };
  }

  async function extractTextFromFile(file, onProgress) {
    const name = file.name.toLowerCase();
    const ext = name.split('.').pop();

    if (IMAGE_EXTS.includes(ext)) return readImageOcr(file, onProgress);

    if (name.endsWith('.txt') || name.endsWith('.md')) {
      return { text: await file.text(), pageCount: null, multiColumnPages: 0 };
    }

    if (name.endsWith('.pdf')) return readPdf(file);

    if (name.endsWith('.docx')) {
      const mammoth = await ensureMammoth();
      if (!mammoth) throw new Error('تعذر تحميل قارئ ملفات DOCX. جرّب تبويب "لصق النص مباشرة".');
      const result = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
      return { text: result.value || '', pageCount: null, multiColumnPages: 0 };
    }

    throw new Error('صيغة الملف غير مدعومة حالياً. يرجى رفع ملف PDF أو DOCX أو TXT أو صورة (JPG / PNG).');
  }

  /* ==========================================================================
     7. Line tagging — gives every finding a real section and line number
     ========================================================================== */

  const HEADING_PATTERNS = [
    { name: 'الملخص / النبذة', re: /^(summary|professional summary|objective|profile|about me|career summary|نبذة|نبذة عني|ملخص|ملخص مهني|الهدف الوظيفي)\s*:?$/i },
    { name: 'الخبرات العملية', re: /^(experience|work experience|work history|employment|career history|internships?|الخبرة|الخبرات|الخبرات العملية|التاريخ الوظيفي|التدريب العملي)\s*:?$/i },
    { name: 'التعليم والمؤهل', re: /^(education|academic|academic background|التعليم|المؤهل|المؤهل الدراسي)\s*:?$/i },
    { name: 'المهارات', re: /^(skills|technical skills|core competencies|soft skills|المهارات|المهارات التقنية|الكفاءات)\s*:?$/i },
    { name: 'المشاريع', re: /^(projects|selected projects|المشاريع|مشاريع)\s*:?$/i },
    { name: 'الشهادات واللغات', re: /^(certifications?|certificates?|courses?|languages?|training|الشهادات|الدورات|الكورسات|اللغات)\s*:?$/i },
  ];

  function tagLinesWithSections(rawText) {
    const lines = rawText.replace(/\r/g, '\n').split('\n');
    let currentSection = 'أعلى السيرة (Header)';
    return lines.map((raw, idx) => {
      const trimmed = raw.trim();
      for (const heading of HEADING_PATTERNS) {
        if (trimmed && trimmed.length <= 42 && heading.re.test(trimmed)) {
          currentSection = heading.name;
          break;
        }
      }
      return { num: idx + 1, text: trimmed, section: currentSection };
    });
  }

  /* ==========================================================================
     8. The analyzer
     Every check owns a weight. What it earns is what the score gets, and the
     gap between the two is exactly the "تأثير" number shown on the finding —
     so the badges always add up to the difference from 100.
     ========================================================================== */

  const CATEGORIES = {
    contact: { label: 'بيانات التواصل', desc: 'الإيميل، الموبايل، المدينة' },
    sections: { label: 'الأقسام الأساسية', desc: 'النبذة، الخبرات، التعليم، المهارات' },
    format: { label: 'قابلية القراءة والتنسيق', desc: 'الطول، الأعمدة، التواريخ، التعداد' },
    impact: { label: 'الأفعال والإنجازات', desc: 'الأرقام، الأفعال القوية، الكليشيهات، اسم الملف' },
    language: { label: 'الدقة والتناسق اللغوي', desc: 'التكرار، الترقيم، ضمائر المتكلم، الأخطاء الشائعة' },
    keywords: { label: 'الكلمات المفتاحية', desc: 'المطابقة مع وصف الوظيفة' },
  };

  // A CV below this length cannot reach the top tier, whatever else it does.
  const LENGTH_CEILING_WORDS = 250;
  const LENGTH_CEILING_SCORE = 84;

  const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  const PHONE_RE = /(?:\+?20[\s-]?1[0125][\s-]?\d{4}[\s-]?\d{4}|0?1[0125][\s-]?\d{4}[\s-]?\d{4}|\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4})/;
  const LOCATION_RE = /(cairo|new cairo|fifth settlement|nasr city|maadi|heliopolis|dokki|mohandessin|shubra|helwan|6th of october|october|sheikh zayed|zayed|giza|alexandria|mansoura|tanta|zagazig|ismailia|port said|suez|beni suef|faiyum|fayoum|minya|assiut|sohag|qena|luxor|aswan|hurghada|sharm|damietta|kafr el sheikh|damanhur|shibin|banha|obour|badr|10th of ramadan|sadat|smart village|egypt|riyadh|jeddah|dubai|abu dhabi|doha|kuwait|القاهرة|القاهرة الجديدة|التجمع|مدينة نصر|المعادي|مصر الجديدة|المهندسين|الدقي|شبرا|حلوان|أكتوبر|الشيخ زايد|العاصمة الإدارية|القرية الذكية|العاشر من رمضان|العبور|بدر|السادات|الجيزة|الإسكندرية|الاسكندرية|مصر|المنصورة|طنطا|الزقازيق|الإسماعيلية|الاسماعيلية|بورسعيد|السويس|بني سويف|الفيوم|المنيا|أسيوط|اسيوط|سوهاج|قنا|الأقصر|اسوان|أسوان|الغردقة|شرم الشيخ|دمياط|كفر الشيخ|دمنهور|شبين الكوم|بنها|الرياض|جدة|دبي|أبوظبي|الدوحة|الكويت)/i;
  const UNPROFESSIONAL_EMAIL_RE = /(cool|cute|love|lover|king|queen|prince|princess|hacker|dark|boy|girl|hero|boss|\d{4,}|_99|_00)/i;

  const SECTION_CHECKS = [
    {
      key: 'summary',
      weight: 3,
      label: 'الملخص المهني / النبذة',
      re: /\b(summary|objective|profile|about me|career summary)\b|نبذة|ملخص|الهدف الوظيفي|عني/i,
      severity: 'warning',
      fix: 'أضف 2–3 سطور في بداية السيرة توضح مسماك، عدد سنوات خبرتك (أو كونك حديث التخرج)، وأهم تخصص أو إنجاز.',
    },
    {
      key: 'experience',
      weight: 4,
      label: 'الخبرات العملية',
      re: /\b(experience|work history|employment|career history|internships?|fresh grad|graduation project|student activit|iti|nti|depi|alx)\b|الخبرة|الخبرات|العملية|التاريخ الوظيفي|التدريب العملي|تدريب صيفي|مشروع التخرج|مشروع تخرج|أنشطة طلابية|حديث التخرج/i,
      severity: 'critical',
      fix: 'استخدم عنواناً واضحاً مثل "Work Experience" أو "الخبرات العملية". ولو حديث التخرج أضف التدريبات الصيفية ومشروع التخرج والأنشطة الطلابية أو منح ITI/NTI/DEPI.',
    },
    {
      key: 'education',
      weight: 2,
      label: 'التعليم والمؤهل الدراسي',
      re: /\b(education|academic|university|faculty|bachelor|b\.sc|m\.sc|degree|graduat|auc|guc|bue|aast|must|miu|msa|zewail|ejust)\b|التعليم|المؤهل|الجامعة|جامعة|كلية|بكالوريوس|ليسانس|معهد عالي|معهد|دبلوم|تقدير/i,
      severity: 'critical',
      fix: 'أضف قسم "Education" أو "التعليم" فيه: الدرجة، الكلية/الجامعة، سنة التخرج، والتقدير (لو جيد جداً أو امتياز).',
    },
    {
      key: 'skills',
      weight: 3,
      label: 'المهارات',
      re: /\b(skills|technical skills|core competencies|expertise|proficiencies)\b|المهارات|الكفاءات|المهارات التقنية/i,
      severity: 'critical',
      fix: 'أضف قسم "Skills" أو "المهارات" وضع فيه الأدوات والمهارات المرتبطة بوظيفتك مفصولة بوضوح.',
    },
  ];

  const LENGTH_BANDS = [
    { max: 45, points: 0, severity: 'critical', title: 'النص المستخرج ضعيف جداً', detail: 'التصميمات المعتمدة على الصور في Canva أو Photoshop غالباً تفشل في الـ ATS، وقد يكون الملف محمياً أو ممسوحاً ضوئياً.', fix: 'أعد بناء السيرة في Word أو Google Docs أو قالب ATS نصي أحادي العمود وصدّرها PDF نصي.' },
    { max: 150, points: 3, severity: 'critical', title: 'المحتوى أقصر بكثير من اللازم', detail: 'السيرة بهذا الطول لا تغطي خبراتك ولا تعطي أنظمة الفرز كلمات كافية للتطابق.', fix: 'أضف نقاط إنجاز لكل وظيفة (3 إلى 5 نقاط) وقسم مهارات مفصّل حتى تصل إلى 350 كلمة على الأقل.' },
    { max: 250, points: 5, severity: 'warning', title: 'المحتوى مختصر ويحتاج تفاصيل أكثر', detail: 'الطول الحالي أقل من المتوقع لسيرة تُرسل لوظيفة، وهو ما يقلل فرص تطابق الكلمات المفتاحية.', fix: 'أضف إنجازات رقمية ومهام محددة لكل وظيفة، حتى تصل إلى ما بين 350 و900 كلمة.' },
    { max: 350, points: 9, severity: 'warning', title: 'الطول أقل من المثالي قليلاً', detail: 'يمكنك إضافة تفاصيل أكثر عن النتائج التي حققتها في كل وظيفة.', fix: 'استهدف ما بين 350 و900 كلمة لتغطية خبراتك ومهاراتك بالكامل.' },
    { max: 900, points: 14, severity: 'pass', title: 'طول السيرة مناسب', detail: 'حجم متوازن ومناسب للقراءة السريعة من الـ ATS ومن مسؤول التوظيف.' },
    { max: 1100, points: 10, severity: 'warning', title: 'السيرة أطول من المطلوب', detail: 'كثرة التفاصيل غير المرتبطة بالوظيفة تشتت مدير التوظيف وتضعف التركيز.', fix: 'اختصر النقاط المتكررة وحافظ على صفحتين كحد أقصى.' },
    { max: Infinity, points: 6, severity: 'warning', title: 'السيرة طويلة جداً', detail: 'السير الطويلة تخسر تركيز القارئ وتزيد احتمالية تشتت النص داخل الـ ATS.', fix: 'احتفظ بأهم 3 إلى 5 نقاط لكل وظيفة واحذف التفاصيل القديمة غير المرتبطة بالوظيفة.' },
  ];

  function analyze({ rawText, fileName, targetRole, jobDescription, userName, pageCount, multiColumnPages = 0, isPasted = false }) {
    const taggedLines = tagLinesWithSections(rawText);
    const nonEmptyLines = taggedLines.filter((line) => line.text.length > 0);
    const text = normalizeText(rawText);
    const lower = text.toLowerCase();
    const words = text ? text.split(/\s+/).filter(Boolean) : [];
    const wordCount = words.length;
    const arabicChars = (text.match(/[\u0600-\u06FF]/g) || []).length;
    const latinChars = (text.match(/[a-zA-Z]/g) || []).length;
    const isMostlyArabic = arabicChars > latinChars;

    const checks = [];
    const record = (id, category, weight, earned, finding = null) => {
      const safe = clamp(earned, 0, weight);
      checks.push({ id, category, weight, earned: safe, delta: weight - safe, finding });
    };
    const note = (id, category, finding) => {
      checks.push({ id, category, weight: 0, earned: 0, delta: 0, finding });
    };

    const findLine = (re) => nonEmptyLines.find((line) => re.test(line.text));
    const where = (line) => (line ? `${line.section} — السطر ${line.num}` : null);

    /* --- Contact (8) ------------------------------------------------------ */
    const emailMatch = text.match(EMAIL_RE);
    const phoneMatch = text.match(PHONE_RE);
    const emailLine = emailMatch ? findLine(EMAIL_RE) : null;
    const phoneLine = phoneMatch ? findLine(PHONE_RE) : null;

    if (!emailMatch) {
      record('email', 'contact', 4, 0, {
        severity: 'critical',
        location: 'أعلى السيرة (Header)',
        title: 'لا يوجد بريد إلكتروني مقروء',
        detail: 'أنظمة الـ ATS تبحث عن الإيميل أولاً للتواصل معك. غيابه أو وضعه كصورة يضيع فرصتك.',
        fix: 'أضف إيميلاً رسمياً كنص عادي في أول سطرين أسفل اسمك (مثال: ahmed.ali@gmail.com).',
      });
    } else {
      const localPart = emailMatch[0].split('@')[0].toLowerCase();
      if (UNPROFESSIONAL_EMAIL_RE.test(localPart)) {
        record('email', 'contact', 4, 2, {
          severity: 'warning',
          location: where(emailLine) || 'أعلى السيرة (Header)',
          title: 'البريد الإلكتروني يبدو غير احترافي',
          detail: 'وجود ألقاب أو أرقام عشوائية في الإيميل يعطي انطباعاً غير رسمي لمدير التوظيف.',
          quote: emailMatch[0],
          fix: 'أنشئ إيميلاً بسيطاً باسمك الحقيقي مثل: first.last@gmail.com',
        });
      } else {
        record('email', 'contact', 4, 4, {
          severity: 'pass',
          location: where(emailLine) || 'أعلى السيرة',
          title: 'البريد الإلكتروني موجود واحترافي',
          detail: `تم اكتشاف البريد الإلكتروني بنجاح وقراءته بوضوح: ${emailMatch[0]}`,
        });
      }
    }

    if (phoneMatch) {
      record('phone', 'contact', 3, 3, {
        severity: 'pass',
        location: where(phoneLine) || 'أعلى السيرة',
        title: 'رقم الهاتف موجود ويمكن قراءته',
        detail: `تم التعرف على رقم الهاتف كنص واضح: ${phoneMatch[0].trim()}`,
      });
    } else {
      record('phone', 'contact', 3, 0, {
        severity: 'critical',
        location: 'أعلى السيرة (Header)',
        title: 'رقم الهاتف غير مكتشف كنص',
        detail: 'إما إن الرقم ناقص أو مكتوب داخل أيقونة أو صورة لا يستطيع نظام الـ ATS قراءتها.',
        fix: 'اكتب رقم الموبايل مباشرة كنص في أول السيرة (مثال: 010xxxxxxxx أو +20 10xxxxxxxx).',
      });
    }

    if (LOCATION_RE.test(text)) {
      record('location', 'contact', 1, 1);
    } else {
      record('location', 'contact', 1, 0, {
        severity: 'warning',
        location: 'أعلى السيرة (Header)',
        title: 'الموقع الجغرافي غير مذكور',
        detail: 'ذكر المدينة والدولة قد يفيد في الوظائف التي تتطلب الحضور أو التواجد في نطاق جغرافي محدد، لكنه ليس مطلوباً في كل الوظائف.',
        fix: 'يمكنك إضافة المدينة والدولة إذا كانت ذات صلة بالوظيفة (مثال: الإسكندرية، مصر).',
      });
    }

    /* --- Essential sections (12) ------------------------------------------ */
    const missingSections = [];
    for (const section of SECTION_CHECKS) {
      if (section.re.test(text)) {
        record(section.key, 'sections', section.weight, section.weight);
      } else {
        missingSections.push(section.label);
        record(section.key, 'sections', section.weight, 0, {
          severity: section.severity,
          location: 'هيكل السيرة الذاتية',
          title: `قسم "${section.label}" مفقود أو عنوانه غير قياسي`,
          detail: 'تعتمد أنظمة الفرز الآلي على عناوين أقسام معروفة لفهم محتوى ملفك. إذا كان عنوانك مبتكراً زيادة قد يتجاهل النظام القسم بالكامل.',
          fix: section.fix,
        });
      }
    }
    if (missingSections.length === 0) {
      note('sections-complete', 'sections', {
        severity: 'pass',
        location: 'هيكل السيرة الذاتية',
        title: 'جميع الأقسام القياسية مكتملة وواضحة',
        detail: 'تم التعرف على: النبذة المهنية، الخبرات، التعليم، والمهارات بعناوين يفهمها الـ ATS.',
      });
    }
    const textIntegrity = inspectArabicTextIntegrity(rawText);
    if (textIntegrity) {
      note('arabic-integrity', 'format', {
        severity: 'critical',
        location: 'استخراج النص العربي',
        title: textIntegrity.title,
        detail: textIntegrity.desc,
        fix: 'لأفضل توافق مع أنظمة الـ ATS في مصر، احفظ الـ CV من Word أو Google Docs بصيغة PDF نصي أو DOCX.',
      });
    }

    if (/\b(certifications?|certificates?|courses?|projects?|languages?|iti|nti|depi|alx)\b|شهادات|دورات|كورسات|مشاريع|اللغات|منحة|مبادرة/i.test(text)) {
      note('sections-extra', 'sections', {
        severity: 'pass',
        location: 'أقسام إضافية',
        title: 'توجد أقسام أو مبادرات معززة (شهادات / مشاريع / منح)',
        detail: 'وجود الشهادات، المشاريع، أو منح مثل ITI/NTI/DEPI يرفع قوة ملفك في السوق المصري.',
      });
    }

    // Egyptian market privacy check: National ID (14 digits) & Religion
    const natIdMatch = text.match(/\b[23]\d{13}\b/);
    if (natIdMatch) {
      const natLine = findLine(/\b[23]\d{13}\b/);
      note('egypt-national-id', 'contact', {
        severity: 'critical',
        location: where(natLine) || 'البيانات الشخصية',
        title: 'خطر خصوصية: الرقم القومي مكتوب داخل الـ CV!',
        detail: 'إرسال رقمك القومي (14 رقم) في السيرة الذاتية خطر أمني وغير مطلوب إطلاقاً في مرحلة التقديم — الشركات تطلبه فقط في مسوغات التعيين بعد القبول.',
        quote: `${natIdMatch[0].slice(0, 4)}**********`,
        fix: 'احذف الرقم القومي فوراً من السيرة الذاتية للحفاظ على أمان بياناتك.',
      });
    }
    const religionLine = findLine(/\b(religion\s*:|muslim|christian)\b|الديانة\s*:|مسلم|مسيحي/i);
    if (religionLine) {
      note('egypt-religion', 'contact', {
        severity: 'warning',
        location: where(religionLine) || 'البيانات الشخصية',
        title: 'الديانة أو بيانات شخصية حساسة غير مطلوبة في الـ CV',
        detail: 'الشركات الاحترافية والملتي ناشونال في مصر لا تطلب الديانة أو الحالة الاجتماعية في الـ CV وقد تستبعد الملفات التي تكثر فيها بيانات شخصية غير مهنية.',
        quote: truncate(religionLine.text, 70),
        fix: 'احذف الديانة واكتفِ بـ: الاسم، المدينة، الموبايل، الإيميل، وLinkedIn (والموقف من التجنيد للشباب عند الحاجة).',
      });
    }
    if (/تجنيد|الخدمة العسكرية|إعفاء|معاف|مؤجل|أدى الخدمة|military|exempted|postponed|completed service/i.test(text)) {
      note('egypt-military', 'sections', {
        severity: 'pass',
        location: 'معلومات السوق المصري',
        title: 'الموقف من التجنيد مذكور بوضوح',
        detail: 'معلومة مفيدة ومطلوبة غالباً لدى الشركات المصرية عند التقديم للذكور.',
      });
    }

    /* --- Readability and formatting (22) ---------------------------------- */
    const band = LENGTH_BANDS.find((item) => wordCount < item.max) || LENGTH_BANDS[LENGTH_BANDS.length - 1];
    const lengthDetail = isPasted && band.points === 0
      ? 'النص الذي لصقته قصير جداً ولا يمثل سيرة كاملة، فمعظم الفحوصات لن تجد ما تقرأه.'
      : band.detail;
    record('length', 'format', 14, band.points, band.severity === 'pass' ? {
      severity: 'pass',
      location: 'حجم المحتوى',
      title: `${band.title} (${wordCount} كلمة)`,
      detail: band.detail,
    } : {
      severity: band.severity,
      location: 'حجم المحتوى',
      title: `${band.title} (${wordCount} كلمة)`,
      detail: lengthDetail,
      fix: band.fix,
    });

    if (multiColumnPages > 0) {
      record('columns', 'format', 3, 0, {
        severity: 'warning',
        location: `تنسيق الـ PDF (${multiColumnPages} صفحة)`,
        title: 'تم رصد تنسيق أعمدة متعددة (2 Columns / جداول)',
        detail: 'بعض أنظمة الـ ATS القديمة تقرأ الأعمدة بالعرض مما يخلط بين نصوص الخبرات والمهارات.',
        fix: 'الأكثر أماناً دائماً هو التصميم بعمود واحد (Single-Column) من أعلى لأسفل بدون جداول معقدة.',
      });
    } else {
      record('columns', 'format', 3, 3);
    }

    const years = text.match(/\b(19|20)\d{2}\b/g) || [];
    if (years.length >= 2) {
      record('dates', 'format', 2, 2, {
        severity: 'pass',
        location: 'التسلسل الزمني',
        title: 'التواريخ والسنوات واضحة',
        detail: 'وجود سنوات واضحة يساعد الـ ATS على حساب إجمالي سنوات الخبرة.',
      });
    } else {
      record('dates', 'format', 2, 0, {
        severity: 'warning',
        location: 'الخبرات العملية / التعليم',
        title: 'التواريخ والسنوات ناقصة أو غير واضحة',
        detail: 'لن يتمكن نظام الـ ATS من حساب مدة خبرتك بدقة بدون سنوات البداية والنهاية.',
        fix: 'اكتب الفترة بوضوح بجانب كل وظيفة وشهادة (مثال: 03/2022 – Present أو 2022 – حتى الآن).',
      });
    }

    const hasBullets = /(^|\n)\s*[-•*▪●–—]\s+/m.test(rawText);
    if (hasBullets) {
      record('bullets', 'format', 2, 2);
    } else {
      record('bullets', 'format', 2, 0, {
        severity: 'warning',
        location: 'قسم الخبرات',
        title: 'لا توجد نقاط تعداد واضحة (Bullet Points)',
        detail: 'الفقرات المتصلة أصعب في القراءة السريعة لمسؤول التوظيف الذي يمنح السيرة 6 إلى 10 ثوانٍ فقط.',
        fix: 'حوّل مهام كل وظيفة إلى 3 إلى 5 نقاط قصيرة تبدأ برمز (-) أو (•).',
      });
    }

    const SYMBOL_RE = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u25A0-\u25FF\uE000-\uF8FF]/gu;
    const symbolCount = (text.match(SYMBOL_RE) || []).length;
    const symbolLine = nonEmptyLines.find((line) => /[\u{1F300}-\u{1FAFF}\u2600-\u27BF\u25A0-\u25FF\uE000-\uF8FF]/u.test(line.text));
    if (symbolCount > 4) {
      record('symbols', 'format', 1, 0, {
        severity: 'warning',
        location: where(symbolLine) || 'داخل النص',
        title: `تم رصد رموز أو إيموجي كثيرة (${symbolCount})`,
        detail: 'الأيقونات الزخرفية قد تتحول إلى مربعات أو رموز خاطئة داخل بعض أنظمة الـ ATS.',
        quote: symbolLine ? truncate(symbolLine.text, 80) : '',
        fix: 'استبدل الإيموجي والأيقونات بنص عادي وعلامات تعداد نقطي بسيطة (- أو •).',
      });
    } else {
      record('symbols', 'format', 1, 1);
    }

    /* --- Impact and achievements (24) ------------------------------------- */
    const metricMatches = text.match(/\d+\s*(%|٪|\+|x|k|m|egp|le|l\.e\.|usd|sar|aed|kwd|\$|جنيه|ج\.م|دولار|ريال|درهم|موظف|عميل|مشروع|مليون|ألف|ساعة|يوم|شهر|سنة|صفقة|عقد|فرع|أوردر|اوردر|طلب|مكالمة|تذكرة|مريض|زيارة|تارجت|طالب|users|clients|projects|employees|customers|revenue|sales|leads|bugs|orders|calls|deals|tickets)/gi) || [];
    const metricCount = new Set(metricMatches.map((m) => m.toLowerCase().trim())).size;
    const expBulletWithoutMetric = nonEmptyLines.find((line) =>
      (line.section === 'الخبرات العملية' || /^[-•*]\s+/.test(line.text)) &&
      line.text.length >= 22 &&
      !/\d/.test(line.text)
    );

    if (metricCount >= 4) {
      record('metrics', 'impact', 9, 9, {
        severity: 'pass',
        location: 'الخبرات العملية',
        title: `إنجازات مدعومة بأرقام ممتازة (${metricCount} مؤشرات)`,
        detail: 'الأرقام والنسب ترفع معدل الإقناع وتجذب عين مدير التوظيف فوراً.',
      });
    } else if (metricCount >= 1) {
      record('metrics', 'impact', 9, 4, {
        severity: 'warning',
        location: where(expBulletWithoutMetric) || 'الخبرات العملية',
        title: `عدد الأرقام والإنجازات قليل (${metricCount} فقط)`,
        detail: 'بعض النقاط تسرد مهاماً بدون قياس للنتيجة أو حجم العمل.',
        quote: expBulletWithoutMetric ? truncate(expBulletWithoutMetric.text) : '',
        fix: 'مثال تطوير: "تحقيق مبيعات شهرية" ← "تحقيق مبيعات بقيمة 250 ألف جنيه وتجاوز التارجت بنسبة 115%"',
      });
    } else {
      record('metrics', 'impact', 9, 0, {
        severity: 'critical',
        location: where(expBulletWithoutMetric) || 'قسم الخبرات العملية',
        title: 'لا توجد أرقام أو نسب لإثبات إنجازاتك',
        detail: 'أكبر فرق بين CV عادي وCV مقبول هو تحويل المهام اليومية إلى نتائج رقمية.',
        quote: expBulletWithoutMetric ? truncate(expBulletWithoutMetric.text) : '',
        fix: 'اسأل نفسك عند كل نقطة: كام عميل؟ كام نسبة زيادة/توفير؟ في قد إيه وقت؟ وأضف الرقم بوضوح.',
      });
    }

    const foundVerbs = new Set();
    for (const verb of ACTION_VERBS_EN) {
      if (new RegExp(`\\b${verb}\\b`, 'i').test(lower)) foundVerbs.add(verb);
    }
    for (const verb of ACTION_VERBS_AR) {
      if (text.includes(verb)) foundVerbs.add(verb);
    }
    if (foundVerbs.size >= 5) {
      record('verbs', 'impact', 6, 6, {
        severity: 'pass',
        location: 'الخبرات العملية',
        title: `أفعال مهنية قوية ومتنوعة (${foundVerbs.size} أفعال)`,
        detail: 'بداية الجمل بأفعال إنجاز مباشرة ترفع جودة الصياغة بشكل واضح.',
      });
    } else if (foundVerbs.size >= 2) {
      record('verbs', 'impact', 6, 3, {
        severity: 'warning',
        location: 'الخبرات العملية',
        title: `الأفعال القوية محدودة (${foundVerbs.size} فقط)`,
        detail: 'يمكن استبدال الصياغات العادية بأفعال مهنية أقوى.',
        fix: 'استخدم أفعال مثل: طوّرت، أدرت، حققت، خفّضت، أنجزت — أو Built / Led / Increased / Streamlined.',
      });
    } else {
      record('verbs', 'impact', 6, 0, {
        severity: 'warning',
        location: 'الخبرات العملية',
        title: 'نقص واضح في الأفعال القوية',
        detail: 'تجنب الجمل المبهمة أو الوصفية وابدأ كل نقطة بفعل واضح يعكس دورك.',
        fix: 'ابدأ كل نقطة في الخبرة بفعل ماضٍ قوي يصف إنجازك (مثال: نفّذت، حسّنت، Increased، Delivered).',
      });
    }

    const clicheHits = [];
    for (const phrase of WEAK_PHRASES) {
      const hitLine = findLine(phrase.re);
      if (hitLine) clicheHits.push({ phrase, line: hitLine });
    }
    const clichePoints = clicheHits.length === 0 ? 3 : clicheHits.length === 1 ? 2 : clicheHits.length === 2 ? 1 : 0;
    if (clicheHits.length === 0) {
      record('cliches', 'impact', 3, 3);
    } else {
      const first = clicheHits[0];
      record('cliches', 'impact', 3, clichePoints, {
        severity: 'warning',
        location: where(first.line),
        title: `عبارات ضعيفة أو مستهلكة: ${clicheHits.slice(0, 3).map((hit) => `"${hit.phrase.label}"`).join('، ')}`,
        detail: `تم رصد ${clicheHits.length} عبارة متكررة في آلاف السير الذاتية، وهي لا تثبت مهارتك فعلياً.`,
        quote: truncate(first.line.text, 90),
        fix: first.phrase.fix,
      });
    }

    if (isPasted) {
      record('filename', 'impact', 2, 2);
    } else {
      const badFileName = /^(cv|resume|new|document|doc|untitled|my\s*cv|final|copy)/i.test(fileName) || /\(\d+\)/.test(fileName) || /final.*final/i.test(fileName);
      if (badFileName) {
        record('filename', 'impact', 2, 0, {
          severity: 'warning',
          location: 'اسم الملف',
          title: 'اسم الملف غير احترافي',
          detail: 'عندما يصل ملفك لإيميل الشركة، يظهر باسمه مباشرة وقد يضيع وسط عشرات الملفات المسماة "cv.pdf".',
          quote: fileName,
          fix: 'أعد تسمية الملف قبل الإرسال إلى: FirstName-LastName-JobTitle-CV.pdf',
        });
      } else {
        record('filename', 'impact', 2, 2, {
          severity: 'pass',
          location: 'اسم الملف',
          title: 'اسم الملف منظم واحترافي',
          detail: `الاسم "${fileName}" واضح ومناسب للإرسال للشركات.`,
        });
      }
    }

    const achievementBullets = nonEmptyLines.filter((line) => /^[-•*▪●–—]\s+/.test(line.text) && line.text.length >= 25).length;
    const depthPoints = achievementBullets >= 8 ? 4 : achievementBullets >= 5 ? 2 : 0;
    if (achievementBullets >= 8) {
      record('depth', 'impact', 4, 4, {
        severity: 'pass',
        location: 'الخبرات العملية',
        title: `عدد نقاط الإنجاز كافٍ (${achievementBullets} نقطة)`,
        detail: 'كل وظيفة موضحة بنقاط قابلة للمسح السريع، وهو ما يفضله مسؤول التوظيف.',
      });
    } else {
      record('depth', 'impact', 4, depthPoints, {
        severity: 'warning',
        location: 'الخبرات العملية',
        title: `نقاط الإنجاز قليلة (${achievementBullets} نقطة)`,
        detail: 'السيرة تحتاج نقاط أكثر تحت كل وظيفة، كل نقطة تبدأ بفعل وتنتهي بنتيجة.',
        fix: 'اجعل لكل وظيفة 3 إلى 5 نقاط على الأقل، بمجموع 8 نقاط أو أكثر في السيرة.',
      });
    }

    /* --- Language accuracy (10) ------------------------------------------- */
    const dupLine = nonEmptyLines.find((line) => {
      const match = line.text.match(/\b([a-zA-Z\u0600-\u06FF]{2,})\s+\1\b/i);
      return match && !/^[0-9]+$/.test(match[1]);
    });
    if (dupLine) {
      const word = dupLine.text.match(/\b([a-zA-Z\u0600-\u06FF]{2,})\s+\1\b/i)[1];
      record('duplicates', 'language', 2, 0, {
        severity: 'warning',
        location: where(dupLine),
        title: `كلمة مكررة بالخطأ: "${word} ${word}"`,
        detail: 'الأخطاء المطبعية البسيطة تقلل من انطباع الاهتمام بالتفاصيل أمام مسؤول التوظيف.',
        quote: truncate(dupLine.text, 90),
        fix: `احذف التكرار لتصبح "${word}" مرة واحدة فقط.`,
      });
    } else {
      record('duplicates', 'language', 2, 2);
    }

    const longLine = nonEmptyLines.find((line) => line.text.length > 260 && line.section !== 'الملخص / النبذة');
    if (longLine) {
      record('longlines', 'language', 1, 0, {
        severity: 'warning',
        location: where(longLine),
        title: 'فقرة طويلة جداً يصعب مسحها بالعين',
        detail: 'السطور الطويلة المتصلة تجعل القارئ يفوّت أهم مهاراتك وإنجازاتك.',
        quote: truncate(longLine.text, 95),
        fix: 'قسّم هذه الفقرة إلى نقطتين أو ثلاث نقاط قصيرة (كل نقطة لا تزيد عن سطر ونصف).',
      });
    } else {
      record('longlines', 'language', 1, 1);
    }

    const firstPersonLine = nonEmptyLines.find((line) =>
      (line.text.match(/\b(i|my|me)\b/gi) || []).length >= 3 ||
      (line.text.match(/(^|\s)أنا(\s|$)/g) || []).length >= 2
    );
    if (firstPersonLine) {
      record('firstperson', 'language', 2, 0, {
        severity: 'warning',
        location: where(firstPersonLine),
        title: 'استخدام ضمائر المتكلم (I / My / أنا) بكثرة',
        detail: 'الأسلوب الاحترافي في السير الذاتية يتجنب ضمير المتكلم ويبدأ بالفعل مباشرة.',
        quote: truncate(firstPersonLine.text, 90),
        fix: 'مثال: بدل "I worked hard to help customers" اكتب "Assisted 50+ customers daily…"',
      });
    } else {
      record('firstperson', 'language', 2, 2);
    }

    const lowerILine = nonEmptyLines.find((line) => /(^|\s)i\s+[a-z]/.test(line.text));
    if (lowerILine) {
      record('lowercase-i', 'language', 1, 0, {
        severity: 'warning',
        location: where(lowerILine),
        title: 'خطأ إنجليزي: كتابة الضمير (i) بحرف صغير',
        detail: 'في اللغة الإنجليزية يجب دائماً كتابة الضمير "I" بحرف كبير — أو الأفضل الاستغناء عنه تماماً في الـ CV.',
        quote: truncate(lowerILine.text, 85),
        fix: 'راجع الجملة وأعد صياغتها لتبدأ بفعل إنجاز قوي بدون "i".',
      });
    } else {
      record('lowercase-i', 'language', 1, 1);
    }

    const punctLine = nonEmptyLines.find((line) =>
      /\s+[،,.!?؛]/.test(line.text) ||
      /[،,](?=[^\s\d،,])/.test(line.text) ||
      /([!?؟])\1/.test(line.text)
    );
    if (punctLine) {
      record('punctuation', 'language', 2, 0, {
        severity: 'warning',
        location: where(punctLine),
        title: 'أخطاء في علامات الترقيم والمسافات',
        detail: 'مسافة قبل الفاصلة، أو فاصلة ملتصقة بالكلمة التالية، أو علامات تعجب متكررة — كلها تفاصيل يلاحظها القارئ.',
        quote: truncate(punctLine.text, 90),
        fix: 'اكتب الفاصلة ملتصقة بالكلمة التي قبلها واترك مسافة بعدها: "الخبرة، التعليم" وليس "الخبرة ،التعليم".',
      });
    } else {
      record('punctuation', 'language', 2, 2);
    }

    const typoHit = COMMON_TYPOS.find((item) => item.re.test(text));
    if (typoHit) {
      record('typos', 'language', 1, 0, {
        severity: 'warning',
        location: 'مراجعة النص بالكامل',
        title: `خطأ إملائي شائع: ${typoHit.label}`,
        detail: 'الأخطاء الإملائية المتكررة توحي بقلة المراجعة قبل الإرسال.',
        fix: `صحّح الكلمة إلى "${typoHit.label}" وراجع بقية النص بنفس الطريقة.`,
      });
    } else {
      record('typos', 'language', 1, 1);
    }

    const hasArabicDigits = /[\u0660-\u0669]/.test(text);
    const hasLatinDigits = /[0-9]/.test(text);
    if (hasArabicDigits && hasLatinDigits) {
      record('digits', 'language', 1, 0, {
        severity: 'warning',
        location: 'الأرقام في السيرة',
        title: 'أرقام عربية وأرقام إنجليزية مختلطة',
        detail: 'خلط ١٢٣ مع 123 داخل نفس السيرة يجعل التواريخ والأرقام تبدو غير متناسقة وقد يربك بعض أنظمة القراءة.',
        fix: 'اختر شكلاً واحداً للأرقام واستخدمه في كل السيرة (الأفضل 123).',
      });
    } else {
      record('digits', 'language', 1, 1);
    }

    /* --- Keywords (24) ---------------------------------------------------- */
    const keywordIndex = buildTokenIndex(text);
    const keywordPhrases = buildPhraseIndex(text);
    let keywordData = null;
    const hasJobDescription = Boolean(jobDescription && jobDescription.trim().length > 18);

    if (hasJobDescription) {
      const keywords = extractKeywords(jobDescription);
      if (keywords.length >= 4) {
        const found = [];
        const missing = [];
        for (const keyword of keywords) {
          const hit = keywordIndex.has(keyword.stem)
            || keywordIndex.has(keyword.norm)
            || keywordIndex.has(foldLatin(keyword.stem))
            || keywordIndex.has(foldArabic(keyword.stem));
          (hit ? found : missing).push(keyword.display);
        }
        const ratio = found.length / keywords.length;
        const matchPercent = Math.round(ratio * 100);
        const points = Math.round(ratio * 24);
        keywordData = { mode: 'jd', matchPercent, found, missing, total: keywords.length, foundCount: found.length };

        if (matchPercent >= 65) {
          record('keywords', 'keywords', 24, points, {
            severity: 'pass',
            location: 'مطابقة وصف الوظيفة',
            title: `تطابق قوي مع إعلان الوظيفة (${matchPercent}%)`,
            detail: `تم رصد ${found.length} من أصل ${keywords.length} كلمة مفتاحية مهمة من الإعلان.`,
          });
        } else if (matchPercent >= 35) {
          record('keywords', 'keywords', 24, points, {
            severity: 'warning',
            location: 'قسم المهارات والخبرات',
            title: `تطابق متوسط مع وصف الوظيفة (${matchPercent}%)`,
            detail: `ينقصك ${missing.length} كلمة مفتاحية من الإعلان قد تكون سبباً في ترتيب ملفك أسفل القائمة.`,
            quote: missing.slice(0, 6).join(' · '),
            fix: 'أضف المهارات الناقصة (فقط اللي تتقنها فعلاً) داخل قسم المهارات وداخل نقاط الخبرة.',
          });
        } else {
          record('keywords', 'keywords', 24, points, {
            severity: 'critical',
            location: 'قسم المهارات والخبرات',
            title: `تطابق ضعيف جداً مع الوظيفة (${matchPercent}%)`,
            detail: 'معظم الكلمات الأساسية المطلوبة في الإعلان غير موجودة داخل الـ CV.',
            quote: missing.slice(0, 7).join(' · '),
            fix: 'عدّل المسمى والملخص وقسم المهارات لتضمين الكلمات المفتاحية الموجودة في إعلان الوظيفة بصدق.',
          });
        }
      }
    }

    if (!keywordData) {
      const detected = GENERAL_SKILLS.filter((skill) => hasSkill(keywordIndex, keywordPhrases, skill));
      const points = detected.length >= 8 ? 24 : detected.length >= 5 ? 18 : detected.length >= 3 ? 12 : detected.length >= 1 ? 6 : 0;
      keywordData = {
        mode: 'general',
        matchPercent: Math.round((points / 24) * 100),
        found: detected.slice(0, 16),
        missing: [],
        total: GENERAL_SKILLS.length,
        foundCount: detected.length,
      };
      if (detected.length >= 8) {
        record('keywords', 'keywords', 24, points, {
          severity: 'pass',
          location: 'قسم المهارات',
          title: `تنوع قوي في المهارات المرصودة (${detected.length} مهارة)`,
          detail: 'ولتحصل على دقة مطابقة أعلى أضف وصف الوظيفة المستهدفة في الخانة الاختيارية بالأعلى.',
        });
      } else if (detected.length >= 3) {
        record('keywords', 'keywords', 24, points, {
          severity: 'warning',
          location: 'قسم المهارات',
          title: `عدد المهارات الواضحة متوسط (${detected.length})`,
          detail: 'زيادة الأدوات والمهارات المرتبطة بتخصصك يرفع ترتيبك في بحث مسؤولي التوظيف.',
          fix: 'أضف أسماء البرامج والأدوات والمنهجيات التي تعمل بها + الصق إعلان الوظيفة للمقارنة الدقيقة.',
        });
      } else {
        record('keywords', 'keywords', 24, points, {
          severity: 'warning',
          location: 'قسم المهارات',
          title: 'كلمات مفتاحية ومهارات مهنية محدودة جداً',
          detail: 'السيرة الحالية تفتقر لمصطلحات التخصص والأدوات الأساسية التي يبحث عنها الـ ATS.',
          fix: 'أنشئ قسماً واضحاً للمهارات وأضف فيه 8–12 مهارة وأداة تخصصية مطلوبة في مجالك.',
        });
      }
    }

    /* --- Totals ----------------------------------------------------------- */
    const categories = Object.entries(CATEGORIES).map(([key, meta]) => {
      const items = checks.filter((check) => check.category === key);
      return {
        key,
        label: meta.label,
        desc: key === 'keywords' && hasJobDescription ? 'المطابقة مع وصف الوظيفة' : meta.desc,
        score: items.reduce((sum, item) => sum + item.earned, 0),
        max: items.reduce((sum, item) => sum + item.weight, 0),
      };
    });

    const rawScore = categories.reduce((sum, category) => sum + category.score, 0);
    let totalScore = rawScore;

    // A short CV cannot reach the top tier. The missing points are charged to
    // the length finding itself, so the badges still add up to 100 - score.
    if (wordCount < LENGTH_CEILING_WORDS && totalScore > LENGTH_CEILING_SCORE) {
      const gap = rawScore - LENGTH_CEILING_SCORE;
      totalScore = LENGTH_CEILING_SCORE;
      const lengthCheck = checks.find((check) => check.id === 'length');
      if (lengthCheck && lengthCheck.finding) {
        lengthCheck.delta += gap;
        lengthCheck.finding.detail += ` وأي سيرة أقل من ${LENGTH_CEILING_WORDS} كلمة لا يمكن أن تصل للتقييم المرتفع، فالسقف الأعلى للنتيجة ${LENGTH_CEILING_SCORE}.`;
      }
    }

    let tier;
    if (totalScore >= 85) {
      tier = {
        class: 'tier-good',
        badge: 'نتيجة مرتفعة — راجع التفاصيل',
        color: '#0d9488',
        title: 'السيرة الذاتية تحقق نتيجة مرتفعة في الفحوصات الأساسية',
        desc: 'النسخة دي حققت نتيجة مرتفعة وفق الفحوصات المتاحة. راجع الملاحظات، وتذكّر أن أنظمة ATS تختلف من شركة لأخرى ولا تضمن هذه النتيجة اجتياز نظام بعينه.',
        urgent: false,
        referralLabel: 'خطوة إضافية للتميز',
        referralTitle: 'عايز لمسة خبير تخلّي الـ CV يخطف عين مسؤول التوظيف؟',
      };
    } else if (totalScore >= 70) {
      tier = {
        class: 'tier-good',
        badge: 'جيد مع تحسينات مهمة',
        color: '#0f766e',
        title: 'بداية كويسة، لكن في نقط محددة هترفع فرصك كتير',
        desc: 'راجع أماكن الأخطاء الموضحة بالأسفل وأمثلة التصحيح — أو ابعت التقرير لأ. محمود يراجعها معك.',
        urgent: false,
        referralLabel: 'ترشيح لك',
        referralTitle: 'تحب أ. محمود إبراهيم يراجع معاك التحسينات دي؟',
      };
    } else if (totalScore >= 50) {
      tier = {
        class: 'tier-warn',
        badge: 'يحتاج تعديل قبل التقديم',
        color: '#d97706',
        title: 'الـ CV فيه أخطاء واضحة ممكن تقلل فرص قبولك',
        desc: 'قبل ما تبعت النسخة دي للشركات، عالج النقاط الموضّحة بأماكنها تحت أو ابعت التقرير مباشرة لأ. محمود.',
        urgent: true,
        referralLabel: 'ننصحك بالتعديل الآن',
        referralTitle: 'الـ CV محتاج تظبيط عشان يعدي الـ ATS — ابعت التقرير لأ. محمود',
      };
    } else {
      tier = {
        class: 'tier-bad',
        badge: 'يحتاج مراجعة وتحسين',
        color: '#dc2626',
        title: 'السيرة الذاتية تحتاج إلى تحسينات أساسية',
        desc: 'رُصدت مشكلات قد تؤثر في قراءة السيرة أو وضوحها. أصلحها قبل التقديم، مع العلم أن قرار الفرز يعتمد على نظام الشركة ومتطلبات الوظيفة.',
        urgent: true,
        referralLabel: 'مساعدة سريعة موصى بها',
        referralTitle: 'متقلقش! ابعت التقرير المفصل لأ. محمود إبراهيم وهيساعدك تعدله',
      };
    }

    const severityRank = { critical: 0, warning: 1, pass: 2 };
    const findings = checks
      .filter((check) => check.finding)
      .map((check) => ({
        ...check.finding,
        delta: check.delta,
        category: CATEGORIES[check.category].label,
      }))
      .sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || b.delta - a.delta);

    const topActions = findings
      .filter((finding) => finding.delta > 0)
      .sort((a, b) => b.delta - a.delta)
      .slice(0, 3);

    return {
      score: totalScore,
      tier,
      wordCount,
      pageCount,
      multiColumnPages,
      textIntegrity,
      isMostlyArabic,
      languageLabel: isMostlyArabic ? 'عربي' : 'إنجليزي',
      fileName: fileName || PASTED_LABEL,
      userName: userName || '',
      targetRole: targetRole || '',
      emailFound: emailMatch ? emailMatch[0] : 'غير موجود',
      phoneFound: phoneMatch ? phoneMatch[0].trim() : 'غير موجود',
      categories,
      keywordData,
      findings,
      topActions,
      counts: {
        all: findings.length,
        critical: findings.filter((finding) => finding.severity === 'critical').length,
        warning: findings.filter((finding) => finding.severity === 'warning').length,
        pass: findings.filter((finding) => finding.severity === 'pass').length,
      },
    };
  }

  /* ==========================================================================
     9. Report text and rendering
     ========================================================================== */

  function buildWhatsAppMessage(report) {
    const lines = [
      `أهلاً ${CONSULTANT_NAME}`,
      'حاولت أفحص الـ CV بتاعي على موقع *مسار CV* وده التقرير الكامل عشان يسهل عليك مراجعته:',
      '',
      '*بيانات الفحص:*',
    ];
    if (report.userName) lines.push(`• الاسم: ${report.userName}`);
    if (report.targetRole) lines.push(`• الوظيفة المستهدفة: ${report.targetRole}`);
    lines.push(`• الملف: ${report.fileName} (${report.wordCount} كلمة · ${report.languageLabel}${report.pageCount ? ` · ${report.pageCount} ص` : ''})`);
    lines.push(`• التقييم النهائي: *${report.score}/100* — ${report.tier.badge}`);

    lines.push('');
    lines.push('*توزيع الدرجات:*');
    for (const category of report.categories) {
      lines.push(`• ${category.label}: ${category.score}/${category.max}`);
    }

    const issues = report.findings.filter((finding) => finding.severity === 'critical' || finding.severity === 'warning').slice(0, 6);
    if (issues.length) {
      lines.push('');
      lines.push('*أماكن الأخطاء والملاحظات:*');
      issues.forEach((finding, index) => {
        const tag = finding.severity === 'critical' ? 'خطأ مهم' : 'تحسين';
        lines.push(`${index + 1}) [${tag}] *[${finding.location}]* ${finding.title}`);
        if (finding.quote) lines.push(`   «${truncate(finding.quote, 55)}»`);
      });
    }

    if (report.keywordData?.mode === 'jd' && report.keywordData.missing.length) {
      lines.push('');
      lines.push(`*كلمات ناقصة من الإعلان (${report.keywordData.matchPercent}% تطابق):*`);
      lines.push(report.keywordData.missing.slice(0, 8).join('، '));
    }

    lines.push('');
    lines.push('ممكن تساعدني أعدّل الـ CV وأخليه متوافق مع الـ ATS؟ (هبعتلك الملف هنا في الشات).');

    let message = lines.join('\n');
    if (message.length > 1650) message = `${message.slice(0, 1600)}…\n\n(هبعتلك ملف الـ CV هنا للمراجعة)`;
    return message;
  }

  function updateWhatsAppHref(message) {
    $('whatsappCta').href = `https://wa.me/${WHATSAPP_INTL}?text=${encodeURIComponent(message)}`;
  }

  function animateScore(target, color) {
    const arc = $('scoreGaugeArc');
    const numberEl = $('scoreValue');
    const circumference = 477.52;
    arc.style.stroke = color;
    arc.style.strokeDashoffset = circumference;
    requestAnimationFrame(() => {
      arc.style.strokeDashoffset = circumference - (target / 100) * circumference;
    });

    const start = performance.now();
    const duration = 900;
    const step = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      numberEl.textContent = Math.round(eased * target);
      if (progress < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* Bidi isolation: in RTL text a Latin/number run or a parenthesised number
     can split across lines and flip its sign, e.g. "(1" / "فقط)" or "4-".
     Wrapping each run in <bdi class="nb"> keeps it whole and correctly ordered. */
  const BIDI_RUN = /\(([^()]{0,48}?\d[^()]{0,48}?)\)|(\d+(?:[.,]\d+)?(?:\s*[\u2013\u2014-]\s*\d+(?:[.,]\d+)?)?%?)/g;

  function isolateBidiNumbers(root) {
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    const targets = [];
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (!node.nodeValue || !/\d/.test(node.nodeValue)) continue;
      if (node.parentElement && node.parentElement.closest('bdi, script, style, [dir="ltr"], .finding-quote')) continue;
      targets.push(node);
    }
    targets.forEach((node) => {
      const text = node.nodeValue;
      BIDI_RUN.lastIndex = 0;
      if (!BIDI_RUN.test(text)) return;
      BIDI_RUN.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0;
      let match;
      while ((match = BIDI_RUN.exec(text))) {
        if (match.index > last) frag.appendChild(document.createTextNode(text.slice(last, match.index)));
        const unit = document.createElement('bdi');
        unit.className = 'nb';
        if (match[1] !== undefined) {
          unit.textContent = `(${match[1]})`;
        } else {
          unit.setAttribute('dir', 'ltr');
          unit.textContent = match[2];
        }
        frag.appendChild(unit);
        last = match.index + match[0].length;
      }
      if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
      if (node.parentNode) node.parentNode.replaceChild(frag, node);
    });
  }

  const SEVERITY_ICONS = {
    critical: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>`,
    warning: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z"/></svg>`,
    pass: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5L20 7"/></svg>`,
  };

  function renderFindings(filter) {
    const list = $('findingsList');
    const items = filter === 'all'
      ? state.lastReport.findings
      : state.lastReport.findings.filter((finding) => finding.severity === filter);

    if (!items.length) {
      list.innerHTML = '<li class="finding-item pass"><div class="finding-body"><strong>لا توجد عناصر في هذا التصنيف</strong><p>جرّب اختيار تبويب آخر لعرض باقي التفاصيل.</p></div></li>';
      return;
    }

    list.innerHTML = items.map((item) => {
      const badge = item.delta > 0
        ? `<span class="pts-badge${item.severity === 'critical' ? '' : ' warn'}">تأثير: <bdi dir="ltr">\u2212${item.delta}</bdi> نقطة</span>`
        : '';
      const quote = item.quote
        ? `<div class="finding-quote" dir="auto">${escapeHtml(item.quote)}</div>`
        : '';
      const fix = item.fix
        ? `<div class="finding-fix"><strong>الحل المقترح:</strong> ${escapeHtml(item.fix)}</div>`
        : '';

      return `
        <li class="finding-item ${item.severity}">
          <span class="finding-icon" aria-hidden="true">${SEVERITY_ICONS[item.severity]}</span>
          <div class="finding-body">
            <div class="finding-meta-row">
              <span class="loc-badge">📍 ${escapeHtml(item.location)}</span>
              ${badge}
            </div>
            <strong>${escapeHtml(item.title)}</strong>
            <p>${escapeHtml(item.detail)}</p>
            ${quote}
            ${fix}
            <span class="finding-cat">${escapeHtml(item.category)}</span>
          </div>
        </li>
      `;
    }).join('');
    isolateBidiNumbers(list);
  }

  function renderReport(report) {
    state.lastReport = report;
    state.activeFilter = 'all';

    // Arabic PDF text integrity banner
    const intBanner = $('textIntegrityBanner');
    const fixBtn = $('fixReversedBtn');
    if (intBanner && fixBtn) {
      if (report.textIntegrity) {
        $('integrityTitle').textContent = report.textIntegrity.title;
        $('integrityDesc').textContent = report.textIntegrity.desc;
        fixBtn.classList.toggle('hidden', report.textIntegrity.issue !== 'reversed');
        intBanner.classList.remove('hidden');
      } else {
        intBanner.classList.add('hidden');
      }
    }

    $('analyzedFileLabel').textContent = report.fileName === PASTED_LABEL
      ? 'تقرير فحص النص الملصوق'
      : `تقرير فحص الملف: ${report.fileName}`;

    const badge = $('tierBadge');
    badge.className = `tier-badge ${report.tier.class}`;
    badge.textContent = report.tier.badge;
    $('verdictTitle').textContent = report.tier.title;
    $('verdictDesc').textContent = report.tier.desc;

    const stats = [
      `الكلمات: ${report.wordCount}`,
      `اللغة: ${report.languageLabel}`,
      `أخطاء مهمة: ${report.counts.critical}`,
      `تحسينات: ${report.counts.warning}`,
      `نقاط قوة: ${report.counts.pass}`,
    ];
    if (report.pageCount) stats.unshift(`الصفحات: ${report.pageCount}`);
    $('quickStats').innerHTML = stats.map((stat) => `<span class="stat-chip">${escapeHtml(stat)}</span>`).join('');
    isolateBidiNumbers($('quickStats'));

    const planCard = $('actionPlanCard');
    if (report.topActions.length) {
      planCard.classList.remove('hidden');
      $('actionPlanList').innerHTML = report.topActions
        .map((action) => `<li><strong>[${escapeHtml(action.location)}]</strong> ${escapeHtml(action.title)}${action.fix ? ` — ${escapeHtml(action.fix)}` : ''}</li>`)
        .join('');
      isolateBidiNumbers($('actionPlanList'));
    } else {
      planCard.classList.add('hidden');
      $('actionPlanList').innerHTML = '';
    }

    const referralCard = $('referralCard');
    referralCard.classList.toggle('urgent', report.tier.urgent);
    $('referralLabel').textContent = report.tier.referralLabel;
    $('referralTitle').textContent = report.tier.referralTitle;
    const message = buildWhatsAppMessage(report);
    $('waMessageEditor').value = message;
    updateWhatsAppHref(message);

    $('breakdownGrid').innerHTML = report.categories.map((category) => {
      const percent = Math.round((category.score / category.max) * 100);
      const barClass = percent >= 75 ? 'bar-good' : percent >= 48 ? 'bar-warn' : 'bar-bad';
      return `
        <div class="cat-item">
          <div class="cat-item-head">
            <strong>${escapeHtml(category.label)}</strong>
            <span dir="ltr">${category.score} / ${category.max}</span>
          </div>
          <div class="bar-track"><span class="${barClass}" data-width="${percent}%"></span></div>
          <p class="cat-desc">${escapeHtml(category.desc)}</p>
        </div>
      `;
    }).join('');
    isolateBidiNumbers($('breakdownGrid'));

    const keywordsPanel = $('keywordsPanel');
    const keywords = report.keywordData;
    if (keywords && (keywords.found.length || keywords.missing.length)) {
      keywordsPanel.classList.remove('hidden');
      if (keywords.mode === 'jd') {
        $('keywordsTitle').textContent = 'مطابقة الكلمات المفتاحية مع وصف الوظيفة';
        $('keywordsMatchBadge').innerHTML = `تطابق <bdi dir="ltr">${keywords.matchPercent}%</bdi>`;
        $('keywordsSubtitle').textContent = 'الكلمات المستخرجة من إعلان الوظيفة مقارنةً بمحتوى سيرتك الذاتية.';
      } else {
        $('keywordsTitle').textContent = 'المهارات والكلمات المفتاحية المكتشفة';
        $('keywordsMatchBadge').innerHTML = `<bdi class="nb">${keywords.found.length}</bdi> مهارة مرصودة`;
        $('keywordsSubtitle').textContent = 'لم تُضف وصفاً للوظيفة، لذا فحصنا المهارات العامة. أضف إعلان الوظيفة من الأعلى لمقارنة مخصصة.';
      }

      $('foundKeywordsList').innerHTML = keywords.found.length
        ? keywords.found.map((keyword) => `<span class="kw-chip kw-found">${escapeHtml(keyword)}</span>`).join('')
        : '<span class="kw-empty">لم يتم رصد كلمات مطابقة بعد.</span>';

      const missingColumn = $('missingKeywordsList').parentElement;
      if (keywords.mode === 'jd') {
        missingColumn.classList.remove('hidden');
        $('missingKeywordsList').innerHTML = keywords.missing.length
          ? keywords.missing.map((keyword) => `<span class="kw-chip kw-missing">${escapeHtml(keyword)}</span>`).join('')
          : '<span class="kw-empty">ممتاز! غطيت جميع الكلمات الرئيسية.</span>';
      } else {
        missingColumn.classList.add('hidden');
        $('missingKeywordsList').innerHTML = '';
      }
    } else {
      keywordsPanel.classList.add('hidden');
    }

    $('countAll').textContent = report.counts.all;
    $('countCritical').textContent = report.counts.critical;
    $('countWarning').textContent = report.counts.warning;
    $('countPass').textContent = report.counts.pass;
    document.querySelectorAll('.f-tab').forEach((tab) => {
      const isAll = tab.dataset.filter === 'all';
      tab.classList.toggle('active', isAll);
      tab.setAttribute('aria-selected', String(isAll));
    });
    renderFindings('all');

    const section = $('resultsSection');
    section.classList.remove('hidden');
    const denom = $('scoreDenom');
    if (denom) denom.hidden = false;
    animateScore(report.score, report.tier.color);
    requestAnimationFrame(() => {
      document.querySelectorAll('#breakdownGrid .bar-track > span').forEach((bar) => {
        bar.style.width = bar.dataset.width;
      });
    });

    section.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /* ==========================================================================
     10. Screen state: mode, file, samples
     ========================================================================== */

  const state = {
    mode: 'upload',
    selectedFile: null,
    lastReport: null,
    lastInputContext: null,
    activeFilter: 'all',
    sample: null,
  };

  function openJdPanel(open) {
    $('jdPanel').classList.toggle('hidden', !open);
    $('toggleJdBtn').setAttribute('aria-expanded', String(open));
  }

  /* Removes only what the sample itself put in the form. If the visitor edited
     a field, that value is theirs and stays. */
  function clearSample() {
    const sample = state.sample;
    if (!sample) return;

    const fields = [
      ['userName', sample.fields.userName],
      ['targetRole', sample.fields.targetRole],
      ['jobDescInput', sample.fields.jobDescription],
    ];
    for (const [id, injected] of fields) {
      const field = $(id);
      if (field && injected && field.value === injected) field.value = '';
    }

    const textarea = $('cvTextInput');
    if (textarea && textarea.value === sample.text) textarea.value = '';

    state.sample = null;
    if (!$('jobDescInput').value.trim()) openJdPanel(false);
  }

  function setMode(mode) {
    clearSample();
    state.mode = mode;
    $('tabUpload').classList.toggle('active', mode === 'upload');
    $('tabUpload').setAttribute('aria-selected', String(mode === 'upload'));
    $('tabPaste').classList.toggle('active', mode === 'paste');
    $('tabPaste').setAttribute('aria-selected', String(mode === 'paste'));
    $('panelUpload').classList.toggle('hidden', mode !== 'upload');
    $('panelPaste').classList.toggle('hidden', mode !== 'paste');
    hideError();
  }

  function clearSelectedFile() {
    state.selectedFile = null;
    $('cvFile').value = '';
    $('selectedFileCard').classList.add('hidden');
  }

  function setSelectedFile(file) {
    hideError();
    if (!file) return;

    if (file.size > MAX_FILE_BYTES) {
      showError('حجم الملف أكبر من 10 ميجابايت. يرجى رفع نسخة أخف.');
      return;
    }

    const ext = file.name.split('.').pop().toLowerCase();
    const isImage = IMAGE_EXTS.includes(ext);
    if (!['pdf', 'docx', 'txt', 'md'].includes(ext) && !isImage) {
      showError('صيغة الملف غير مدعومة. اختر ملف PDF أو DOCX أو TXT أو صورة (JPG / PNG).');
      return;
    }

    // A real CV replaces anything a sample had put in the form.
    setMode('upload');
    state.selectedFile = file;
    $('selectedFileExt').textContent = ext === 'jpeg' ? 'JPG' : ext.toUpperCase();
    $('selectedFileName').textContent = file.name;
    $('selectedFileSize').textContent = formatBytes(file.size);
    $('selectedFileCard').classList.remove('hidden');

    if (ext === 'pdf') ensurePdfjs().catch(() => {});
    else if (ext === 'docx') ensureMammoth().catch(() => {});
  }

  function applySample(key) {
    const sample = SAMPLES[key];
    if (!sample) return;

    hideError();
    clearSelectedFile();
    setMode('paste');

    $('cvTextInput').value = sample.text;
    $('userName').value = sample.name;
    $('targetRole').value = sample.role;
    $('jobDescInput').value = sample.jd;
    openJdPanel(true);

    state.sample = {
      key,
      text: sample.text,
      fields: {
        userName: sample.name,
        targetRole: sample.role,
        jobDescription: sample.jd,
      },
    };

    $('analyzer').scrollIntoView({ behavior: 'smooth', block: 'start' });

    return runScanAnimation(Promise.resolve(analyze({
      rawText: sample.text,
      fileName: sample.fileName,
      targetRole: sample.role,
      jobDescription: sample.jd,
      userName: sample.name,
      pageCount: 1,
      multiColumnPages: 0,
    }))).then(renderReport);
  }

  /* ==========================================================================
     11. Walkthrough player
     ========================================================================== */

  function initWalkthrough() {
    const scenes = [...document.querySelectorAll('.scene')];
    const segments = [...document.querySelectorAll('.pt-seg')];
    const playPauseBtn = $('playPauseBtn');
    const playIcon = $('playIcon');
    const pauseIcon = $('pauseIcon');
    const timerLabel = $('playerTimer');
    if (!scenes.length || !playPauseBtn) return;

    const DURATION_MS = 5000;
    let current = 0;
    let playing = true;
    let elapsed = 0;
    let lastTick = performance.now();

    function renderScene(index, progressPercent = 0) {
      current = (index + scenes.length) % scenes.length;
      scenes.forEach((scene, i) => scene.classList.toggle('active', i === current));
      segments.forEach((segment, i) => {
        segment.classList.toggle('active', i === current);
        segment.classList.toggle('done', i < current);
        const bar = segment.querySelector('span');
        if (i === current) bar.style.width = `${Math.min(100, progressPercent)}%`;
        else if (i > current) bar.style.width = '0%';
      });
      timerLabel.textContent = `${current + 1} / ${scenes.length}`;
    }

    function setPlaying(next) {
      playing = next;
      playIcon.classList.toggle('hidden', playing);
      pauseIcon.classList.toggle('hidden', !playing);
      if (playing) lastTick = performance.now();
    }

    function tick() {
      if (!playing || document.hidden) {
        lastTick = performance.now();
        return;
      }
      const now = performance.now();
      elapsed += now - lastTick;
      lastTick = now;
      if (elapsed >= DURATION_MS) {
        elapsed = 0;
        renderScene(current + 1, 0);
      } else {
        segments[current].querySelector('span').style.width = `${(elapsed / DURATION_MS) * 100}%`;
      }
    }

    playPauseBtn.addEventListener('click', () => setPlaying(!playing));
    segments.forEach((segment) => {
      segment.addEventListener('click', () => {
        elapsed = 0;
        renderScene(Number(segment.dataset.goto), 0);
        setPlaying(true);
      });
    });

    const watchBtn = $('watchGuideBtn');
    if (watchBtn) {
      watchBtn.addEventListener('click', () => {
        elapsed = 0;
        renderScene(0, 0);
        setPlaying(true);
        $('walkthrough').scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    }

    renderScene(0, 0);
    setPlaying(true);
    setInterval(tick, 150);
  }

  /* ==========================================================================
     12. Scan animation
     ========================================================================== */

  async function runScanAnimation(workPromise, liveProgress) {
    const form = $('analyzerForm');
    const scan = $('scanningState');
    const bar = $('scanProgressFill');
    const stepText = $('scanStepText');

    form.classList.add('hidden');
    scan.classList.remove('hidden');
    $('scanHint').classList.toggle('hidden', !liveProgress);
    bar.style.width = '18%';
    stepText.textContent = 'استخراج النص وفحص الأعمدة وقابلية القراءة للـ ATS...';

    // قراءة صورة بتاخد وقت، فبنعرض النسبة الحقيقية بدل شريط تقريبي.
    const first = liveProgress ? null : setTimeout(() => {
      bar.style.width = '52%';
      stepText.textContent = 'تحديد الأقسام والسطور وفحص بيانات التواصل...';
    }, 450);

    const second = liveProgress ? null : setTimeout(() => {
      bar.style.width = '84%';
      stepText.textContent = 'تحليل الإنجازات والأخطاء اللغوية ومطابقة الكلمات...';
    }, 920);

    try {
      const [result] = await Promise.all([
        workPromise,
        new Promise((resolve) => setTimeout(resolve, 1350)),
      ]);
      bar.style.width = '100%';
      clearTimeout(first);
      clearTimeout(second);
      return result;
    } catch (error) {
      clearTimeout(first);
      clearTimeout(second);
      throw error;
    } finally {
      scan.classList.add('hidden');
      $('scanHint').classList.add('hidden');
      form.classList.remove('hidden');
      bar.style.width = '0%';
    }
  }
  /* ==========================================================================
     13. Events
     ========================================================================== */

  $('tabUpload').addEventListener('click', () => setMode('upload'));
  $('tabPaste').addEventListener('click', () => setMode('paste'));

  const dropzone = $('dropzone');
  dropzone.addEventListener('click', () => $('cvFile').click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      $('cvFile').click();
    }
  });

  $('cvFile').addEventListener('change', (event) => {
    if (event.target.files?.[0]) setSelectedFile(event.target.files[0]);
  });

  ['dragenter', 'dragover'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('drag-over');
    });
  });

  dropzone.addEventListener('drop', (event) => {
    const file = event.dataTransfer?.files?.[0];
    if (file) setSelectedFile(file);
  });

  $('removeFileBtn').addEventListener('click', clearSelectedFile);

  $('toggleJdBtn').addEventListener('click', () => {
    openJdPanel($('jdPanel').classList.contains('hidden'));
  });

  document.querySelectorAll('.sample-link').forEach((button) => {
    button.addEventListener('click', () => applySample(button.dataset.sample));
  });

  $('analyzerForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    hideError();

    const userName = $('userName').value.trim();
    const targetRole = $('targetRole').value.trim();
    const jobDescription = $('jobDescInput').value.trim();

    if (state.mode === 'upload' && !state.selectedFile) {
      showError('من فضلك اختر ملف الـ CV أولاً، أو استخدم تبويب "لصق النص مباشرة".');
      return;
    }
    if (state.mode === 'paste' && $('cvTextInput').value.trim().length < 25) {
      showError('من فضلك الصق محتوى السيرة الذاتية (25 حرفاً على الأقل) لبدء التحليل.');
      return;
    }

    const scanBar = $('scanProgressFill');
    const scanText = $('scanStepText');
    const onImageProgress = (percent, label) => {
      const value = Math.max(4, Math.min(97, Math.round(percent)));
      scanBar.style.width = `${value}%`;
      scanText.textContent = `${label} ${value}%`;
    };
    const isImageUpload = state.mode === 'upload'
      && state.selectedFile
      && IMAGE_EXTS.includes(state.selectedFile.name.split('.').pop().toLowerCase());

    try {
      const report = await runScanAnimation((async () => {
        let rawText = '';
        let fileName = PASTED_LABEL;
        let pageCount = null;
        let multiColumnPages = 0;

        if (state.mode === 'upload') {
          fileName = state.selectedFile.name;
          const extracted = await extractTextFromFile(
            state.selectedFile,
            isImageUpload ? onImageProgress : null,
          );
          rawText = extracted.text;
          pageCount = extracted.pageCount;
          multiColumnPages = extracted.multiColumnPages || 0;
          if (!rawText || rawText.replace(/\s/g, '').length < 25) {
            throw new Error('لم نتمكن من استخراج نص كافٍ من الملف. قد يكون PDF عبارة عن صور ممسوحة ضوئياً أو محمياً. جرّب نسخة PDF نصية أو الصق محتوى السيرة مباشرة.');
          }
        } else {
          rawText = $('cvTextInput').value;
        }

        const ctx = {
          rawText,
          fileName,
          targetRole,
          jobDescription,
          userName,
          pageCount,
          multiColumnPages,
          isPasted: state.mode === 'paste',
        };
        state.lastInputContext = ctx;
        return analyze(ctx);
      })(), isImageUpload ? onImageProgress : null);
      renderReport(report);
      sendHit('a');
    } catch (error) {
      showError(error?.message || 'حدث خطأ أثناء قراءة الملف. جرّب لصق النص مباشرة أو رفع نسخة أخرى.');
    }
  });

  document.querySelectorAll('.f-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      if (!state.lastReport) return;
      state.activeFilter = tab.dataset.filter;
      document.querySelectorAll('.f-tab').forEach((other) => {
        const active = other === tab;
        other.classList.toggle('active', active);
        other.setAttribute('aria-selected', String(active));
      });
      renderFindings(state.activeFilter);
    });
  });

  $('toggleWaPreviewBtn').addEventListener('click', () => {
    $('waPreviewBox').classList.toggle('hidden');
  });

  $('waMessageEditor').addEventListener('input', (event) => {
    updateWhatsAppHref(event.target.value);
  });

  $('copyPhoneBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(WHATSAPP_LOCAL);
      showToast(`تم نسخ رقم أ. محمود: ${WHATSAPP_LOCAL}`);
    } catch {
      showToast(`الرقم: ${WHATSAPP_LOCAL}`);
    }
  });

  $('copyReportBtn').addEventListener('click', async () => {
    if (!state.lastReport) return;
    try {
      await navigator.clipboard.writeText(buildWhatsAppMessage(state.lastReport));
      showToast('تم نسخ التقرير الكامل بنجاح');
    } catch {
      showToast('تعذر النسخ التلقائي — افتح معاينة التقرير وانسخه');
    }
  });

  $('fixReversedBtn').addEventListener('click', () => {
    const ctx = state.lastInputContext;
    if (!ctx) return;
    const fixedCtx = { ...ctx, rawText: reverseArabicRuns(ctx.rawText) };
    state.lastInputContext = fixedCtx;
    renderReport(analyze(fixedCtx));
    showToast('تم عكس الحروف العربية وإعادة الفحص');
  });

  $('switchToPasteBtn').addEventListener('click', () => {
    setMode('paste');
    if (state.lastInputContext?.rawText) {
      $('cvTextInput').value = state.lastInputContext.rawText;
    }
    $('analyzer').scrollIntoView({ behavior: 'smooth', block: 'start' });
    $('cvTextInput').focus();
  });

  $('resetBtn').addEventListener('click', () => {
    $('resultsSection').classList.add('hidden');
    const intBanner = $('textIntegrityBanner');
    if (intBanner) intBanner.classList.add('hidden');
    state.lastInputContext = null;
    clearSelectedFile();
    clearSample();
    hideError();
    setMode('upload');
    $('analyzer').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  /* ==========================================================================
     14. Boot
     ========================================================================== */


  /* Every WhatsApp button counts, including the referral link whose href is
     rewritten after a report. Capture phase so nothing can swallow the click,
     and the link is never held up: the request is sent, not awaited. */
  document.addEventListener('click', (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (!target.closest('a[href*="wa.me"]')) return;
    sendHit('w');
  }, true);

  mountStats();
  sendHit('v');
  initWalkthrough();
})();
