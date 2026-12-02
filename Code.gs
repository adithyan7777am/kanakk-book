/**
 * =====================================================================
 *  FAMILY GIFT LOOKUP — BACKEND (Google Apps Script Web App)
 * =====================================================================
 *  Reads the NEW (Abhishek Marriage) and OLD (Housewarming) sheets and
 *  returns ONE JSON array. Every record is tagged with its source:
 *
 *    eventType: "NEW"  eventLabel: "Abhishek Marriage (New)"
 *    eventType: "OLD"  eventLabel: "Housewarming (Old)"
 *
 *  Call it like:   <WEB_APP_URL>?pin=YOUR_PIN
 *  Health check:   <WEB_APP_URL>?pin=YOUR_PIN&debug=1   (shows columns found)
 *
 *  Deploy:  Deploy > New deployment > Web app
 *           Execute as: Me   |   Who has access: Anyone
 *  Update:  Deploy > Manage deployments > Edit > Version: New version
 *           (keeps the SAME URL — never make a second "New deployment")
 * =====================================================================
 */

// ----------------------------- CONFIG --------------------------------

/**
 * PIN required in the URL (?pin=....).
 * Set your real PIN HERE IN THE APPS SCRIPT EDITOR ONLY — do not commit
 * the real PIN to GitHub (the repo / website is public).
 */
var ACCESS_PIN = '2026';

/**
 * Spreadsheet IDs — copy from each Google Sheet's URL:
 *   https://docs.google.com/spreadsheets/d/<THIS_LONG_PART_IS_THE_ID>/edit#gid=0
 *
 * IMPORTANT: the file must be a real Google Sheet, not an uploaded .xlsx.
 * (Open the .xlsx in Drive > File > Save as Google Sheets, then use the
 * ID of the NEW Google Sheets copy.)
 */
var MARRIAGE_SHEET_ID     = 'PASTE_MARRIAGE_SHEET_ID_HERE';       // NEW — Abhishek Marriage
var HOUSEWARMING_SHEET_ID = 'PASTE_HOUSEWARMING_SHEET_ID_HERE';   // OLD — Housewarming

/**
 * Which tabs to read inside each spreadsheet.
 *   ['Sheet1', 'Sheet2']  -> read exactly these tabs
 *   []                    -> read EVERY tab in that spreadsheet
 *
 * Abhishek Marriage file: two tabs, "Sheet1" (≈985 names) and "Sheet2" (222 names).
 * Housewarming file:      one tab,  "Sheet1".
 */
var MARRIAGE_TAB_NAMES     = ['Sheet1', 'Sheet2'];
var HOUSEWARMING_TAB_NAMES = ['Sheet1'];

/*
 * ---- IF YOU MERGE BOTH LISTS AS TABS INSIDE ONE SPREADSHEET ----
 * Put the SAME spreadsheet ID in both constants above and list each
 * list's own tabs (rename them so they are different), e.g.
 *     var MARRIAGE_SHEET_ID      = '1AbC...xyz';
 *     var HOUSEWARMING_SHEET_ID  = '1AbC...xyz';
 *     var MARRIAGE_TAB_NAMES     = ['Marriage 1', 'Marriage 2'];
 *     var HOUSEWARMING_TAB_NAMES = ['Housewarming'];
 * Internally this does:
 *     SpreadsheetApp.openById(id).getSheetByName(tabName)
 * so nothing else needs to change. (Do NOT use [] in that case, or each
 * list would read the other list's tabs too.)
 */

/**
 * Column mapping by HEADER TEXT (case/space-insensitive), so column ORDER
 * does not matter and sheets can differ.
 *
 * Housewarming (OLD) headers:   A: PERSONS  B: RECEIVED AMOUNT  C: PAGE IDENTIFICATION
 * Abhishek Marriage (NEW):      NO header row — A: name, amount in B
 *                               (a few rows have it in C or D; handled below).
 *
 * If a tab has no recognisable header row in its first 15 rows, it is read as:
 *   column A = name, amount = first number found in columns B, C, D...
 */
