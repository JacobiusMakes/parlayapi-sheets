# Troubleshooting

Every error the kit raises starts with `ParlayAPI:` and tries to tell you the fix in the message itself. Hover a cell showing `#ERROR!` to read it. This file covers those messages plus the Google-side problems the kit can't put a message on.

## Install problems

### `#NAME?` in the cell

Sheets doesn't know the function. Usually one of:

- The script wasn't saved. Go back to Extensions > Apps Script and check for the save icon being active; press Cmd+S / Ctrl+S.
- The paste was partial. Re-copy the entire `Code.gs` from the repo, select-all in the editor, paste over everything, save.
- A typo in the formula. It's `=PARLAY_ODDS(...)`, `=PARLAY_BEST_LINE(...)`, `=PARLAY_DEVIG(...)`, `=PARLAY_KELLY(...)`.

### The ParlayAPI menu doesn't appear

The menu is added when the spreadsheet opens. Reload the browser tab. If it still doesn't appear, open Extensions > Apps Script, pick `onOpen` in the function dropdown, press Run once, and grant the authorization it asks for.

### Google asks for scary-sounding permissions

The script needs "connect to an external service" (to call parlay-api.com) and spreadsheet access (to add the menu and the ParlaySettings tab). The entire source is in this repo; there is nothing else in it. Authorization is per-script and stays inside your Google account. If your Google Workspace admin blocks Apps Script authorization, you'll need to ask them or use a personal account.

### `Loading...` that never resolves, or "Internal error executing the custom function"

Almost always too many custom function calls at once. Two hundred separate `PARLAY_BEST_LINE` cells is two hundred executions. Fix the layout: one `PARLAY_ODDS` spill builds the whole board with a single execution and a single API request, then reference the spilled cells with normal formulas (`VLOOKUP`, `FILTER`, `INDEX/MATCH`). If a sheet got itself wedged, delete the stuck formulas, wait a minute, and re-enter one spill formula.

## Data questions

### The header says `[DEMO DATA]`

Without a stored key, PARLAY_ODDS and PARLAY_BEST_LINE use fictional prices. The separate PARLAY_NBA_PREVIEW formula reads a public sample of up to five events. PARLAY_STATUS reports the current configuration. It cannot identify the source of a previous result.

Before 1.3.3, changing the key during recalculation could put the wrong demo label on a team search. Update [Code.gs](Code.gs) in your private copy, save and reload. Wait for formulas to finish before changing the key. Use the menu to set or clear it and recalculate after the change. A recalculation with your key can cost credits. A manual edit can leave cached results for up to a minute. Recheck any older rows you kept during a switch.

### `the demo (sandbox) returned no ... prices` or `demo mode covers nba, nfl, mlb, nhl, epl and tennis only`

