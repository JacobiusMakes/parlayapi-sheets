# Where did the price go?

A bookmaker can name two selections and supply a price for just one. Download the [spreadsheet exercise](./odds-import-practice.xlsx?raw=true) and compare three fictional baseball responses. The workbook uses ordinary cell formulas. You can try it without an API key, a script installation or a network refresh.

1. Download the file. In Google Sheets, choose **File → Import → Upload**, then create a new spreadsheet from the file.
2. On **Practice**, use the dropdown in **B4**. The counts show events, named outcomes and numeric prices. The rows below show the returned selections and their source clocks.
3. Open **Fixtures** to inspect the individual event and outcome records behind each result.

| Case | Events | Named outcomes | Numeric prices | What happened |
| --- | ---: | ---: | ---: | --- |
| `partial` | 1 | 2 | 1 | Synthetic Home has a decimal price of 2.10. Synthetic Away has a blank price. Both rows have a book clock and lack a market clock. |
| `no_book` | 1 | 0 | 0 | The game is present and its bookmaker list is empty. |
| `no_events` | 0 | 0 | 0 | The input contains no events. |

The January 2030 timestamps are invented UTC values. A bookmaker's timestamp alone cannot establish when the selected market last changed.

[Inspect a current public odds sample](https://parlay-api.com/try?utm_source=github&utm_medium=spreadsheet_example&utm_campaign=sports_data_preview&utm_content=sheets_import_practice). Select a sport and compare the returned events, bookmakers and named outcomes with the workbook. The public preview covers a limited sample.

Tested by importing the downloadable file into Google Sheets and recalculating all three choices. The workbook contains no macros or external data connections.
