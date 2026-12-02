# Gift Book Search: setup checklist

| File | What it is |
|---|---|
| `Code.gs` | Backend. Paste it into Google Apps Script. It reads both sheets and returns JSON. |
| `index.html` | The phone app. Host it on Vercel or GitHub Pages. |

Both lists are set up in the code:

| List | File | Tabs read | People |
|---|---|---|---|
| 🟢 **NEW**: Abhishek Marriage | `ABHISHEK MARRIAGE RECEIVED AMOUNT .xlsx` | `Sheet1` + `Sheet2` | 1,206 (984 + 222) |
| 🟠 **OLD**: Housewarming | `HOUSEWARMING.xlsx` | `Sheet1` | 1,122 |

---

## 1. Put both files in Google Sheets
Do this for **each** file:
1. Go to drive.google.com and upload the `.xlsx`.
2. Open it, then choose **File → Save as Google Sheets**. This matters because Apps Script can't read a raw `.xlsx`.
3. In the **new** Google Sheets tab, copy the ID from the address bar:
   `https://docs.google.com/spreadsheets/d/`**`1AbCdEf...xyz`**`/edit#gid=0`
   The bold part between `/d/` and `/edit` is the Spreadsheet ID.
4. Check that the tab names at the bottom are still `Sheet1` (and `Sheet2` for the Marriage file).

## 2. Create the backend
1. Go to **script.google.com → New project**. Name it "Gift Book API".
2. Delete the sample code, then paste all of `Code.gs`.
3. At the top, set:
   ```js
   var ACCESS_PIN            = '….';             // your own PIN; only here, never on GitHub
   var MARRIAGE_SHEET_ID     = '1Marriage…ID';   // from step 1
   var HOUSEWARMING_SHEET_ID = '1Housewarming…ID';
   ```
   The tab names are already set to `['Sheet1', 'Sheet2']` (Marriage) and `['Sheet1']` (Housewarming).
4. Click 💾 **Save**. Pick `testRun` in the function dropdown and click ▶ **Run**.
   - Google asks for permission: **Review permissions → your account → Advanced → Go to Gift Book API (unsafe) → Allow**. "Unsafe" only means you wrote the script yourself.
   - The log should show NEW `"count": 1206` (Sheet1 984 + Sheet2 222), OLD `"count": 1122`, and `Total records: 2328`.

## 3. Deploy it as a Web App
1. **Deploy → New deployment →** ⚙ **Web app**
   - Execute as: **Me**
   - Who has access: **Anyone**
2. Click **Deploy** and copy the **Web app URL**. It ends in `/exec`.
3. Test it in a browser:
   - `…/exec?pin=YOURPIN` should show JSON starting `{"ok":true,…` with `"eventType":"NEW"` and `"OLD"` records.
   - `…/exec?pin=0000` should show `{"ok":false,"error":"BAD_PIN"…}`.

> When you edit the **sheet data** (add or fix names), you don't need to redeploy. Just tap **↻ Refresh data** in the app.
> When you edit **`Code.gs`**, use **Deploy → Manage deployments → ✏ Edit → Version: New version → Deploy**.
> Never make a second "New deployment": that creates a new URL and the phone app would stop loading.

## 4. Configure and host `index.html`
1. Paste the URL into `index.html` (near the top) and push to GitHub:
   ```js
   const API_URL = 'https://script.google.com/macros/s/AKfy...../exec';
   ```
2. **Vercel:** vercel.com → **Add New → Project** → import `adithyan7777am/kanakk-book`. Set Framework Preset to **Other**, leave Build and Output empty, then click **Deploy**.
   - Give your father the **main** address (`https://<project>.vercel.app`), not a long preview address with random letters, which can ask for a Vercel login.
   - Every push to `main` updates the site automatically.

## 5. Set up your father's Android phone
1. Open the Vercel link in **Chrome**.
2. Enter the PIN once.
3. Tap the green **Tap & Speak a Name** button. When Chrome asks for the microphone, tap **Allow**.
   - If you blocked it by mistake: tap the 🔒 icon next to the address → **Permissions → Microphone → Allow**.
4. Tap Chrome **⋮ → Add to Home screen → Install**.
5. Try it: say the name of someone who is in both lists. You should see the 🟢 NEW card first, then the 🟠 OLD card, each with its own **SHEET** and **ROW**.

---

### Reading a result card
- The coloured band at the top shows **🟢 NEW — ABHISHEK MARRIAGE** or **🟠 OLD — HOUSEWARMING**.
- The bottom strip says **📖 Check in Marriage book / Housewarming book**, with large **SHEET** and **ROW** boxes, so you can find the exact line in the Google Sheet.
- **≈ Similar spelling — please check** means the name sounds alike but isn't an exact match, for example "Sudheesh" when you searched "Suresh".
- All matches are always shown. NEW comes first, then OLD.

### How the data is cleaned
**Abhishek Marriage (NEW):**
- There's no header row, so column A is the name and column B is the amount.
- Rows 12–14 of Sheet1 have the amount typed in column C or D. These are picked up automatically.
- Skipped: blank rows, and Sheet1 row 3 (a stray 2-letter entry).
- No amount written: Sheet1 rows 2, 15 and 560. These show "No amount written".
- Names are shown in capital letters.

**Housewarming (OLD):**
- Skipped: the header row, blank rows 124, 802 and 968, and stray row 391 ("A").
- 17 amounts are written as text, for example `750(250)` or `1000-500`. The card shows ₹750 with "Written as: 750(250)" below.
- No amount written: rows 31, 32 and 1127.
- The PAGE IDENTIFICATION markers are hidden. Only real notes such as `PRBLM` (row 1007) are shown.

Any row whose name starts with TOTAL / GRAND TOTAL is always skipped.

### Adding more tabs or columns later
- **A new tab in the Marriage file** (e.g. `Sheet3`): add it to `MARRIAGE_TAB_NAMES` in Apps Script, then deploy a **New version**.
- **Optional columns:** if you add a header row with `BOOK PAGE` or `SL NO`, those numbers also appear as large boxes on each card.

### Privacy note
The PIN only stops casual access. Anyone with the `/exec` URL **and** the PIN can read both lists. Keep the real PIN only in the Apps Script editor, never on GitHub. To revoke access, change `ACCESS_PIN` and deploy a new version. The phone then asks for the new PIN.