var HEADER_ALIASES = {
  name:      ['PERSONS', 'PERSON', 'NAME', 'NAMES', 'PERSON NAME', 'FULL NAME'],
  houseName: ['HOUSE NAME', 'HOUSE', 'VEEDU', 'VEETTUPERU', 'FAMILY NAME'],
  place:     ['PLACE', 'ADDRESS', 'LOCATION', 'VILLAGE', 'STHALAM'],
  amount:    ['RECEIVED AMOUNT', 'AMOUNT', 'AMOUNT RECEIVED', 'RS', 'RUPEES', 'TOTAL AMOUNT'],
  notes:     ['NOTES', 'NOTE', 'REMARKS', 'REMARK', 'COMMENTS', 'PAGE IDENTIFICATION', 'PAGE'],
  // Optional — if a sheet has these columns, the app shows them big on each
  // card (next to the SHEET / ROW numbers) for checking against the written book.
  bookPage:  ['BOOK PAGE', 'PAGE NO', 'PAGE NUMBER', 'BOOK PAGE NO', 'PG NO', 'PAGE NO IN BOOK'],
  serialNo:  ['SL NO', 'SERIAL NO', 'S NO', 'SNO', 'SLNO', 'SERIAL NUMBER']
};

/** Rows whose name cell looks like a summary/total row are excluded. */
var SUMMARY_ROW_REGEX = /^\s*(grand\s*total|sub\s*total|total|net\s*total|sum)\b/i;

/**
 * Note texts that are only data-entry page markers ("NEW PAGE STARTED",
 * "4TH PAGE", "5TH", "7") — kept in `pageMarker`, not shown as notes.
 */
var PAGE_MARKER_REGEX = /^\s*(new\s*page(\s*started)?|\d+\s*(st|nd|rd|th)?(\s*page)?|page\s*\d+)\s*$/i;

// ---------------------------------------------------------------------

var SOURCES = [
  { eventType: 'NEW', eventLabel: 'Abhishek Marriage (New)', id: MARRIAGE_SHEET_ID,     tabs: MARRIAGE_TAB_NAMES },
  { eventType: 'OLD', eventLabel: 'Housewarming (Old)',      id: HOUSEWARMING_SHEET_ID, tabs: HOUSEWARMING_TAB_NAMES }
];

function doGet(e) {
  var params = (e && e.parameter) || {};
  if (String(params.pin || '') !== ACCESS_PIN) {
    return json_({ ok: false, error: 'BAD_PIN', message: 'Wrong or missing PIN.' });
  }

  var records = [];
  var sources = [];
  SOURCES.forEach(function (src) {
    var info = { eventType: src.eventType, eventLabel: src.eventLabel, configured: false, count: 0 };
    if (!src.id || /^PASTE_/.test(src.id)) {
      info.message = 'Spreadsheet ID not set yet.';
      sources.push(info);
      return;
    }
    info.configured = true;
    try {
      var result = readSource_(src);
      records = records.concat(result.records);
      info.count = result.records.length;
      info.tabs = result.tabs;                 // per-tab count / columns
    } catch (err) {
      info.error = String(err && err.message ? err.message : err);
    }
    sources.push(info);
  });

  // NEW first, then OLD — then alphabetical
  records.sort(function (a, b) {
    if (a.eventType !== b.eventType) return a.eventType === 'NEW' ? -1 : 1;
    return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
  });

  return json_({
    ok: true,
    generatedAt: new Date().toISOString(),
    total: records.length,
    sources: sources,
    records: records
  });
}

/** Opens one spreadsheet and reads every configured tab. */
function readSource_(src) {
  var ss = SpreadsheetApp.openById(src.id);
  var sheets;
  if (src.tabs && src.tabs.length) {
    sheets = src.tabs.map(function (name) {
      var sh = ss.getSheetByName(name);
      if (!sh) throw new Error('Tab "' + name + '" not found. Tabs: ' +
        ss.getSheets().map(function (s) { return s.getName(); }).join(', '));
      return sh;
    });
  } else {
    sheets = ss.getSheets();
  }
  var records = [];
  var tabs = [];
  sheets.forEach(function (sheet) {
    var res = readSheet_(sheet, src);
    records = records.concat(res.records);
    tabs.push({ name: sheet.getName(), count: res.records.length, headerRow: res.headerRow, columns: res.columns });
  });
  return { records: records, tabs: tabs };
}

