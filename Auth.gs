/**
 * ============================================================
 * Auth.gs — المصادقة، التشفير/الاشتقاق الآمن PBKDF2-HMAC-SHA256،
 * الجلسات المحددة الصلاحية، والحماية من المحاولات المتكررة
 * ============================================================
 */

const AUTH_CONFIG = {
  PBKDF2_ITERATIONS: 3000,
  SALT_BYTES: 16,
  SESSION_TTL_HOURS: 24,
  MAX_LOGIN_ATTEMPTS: 5,
  LOCKOUT_SECONDS: 900, // 15 دقيقة
  MIN_PASSWORD_LENGTH: 8
};

/* ---------- دوال التشفير واشتقاق المفاتيح ---------- */

function toSignedByte_(n) {
  return (n << 24) >> 24;
}

function bytesToHex_(bytes) {
  let hex = '';
  for (let i = 0; i < bytes.length; i++) {
    const v = bytes[i] & 0xff;
    hex += (v < 16 ? '0' : '') + v.toString(16);
  }
  return hex;
}

function hexToSignedBytes_(hex) {
  const clean = String(hex || '').replace(/[^0-9a-fA-F]/g, '');
  const bytes = [];
  for (let i = 0; i < clean.length; i += 2) {
    const val = parseInt(clean.substr(i, 2), 16);
    bytes.push(toSignedByte_(val));
  }
  return bytes;
}

/**
 * توليد بايتات عشوائية/شبه عشوائية قوية نسبيًا ضمن حدود بيئة Apps Script.
 */
function generateRandomHex_(byteLength) {
  let raw = '';
  const chunks = Math.ceil(byteLength / 32) + 1;
  for (let i = 0; i < chunks; i++) {
    raw += Utilities.getUuid() + '|' + Date.now() + '|' + Math.random() + '|';
  }
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, raw, Utilities.Charset.UTF_8);
  return bytesToHex_(digest).slice(0, byteLength * 2);
}

/**
 * تجزئة SHA-256 لنص (تُستخدم لتخزين TokenHash للجلسات فقط، وليس لكلمات المرور).
 */
function sha256Hex_(input) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input || ''),
    Utilities.Charset.UTF_8
  );
  return bytesToHex_(bytes);
}

/**
 * مقارنة زمنية ثابتة لتقليل مخاطر هجمات التوقيت (Timing Attacks).
 */
function constantTimeEqual_(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  const maxLen = Math.max(strA.length, strB.length);
  let diff = strA.length ^ strB.length;

  for (let i = 0; i < maxLen; i++) {
    const charA = i < strA.length ? strA.charCodeAt(i) : 0;
    const charB = i < strB.length ? strB.charCodeAt(i) : 0;
    diff |= (charA ^ charB);
  }
  return diff === 0;
}

/**
 * اشتقاق كلمة المرور باستخدام PBKDF2-HMAC-SHA256 (كتلة واحدة 32 بايت / RFC 2898).
 */
function derivePasswordHash_(password, saltHex, iterations) {
  const iter = Math.max(1000, parseInt(iterations, 10) || AUTH_CONFIG.PBKDF2_ITERATIONS);
  const passwordBytes = Utilities.newBlob(String(password)).getBytes();
  const saltBytes = hexToSignedBytes_(saltHex);

  const blockInput = saltBytes.concat([0, 0, 0, 1]);
  let u = Utilities.computeHmacSha256Signature(blockInput, passwordBytes);
  const t = u.slice();

  for (let i = 1; i < iter; i++) {
    u = Utilities.computeHmacSha256Signature(u, passwordBytes);
    for (let j = 0; j < t.length; j++) {
      t[j] = toSignedByte_(t[j] ^ u[j]);
    }
  }

  return 'pbkdf2_sha256$' + iter + '$' + bytesToHex_(t);
}

/**
 * التحقق من مطابقة كلمة المرور للتجزئة المخزنة.
 */
function verifyPassword_(plainPassword, storedHash, saltHex) {
  const parts = String(storedHash || '').split('$');
  if (parts.length !== 3 || parts[0] !== 'pbkdf2_sha256') {
    return false;
  }
  const iterations = parseInt(parts[1], 10);
  if (!iterations || iterations < 1000) return false;

  const computed = derivePasswordHash_(plainPassword, saltHex, iterations);
  return constantTimeEqual_(computed, storedHash);
}

