# ParlayAPI for Google Sheets

**Switching from demo to your own key?** In 1.3.3 each odds formula reads the key once. The same choice controls the routes and the demo label, even when one team search checks several sports. A running calculation can finish in its starting mode. Let it finish, then refresh before comparing results. [NHL and NBA in the same workbook](https://jacobiusmakes.github.io/parlayapi-sheets/#two-boards) · [LNH et NBA dans la même feuille](https://jacobiusmakes.github.io/parlayapi-sheets/#deux-ligues).

**Already using the kit?** Copy the latest [Code.gs](Code.gs) into your private Apps Script project, preserve your own edits, save and reload. Version 1.3.3 keeps raw API error messages and invoice links out of formula errors. Existing copies need this manual update. [How to recover from an account error](TROUBLESHOOTING.md#account-recovery).

**ParlayAPI account:** Free 1,000 credits a month, no card. Starter is $5 a month for 20,000 credits ([all plans](https://parlay-api.com/pricing)).

**Does your football model count the draw?** [Run a three-price check](#remove-the-margin-from-1x2-odds). The Everton estimate drops from 23.95% to 18.65% when the draw goes back in. Version 1.3.3 reads all three prices. If you previously passed a third price, update the script and recalculate those rows.

**Already tracking a board?** [Check how many refreshes your remaining credits cover](#how-many-refreshes-are-left). Update your private copy of [Code.gs](Code.gs) to 1.3.3 and reload the sheet to get the new menu.

**Start in your own sheet:** [install the kit](#install-about-2-minutes) (about 2 minutes) and type `=PARLAY_NBA_PREVIEW()`. No key needed.

[Copy a sportsbook grid into Google Sheets or Excel](https://jacobiusmakes.github.io/parlayapi-sheets/). Choose **Try two fictional books** or **Fetch NBA preview** for up to five games. Format column A as text, choose **Copy grid** and paste into A1. Each book has a column. The grid requires both teams’ prices for that game and book. It keeps games scheduled after you fetch, using your device clock. Quotes can have different ages.

Choose **View price rows** to see individual prices and their reported market times, including rows that may lack a matching side. Download either layout as CSV from the same response. A missing pair cannot tell you why a quote is absent.

**Two prices from the same book?** [See when a 42% prediction clears the break-even price](#check-a-moneyline-before-it-enters-your-model). Version 1.2.4 leaves a conflicting moneyline blank in the grid and skips it in the team lookup.

**Tracking spreads?** [Compare two point spreads for the same team](#compare-point-spreads-in-google-sheets) on one board.

**Tracking game totals?** [Compare Over 221.5 with Over 222.5 in a cell](#compare-game-totals-in-google-sheets). Try a fictional matchup without a key, then price your NBA refresh schedule. If your old copy reports no line when you search by team, update [Code.gs](Code.gs) to v1.3.3.

**Did the price move or did the line change?** [Compare two NBA player points pages](https://jacobiusmakes.github.io/parlayapi-sheets/nba-prop-movement/) and download a CSV of matched prices. Try the fictional example first. Your saved pages stay in your browser.

**Checking odds one game at a time?** [Calculate the cost of a single-event odds loop](https://jacobiusmakes.github.io/parlayapi-sheets/nba-props-budget/#event-odds). Eight games, four billable markets and two regions cost 64 credits per pass. With 1,000 credits and seven active days, two full passes a day cost 896 in total. Download the daily limits CSV to see what should remain after each day. These are planning figures. Your client must enforce the stop. [Try the Python example](https://github.com/JacobiusMakes/parlay-api-python/tree/main/examples/event-budget) to keep a daily count across restarts. Its offline demo makes no API requests.

**What does a busy month cost?** [Load five pages per check for 24 NBA nights](https://jacobiusmakes.github.io/parlayapi-sheets/nba-props-budget/#plan-100000-24-5-5-1). Polling every minute for five hours uses 108,000 credits. Waiting until the final 15 minutes to switch from 15-minute to one-minute checks uses 12,240 credits. Check both plan prices and try your own page count. Fewer checks can miss price moves.

**How often can I check NBA player props on the free plan?** [Compare two schedules and export a game-night CSV](https://jacobiusmakes.github.io/parlayapi-sheets/nba-props-budget/). Budget for ten nights, then enter your remaining credits before the next game. The calculator runs locally without a key. It does not fetch props or run a timer.

For a first import without installing Apps Script, [open the two-row spreadsheet exercise](https://jacobiusmakes.github.io/parlayapi-sheets/#practice-import). Its fixed CSV lets you check that the fictional Comets price lands in F2 (105) and the Owls price in F3 (-118).

To put the public NBA preview directly in a Google Sheet, [install the kit](#install-about-2-minutes) and enter this in an empty cell:

```
=PARLAY_NBA_PREVIEW()
```

The preview works without an API key. Separate functions let you build a board for a sport, look up a team or run the odds calculators. Without a key, `PARLAY_ODDS` and `PARLAY_BEST_LINE` use fictional sandbox data. With a saved key, they request the account’s available data for the chosen sport and market.

**Disclosure:** this kit is built and maintained by the founder of ParlayAPI. It is free and MIT licensed; the API it talks to has a free tier and paid tiers (see [pricing](https://parlay-api.com/pricing)). Nothing here is betting advice.

---

## Convert a moneyline price

At −122, a winning $100 stake earns $81.97 in profit. At −110, it earns $90.91. [Open the moneyline worksheet in Google Sheets](https://docs.google.com/spreadsheets/d/1SsyR_17CCVkrwuzmt_BD57pOOvFDIFJ0SVhQXyh-_pg/edit) and choose **File → Make a copy**, or [download the Excel workbook](https://docs.google.com/spreadsheets/d/1SsyR_17CCVkrwuzmt_BD57pOOvFDIFJ0SVhQXyh-_pg/export?format=xlsx). Paste a price into column A to see decimal odds, break-even percentage and net profit. The workbook includes the two historical Atlanta prices and accepts a copied minus sign.

## Try the offline workbook

[Compare two observations of Atlanta’s moneyline](workbooks/hawks-moneyline/). The December 4 worksheet shows two sportsbooks over four minutes. Both reported a newer market time. Only one had a different observed price.

For a first exercise you can open offline, try the [quote freshness workbook](workbooks/quote-freshness/). Its six fictional quotes show how a newly received price can already be old. You can edit the clocks and see which quotes qualify before installing Apps Script.

To see why a board can contain a team and still have no price for it, [run the three import cases in Google Sheets](workbooks/import-practice/). Download the workbook and change one dropdown. Its built-in formulas run on invented data without a key or script installation.

## Compare data sources

If you are choosing a data source before connecting this kit, [open the sports-data shortlist in Google Sheets](https://docs.google.com/spreadsheets/d/18mHNyHYu3TMdk00l9Zouou5RVmHyERVYNZKZjRmvAQg/edit?usp=sharing). The December 3, 2026 edition opens with two historical football datasets. Make a copy, choose the two resources you want to compare and keep trial notes beside each listing. The shortlist runs with ordinary spreadsheet formulas and needs no Apps Script or API key. An [Excel download](https://docs.google.com/spreadsheets/d/18mHNyHYu3TMdk00l9Zouou5RVmHyERVYNZKZjRmvAQg/export?format=xlsx) is also available.

## Check the archive before requesting prices

In the December 28, 2026 archive, one book had 241 Liga MX rows ending in March. A second had just 81 and reached December. Check six date ranges and rerun the lookups in Sheets.

- [Cuotas históricas de Liga MX y LaLiga en Google Sheets](https://jacobiusmakes.github.io/parlayapi-sheets/es/cuotas-historicas-liga-mx/)
- [Odds históricas do Brasileirão Série A no Google Sheets](https://jacobiusmakes.github.io/parlayapi-sheets/pt-br/odds-historicas-brasileirao/)

[Check the table-tennis archive in your browser](https://jacobiusmakes.github.io/parlayapi-sheets/archive-coverage/). The lookup reports rows and game dates for the requested sport and optional source. A zero applies to that archive filter. A positive count can include result-only rows and gaps between dates. Current odds availability needs a separate check.

After installing the kit, enter either formula in an empty cell with room for five columns and two rows. Each uses the public archive lookup even if the sheet already has an API key.

```
=PARLAY_ARCHIVE_COVERAGE("table_tennis")
=PARLAY_ARCHIVE_COVERAGE("nba", "draftkings")
```

## Install (about 2 minutes)

1. Open any Google Sheet (or make a new one at [sheets.new](https://sheets.new)).
2. In the menu bar click **Extensions > Apps Script**. A code editor opens in a new tab.
3. Delete the placeholder code in the editor (the empty `function myFunction() {}`).
4. Copy the entire contents of [`Code.gs`](Code.gs) from this repo and paste it into the editor.
5. Click the floppy-disk **Save** icon (or press Ctrl+S / Cmd+S).
6. Go back to your sheet tab and reload the page once.

That's it. Type `=PARLAY_STATUS()` in any cell. You should see a message confirming the kit is installed and running in demo mode.

The first time you use the **ParlayAPI menu** (see below), Google will ask you to authorize the script. It runs entirely inside your own Google account against your own sheet; the code is all in this repo where you can read every line.

## Try it (no account needed)

After installing the kit, try one formula in an empty cell:

| Type this | You get |
|---|---|
| `=PARLAY_NBA_PREVIEW()` | Up to five NBA events from the public preview, one row per returned team moneyline price |
| `=PARLAY_ARCHIVE_COVERAGE("table_tennis")` | Archive row count and first and last game dates for one sport |
| `=PARLAY_STATUS()` | Confirms install, shows demo vs live mode |
| `=PARLAY_ODDS("nba")` | A full odds board (demo data until you add a key) |
| `=PARLAY_DEVIG(410, 330, -165)` | Proportional no-vig estimates for home, draw and away |
| `=PARLAY_DEVIG(-108, -112)` | Fair no-vig probabilities and fair odds for a two-sided market |
| `=PARLAY_KELLY(1000, -110, 0.55)` | Recommended stake from a $1,000 bankroll at -110 with a 55% win estimate |
| `=PARLAY_HEDGE(100, "+250", -140)` | How much to hedge and what profit that locks in |
| `=PARLAY_FREEBET(50, "+300", -360)` | How to convert a $50 free bet into guaranteed cash |

The calculator functions (`DEVIG`, `KELLY`, `HEDGE`, `FREEBET`) use keyless endpoints or run locally. They are free, never use your key, and never spend credits, whether or not you set one.

Without a key, the odds functions (`PARLAY_ODDS`, `PARLAY_BEST_LINE`) return **synthetic sandbox data** so you can build and test your sheet. Demo output is clearly labeled `[DEMO DATA]` in the header, and the demo covers a small set of sports (nba, nfl, mlb, nhl, epl, tennis) with fictional prices. Some demo responses include only moneylines. It invents games for those sports all year, so a demo board does not show which sports are in season. Do not bet off demo numbers; they are fake by design.

## Go live (free key, no card)

**Premier League in Sheets** · Use `=PARLAY_BEST_LINE("Arsenal","epl")` before adding a key. The fictional demo can find Arsenal without a sport. With a key, a blank sport only checks NFL, NBA, MLB and NHL, costing up to four fresh requests without ever reaching the Premier League. [See the single-league budget](https://jacobiusmakes.github.io/parlayapi-sheets/#premier-league).

1. [Create your ParlayAPI account](https://parlay-api.com/signup?utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_nba_preview&utm_content=install_guide) to choose your own sport and market. Check [pricing](https://parlay-api.com/pricing) for current allowances and plan coverage.
2. In your sheet, open the **ParlayAPI** menu (appears in the menu bar after install; reload the sheet if you don't see it) and click **Set API key...**.
3. Paste the key and hit OK. Run **ParlayAPI > Test connection and check credits** to confirm.

Your key is stored in the script's Script Properties. It is never written into a cell, so it won't show up in the grid, in exports, or in printouts. One honest caveat: anyone you give **edit** access to the spreadsheet can open Extensions > Apps Script and see Script Properties. Share view-only copies, or share a separate sheet that IMPORTRANGEs your board, if the key must stay private.

## How many refreshes are left?

In a private sheet, select **ParlayAPI > Test connection and check credits**.
With a key saved, the menu makes one fresh account usage request. If your trial starts on first key validation, this check can start it. Only the
dialog shows the balance. The script skips the response cache and discards
profile fields. Without a key the menu checks the demo connection instead.
The status cell reports the saved mode and makes no network request.

Suppose the dialog reports **29 credits left**. One fresh US NBA moneyline
board uses one credit. Add separate spread and total boards and each full
check costs three. That leaves room for nine complete checks and two more
single boards, assuming no other usage.

Try these in three **separate, empty tabs** to leave room for the results.
With a key, each formula can make a billable request when it recalculates.
Without a key, these use fictional data.

```
=PARLAY_ODDS("nba", "moneyline")
=PARLAY_ODDS("nba", "spreads")
=PARLAY_ODDS("nba", "totals")
```

**Planning a month of NBA games?** Checking every 10 minutes for four hours
on 20 nights gives 480 checks. These examples assume one region, one fresh
request per board per check and no other usage.

- Moneyline alone uses 480 credits. [Start free with 1,000 credits](https://parlay-api.com/signup?utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_refresh_balance&utm_content=moneyline).
- All three boards use 1,440 credits. [Choose Starter at $5/month for 20,000 credits](https://parlay-api.com/signup?tier=starter&billing_interval=month&utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_refresh_balance&utm_content=three_boards).

Already have a key? [Review your existing plan](https://parlay-api.com/dashboard/billing)
or [estimate another schedule](https://parlay-api.com/cost). The formulas
do not run on a timer. Cache hits can reduce costs and retries can add calls.
At zero, pause paid requests until the reset or change your existing plan.

## Compare game totals in Google Sheets

A book offers +110 on Over 222.5. Another offers −105 on Over 221.5. If the teams finish with 222 points, the first bet loses and the second wins. That's why the sheet gives each line its own row.

**Try the exact comparison without a key.** [Install the current script](#install-about-2-minutes), paste this example at the end of the same file and save. Type `=SAMPLE_GAME_TOTALS()` in an empty cell with five clear columns. This fictional example runs locally in the script without fetching odds, even if you have a key.

```js
function SAMPLE_GAME_TOTALS() {
  function book(name, line, over, under) {
    return {key: name, markets: [{key: 'totals', outcomes: [
      {name: 'Over', point: line, price: over},
      {name: 'Under', point: line, price: under}
    ]}]};
  }
  var game = {home_team: 'Owls', away_team: 'Comets', bookmakers: [
    book('North', 221.5, -120, 100), book('South', 221.5, -105, -115),
    book('North', 222.5, 110, -130)
  ]};
  return [['Fictional side', 'Best', 'Book', 'Game', 'Start (UTC)']]
    .concat(parlayBestRows_([game], 'Owls', 'totals'));
}
```

South wins Over 221.5 at −105. North wins Under 221.5 at +100. Change South's `-105` to `-125` in the script and enter the formula again in a fresh cell. North should now win Over 221.5 at −120. The two 222.5 rows stay separate.

**Use a real NBA matchup.** In a private sheet, [set your account key](#go-live-free-key-no-card). Type a team from the day's slate into A1, then put this formula in B1.

```
=PARLAY_BEST_LINE(A1, "nba", "totals")
```

Either team selects the game. You get both directions where priced, with a row per distinct line and matchup. Check the opponent and start if your text matches multiple teams. A game can have a moneyline without any priced totals. For all matchups in one pull, use `=PARLAY_ODDS("nba", "totals")` instead.

### Budget for one US game totals board

Each fresh request for one league, one market and the US region costs one credit. For 20 nights at four hours each, assume one fresh request per interval, starting at the beginning and stopping before the end.

| Checks | Monthly credits | Plan with room for those calls |
| --- | ---: | --- |
| Every 5 minutes | 960 | [Use Free for five-minute checks](https://parlay-api.com/signup?utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_game_totals&utm_content=five_minute) |
| Every minute | 4,800 | [Choose Starter monthly for one-minute checks](https://parlay-api.com/signup?tier=starter&billing_interval=month&utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_game_totals&utm_content=one_minute) |

These are planning examples. You control refreshes. The formulas do not run on a timer. Cache hits can reduce calls, and other markets, retries or overlapping requests can add credits. Check your remaining allowance and [current plan limits](https://parlay-api.com/pricing). A fresh request can return the same price.

## Check a moneyline before it enters your model

Your model gives the Owls a 42% chance to win. North appears twice in one
response, once at +150 and once at +110. Which quote should your sheet use?

Taking +150 would put you above the 40% break-even mark. But the response
doesn’t establish which North price to trust. Leave North blank for the Owls.
South’s +125 needs 44.44%, so the same prediction falls short.

**Try this in a blank sheet.** Paste these fictional results into A1. Split
on tabs if the rows land in a single column.

```text
Matchup	Start (UTC)	Side	Best	Best Book	North	South
Comets @ Owls	2027-01-08T23:00:00Z	Comets	-140	North	-140	-145
Comets @ Owls	2027-01-08T23:00:00Z	Owls	125	South		125
```

In H2, paste the formula below, format it as a percentage and fill down to H3.
It uses the American price in column D. You should see 58.33% and 44.44%.

```
=IF(ISNUMBER(D2),IF(D2>0,100/(D2+100),-D2/(100-D2)),"")
```

**Use one snapshot for every team.** [Install the kit](#install-about-2-minutes)
in a private spreadsheet. Use a new tab called `Board` and put this in A1.

```
=PARLAY_ODDS("nba", "moneyline")
```

Without a key, this loads fictional games. For account data, set your key in
the ParlayAPI menu. In a separate tab, change each `D2` in the formula above
to `Board!D2` before filling down. That leaves room for more books and adds
no API calls. Check the matchup and start whenever the board changes order.

**Budget 20 nights of six hours each.** Allow one credit per fresh US NBA
moneyline request, regardless of the number of teams in that response.

- Every ten minutes uses 720 credits. [Start on Free with 1,000 credits a month](https://parlay-api.com/signup?utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_moneyline_check&utm_content=board_10m).
- Every two minutes uses 3,600 credits. [Choose Starter at $5 a month for 20,000 credits](https://parlay-api.com/signup?tier=starter&billing_interval=month&utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_moneyline_check&utm_content=board_2m).

These examples count checks from the start of each session up to, but excluding,
the end. The formula sets no timer. [Estimate another schedule](https://parlay-api.com/cost)
or [review your plan](https://parlay-api.com/dashboard/billing). Leave room for
other calls and retries.

## Compare point spreads in Google Sheets

The Owls win by five. Taking −4.5 would have won and taking −5.5 would have lost.
A higher payout on the second line buys a different bet.

**Try this without a key.** Paste the fictional rows into A1 of a blank tab
named `Board`. If they land in one column, split the text using tabs.

```text
Matchup	Start (UTC)	Side	Best	Best Book	North	South
Stars @ Owls	2027-01-02T23:00:00Z	Owls -4.5	-105	South	-110	-105
Stars @ Owls	2027-01-02T23:00:00Z	Owls -5.5	115	North	115	110
```

In another tab type `Owls -4.5` into A1 and put this in A2:

```
=FILTER(Board!A2:E,Board!C2:C=A1)
```

You should see **South at −105**. Change A1 to `Owls -5.5` to see **North at +115**.
The filter reads your existing board. It makes no API requests. If several games
match, check the matchup and start in columns A and B.

**Switch to an NBA spread board.** [Install the kit](#install-about-2-minutes)
in a private sheet. Replace the fictional rows on Board with this formula in A1.
With an account key, recalculation can spend credits. The keyless demo can
lack spreads.

```
=PARLAY_ODDS("nba", "spreads")
```

Copy the exact team and signed line from column C into the other tab’s A1.
Both the grid and `PARLAY_BEST_LINE` keep each returned line separate. If a book
quotes conflicting prices for the same team and line, its cell stays blank.
A missing point never counts as a zero spread.

**How often will you refresh?** For one fresh US NBA spread request per check,
three hours on 24 nights costs one credit per check. Filtering more teams locally
adds no calls.

- Every five minutes → 864 credits. [Free includes 1,000 a month](https://parlay-api.com/signup?utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_spread_lines&utm_content=spread_5m).
- Every minute → 4,320 credits. [Starter includes 20,000 for $5/month](https://parlay-api.com/signup?tier=starter&billing_interval=month&utm_source=github&utm_medium=sheets_setup&utm_campaign=sheets_spread_lines&utm_content=spread_1m).

These are budgets for manual checks. The formula sets no timer. Cache hits can
reduce usage. Other calls and retries count against the same allowance.
[Check your current plan](https://parlay-api.com/dashboard/billing) or
[price another schedule](https://parlay-api.com/cost).

## Function reference

### `=PARLAY_NBA_PREVIEW([refresh])`

Fetches the [public NBA preview](https://parlay-api.com/v1/try/basketball_nba/odds). Leave seven columns clear for the event ID, away team, home team, book key, outcome, American price and reported market time. A blank time means the market supplied none. The formula identifies a successful zero-event response separately from a response containing games with no usable team prices. A failed request appears as an error.

To refresh manually, use `=PARLAY_NBA_PREVIEW(ParlaySettings!$B$1)` after running **ParlayAPI > Refresh now** once. The kit can reuse a cached sample. Each cache miss requests one board, including when a key is saved.

### `=PARLAY_ODDS(sport, [market], [refresh])`

The board shows a row for each priced selection, one column per sportsbook, and **Best** and **Best Book** columns. For spreads and game totals, the sheet skips missing thresholds and leaves conflicting prices from the same book blank at that line.

- `sport`: `"nba"`, `"nfl"`, `"mlb"`, `"nhl"`, `"epl"`, `"ncaaf"`, `"wnba"`, `"mls"`, `"atp"`, `"wta"`, `"ufc"` and more, or any full ParlayAPI sport key like `"basketball_nba"`. A league with no games posted, such as one in its off-season, returns a message instead of a board.
- `market` (optional): `"moneyline"` (default), `"spreads"` or `"totals"`. Spreads and totals rows are labeled with their line (for example `Over 221.5`); books are only filled in on rows whose exact line they offer.
- `refresh` (optional): point it at `ParlaySettings!$B$1` and the **ParlayAPI > Refresh now** menu item will recalculate the board on demand.

The Best column compares American prices for the same selection. For example, −105 pays more than −120. Both −100 and +100 pay even money. Best Book keeps the first book in a payout tie. Blank or malformed prices leave the book’s cell empty.

### `=PARLAY_BEST_LINE(team, [sport], [market], [refresh])`

Returns a small table with the best available price for a team: Side, Best Price, Book, Matchup, Start time. `team` is a case-insensitive partial match ("lakers" works).

For `"totals"`, enter either team to compare full-game totals. Enter `"Over"` or `"Under"` to see just that direction across games. [Try the totals example](#compare-game-totals-in-google-sheets).

Passing `sport` is strongly recommended. With an account key, an unspecified sport scans NFL, NBA, MLB and NHL in order until a match. Each fresh account request can spend credits. The fictional sandbox also includes EPL and tennis in its scan list. A failed request stops the scan and shows the error.

### Remove the margin from 1X2 odds

Copy [Code.gs](Code.gs) into your private sheet under **Extensions → Apps Script**, save and reload. Leave five rows and five columns clear. Try this saved FanDuel example from December 28, 2026 at 03:13 UTC.

```
=PARLAY_DEVIG(410,330,-165)
```

Rows A, B and C follow the order of the inputs. Format the Fair Prob column as percentages with two decimal places.

* Everton +410 → 18.65%
* Draw +330 → 22.12%
* Manchester City −165 → 59.23%

For your own match use `=PARLAY_DEVIG(B2,C2,D2)` with home, draw and away from one book, the same snapshot and the same settlement rules. Use semicolons if your locale requires them. The three-price calculation runs locally without a key. It divides each implied probability by their sum. This is one way to allocate the margin. The result is a market estimate.

Earlier versions ignored a third argument. With just the two teams, Everton comes out at 23.95% **conditional on a winner**. If any 1X2 price is missing, skip the row. Never treat a missing draw as a two-way market.

For another match, use `=PARLAY_ODDS("epl","moneyline")` on a separate tab. A private account key requests the US board. Without one you get fictional data. Only use complete rows from the same book. [Estimate a monthly board budget](https://jacobiusmakes.github.io/parlayapi-sheets/#three-prices).

### `=PARLAY_DEVIG(oddsA, oddsB)`

Give it both sides of the same market (ideally from a sharp book) and it removes the vig using ParlayAPI's no-vig calculator. Returns a table with implied probability, fair probability and fair American odds for each side, plus the hold. Format the probability cells as percentages and they read naturally.

For these calculations enter American odds such as `-110` or `150`, or decimal odds such as `1.91`. The kit treats magnitudes of 100 and above as American.

### `=PARLAY_KELLY(bankroll, odds, prob, [fraction], [details])`

Kelly criterion stake sizing. Returns the recommended stake in dollars as a single number, so you can reference it in other formulas. `prob` is your estimated win probability between 0 and 1 (55% = `0.55`). `fraction` defaults to 0.25 (quarter Kelly), the sane choice for noisy estimates; use `1` for full Kelly if you enjoy variance. Pass `TRUE` as `details` for a full breakdown table instead of one number.

A classic combo: devig a sharp book's two-sided price to estimate the true probability, then Kelly-size your bet at a soft book's better price. See the template below.

### `=PARLAY_HEDGE(originalStake, originalOdds, hedgeOdds, [target])`

You have a bet on and the other side is now available somewhere: this returns the hedge stake and what each outcome pays. `target` is `"equal_profit"` (default), `"guaranteed_minimum"` or `"free_roll"`.

### `=PARLAY_FREEBET(amount, betOdds, hedgeOdds)`

Free bet conversion: hedge stake, guaranteed cash, and the share of face value you keep. Rule of thumb the table will confirm: the higher the price you take with the free bet, the better the conversion.

### `=PARLAY_STATUS()`

Shows the account mode for `PARLAY_ODDS` and `PARLAY_BEST_LINE`. The NBA preview always uses the public sample. Useful as a header cell in shared sheets.

## The line-shopping board template

A ready-to-use layout you can build in about three minutes.

**1. Settings tab.** Run **ParlayAPI > Refresh now** once. It creates a `ParlaySettings` tab with a timestamp in `B1`. That cell is your refresh handle.

**2. Board tab.** Create a tab named `Board`. In `A1`:

```
=PARLAY_ODDS("nba", "moneyline", ParlaySettings!$B$1)
```

The formula spills: columns A to E are Matchup, Start (UTC), Side, Best, Best Book, and every sportsbook gets its own column from F onward. Rows are teams: each game contributes one row per side, exactly the "teams down rows, books across columns" board you'd otherwise build by hand from six sportsbook tabs.

**3. Highlight the best price in each row.** Select the book columns from row 2 down, for example `F2:T200`. Then **Format > Conditional formatting > Custom formula is**:

```
=AND(ISNUMBER(F2), OR(F2=$D2, AND(ABS(F2)=100, ABS($D2)=100)))
```

Pick a green fill and click Done. The rule compares each book with the Best price in column D. If the best price is even money, it highlights both −100 and +100. Apply the rule to the columns your books occupy.

**4. Make it readable.** Freeze row 1 (**View > Freeze > 1 row**), bold it, and set column B's number format to date time. Optional: a filter on row 1 (**Data > Create a filter**) lets you collapse to one matchup.

**5. Refresh on your schedule.** Odds responses are cached for about a minute, and Sheets custom functions only recalculate when their inputs change. That's why the formula references `ParlaySettings!$B$1`: clicking **ParlayAPI > Refresh now** clears the cache and stamps a new time into that cell, and every formula pointing at it refetches. No key-burning background polling, you pull when you're actually looking.

**Bonus block: devig + Kelly edge finder.** On another tab:

| | A | B |
|---|---|---|
| 1 | Sharp side A odds | `-108` |
| 2 | Sharp side B odds | `-112` |
| 3 | Devig table | `=PARLAY_DEVIG(B1, B2)` |
| 8 | Your price at a soft book | `-102` |
| 9 | Bankroll | `1000` |
| 10 | Kelly stake | `=PARLAY_KELLY(B9, B8, E4)` |

`E4` is the Fair Prob cell for side A inside the devig spill (the table spills from B3, so its header sits on row 3 and side A on row 4; click the cell to confirm once the spill appears). If the stake comes back 0, the calculator is telling you the soft price isn't actually beating the fair line, which is worth knowing before you bet, not after.

## Credits, quotas and being honest about limits

- **What costs what.** The calculator endpoints are free and keyless. The live odds endpoint costs credits per fresh request (moneyline for one sport in one region costs 1 credit; the exact schedule is published at [`/v1/meta/credit-costs`](https://parlay-api.com/v1/meta/credit-costs)). The free tier includes 1,000 credits a month; paid tiers are listed at [parlay-api.com/pricing](https://parlay-api.com/pricing).
- **Reuse one board.** Each fresh board call costs the same regardless of row count. Refer to those rows from other cells. Independent formulas can fetch separately when they run together or when a large response skips the cache.
- **Google's own quotas exist too.** Apps Script caps UrlFetch calls per day and custom function runtime at 30 seconds. The cache keeps normal use nowhere near those limits, but a sheet with hundreds of independent odds formulas can hit them. Symptoms and fixes are in [TROUBLESHOOTING.md](TROUBLESHOOTING.md).
- **Data freshness.** With the 60 second cache, a board can be up to a minute behind the API. This kit is for line shopping and analysis, not for beating in-play markets from a spreadsheet.
- **Check your own usage** any time at [`/v1/usage`](https://parlay-api.com/v1/usage) (needs your key) or on your dashboard.

## Testing

The odds math, devig table construction, board building, best-line selection, caching behavior and error mapping are covered by automated tests that run the actual `Code.gs` under node with the Apps Script services mocked (fixtures were recorded from the real API; capture context sits in `test/fixtures/`):

```
node test/run-tests.js
```

Honest limitation: Google Apps Script itself cannot be executed headless, so the tests exercise the logic in plain V8 with `UrlFetchApp`, `CacheService` and `PropertiesService` mocked. The Apps Script runtime pieces (menu, prompts, authorization, real CacheService) are outside what automated tests can reach; the 2-minute install above plus `=PARLAY_STATUS()` and one `=PARLAY_ODDS("nba")` is the smoke test for those, and issues are very welcome if anything misbehaves in a real sheet.

## Troubleshooting

See [TROUBLESHOOTING.md](TROUBLESHOOTING.md) for the greatest hits: `#NAME?`, permission prompts, `Loading...` cells, stale data, quota errors, and demo-mode questions.

## Related ParlayAPI tools

- [parlay-api-python](https://github.com/JacobiusMakes/parlay-api-python): the Python SDK, if you outgrow Sheets
- [parlayapi-line-shopper](https://github.com/JacobiusMakes/parlayapi-line-shopper): the same line-shopping idea as a CLI
- [parlayapi-arb-scanner](https://github.com/JacobiusMakes/parlayapi-arb-scanner): cross-book arbitrage scanner
- [betting-model-starter](https://github.com/JacobiusMakes/betting-model-starter): build your own model on historical closing lines

## License

MIT. See [LICENSE](LICENSE). Bet responsibly; if it stops being fun, stop.

---

Part of the [ParlayAPI](https://parlay-api.com) ecosystem: a sports odds API with a free tier of 1,000 credits per month, no card required. Explore all the tools at [github.com/JacobiusMakes](https://github.com/JacobiusMakes).
