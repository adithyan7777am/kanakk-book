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
 *  Call it like:   <WEB_APP_URL>?pin=2026
 *  Health check:   <WEB_APP_URL>?pin=2026&debug=1   (shows headers found)
 *
 *  Deploy:  Deploy > New deployment > Web app
 *           Execute as: Me   |   Who has access: Anyone
 * =====================================================================
 */

// ----------------------------- CONFIG --------------------------------

/** PIN required in the URL (?pin=2026). Change it if you like. */
var ACCESS_PIN = '2026';

/**
 * Spreadsheet IDs — copy from each Google Sheet's URL:
 *   https://docs.google.com/spreadsheets/d/<THIS_LONG_PART_IS_THE_ID>/edit#gid=0
 *
 * Leave MARRIAGE_SHEET_ID empty ('') until the NEW sheet is ready.
 * The app will simply show "0 in NEW" until then.
 *
 * IMPORTANT: the file must be a real Google Sheet, not an uploaded .xlsx.
 * (Open the .xlsx in Drive > File > Save as Google Sheets, then use the
 * ID of the NEW Google Sheets copy.)
 */
var MARRIAGE_SHEET_ID     = '';   // NEW  — Abhishek Marriage
var HOUSEWARMING_SHEET_ID = 'PASTE_HOUSEWARMING_SHEET_ID_HERE';   // OLD — Housewarming

/**
 * Tab (sheet) names inside each spreadsheet.
 * '' = use the FIRST tab. The Housewarming file's tab is called "Sheet1".
 */
var MARRIAGE_TAB_NAME     = '';
var HOUSEWARMING_TAB_NAME = 'Sheet1';

/*
 * ---- IF YOU MERGE BOTH LISTS AS TWO TABS INSIDE ONE SPREADSHEET ----
 * Put the SAME spreadsheet ID in both constants above and set the two tab
 * names, e.g.
 *     var MARRIAGE_SHEET_ID     = '1AbC...xyz';
 *     var HOUSEWARMING_SHEET_ID = '1AbC...xyz';
 *     var MARRIAGE_TAB_NAME     = 'Marriage';
 *     var HOUSEWARMING_TAB_NAME = 'Housewarming';
 * Internally this does:
 *     SpreadsheetApp.openById(id).getSheetByName(tabName)
 * so nothing else needs to change. (If the script is bound to that same
 * spreadsheet you could also use SpreadsheetApp.getActive().getSheetByName(...)).
 */

/**
 * Column mapping by HEADER TEXT (case/space-insensitive), so column ORDER
 * does not matter and both sheets can differ. Add header spellings here if
 * the NEW sheet uses different words.
 *
 * Housewarming (OLD) actual headers:
 *   A: PERSONS   B: RECEIVED AMOUNT   C: PAGE IDENTIFICATION
 */
var HEADER_ALIASES = {
  name:      ['PERSONS', 'PERSON', 'NAME', 'NAMES', 'PERSON NAME', 'FULL NAME'],
  houseName: ['HOUSE NAME', 'HOUSE', 'VEEDU', 'VEETTUPERU', 'FAMILY NAME'],
  place:     ['PLACE', 'ADDRESS', 'LOCATION', 'VILLAGE', 'STHALAM'],
  amount:    ['RECEIVED AMOUNT', 'AMOUNT', 'AMOUNT RECEIVED', 'RS', 'RUPEES', 'TOTAL AMOUNT'],
  notes:     ['NOTES', 'NOTE', 'REMARKS', 'REMARK', 'COMMENTS', 'PAGE IDENTIFICATION', 'PAGE'],
  // Optional — if a sheet has these columns, the app shows them big on each
  // card (next to the ROW number) for checking against the written book.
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
  { eventType: 'NEW', eventLabel: 'Abhishek Marriage (New)', id: MARRIAGE_SHEET_ID,     tab: MARRIAGE_TAB_NAME },
  { eventType: 'OLD', eventLabel: 'Housewarming (Old)',      id: HOUSEWARMING_SHEET_ID, tab: HOUSEWARMING_TAB_NAME }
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
      info.sheetName = result.sheetName;
      info.headerRow = result.headerRow;
      info.columns = result.columns;
      if (params.debug) info.headers = result.headers;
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

/** Reads one spreadsheet/tab and normalises every data row. */
function readSource_(src) {
  var ss = SpreadsheetApp.openById(src.id);
  var sheet = src.tab ? ss.getSheetByName(src.tab) : ss.getSheets()[0];
  if (!sheet) throw new Error('Tab "' + src.tab + '" not found. Tabs: ' +
    ss.getSheets().map(function (s) { return s.getName(); }).join(', '));

  // Display values keep amounts exactly as typed, e.g. "750(250)".
  var values = sheet.getDataRange().getDisplayValues();
  var found = findHeader_(values);
  if (found.cols.name < 0) {
    throw new Error('Could not find a name column. Expected one of: ' + HEADER_ALIASES.name.join(', '));
  }
  var c = found.cols;
  var out = [];

  for (var r = found.row + 1; r < values.length; r++) {
    var row = values[r];
    var name = clean_(row[c.name]);
    var amountText = c.amount >= 0 ? clean_(row[c.amount]) : '';
    var noteRaw = c.notes >= 0 ? clean_(row[c.notes]) : '';

    if (!name) continue;                               // blank row
    if (SUMMARY_ROW_REGEX.test(name)) continue;        // total / grand total
    if (name.replace(/[^A-Za-zഀ-ൿ]/g, '').length < 2 && !amountText) continue; // stray "A"
    if (isHeaderLike_(name)) continue;                 // repeated header row

    var notes = [];
    var pageMarker = '';
    if (noteRaw) {
      if (PAGE_MARKER_REGEX.test(noteRaw)) pageMarker = noteRaw;
      else notes.push(noteRaw);
    }
    var amount = parseAmount_(amountText);

    out.push({
      eventType:  src.eventType,
      eventLabel: src.eventLabel,
      name:       name,
      houseName:  c.houseName >= 0 ? clean_(row[c.houseName]) : '',
      place:      c.place >= 0 ? clean_(row[c.place]) : '',
      amount:     amount,                 // number (first figure) or null
      amountText: amountText,             // exactly as written in the sheet
      notes:      notes.join(' | '),
      pageMarker: pageMarker,
      bookPage:   c.bookPage >= 0 ? clean_(row[c.bookPage]) : '',
      serialNo:   c.serialNo >= 0 ? clean_(row[c.serialNo]) : '',
      sheet:      sheet.getName(),
      row:        r + 1                   // real spreadsheet row number
    });
  }

  var colLetters = {};
  Object.keys(c).forEach(function (k) { colLetters[k] = c[k] >= 0 ? columnLetter_(c[k]) : null; });
  return { records: out, sheetName: sheet.getName(), headerRow: found.row + 1, columns: colLetters, headers: values[found.row] };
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
    if (cols.name >= 0) return { row: r, cols: cols };
  }
  // Fallback: no header found -> assume A = name, B = amount, C = notes
  return { row: -1, cols: { name: 0, houseName: -1, place: -1, amount: 1, notes: 2, bookPage: -1, serialNo: -1 } };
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