/* ---------- التحقق من المدخلات ---------- */

function isValidEmail_(email) {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  return re.test(email) && email.length <= 160;
}

function validatePasswordStrength_(password) {
  const p = String(password || '');
  if (p.length < AUTH_CONFIG.MIN_PASSWORD_LENGTH) {
    return { valid: false, message: 'يجب ألا تقل كلمة المرور عن 8 أحرف.' };
  }
  if (!/[a-z]/.test(p)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على حرف إنجليزي صغير على الأقل.' };
  }
  if (!/[A-Z]/.test(p)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على حرف إنجليزي كبير على الأقل.' };
  }
  if (!/[0-9]/.test(p)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على رقم واحد على الأقل.' };
  }
  if (!/[^A-Za-z0-9]/.test(p)) {
    return { valid: false, message: 'يجب أن تحتوي كلمة المرور على رمز خاص واحد على الأقل (مثل @ # $ !).' };
  }
  return { valid: true, message: '' };
}

/* ---------- الحماية من محاولات الدخول المتكررة ---------- */

function getRateLimitKey_(normalizedEmail) {
  return 'login_fail_' + sha256Hex_(normalizedEmail).slice(0, 24);
}

function checkLoginLockout_(normalizedEmail) {
  const cache = CacheService.getScriptCache();
  const key = getRateLimitKey_(normalizedEmail);
  const raw = cache.get(key);
  if (!raw) return { locked: false, attempts: 0 };

  const count = parseInt(raw, 10) || 0;
  if (count >= AUTH_CONFIG.MAX_LOGIN_ATTEMPTS) {
    return { locked: true, attempts: count };
  }
  return { locked: false, attempts: count };
}

function recordFailedLogin_(normalizedEmail) {
  const cache = CacheService.getScriptCache();
  const key = getRateLimitKey_(normalizedEmail);
  const current = parseInt(cache.get(key) || '0', 10) || 0;
  cache.put(key, String(current + 1), AUTH_CONFIG.LOCKOUT_SECONDS);
}

function clearFailedLogins_(normalizedEmail) {
  const cache = CacheService.getScriptCache();
  cache.remove(getRateLimitKey_(normalizedEmail));
}

/* ---------- الدوال الرئيسية للواجهة (google.script.run) ---------- */

