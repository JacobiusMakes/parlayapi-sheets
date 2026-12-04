# Which book changed the Hawks price?

[Try the exercise in your browser](https://jacobiusmakes.github.io/parlayapi-sheets/hawks-moneyline/). Read the four prices, pick a bookmaker and reveal the explanation.

[Download the Excel workbook](https://raw.githubusercontent.com/JacobiusMakes/parlayapi-sheets/main/workbooks/hawks-moneyline/hawks-moneyline.xlsx) to compare two observations of Atlanta to beat Philadelphia. Four rows and their formulas are included. You can open the workbook offline.

The public NBA preview listed the game for December 5, 2026 at 00:00 UTC. Both responses came before that scheduled start. The HTTP Date headers were December 4 at 20:04:35 and 20:08:40 UTC. The rows below match on event ID, bookmaker, market key and team.

| Book | First price | Second price | First market time (UTC) | Second market time (UTC) |
| --- | ---: | ---: | --- | --- |
| bet365 | −106 | −106 | 20:03:52 | 20:07:29 |
| BetRivers | −122 | −110 | 20:04:07 | 20:08:07 |

The bet365 market time advanced 217 seconds. The two observed Atlanta prices were identical. At BetRivers both the market time and price changed. Neither pair tells you what happened between requests.

## Try the comparison

1. Open the **Atlanta moneyline** sheet. Rows 14–17 preserve the HTTP time, price, market time and bookmaker time from each observation.
2. In a copy, change the second bet365 price in **C15** to −108. **D7** changes to *Price changed*. Clear C15 and the workbook asks you to check the prices.
3. [Open the public odds preview](https://parlay-api.com/try?utm_source=github&utm_medium=workbook&utm_campaign=hawks_moneyline_replay). Pick one available event, bookmaker, market and outcome. Record the returned price and any supplied market timestamp before comparing a later response for that same selection.

The source was the [public NBA moneyline endpoint](https://parlay-api.com/v1/try/basketball_nba/odds). Event ID `8cb70b76df89729e0316a68da9ed4bd4`, market `h2h`, outcome `Atlanta Hawks`. The URL returns a current board, so its contents can change.