Some fictional boards have only moneylines. To test spreads without a key, [paste the sample grid](README.md#compare-point-spreads-in-google-sheets). A demo cannot confirm real coverage.

### A spread is missing or the team lookup disagrees with my board

Update your private copy of Code.gs and reload the sheet. Versions before 1.3.0 could keep just the last spread block on the grid while the team lookup searched every block. Compare the same game, signed point and snapshot. A blank cell can also mean the book supplied no valid quote or conflicting prices for the selection. If no book has an unambiguous price, the row is omitted.

### Odds look stale

Two things stack: the kit caches responses for up to 60 seconds, and Sheets only recalculates a custom function when its arguments change. Use ParlayAPI > Refresh now (and point the optional `refresh` argument of your formulas at `ParlaySettings!$B$1`, as the README template does). If you never pass the refresh argument, a formula can sit on old numbers indefinitely; that's Google's recalculation model, not a bug in the kit.

### A book column is blank on some rows

A blank means the board had no usable price there. For spreads and totals, check the exact line first. Over 221.5 and Over 222 get separate rows. For moneylines, a missing or invalid price can leave a blank, as can conflicting prices from the same book for the same side in one game.

If the grid and team lookup disagree, [update Code.gs](Code.gs) and reload the sheet. Versions before 1.3.0 could show the last price on the board and the highest price in the lookup. Two requests can still return different snapshots. [Calculate break-even percentages from one board](https://github.com/JacobiusMakes/parlayapi-sheets#check-a-moneyline-before-it-enters-your-model) to keep the comparison consistent.

### `no upcoming ... odds returned for that sport right now`

Off-season, or no games posted yet. MLB, for example, is out of season in December and January. Try another sport key, or check what's live at https://parlay-api.com/live/api/sports (open it in a browser; it's keyless).

### PARLAY_BEST_LINE can't find my team

- Pass the sport explicitly: `=PARLAY_BEST_LINE("Lakers", "nba")`. An account search checks NFL, NBA, MLB and NHL. The fictional sandbox also checks EPL and tennis.
- Matching is a case-insensitive substring of the listed outcome name. Books list "Los Angeles Lakers", so "lakers" works but "LA L" may not. When in doubt run `=PARLAY_ODDS(...)` and read the Side column for the exact names.

## Key and quota errors

### `MISSING_KEY` or `INVALID_KEY`

The stored key is absent, mistyped, or revoked. ParlayAPI > Set API key to re-paste it (watch for stray spaces), or ParlayAPI > Clear API key to intentionally fall back to demo mode. In kit 1.2.2, choose **ParlayAPI > Test connection and check credits**. Earlier copies could reuse a successful connection result from the cache. Replace the kit code in your private script and reload the sheet. Preserve any custom functions you added. A saved key alone does not confirm valid access.

<a id="http-429-or-a-credit-refusal"></a>

### Account recovery

Update [Code.gs](Code.gs) in your private Apps Script project, preserve your custom changes, save and reload. In 1.3.2, formula errors use local guidance. Earlier versions could display invoice links in error text. Keep previous copies and screenshots private. Updating the script does not remove material that was already shared.

* **Review billing** — The account owner should sign in privately to [billing](https://parlay-api.com/dashboard/billing) and check for an outstanding invoice. A payment response alone cannot tell you what is due. Use your existing account.
* **Check your allowance** — Pause refreshes. Use **ParlayAPI > Test connection and check credits**. If credits are low, [check your refresh budget](https://github.com/JacobiusMakes/parlayapi-sheets#how-many-refreshes-are-left) and wait for the reset or review your plan. A failed check leaves the balance unknown.
* **HTTP 429** — Wait before refreshing. Space out requests. A multi-sport `PARLAY_BEST_LINE` search stops at its first failure. Specify a sport to request one board.
* **Other HTTP 403** — Check which route, plan and date range the request requires before retrying.

### `Service invoked too many times for one day: urlfetch`

That one is Google's daily UrlFetch quota for your Google account, not ParlayAPI's. The kit's 60 second cache makes normal boards use a handful of fetches per refresh, so hitting this almost always means many independent custom function cells. Consolidate into spills, and it resets at Google's daily rollover.

### Setting the key without using the menu

Use **ParlayAPI > Set API key** when replacing a key. The menu also asks the script to invalidate saved responses. A working formula by itself cannot verify that a new key works.

If the prompt is unavailable, open **Extensions > Apps Script > Project Settings > Script Properties** in a private sheet. Add or edit `PARLAY_API_KEY` and save the new value there. Keep it out of cells and URLs.

When replacing a key by hand, pause refreshes and let any running requests finish. This edit skips the menu’s cache reset. An old board may still appear for up to 60 seconds after it was cached, and cells can keep their old values until recalculated. Wait at least a minute after the last request. Use **ParlayAPI > Test connection and check credits** when available to verify the key privately. Then re-enter a single scoped formula to request a fresh board. That request can use credits. If the connection check fails, resolve the account message first.

### Who can see my key?

Not spreadsheet viewers: the key is in Script Properties, never in cells. But anyone with **edit** access to the spreadsheet can open its Apps Script project and read Script Properties. Treat edit access as key access: share view-only, or IMPORTRANGE the board into a separate shared sheet.

## Calculator functions

### `win probability must be between 0 and 1`

Enter 55% as `0.55`, not `55`. Percent-formatted cells are fine (Sheets passes 0.55 under the hood).

### `... is not a valid American price` on something like -50

American prices don't exist between -99 and +99. If you meant decimal odds, `1.5` style values are accepted as-is; the kit reads any value with absolute size 100 or more as American and values between 1 and 100 as decimal, the same rule the API uses.

### PARLAY_KELLY returns 0

Working as intended: at your inputs the bet has no edge, so Kelly says pass. Ask for the breakdown with `=PARLAY_KELLY(bankroll, odds, prob, 0.25, TRUE)` and look at "Your edge vs implied".

## Still stuck?

For a reproducible formula problem, [open an issue](https://github.com/JacobiusMakes/parlayapi-sheets/issues) with the kit version, a fictional example, HTTP status if available and demo or account mode. Keep raw errors, keys, billing links, screenshots and spreadsheet URLs out of public reports. For account help use [private support](https://parlay-api.com/support).

## My 1X2 calculation only shows A and B

Earlier versions of PARLAY_DEVIG accepted a pair. A third argument could be ignored. In your private sheet replace the kit with [Code.gs](Code.gs) v1.3.3, save, reload and re-enter the formula. Leave five rows and five columns free. Use one argument per outcome, such as `=PARLAY_DEVIG(B2,C2,D2)`. Check for an A, B and C row before using the result. Two arguments still calculate a two-sided market.
