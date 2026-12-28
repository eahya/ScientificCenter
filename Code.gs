/**
 * ============================================================
 * Code.gs — نقطة الدخول الرئيسية وتوجيه الصفحات والإعدادات العامة
 * ============================================================
 */

/**
 * إعدادات المحتوى القابلة للتعديل بسهولة من مكان واحد.
 * استبدل النصوص ورابط الصورة والأرقام التجريبية وبيانات التواصل قبل النشر الفعلي.
 */
const CENTER_PUBLIC_CONFIG = {
  centerName: 'المركز العلمي للذكاء الاصطناعي وتحليل البيانات',
  supervisorName: 'د. شهد الكرتي',
  supervisorTitle: 'إشراف علمي وأكاديمي — [تخصص أو صفة أكاديمية قابلة للتعديل]',
  heroTagline: 'نحو بحث علمي تطبيقي يقود التحول الرقمي وصناعة القرار الذكي',
  heroDescription:
    'منصة أكاديمية متخصصة في تطبيقات الذكاء الاصطناعي وتحليل البيانات، تهدف إلى دعم الباحثين والطلاب بمناهج عملية ومشاريع تطبيقية مبنية على أسس علمية حديثة.',
  // ضع رابط صورة رسمية مرخصة للدكتورة شهد الكرتي هنا، أو اتركه فارغًا لعرض إطار أكاديمي أنيق قابل للاستبدال
  supervisorPhotoUrl: '',
  // صور اختيارية مرخصة للأقسام العلمية (اتركها فارغة لاستخدام رسوم تفاعلية مدمجة)
  aiVisualUrl: '',
  dataVisualUrl: '',
  researchVisualUrl: '',
  // نصوص قسم من نحن (بدون اختراع شهادات أو إنجازات)
  aboutBio:
    'يُعنى هذا القسم بعرض السيرة الأكاديمية المختصرة للدكتورة شهد الكرتي وخبراتها العلمية في مجالات الذكاء الاصطناعي التطبيقي وتحليل البيانات. [يمكنك تحديث هذا النص بالمؤهلات والدرجات العلمية والاهتمامات البحثية المعتمدة].',
  missionText:
    'تمكين الدارسين والباحثين من توظيف أدوات تحليل البيانات والذكاء الاصطناعي التطبيقي لحل مشكلات واقعية بأسلوب منهجي ودقيق.',
  visionText:
    'بناء بيئة علمية عربية رائدة تجمع بين الرصانة الأكاديمية والتطبيق العملي في علوم البيانات والتعلم الآلي.',
  // أرقام تجريبية موضحة للتجربة فقط — استبدلها بالبيانات الحقيقية للمركز
  stats: [
    { key: 'projects', label: 'مشروع تطبيقي (تجريبي)', value: 24, suffix: '+' },
    { key: 'learners', label: 'متدرب وباحث (تجريبي)', value: 180, suffix: '+' },
    { key: 'workshops', label: 'ورشة عمل علمية (تجريبي)', value: 12, suffix: '' },
    { key: 'tracks', label: 'مسارات تخصصية رئيسية', value: 4, suffix: '' }
  ],
  // بيانات التواصل (اتركها فارغة حتى تضيف البيانات الرسمية)
  contactEmail: '',    // مثال: 'info@example.com'
  contactWhatsapp: '', // مثال: '201000000000' بدون علامة + أو مسافات
  copyrightYear: new Date().getFullYear()
};

/**
 * نقطة الدخول لطلبات HTTP GET عبر Web App.
 * الصفحات المتاحة: ?page=login | ?page=signup | ?page=center
 */
function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  const requestedPage = String(params.page || 'login').toLowerCase().trim();

  let templateName = 'Login';
  let pageTitle = 'تسجيل الدخول | ' + CENTER_PUBLIC_CONFIG.centerName;

  if (requestedPage === 'signup') {
    templateName = 'Signup';
    pageTitle = 'إنشاء حساب جديد | ' + CENTER_PUBLIC_CONFIG.centerName;
  } else if (requestedPage === 'center') {
    templateName = 'Center';
    pageTitle = CENTER_PUBLIC_CONFIG.centerName + ' | ' + CENTER_PUBLIC_CONFIG.supervisorName;
  }

  const template = HtmlService.createTemplateFromFile(templateName);
  template.baseUrl = getWebAppUrl_();
  template.activePage = requestedPage === 'signup' || requestedPage === 'center' ? requestedPage : 'login';
  template.publicConfig = CENTER_PUBLIC_CONFIG;

  return template
    .evaluate()
    .setTitle(pageTitle)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * دالة مساعدة لتضمين ملفات HTML الجزئية (Styles / Scripts).
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * إرجاع رابط Web App المنشور للتنقل بين الصفحات.
 */
function getWebAppUrl_() {
  try {
    return ScriptApp.getService().getUrl() || '';
  } catch (err) {
    return '';
  }
}

/**
 * إرجاع إعدادات المركز العامة للواجهة عند الحاجة.
 */
function getPublicCenterConfig() {
  return CENTER_PUBLIC_CONFIG;
}
