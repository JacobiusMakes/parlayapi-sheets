# Read a partial odds board in Google Sheets

A bookmaker can return two selections and supply a price for just one. This exercise uses one invented baseball game to show where the missing value belongs in a spreadsheet. It uses a bound custom function with no key, fetch, trigger or Google service calls.

1. Open a blank Google Sheet. Choose **Extensions → Apps Script**. Copy the contents of [Practice.gs](Practice.gs) into the empty script file and save. In a project that already has code, add a file named **Practice** instead.
2. In an empty area of the sheet enter `=PARLAY_IMPORT_PRACTICE("partial")`. Leave seven columns and three rows free for the result.
3. Change the argument to `"no_book"` and then `"no_events"`. Compare the first two columns.

| Practice input | Events | Outcomes | What to look for |
| --- | ---: | ---: | --- |
| `partial` | 1 | 2 | Synthetic Home has a decimal price of 2.10. Synthetic Away has a blank price and a `missing` label. The book supplies a clock. Both market clocks are blank. |
| `no_book` | 1 | 0 | The event is present. Its bookmaker list is empty. |
| `no_events` | 0 | 0 | The input contains no events. |

The future dates belong to the fixture. Counting outcomes includes a named selection even when its price is missing. The book timestamp alone cannot establish the age of a market price.

To compare this with a current sample, [open the public odds preview](https://parlay-api.com/try?utm_source=github&utm_medium=spreadsheet_example&utm_campaign=sports_data_preview&utm_content=sheets_import_practice). The preview shows a limited selection for the chosen sport. [Google’s custom-function guide](https://developers.google.com/apps-script/guides/sheets/functions) explains how a returned array fills adjacent cells.
