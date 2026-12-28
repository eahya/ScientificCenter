/**
 * ============================================================
 * Database.gs — إدارة Google Sheets (ورقتا Users و Sessions)
 * ============================================================
 */

const DB_CONFIG = {
  SPREADSHEET_ID: '1t7OXUBhkbSkfAfAoa3CGdXKe4PRs5qx0cOINBKAyzzw',
  USERS_SHEET_NAME: 'Users',
  SESSIONS_SHEET_NAME: 'Sessions',
  USER_HEADERS: ['UserID', 'FullName', 'Email', 'PasswordHash', 'Salt', 'CreatedAt', 'UpdatedAt'],
  SESSION_HEADERS: ['SessionId', 'TokenHash', 'UserID', 'CreatedAt', 'ExpiresAt', 'Revoked'],
  LOCK_TIMEOUT_MS: 15000
};

/**
 * فتح ملف Google Sheets المحدد بالمعرّف.
 */
function getSpreadsheet_() {
  return SpreadsheetApp.openById(DB_CONFIG.SPREADSHEET_ID);
}

/**
 * تهيئة قاعدة البيانات تلقائيًا دون حذف أو استبدال أي بيانات حالية.
 * شغّل هذه الدالة مرة واحدة يدويًا من محرر Apps Script لمنح الأذونات وإنشاء الأوراق.
 */
function initializeDatabase() {
  const lock = LockService.getScriptLock();
  lock.waitLock(DB_CONFIG.LOCK_TIMEOUT_MS);

  try {
    const ss = getSpreadsheet_();
    const usersStatus = ensureSheetWithHeaders_(ss, DB_CONFIG.USERS_SHEET_NAME, DB_CONFIG.USER_HEADERS, true);
    const sessionsStatus = ensureSheetWithHeaders_(ss, DB_CONFIG.SESSIONS_SHEET_NAME, DB_CONFIG.SESSION_HEADERS, false);

    return {
      success: true,
      message: 'تمت تهيئة قاعدة البيانات بنجاح مع الحفاظ على كافة البيانات الحالية.',
      spreadsheetId: DB_CONFIG.SPREADSHEET_ID,
      sheets: {
        users: usersStatus,
        sessions: sessionsStatus
      }
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * التأكد من وجود ورقة معينة وعناوين الأعمدة دون المساس بالصفوف الموجودة.
 */
function ensureSheetWithHeaders_(ss, sheetName, requiredHeaders, isUsersSheet) {
  let sheet = ss.getSheetByName(sheetName);
  let created = false;
  let headersUpdated = false;

  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
    created = true;
  }

  const lastRow = sheet.getLastRow();
  const lastCol = sheet.getLastColumn();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, requiredHeaders.length).setValues([requiredHeaders]);
    styleHeaderRow_(sheet, requiredHeaders.length);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, sheet.getMaxRows(), requiredHeaders.length).setNumberFormat('@');
    headersUpdated = true;
  } else {
    const existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h || '').trim();
    });

    const missing = requiredHeaders.filter(function (req) {
      return existingHeaders.indexOf(req) === -1;
    });

    if (missing.length > 0) {
      sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
      styleHeaderRow_(sheet, lastCol + missing.length);
      headersUpdated = true;
    }
  }

  if (created && isUsersSheet) {
    const widths = [210, 200, 240, 320, 220, 190, 190];
    widths.forEach(function (w, idx) {
      sheet.setColumnWidth(idx + 1, w);
    });
  }

  return { name: sheetName, created: created, headersUpdated: headersUpdated };
}

/**
 * تنسيق صف العناوين في Google Sheets.
 */
function styleHeaderRow_(sheet, colCount) {
  const headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange
    .setBackground('#0b132b')
    .setFontColor('#22d3ee')
    .setFontWeight('bold')
    .setHorizontalAlignment('center')
    .setVerticalAlignment('middle');
  sheet.setRowHeight(1, 34);
}

/**
 * إرجاع ورقة مع ضمان تهيئتها مسبقًا.
 */
function getUsersSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(DB_CONFIG.USERS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() === 0) {
    ensureSheetWithHeaders_(ss, DB_CONFIG.USERS_SHEET_NAME, DB_CONFIG.USER_HEADERS, true);
    sheet = ss.getSheetByName(DB_CONFIG.USERS_SHEET_NAME);
  }
  return sheet;
}

function getSessionsSheet_() {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(DB_CONFIG.SESSIONS_SHEET_NAME);
  if (!sheet || sheet.getLastRow() === 0) {
    ensureSheetWithHeaders_(ss, DB_CONFIG.SESSIONS_SHEET_NAME, DB_CONFIG.SESSION_HEADERS, false);
    sheet = ss.getSheetByName(DB_CONFIG.SESSIONS_SHEET_NAME);
  }
  return sheet;
}

/**
 * قراءة خريطة مواقع الأعمدة حسب اسم العنوان.
 */
function getHeaderMap_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol === 0) return {};
  const headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  const map = {};
  headers.forEach(function (h, i) {
    const key = String(h || '').trim();
    if (key) map[key] = i;
  });
  return map;
}

/**
 * تطبيع البريد الإلكتروني قبل المقارنة أو التخزين.
 */
function normalizeEmail_(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * منع صيغ Google Sheets الخبيثة (Formula Injection) عند تخزين مدخلات المستخدم.
 */
function sanitizeSheetText_(value) {
  const str = String(value || '').trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    return "'" + str;
  }
  return str;
}