function registerUser(data) {
  if (!data || typeof data !== 'object') {
    return { success: false, message: 'البيانات المرسلة غير صالحة.' };
  }

  const fullName = String(data.fullName || '').trim();
  const email = normalizeEmail_(data.email);
  const password = String(data.password || '');
  const confirmPassword = String(data.confirmPassword || '');

  if (fullName.length < 3 || fullName.length > 100) {
    return { success: false, message: 'يرجى إدخال الاسم الكامل بشكل صحيح (من 3 إلى 100 حرف).' };
  }
  if (!isValidEmail_(email)) {
    return { success: false, message: 'يرجى إدخال بريد إلكتروني صحيح.' };
  }

  const strength = validatePasswordStrength_(password);
  if (!strength.valid) {
    return { success: false, message: strength.message };
  }
  if (password !== confirmPassword) {
    return { success: false, message: 'كلمتا المرور غير متطابقتين.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(DB_CONFIG.LOCK_TIMEOUT_MS);
  } catch (err) {
    return { success: false, message: 'الخادم مشغول حاليًا، يرجى المحاولة مرة أخرى خلال لحظات.' };
  }

  try {
    const existing = findUserByEmail_(email);
    if (existing) {
      return { success: false, message: 'هذا البريد الإلكتروني مسجل مسبقًا. يمكنك تسجيل الدخول مباشرة.' };
    }

    const saltHex = generateRandomHex_(AUTH_CONFIG.SALT_BYTES);
    const passwordHash = derivePasswordHash_(password, saltHex, AUTH_CONFIG.PBKDF2_ITERATIONS);
    const nowIso = new Date().toISOString();
    const userId = 'USR-' + Utilities.getUuid();

    insertUserRow_({
      userId: userId,
      fullName: fullName,
      email: email,
      passwordHash: passwordHash,
      salt: saltHex,
      createdAt: nowIso,
      updatedAt: nowIso
    });

    return {
      success: true,
      message: 'تم إنشاء الحساب بنجاح! جارٍ تحويلك إلى صفحة تسجيل الدخول...'
    };
  } catch (err) {
    console.error('registerUser error:', err);
    return { success: false, message: 'تعذّر إنشاء الحساب حاليًا. يرجى المحاولة لاحقًا.' };
  } finally {
    lock.releaseLock();
  }
}

function loginUser(data) {
  if (!data || typeof data !== 'object') {
    return { success: false, message: 'البيانات المرسلة غير صالحة.' };
  }

  const email = normalizeEmail_(data.email);
  const password = String(data.password || '');

  if (!isValidEmail_(email) || !password) {
    return { success: false, message: 'يرجى إدخال البريد الإلكتروني وكلمة المرور بشكل صحيح.' };
  }

  const lockout = checkLoginLockout_(email);
  if (lockout.locked) {
    return {
      success: false,
      message: 'تم تعليق محاولات الدخول مؤقتًا بسبب تكرار الأخطاء. يرجى الانتظار 15 دقيقة ثم المحاولة مرة أخرى.'
    };
  }

  try {
    const user = findUserByEmail_(email);
    const invalidMsg = 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';

    if (!user || !user.passwordHash || !user.salt) {
      recordFailedLogin_(email);
      return { success: false, message: invalidMsg };
    }

    const ok = verifyPassword_(password, user.passwordHash, user.salt);
    if (!ok) {
      recordFailedLogin_(email);
      return { success: false, message: invalidMsg };
    }

    clearFailedLogins_(email);

    const rawToken = generateRandomHex_(32) + '.' + Utilities.getUuid().replace(/-/g, '');
    const tokenHash = sha256Hex_(rawToken);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + AUTH_CONFIG.SESSION_TTL_HOURS * 3600 * 1000);

    const lock = LockService.getScriptLock();
    lock.waitLock(DB_CONFIG.LOCK_TIMEOUT_MS);
    try {
      insertSessionRow_({
        sessionId: 'SES-' + Utilities.getUuid(),
        tokenHash: tokenHash,
        userId: user.userId,
        createdAt: now.toISOString(),
        expiresAt: expiresAt.toISOString(),
        revoked: false
      });
    } finally {
      lock.releaseLock();
    }

    return {
      success: true,
      message: 'تم تسجيل الدخول بنجاح! جارٍ تحويلك إلى المركز العلمي...',
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email
      }
    };
  } catch (err) {
    console.error('loginUser error:', err);
    return { success: false, message: 'حدث خطأ أثناء الاتصال بالخادم. يرجى المحاولة لاحقًا.' };
  }
}

function validateSession(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken || cleanToken.length < 24) {
    return { valid: false, message: 'لا توجد جلسة نشطة.' };
  }

  try {
    const tokenHash = sha256Hex_(cleanToken);
    const session = findSessionByTokenHash_(tokenHash);

    if (!session) {
      return { valid: false, message: 'الجلسة غير موجودة.' };
    }
    if (session.revoked) {
      return { valid: false, message: 'تم إنهاء الجلسة مسبقًا.' };
    }

    const expiresMs = Date.parse(session.expiresAt);
    if (!expiresMs || Date.now() > expiresMs) {
      return { valid: false, message: 'انتهت صلاحية الجلسة. يرجى تسجيل الدخول مجددًا.' };
    }

    const user = findUserById_(session.userId);
    if (!user) {
      return { valid: false, message: 'المستخدم غير موجود.' };
    }

    return {
      valid: true,
      expiresAt: session.expiresAt,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email
      }
    };
  } catch (err) {
    console.error('validateSession error:', err);
    return { valid: false, message: 'تعذّر التحقق من الجلسة حاليًا.' };
  }
}

function logoutUser(token) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    return { success: true, message: 'تم تسجيل الخروج.' };
  }

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(DB_CONFIG.LOCK_TIMEOUT_MS);
    const tokenHash = sha256Hex_(cleanToken);
    const session = findSessionByTokenHash_(tokenHash);
    if (session && !session.revoked) {
      markSessionRevoked_(session.rowNumber);
    }
    return { success: true, message: 'تم تسجيل الخروج وإبطال الجلسة بنجاح.' };
  } catch (err) {
    console.error('logoutUser error:', err);
    return { success: false, message: 'حدث خطأ أثناء إنهاء الجلسة.' };
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}