/** Reads one tab and normalises every data row. */
function readSheet_(sheet, src) {
  // Display values keep amounts exactly as typed, e.g. "750(250)".
  var values = sheet.getDataRange().getDisplayValues();
  var found = findHeader_(values);
  var c = found.cols;
  var out = [];

  for (var r = found.row + 1; r < values.length; r++) {
    var row = values[r];
    var name = clean_(row[c.name]).toUpperCase();
    var amountText = c.amount >= 0 ? clean_(row[c.amount]) : '';
    var noteRaw = c.notes >= 0 ? clean_(row[c.notes]) : '';

    // Headerless tabs: amount may have been typed in column C or D instead of B.
    if (!amountText && found.amountAnyColumn) {
      for (var k = 1; k < row.length; k++) {
        var v = clean_(row[k]);
        if (v && /\d/.test(v)) { amountText = v; break; }
      }
    }

    if (!name) continue;                               // blank row
    if (SUMMARY_ROW_REGEX.test(name)) continue;        // total / grand total
    if (name.replace(/[^A-Za-zഀ-ൿ]/g, '').length < 3 && !amountText) continue; // stray "A", "ha"
    if (isHeaderLike_(name)) continue;                 // repeated header row

    var notes = [];
    var pageMarker = '';
    if (noteRaw) {
      if (PAGE_MARKER_REGEX.test(noteRaw)) pageMarker = noteRaw;
      else notes.push(noteRaw);
    }

    out.push({
      eventType:  src.eventType,
      eventLabel: src.eventLabel,
      name:       name,
      houseName:  c.houseName >= 0 ? clean_(row[c.houseName]) : '',
      place:      c.place >= 0 ? clean_(row[c.place]) : '',
      amount:     parseAmount_(amountText),   // number (first figure) or null
      amountText: amountText,                 // exactly as written in the sheet
      notes:      notes.join(' | '),
      pageMarker: pageMarker,
      bookPage:   c.bookPage >= 0 ? clean_(row[c.bookPage]) : '',
      serialNo:   c.serialNo >= 0 ? clean_(row[c.serialNo]) : '',
      sheet:      sheet.getName(),            // tab name, e.g. "Sheet2"
      row:        r + 1                       // real spreadsheet row number
    });
  }

  var colLetters = {};
  Object.keys(c).forEach(function (k) { colLetters[k] = c[k] >= 0 ? columnLetter_(c[k]) : null; });
  if (found.amountAnyColumn) colLetters.amount = 'B (or first number in C, D…)';
  return { records: out, headerRow: found.row >= 0 ? found.row + 1 : 'none', columns: colLetters };
}

/** Finds the header row (first 15 rows) and maps columns by alias. */
function findHeader_(values) {
  var limit = Math.min(values.length, 15);
  for (var r = 0; r < limit; r++) {
    var cols = { name: -1, houseName: -1, place: -1, amount: -1, notes: -1, bookPage: -1, serialNo: -1 };
    values[r].forEach(function (cell, i) {
      var h = normHeader_(cell);
      if (!h) return;
      Object.keys(HEADER_ALIASES).forEach(function (key) {
        if (cols[key] >= 0) return;
        if (HEADER_ALIASES[key].some(function (a) { return normHeader_(a) === h; })) cols[key] = i;
      });
    });
    if (cols.name >= 0) return { row: r, cols: cols, amountAnyColumn: false };
  }
  // No header row: A = name, amount = B (or first number in C, D, ...)
  return {
    row: -1,
    cols: { name: 0, houseName: -1, place: -1, amount: 1, notes: -1, bookPage: -1, serialNo: -1 },
    amountAnyColumn: true
  };
}

function isHeaderLike_(text) {
  var h = normHeader_(text);
  return HEADER_ALIASES.name.some(function (a) { return normHeader_(a) === h; });
}

/**
 * "750"        -> 750
 * "750(250)"   -> 750    (figure in brackets kept in amountText)
 * "(500)500"   -> 500
 * "1000-500"   -> 1000
 * "…200", "₹ 1,000" -> 200, 1000
 */
function parseAmount_(text) {
  if (!text) return null;
  var t = String(text).replace(/,/g, '');
  var outside = t.replace(/\([^)]*\)/g, ' ');
  var m = outside.match(/\d+(\.\d+)?/) || t.match(/\d+(\.\d+)?/);
  return m ? Number(m[0]) : null;
}

function clean_(v) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim();
}

function normHeader_(v) {
  return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function columnLetter_(index) {
  var s = '', n = index + 1;
  while (n > 0) { var m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return s;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Run this once from the editor (▶ Run) to authorise and test. */
function testRun() {
  var res = JSON.parse(doGet({ parameter: { pin: ACCESS_PIN, debug: '1' } }).getContent());
  Logger.log(JSON.stringify(res.sources, null, 2));
  Logger.log('Total records: ' + res.total);
  Logger.log(JSON.stringify(res.records.slice(0, 3), null, 2));
}