/**
 * البحث عن مستخدم بواسطة البريد الإلكتروني المطبّع.
 */
function findUserByEmail_(normalizedEmail) {
  const sheet = getUsersSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const headerMap = getHeaderMap_(sheet);
  const lastCol = sheet.getLastColumn();
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  const emailIdx = headerMap['Email'];
  if (emailIdx === undefined) return null;

  for (let i = 0; i < rows.length; i++) {
    const rowEmail = normalizeEmail_(rows[i][emailIdx]);
    if (rowEmail === normalizedEmail) {
      return mapUserRow_(rows[i], headerMap, i + 2);
    }
  }
  return null;
}

/**
 * البحث عن مستخدم بواسطة UserID.
 */
function findUserById_(userId) {
  const sheet = getUsersSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const headerMap = getHeaderMap_(sheet);
  const lastCol = sheet.getLastColumn();
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();

  const idIdx = headerMap['UserID'];
  if (idIdx === undefined) return null;

  for (let i = 0; i < rows.length; i++) {
    if (String(rows[i][idIdx] || '').trim() === String(userId || '').trim()) {
      return mapUserRow_(rows[i], headerMap, i + 2);
    }
  }
  return null;
}

function mapUserRow_(row, headerMap, rowNumber) {
  return {
    rowNumber: rowNumber,
    userId: String(row[headerMap['UserID']] || '').trim(),
    fullName: String(row[headerMap['FullName']] || '').trim().replace(/^'/, ''),
    email: normalizeEmail_(row[headerMap['Email']]),
    passwordHash: String(row[headerMap['PasswordHash']] || '').trim(),
    salt: String(row[headerMap['Salt']] || '').trim(),
    createdAt: formatIsoValue_(row[headerMap['CreatedAt']]),
    updatedAt: formatIsoValue_(row[headerMap['UpdatedAt']])
  };
}

function formatIsoValue_(val) {
  if (!val) return '';
  if (val instanceof Date) return val.toISOString();
  return String(val).trim();
}

/**
 * إضافة صف جديد لجدول المستخدمين حسب مواقع العناوين الفعلية.
 */
function insertUserRow_(userRecord) {
  const sheet = getUsersSheet_();
  const headerMap = getHeaderMap_(sheet);
  const lastCol = Math.max(sheet.getLastColumn(), DB_CONFIG.USER_HEADERS.length);
  const row = new Array(lastCol).fill('');

  row[headerMap['UserID']] = userRecord.userId;
  row[headerMap['FullName']] = sanitizeSheetText_(userRecord.fullName);
  row[headerMap['Email']] = userRecord.email;
  row[headerMap['PasswordHash']] = userRecord.passwordHash;
  row[headerMap['Salt']] = userRecord.salt;
  row[headerMap['CreatedAt']] = userRecord.createdAt;
  row[headerMap['UpdatedAt']] = userRecord.updatedAt;

  const targetRow = sheet.getLastRow() + 1;
  const range = sheet.getRange(targetRow, 1, 1, lastCol);
  range.setNumberFormat('@');
  range.setValues([row]);
}

/**
 * حفظ جلسة دخول جديدة (يُخزَّن TokenHash فقط وليس التوكن الأصلي).
 */
function insertSessionRow_(sessionRecord) {
  const sheet = getSessionsSheet_();
  const headerMap = getHeaderMap_(sheet);
  const lastCol = Math.max(sheet.getLastColumn(), DB_CONFIG.SESSION_HEADERS.length);
  const row = new Array(lastCol).fill('');

  row[headerMap['SessionId']] = sessionRecord.sessionId;
  row[headerMap['TokenHash']] = sessionRecord.tokenHash;
  row[headerMap['UserID']] = sessionRecord.userId;
  row[headerMap['CreatedAt']] = sessionRecord.createdAt;
  row[headerMap['ExpiresAt']] = sessionRecord.expiresAt;
  row[headerMap['Revoked']] = sessionRecord.revoked ? 'TRUE' : 'FALSE';

  const targetRow = sheet.getLastRow() + 1;
  const range = sheet.getRange(targetRow, 1, 1, lastCol);
  range.setNumberFormat('@');
  range.setValues([row]);
}

/**
 * البحث عن جلسة بواسطة TokenHash.
 */
function findSessionByTokenHash_(tokenHash) {
  const sheet = getSessionsSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;

  const headerMap = getHeaderMap_(sheet);
  const lastCol = sheet.getLastColumn();
  const rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  const hashIdx = headerMap['TokenHash'];
  if (hashIdx === undefined) return null;

  for (let i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][hashIdx] || '').trim() === tokenHash) {
      return {
        rowNumber: i + 2,
        sessionId: String(rows[i][headerMap['SessionId']] || '').trim(),
        tokenHash: tokenHash,
        userId: String(rows[i][headerMap['UserID']] || '').trim(),
        createdAt: formatIsoValue_(rows[i][headerMap['CreatedAt']]),
        expiresAt: formatIsoValue_(rows[i][headerMap['ExpiresAt']]),
        revoked: String(rows[i][headerMap['Revoked']] || '').trim().toUpperCase() === 'TRUE'
      };
    }
  }
  return null;
}

/**
 * إبطال جلسة محددة بتعيين Revoked = TRUE.
 */
function markSessionRevoked_(rowNumber) {
  const sheet = getSessionsSheet_();
  const headerMap = getHeaderMap_(sheet);
  const revokedCol = headerMap['Revoked'] + 1;
  sheet.getRange(rowNumber, revokedCol).setValue('TRUE');
}
