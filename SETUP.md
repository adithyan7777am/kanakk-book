# Gift Book Search: setup checklist

Files in this folder:

| File | What it is |
|---|---|
| `Code.gs` | Backend. Paste it into Google Apps Script. It reads the sheets and returns JSON. |
| `index.html` | The phone app. Host it on GitHub Pages or Vercel. |

What's set up today: **OLD = Housewarming** (`Sheet1`: PERSONS / RECEIVED AMOUNT / PAGE IDENTIFICATION, about 1,122 people).
**NEW = Abhishek Marriage** is ready in the code. It shows "0 in NEW" until you paste its ID (step 6).

---

## 1. Put the Housewarming file in Google Sheets
1. Go to drive.google.com and upload `HOUSEWARMING.xlsx`.
2. Open it, then choose **File → Save as Google Sheets**. This matters because Apps Script can't read a raw `.xlsx`.
3. In the **new** Google Sheets tab, copy the ID from the address bar:
   `https://docs.google.com/spreadsheets/d/`**`1AbCdEf...xyz`**`/edit#gid=0`
   The bold part between `/d/` and `/edit` is the Spreadsheet ID.

## 2. Create the backend
1. Go to **script.google.com → New project**. Name it "Gift Book API".
2. Delete the sample code, then paste all of `Code.gs`.
3. At the top, set:
   ```js
   var HOUSEWARMING_SHEET_ID = '1AbCdEf...xyz';   // from step 1
   var HOUSEWARMING_TAB_NAME = 'Sheet1';          // already set
   var MARRIAGE_SHEET_ID     = '';                // leave empty for now
   ```
4. Click 💾 **Save**. Pick `testRun` in the function dropdown and click ▶ **Run**.
   - Google asks for permission: **Review permissions → your account → Advanced → Go to Gift Book API (unsafe) → Allow**. "Unsafe" only means you wrote the script yourself.
   - The log should show `"count": 1122` for OLD and `Total records: 1122`.

## 3. Deploy it as a Web App
1. **Deploy → New deployment →** ⚙ **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
2. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.
3. Test it in a browser:
   - `…/exec?pin=2026` should show JSON starting `{"ok":true,…` with records tagged `"eventType":"OLD"`.
   - `…/exec?pin=1111` should show `{"ok":false,"error":"BAD_PIN"…}`.
   - `…/exec?pin=2026&debug=1` also shows which header columns were detected.

> When you edit the **sheet data**, you don't need to redeploy. The app reads it live.
> When you edit **`Code.gs`**, use **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**. This keeps the same URL.

## 4. Configure and host `index.html`
1. Open `index.html` and paste the URL into the line near the top:
   ```js
   const API_URL = 'https://script.google.com/macros/s/AKfy...../exec';
   ```
   Don't put the PIN here. The phone asks for it once and remembers it.
2. Host it over HTTPS (both are free):
   - **GitHub Pages:** create a new repository, use **Add file → Upload files** to upload `index.html`, then **Settings → Pages → Deploy from branch → main / root → Save**. After about a minute it's live at `https://<username>.github.io/<repo>/`.
   - **Vercel:** create a folder containing only `index.html`, then at vercel.com use **Add New → Project** and import the GitHub repo above, or run `npx vercel` in that folder. The result is `https://<name>.vercel.app`.

## 5. Set up your father's Android phone
1. Open the HTTPS link in **Chrome**.
2. Enter PIN **2026** once.
3. Tap the green **Tap & Speak a Name** button. When Chrome asks for the microphone, tap **Allow** (choose "every time"/"allow" rather than "only this time").
   - If you blocked it by mistake: tap the 🔒 icon next to the address → **Permissions → Microphone → Allow**.
4. Tap Chrome **⋮ → Add to Home screen → Install** (or **Add**). The icon is green with a magnifier and ₹.
5. Try it: say "Chandran", or switch to **മലയാളം** and say the name in Malayalam.
6. Leave **🔊 Read out** on if he'd like the result spoken ("Found 2. 1 in new list… 1 in old list…").

The list is also saved on the phone, so the app opens instantly and still works without internet. Tap **↻ Refresh data** after you update the sheets.

## 6. Later: adding the NEW (Abhishek Marriage) sheet
1. Upload it, then **File → Save as Google Sheets**, then copy its ID (same as step 1).
2. In `Code.gs`, set `MARRIAGE_SHEET_ID = '…'`. Set `MARRIAGE_TAB_NAME` to the tab name, or leave it `''` to use the first tab.
3. Columns are matched **by header text**, so order doesn't matter. These headers are recognised automatically:
   - Name: `NAME`, `PERSONS`, `PERSON NAME`
   - House: `HOUSE NAME`, `HOUSE`
   - Place: `PLACE`, `ADDRESS`
   - Amount: `AMOUNT`, `RECEIVED AMOUNT`
   - Notes: `NOTES`, `REMARKS`

   - Optional **Book page**: `BOOK PAGE`, `PAGE NO`
   - Optional **Serial number**: `SL NO`, `SERIAL NO`

   If the new sheet uses a different word, add it to `HEADER_ALIASES`.

   **Checking against the written book:** every card shows the Google Sheet **ROW** number in a large black box. If you add a `BOOK PAGE` and/or `SL NO` column to either sheet, those numbers appear as big boxes too. You don't need to change any code; just tap **↻ Refresh data**.
4. Run `testRun` and check that NEW now shows a count. Then **Manage deployments → New version**. The phone app needs no changes.

*Merging both lists into one spreadsheet instead?* Put the same ID in both `…_SHEET_ID` constants and set the two `…_TAB_NAME`s. The comment block in `Code.gs` explains this.

---

### How the data is cleaned (Housewarming)
- Skipped: the header row, 3 blank rows (rows 124, 802, 968), the stray row 391 ("A"), and any row whose name starts with TOTAL / GRAND TOTAL. This sheet has no total rows.
- 17 amounts are written as text, for example `750(250)`, `1000-500`, `…200`. The app shows the main figure in big type (₹750) and the original text below it as "Written as: 750(250)".
- 3 people have no amount (rows 31, 32, 1127). They appear with "No amount written".
- The PAGE IDENTIFICATION markers ("NEW PAGE STARTED", "4TH PAGE"…) are hidden. Only real notes such as `PRBLM` (row 1007) are shown.

### Privacy note
The PIN only stops casual access. Anyone who has the `/exec` URL **and** the PIN can read the whole list. Don't post the link publicly. To revoke access, change `ACCESS_PIN` and deploy a new version. The phone then asks for the new PIN.
