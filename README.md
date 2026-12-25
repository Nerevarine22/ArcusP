# Perp tools

## Perp Wrapped 2026

Open [Perp Wrapped](https://perp-tool.vercel.app/wrapped) from the project
chooser or run `npm run dev` and visit [the local page](http://127.0.0.1:3000/wrapped).
The page shows a dark winter cover until the first report is ready.
Card controls and downloads appear only for generated reports.

Paste public addresses separated by whitespace, commas or semicolons. EVM addresses
are checked on selected projects among Arcus, TxFlow, RISEx, Hyperliquid,
Lighter and Lighter RH.
BULK uses Solana addresses. Pacifica accepts both EVM and Solana addresses.
Select one project and enter multiple compatible addresses to get one combined
card. Progress shows the unique wallet count and the completed checks.
Each compatible wallet and project pair counts as one check.
Repeated EVM addresses count once regardless of case.
Solana addresses are case-sensitive. Each project receives only compatible addresses
through `POST /api/wrapped`. Wrapped keeps the scans in page memory and skips research
collection. No wallet connection or signature is needed.

Use **Manual entry** for Extended, Omni by Variational, Nado and ONDO. Enter 2026
volume and fees paid in USD. You can leave unknown
fields blank. Enter volume once without a ticker or split it across tokens.
Each row contributes to total volume. Only rows with a ticker count toward
the most traded token. These entries work without wallets and can be edited after
scanning without another request. Only wallet records contribute fills and
active days. The Omni card is labeled **Variational**.

On Vercel, scanned project volumes come directly from the wallet records.
Only the local development server (`npm run dev`) allows adjustments to scanned
volumes. Adjustments last until the next scan.

For Pacifica, enter each trading account separately. The public
[trade history API](https://docs.pacifica.fi/api-documentation/api/rest-api/account/get-trade-history)
returns fills by account. Wrapped reads up to 50 pages of 1,000 records per
address and counts perpetual trades only. Incomplete scans are flagged.
[Listing subaccounts](https://docs.pacifica.fi/api-documentation/api/rest-api/subaccounts/list-subaccounts)
requires a signature.

**Lighter** covers Lighter Core. **Lighter RH** covers the [separate exchange on
Robinhood Chain](https://docs.robinhood.com/chain/lighter-domains/). Each uses
its own [account lookup](https://docs.lighter.xyz/api/account/accountsbyl1address)
for the same EVM address. Wrapped includes the main account and personal
subaccounts, excluding managed pools, spot and binary options.

For each address on each exchange, Wrapped reads up to 25 pages of 1,000
[perpetual orders](https://docs.lighter.xyz/developers/integration-guides/aggregated-trades).
It uses each group's executed USD amount, fill count and positive trading and
integrator fees. For orders spanning UTC dates it checks [individual
fills](https://docs.lighter.xyz/api/orders/trades) to assign each execution
to its day and apply the account's maker or taker rate. These additional
lookups share a budget of 15 pages of 100 fills. If history is incomplete,
the card is marked as partial. An address with no account adds no card.

Trading cards count fills from 1 January 2026 UTC through the scan time or the end of
2026, whichever comes first. Volume sums executed size times price. Each UTC date
with a fill contributes one active day across all included wallets. Arcus covers
subaccounts 0–9. The Hyperliquid card uses one `userFillsByTime` history per
address and combines native perpetuals, Entropy IO (`io:`) and trade.xyz (`xyz:`).
Both the poster and **Breakdown** show the volume for each group under the total.
Each fill contributes once. Spot and other HIP-3 deployments are excluded. The
market prefix identifies the deployment regardless of the trading interface.
The Hyperliquid scan uses the existing `entropy` key.
Wrapped checks up to eight pages of 2,000 records each. It flags scans at the
[documented retention threshold](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint)
of 10,000 fills as partial, even when the API returns additional rows. Empty
groups on a partial card show a dash. Incomplete history
is marked on the affected cards. Fees paid are positive execution charges in USD
and USDC before rebates. Funding is excluded. Other fee currencies and unknown
tickers are skipped and marked as partial data. **Most traded** is the base
symbol with the highest combined USD volume. Equal totals use alphabetical order.
Market variants such as BTC-USD and BTC/USDC share a total across all included
wallets and projects. Each fill contributes once.

Project cards in **Breakdown** show the active day count, longest streak of consecutive UTC days
and highest volume month. The card ranks up to three tokens across selected
wallets. The first token appears under **Most traded**. The highlighted share uses total
recorded volume, including other and unidentified tokens. On Hyperliquid, a
larger deployment can take the leading token's place in the highlight. Native
perpetuals alone fall back to the top token. Partial cards use available fills.
The share and the ranking are omitted on cards with only points.

Wrapped hides PnL in the interface, image descriptions and all exports.
Scans still calculate realized trading PnL after fees and rebates when data
is available. Wrapped excludes unrealized changes and does not add funding.
Arcus, RISEx and Pacifica use their reported fill PnL. TxFlow and Hyperliquid
report trading fees separately, so Wrapped subtracts the signed execution fee
once per fill. For BULK, Wrapped estimates realized PnL using
[average entry prices](https://docs.bulk.trade/bulk-exchange/Price-Indices#entry-price)
per account and market. It replays the complete history to establish the
starting position, then counts only 2026 gains, losses and fees.

When execution history is complete and position sizes can be reconciled,
the scan also retains the largest single-position gain and loss for each
project. Only positions opened and fully closed during 2026 qualify. The
calculation sums sales minus purchases and signed fees across partial fills
and splits single-fill reversals by size. Wallets, subaccounts and markets
are replayed separately. Incomplete histories, ambiguous order groups,
Pacifica trades without starting sizes and manual entries are excluded.
These amounts stay off the cards and downloads.

Manual trading data stays in page memory. Use a dot or comma for decimals
and omit digit grouping. Enter zero for known zero fees. Clear the fields and
select **Remove data** to remove the project's entry.

The browser renders one PERP Wrapped card per project with activity or manual data.
With two or more projects, you can download the cards together in a ZIP.
The preview and ZIP include a summary card from three projects onward.
The summary shows total trading volume, fees and the most traded token when
available. Choose a color below the summary to change its background, chart
and tree. The chart separates Hyperliquid volume into native perpetuals,
Entropy IO and trade.xyz. Each fill counts once toward the total.
The tree sits in the lower right corner. The radar uses a linear scale from zero
at the center to the largest recorded project volume at the outer ring. A compact USD amount
appears beside each logo. Select **Breakdown** for full amounts. If a project
has no recorded volume, the chart uses horizontal bars with a dash for each
missing amount. The **Snow** switch controls the background
animation. It starts off with reduced motion and does not affect exported images.
Project posters show trading volume, fees and the most traded token when known.
Volumes of at least a million dollars use compact notation on those posters.
Select **Breakdown** to see full dollar figures, top tokens and trading activity.
This changes both the preview and the PNG and ZIP downloads.
Reports without volume show the breakdown automatically.
Use **Download PNG** below the card or in the enlarged preview to save the
current image. Cards default to 4:3 landscape (1920 × 1440). Select **Portrait**
for vertical cards (1080 × 2050) and select it again to return to 4:3.
This setting also applies to copied images and every card in the
ZIP. Landscape filenames end in `-4x3.png`. Generated reports have **Copy image** and
**Download all cards (.zip)** for the full set.
Cards and filenames omit wallet addresses. The renderer uses the supplied
PEPR Wrapped kit's tree texture, Arcus, TxFlow and Hyperliquid marks and Manrope
figures from `public/wrapped/kit/`. Card labels use the local Space Grotesk
SemiBold font. RISEx, BULK, Pacifica, Variational and Extended use the site's existing
marks. Nado uses the [app symbol](https://app.nado.xyz/icon.svg).
ONDO uses the white symbol from [Ondo Finance](https://ondo.finance/).
Lighter uses the [Lighter mark](https://lighter.xyz/media/logo-mark.svg).
Lighter RH uses the [Robinhood feather](https://cdn.robinhood.com/assets/generated_assets/hoodchain_docsite/feather-dark.svg).
Each project card centers its logo on the tree using its visible bounds. Statistics come from the
selected report. The kit's demo values and editor are not part of the app.

### Optional Extended API for local development

Extended wallet scans are available only through direct local API requests.
The Wrapped interface uses manual entries for Extended even in development.

[Extended's API](https://api.docs.extended.exchange/) requires authentication
for trade history and rewards. To enable it locally, set
`WRAPPED_EXTENDED_KEYS` in `.env.local` to a JSON object mapping each EVM wallet
to its array of read-only API keys, one per trading subaccount. See
[`.env.example`](.env.example). Production builds ignore this mapping.
Keep the dev server local. Anyone with access to the local route and a mapped
address can read that wallet's aggregate activity. Never include signing keys.

The server queries only configured wallets, paginates perpetual trades per
subaccount, and reads the client's rewards once per wallet, using the first key.
It sums Xpoints for epochs ending in 2026 through the scan time.
Only included subaccounts contribute to trade totals.

## Variational premarket valuation

The first FDV scenario on `/variational` uses the public Lighter VARIATIONAL
market's mark price, refreshed every minute while the page is visible. The
server queries `orderBookDetails?market_id=4098` and validates the exact active
perpetual market and unscaled contract before returning a quote. Missing or
failed quotes remain unavailable; they never become zero or an index-price fallback.

Premarket FDV = mark price × the editable illustrative token supply. Point value
then uses FDV × 32% × user points / total points. The starting pool is 10,350,000
points, and the 1B supply remains an assumption. Changing supply changes a price-derived FDV and
USD valuation; fixed-FDV scenarios remain independent of supply. A new visitor
starts in premarket mode, and selecting that row follows refreshed prices.
Editing FDV or choosing a fixed row switches to manual mode. Previously saved
manual calculations retain their values and mode.

Sources: [Lighter prelaunch pricing](https://docs.lighter.xyz/trading/prelaunch-markets),
[Lighter public SDK schema](https://github.com/elliottech/lighter-python/blob/main/docs/PerpsOrderBookDetail.md),
[Variational allocation](https://docs.variational.io/token/usdvar).

## Multi-project wallet comparison

Open `/compare` directly; this page is not linked from the home page. Select two to five
projects using their logo cards, then confirm the selection. Arcus, TxFlow,
RISEx, Entropy and Variational are supported. Enter one public EVM address per API-supported project,
optional points alongside each wallet, and combined net deposits. The same
address on different exchanges is supported; one account cannot be counted twice.
Use **Change projects** to revise the set. Matching wallets, reports and rewards
are retained; a changed project set clears the combined deposit. Existing
two-wallet browser data migrates without losing its inputs or matching reports.

Variational uses manual current equity and points; its wallet address is optional.
Enter equity in USD including open-position PnL. No trade API is called for this
project. Its balance contributes to the combined equity calculation, while trade
PnL, fees and funding remain unknown. Loaded volume and execution costs cover
API-supported accounts only. Variational point scenarios start with the existing
calculator's editable 10,350,000 pool and 32% allocation. The history-based PnL mode is
unavailable when a manual-equity project is selected.

The comparison requests available history independently of point distributions.
It shows each wallet and combined net PnL, current equity, executed volume,
maker/taker execution fees and funding. The default **Account equity** mode uses
combined current equity minus manually entered total net deposits (deposits
minus withdrawals for the selected accounts). Transfers between these accounts
cancel out. Equity already includes unrealized PnL, execution fees and funding;
these amounts are not deducted again. This mode works with incomplete trade
history when every selected equity is available. Blank net deposits remain
unknown; an explicitly entered zero is supported. Inputs persist and net deposits
are cleared when either project or wallet changes.

**Refresh balances** calls `/api/compare/balance` independently of history scans.
Account balances are added directly; net cost is combined net deposits minus
that sum, and net PnL is the opposite sign. Execution fees, funding and past PnL
are never deducted from this balance-based result again. Each API balance has
its own source and timestamp. Saved snapshots older than a minute, including
legacy snapshots without balance-source metadata, are refreshed once on entry.
Failed balance requests remain unknown instead of reusing an old amount.

Arcus balances sum `/v1/account.equity` for subaccounts 0–9; TxFlow uses perpetual
`marginSummary.accountValue`; RISEx uses `summary.total_account_value`. Entropy
queries `userAbstraction`: unified accounts use `spotClearinghouseState` USDC
`total` once, including holds; standard accounts use the `io` DEX account value.
The unified balance must not be added to DEX equity or reduced by holds again.
Its account scope is the shared Hyperliquid USDC balance, while trade analysis
continues to cover only `io:` markets. Unsupported portfolio modes stay unknown
until a complete valuation is implemented. Variational remains manual.

**Trading history** remains available as an independent calculation and in the
comparison table. For TxFlow, RISEx and Entropy, history net PnL is
loaded realized trading PnL minus net execution fees plus funding and current
unrealized PnL. Arcus uses current equity minus cumulative net deposits across
subaccounts 0–9, so fees and funding are already included. Entropy includes only
`io:` markets. Missing or incomplete required data prevents a combined history net PnL;
volume and fees are explicitly labeled as loaded amounts.

Inputs and normalized results persist in the browser under `perp-wallet-pair-v1`.
Manual points, FDV, assumed total points and allocation can be entered for each
Arcus, TxFlow, RISEx or Variational wallet. Blank points explicitly exclude that reward;
Entropy has no points model. Net result including estimated rewards is the
selected base PnL plus the proportional point values. Fees and funding are
already in base PnL. A two-project grid varies the FDVs independently and shows
above/below break-even estimates, reward coverage of the net loss and each
project's conditional break-even FDV with all other project FDVs fixed. With
three rewarded projects, choose the row and column project for the grid; other
rewards stay at their selected FDVs and remain included in every total. Legacy
wallets on the same project share FDV/pool/allocation and cannot exceed its
total points pool together. Use points from the same period as the selected
account PnL. Token eligibility, allocations, conversion and realizable proceeds
remain assumptions. Changing a wallet clears its points and assumptions.
The JSON export includes all selected records, their source timestamps, completeness
flags, combined metrics, reward assumptions and the equity calculation with manual net deposit
provenance. This page does not save a paired record to the
research database, match hedge legs or verify delta neutrality. API snapshots
are read independently and may have slightly different timestamps.

## Wallet research collection

Arcus and TxFlow wallet analyses are automatically saved to a private Neon PostgreSQL dataset.
One record per exchange/wallet contains separate weekly/epoch observations, point provenance,
trading metrics, holding mix and completeness flags. Repeat scans merge without duplicating wallets.
Set private `DATABASE_URL`, run `npm run research:init`, and redeploy. Export with
`npm run research:export` to JSON and CSV. See [setup and dataset format](docs/wallet-research.md).

## Extended points calculator

The calculator is available at `/extended` and from its card on the project
chooser. The home page and exchange navigation are enabled by default.

The page uses Extended's official header logo, symbol, locally bundled Inter fonts,
black background and teal `#00BC84` accent from https://extended.exchange/.
The app reference itself returned HTTP 403 during development, so the public
official website and the supplied points image were used for visual reference.

Inputs are manual Xpoints and FDV (starting scenario **$500M**). Extended's
[published conversion](https://t.me/extended_updates/395) is approximately
**4.2857 XTEN per Xpoint**, calculated from **300M XTEN** and **70M Xpoints**.
The XTEN estimate updates as Xpoints are entered. The summary and FDV table
value that quantity at **FDV ÷ 1B XTEN**. Settings persist separately under
`extended-estimate-v1`, preserving Arcus and TxFlow settings.
The fixed scenarios run through $1B:
**$150M, $250M, $300M, $500M, $800M, $1B**. The FDV preset buttons use the same values.
The Hyperliquid row refreshes every minute using the XTEN perpetual mark price
from its public API. Its implied FDV uses the same **1B XTEN** supply. Selecting
the row applies the quoted FDV at that time. Manual values remain editable.

A Next.js App Router and TypeScript app with Arcus, TxFlow and Extended tools
and an enabled multi-exchange project chooser. Add future projects through `lib/projects.ts`.

## Enable or disable the project chooser and TxFlow

To preview TxFlow separately, set `TXFLOW_ENABLED=true` in the ignored
`.env.local` and restart the local server after building the updated source.
This enables `/txflow`, `/txflow/wallet` and its API independently when the
project chooser is disabled. The override defaults to disabled when unset;
remove it or set it to `false` to hide TxFlow again.

The project chooser, exchange pages and **All projects** navigation are enabled
by default locally and on deployments. `NEXT_PUBLIC_MULTI_EXCHANGE_ENABLED=false`
temporarily disables the hub; set it to `true` or remove it to enable the hub again.
This public boolean is bundled into browser navigation as well as read by the
server, so rebuild/restart after changing it. Local `.env.local` stays ignored.

When disabled, `/` redirects to `/arcus`; TxFlow routes/API also remain disabled
unless the separate `TXFLOW_ENABLED` override above is enabled. The source,
assets and saved browser settings are retained in both modes.

The Arcus points estimator lives at `/arcus`, with wallet analytics at
`/arcus/wallet`. The previous `/wallet` URL redirects to `/arcus/wallet`.
When multi-exchange mode is enabled, both Arcus tools have an `All projects` link.
Existing stored names, wallet addresses and estimator settings are preserved.

Arcus nickname searches read the local
`leaderboard-season-1-2026-12-24.json` through `GET /api/points?name=Witty%20Phoenix`.
The full snapshot stays on the server; only the matching entry is sent to the browser.
The previous `leaderboard-season-1-2026-12-18.json` is used for weekly comparisons.
All earlier snapshots are retained as archives and contribute to weekly analytics.
The 24 December download records Week 12, distributed on 23 December at 20:00 UTC.

## Local development

```powershell
npm install
npm run dev
```

Open http://127.0.0.1:3000 to use Arcus, or select an exchange when multi-exchange
mode is enabled. Arcus search ignores letter case and extra spaces.
The interface, validation messages, and API errors are in English.
The Arcus nickname is remembered in browser storage and shared between the points
estimator and wallet analytics inputs, including after a reload. Clearing either
nickname field clears the saved name.
The wallet address is also remembered across navigation and reloads. Clearing
the wallet input removes the saved address.
The estimator also remembers manual points, FDV, airdrop allocation, total pool,
and matrix view. A saved nickname calculation reloads its leaderboard entry from
the active snapshot, restoring rank and weekly comparison without another search.

## Brand assets

Visual reference: https://arcus.xyz/brand-kit. Official logo SVGs are bundled in
`public/brand`; Hedvig Letters Serif and Satoshi fonts from the brand-kit page
are bundled in `public/fonts` so the app has no external font dependency.
Brand palette: sand `#E8DDBE`, forest `#1E3B25`, dark `#0F140D`, cream `#F5F2EB`.
This is an unofficial community tool.

TxFlow's calculator lives at `/txflow`. It uses manual user points and selectable
total pool scenarios from the supplied simulation: Basic **45.6M**, Bullish
**52.1M**, or Manual. The last custom pool is retained when switching scenarios.
These approximate totals are assumptions, not official TxFlow totals. FDV presets
are **$100M, $250M, $500M, $750M, $1B** and allocations **15%, 20%, 25%, 30%**.
It uses the same proportional calculation as Arcus. The matrix
switches between per-point and personal values, and cell selection updates the
scenario controls. Inputs and display mode persist separately under
`txflow-estimate-v1`, leaving Arcus calculations untouched. Existing custom totals
migrate to Manual mode. Only final display values are rounded: exact division
gives $4.39 for Basic $1B/20% and $4.80 for Bullish $1B/25%, slightly different
from the reference image's $4.38/$4.79.

TxFlow visual references: [brand kit](https://docs.txflow.com/resources/brand-kit),
[trading app](https://app.txflow.com/trade/SNDK-USDC), and
[Squad Bounty](https://app.txflow.com/campaign/squad-bounty). Official PNG logos
and Space Grotesk / PP Mondwest WOFF2 fonts are bundled under `public/brand/txflow`
and `public/fonts/txflow`. The design uses the brand's green accents (`#8DF885`
dark, `#33DC26` light), dark exchange surfaces, square borders, and pixel display
type. Styles are scoped to `.txflow-page` for safe navigation between projects.

The app starts in dark mode. The sun/moon button in the header switches themes
and saves the preference in the `arcus-theme` cookie for one year. The server
renders the saved theme so reloads do not flash the other theme.

## Checks and production

```powershell
npm run typecheck
npm test
npm run build
npm start
```

## Airdrop model

FDV presets: $500M, $1B, $1.5B, $2B, $3B. Allocation presets: 10%, 15%, 20%, 25%, 30%.
The Arcus default pool is **11,000,000 points**, a reference assumption rather than
the current Season 1 total. Enter a custom pool or use the snapshot's point total.

Estimated value = FDV × (allocation / 100) × (your points / total points).
The matrix shows value per point or a personal estimate. Selecting a cell
synchronizes the FDV and allocation controls. Editing points manually clears
the linked participant and rank. Token amounts require a known token supply.
These are hypothetical scenarios; a token launch and airdrop are not guaranteed.

`npm test` checks all 15 reference values and calculation edge cases.

## TxFlow wallet analytics

Open `/txflow/wallet` from either TxFlow tool. `POST /api/txflow/wallet` proxies
read-only queries to `https://rpc.txflow.com/info` with
`x-api-version: 2026-08-16`; no authentication, wallet connection, or signature.
Points are entered at the top beside the wallet and analysis scope. Three main views:

- **Awarded epochs only** (default): enter each included epoch's points separately;
  the total is summed automatically once all fields are valid, including zero.
  There is no separate combined-total input or fallback; missing epoch points keep
  the combined ratio unknown. Per-epoch inputs are shared across analysis modes. Only confirmed
  received distributions contribute executions, fees and funding. Gaps between
  selected epochs are excluded, while fills within gaps may establish FIFO context.
- **Season 1 / individual epoch**: enter each epoch's points separately. Both S1
  epochs appear as selectable analysis cards with their own volume, fees, ratios,
  markets, holding profile, maker/taker volumes, paid fees, rebates and net fees by role.
  Pending distributions retain trading statistics. Unknown execution roles stay separate;
  fee amounts include USDC only and reconcile to each epoch's supported fee total.
- **All available history**: all indexed activity, including ongoing or unawarded
  periods. Ratios are calculated per matching epoch, not against an incomplete total.

S0 covers activity before 12 October 2026. S1 trading windows run Monday 00:00
to the following Monday 00:00 UTC, with the end excluded. Epoch 1 covers
12–18 October, Epoch 2 covers 19–25 October, and Epoch 3 covers 26 October–1 November.
Later weekly windows continue from the same Monday boundary. Tuesday point
distributions are separate from the trading cutoff.
Epoch 1 was distributed on 20 October. For the requested local preview, S0 and Epoch 2
are marked distributed on 27 October and included by default. Scans still stop
at the actual current time; future executions are never invented. Dates alone never mark unconfigured distributions received. Users confirm **Points received** after
actual distribution; the control is enabled after the snapshot window ends.
Confirmation is stored per address. Changing receipts clears the report and the
combined point value is recalculated from the newly selected epoch inputs.

Existing saved wallet, period and epoch point values migrate without loss.
Epoch points remain saved; obsolete manual awarded totals are discarded during migration. Zero is a valid
point value but cannot produce a per-point ratio. Missing points remain unknown.
Manual epoch ratios require complete selected fills and positive entered points.
Inputs remain enabled before distribution, including S0 and Epoch 2. Pending
distributions with entered points are labelled as manual comparisons; an ongoing
epoch uses trades through the scan cutoff. Manual entry does not mark points as
received or add that epoch to the awarded-only scan. Future epochs are not inferred from a calendar.

Other supported trade periods: 24 hours, 7 days, 30 days, and 90 days. Only perpetual
accounts are queried. Outcome accounts are excluded.

The report includes executed volume, paid fees, rebates and net USDC fill fees,
realized fill PnL, funding cash flows, maker/taker volume, UTC daily activity,
market breakdowns, current equity and positions. API `userOverview` is displayed
separately from fill-based calculations. A fixed epoch does not query the
rolling-only overview endpoint. Current account data is independent of
the selected history period. The live overview has a bare `code: 0` response;
the client also supports the documented success/data envelope.

`userFills` and `userFundings` use offset pagination and `hasMore`, with a fixed
history end timestamp and a limit of 20 pages of 1,000 rows per history type /
50 seconds. Duplicate executions are reconciled without collapsing both legs
of a self-trade. Stalled pagination, changed counts, invalid rows, timeouts and
upstream failures produce partial/unavailable labels. Empty successful history
is distinct from unavailable history. Maker/taker classification comes from
`tradeSide`; the legacy nullable `crossed` field is ignored.

Notional is executed size × price; decimal arithmetic uses 18 decimal places
before final display rounding, and lossless JSON parsing preserves uint64 IDs.
Non-USDC fee tokens are flagged and excluded from USDC fee totals. Funding is
separate from fill fees and closed PnL. Complete scans can be compared to manually
entered points earned in the same period; no official points weighting is inferred.
Points inputs are remembered per address and period under `txflow-wallet-v1`.
The address and selected period persist across navigation/reload. The latest report
stays in memory across tool navigation; it is not stored in browser storage.

Holding analysis reconstructs FIFO positions per instrument and margin mode.
It groups executed volume into closed `<1h`, `1–2h`, `2–12h`, `12h+`, open `<12h`,
open `12h+`, and unknown opening history. Both entry and exit notional are allocated
once, with exact remainders on partial closes and direction flips. A volume-weighted
average is shown for matched closed executions. Open entries age at the selected
period cutoff, including the fixed Epoch 1 end; later exits never rewrite that mix.
For bounded periods, earlier fills are loaded separately to establish openings but
do not contribute to period volume or fees. Selected plus earlier fills share the
20-page fills budget. `startPosition` checkpoints reveal unknown opening positions
and continuity gaps; affected volume remains unknown. Truncated prior history is
disclosed, and an incomplete selected scan produces no holding breakdown. These
are descriptive durations, not published TxFlow points multipliers.

Sources: [Info API](https://docs.txflow.com/api/info),
[fills](https://docs.txflow.com/api/info/userFills),
[overview](https://docs.txflow.com/api/info/userOverview),
[account](https://docs.txflow.com/api/info/clearinghouseState),
[funding](https://docs.txflow.com/api/info/userFundings).

## Wallet analytics test page

Open `/arcus/wallet` from the navigation above the estimator. The page reads the public
Arcus API through `POST /api/wallet`; no wallet connection, API key, or signature is
required. Choose all subaccounts (0–9) or one subaccount and an all-time, rolling,
or custom UTC period under `Scan settings`. Enter your wallet address and
Arcus name alongside it and press `Analyze activity`
to load trades and points together. `Load points` also works independently.
The API does not verify that the wallet and nickname belong to the same profile.

The server paginates `GET /v1/fills` with inclusive microsecond boundaries,
deduplicates trade IDs within each subaccount, and sums executed `size × price`.
Positive fees and rebates are separate; net fees are paid fees minus rebates.
Amounts use integer quote quantums (nine decimal places), and `lossless-json`
preserves int64 values from `GET /v1/account/stats`. Aggregate account statistics
are address-level and can lag live fills; they do not use the selected scan period.

A scan is capped at 25 pages / 50 seconds. An interrupted or incomplete scan is
labelled partial and does not produce per-point ratios. An account can have more
than one fill at the same timestamp; if the API cannot advance at a full-page
boundary, the page reports a partial result rather than silently skipping trades.

For weekly analysis, any Season 1 window with no executions in the initial history
is checked again using explicit inclusive microsecond bounds on each active
subaccount. Recovered executions are merged before calculating volumes, fees,
markets and FIFO holding times. The same page/time budget covers these checks;
failed checks make the report incomplete rather than confirming a zero-volume week.
The JSON report includes `scan.verifiedEmptyWeeks` and `scan.recoveredFillCount`
for diagnosing history gaps. Each new analysis requests uncached data.

For volume or net fees per point, enter period points manually or load a name from
the local leaderboard. The name is not inferred from the address. Choose either
the current Season 1 total or its gain since the archived snapshot, and match the
scan's trade period to that points period. Ratios are descriptive, not an official
Arcus points conversion formula.
Custom period ratios and account aggregates are in the secondary accordions.
`Download report JSON` includes the source fills and loaded points profile.

Sources: [account stats](https://docs.arcus.xyz/api-reference/public/get-account-stats),
[fills](https://docs.arcus.xyz/api-reference/public/get-fills).

### Weekly volume and holding time

`Include weekly holding analysis` is enabled by default. The report groups volume
and fees into weeks aligned with the published Wednesday 15:00 New York points
distribution schedule, including daylight-saving changes. Week 1 starts at the
analysis assumption of 1 October 2026, 00:00 UTC. Distribution times are not a
confirmed activity earning cutoff. See the
[Arcus points announcement](https://arcus.xyz/blog/introducing-arcus-points).

Select a week to inspect closed trading volume held for less than 1 hour, 1–2
hours, 2–12 hours, or at least 12 hours. Entry volume still open at that week's
cutoff is shown separately, aged below or above 12 hours. Unknown opening history
has its own category. A chart and comparison table show USD values and shares;
all categories reconcile exactly to executed volume without double counting.
Week cards compare recorded points with volume. The selected week shows
fees/point, volume/point, changes from the preceding week, holding mix, maker
share and market mix. Holding and market details show only the selected week's
values and label that week explicitly; switching week cards lets users compare them.
On mobile, the primary comparison uses cards; the optional compact table has a
sticky week column and its own horizontal scroll container.

`GET /api/points?name=...&history=1` adds the saved distribution records as
`weekly_points`. Rewards are consecutive cumulative snapshot differences, not
trade-level attribution. Missing history stays unknown, negative changes are
adjustments, and ongoing weeks remain pending. Weekly efficiency requires
positive recorded points, all subaccounts and a completed full analysis week.
See [research and design decisions](docs/wallet-analytics-design.md).

Holding times use FIFO matching per market and subaccount, splitting partial
closes and direction flips. Each entry and exit contributes volume in its own
execution week. A later close does not rewrite an earlier week's open status.
The average closed holding time is weighted by matched executed volume. Metadata
indicating a missing opening position marks history unknown until an explicit
new opening; otherwise the available history is assumed to start flat. These
are reconstructed holding times, not Arcus points multipliers or open interest.

With weekly analysis enabled, the server reads earlier history even for a short
selected period to find opening fills. The selected period still filters totals,
fees, and exported fills. The existing page/time limits apply to this
full history read; incomplete scans suppress holding estimates. Disable weekly
analysis for a bounded volume-only scan or choose one subaccount. JSON downloads
include the weekly breakdown. `npm test` covers duration boundaries, partial
closes, flips, weekly cutoffs, DST, missing history, and exact volume allocation.

## Refreshing the snapshot

```powershell
.\fetch-leaderboard.ps1 -OutputPath .\leaderboard-season-1-2026-12-24.json
```

The JSON is read on each request. Reload the page after updating the snapshot
to refresh season information. The app does not automatically fetch the Arcus API.
`updated_at` is the download completion time, not the exchange's data update time.
The footer displays this download time in UTC. When saving a new dated snapshot,
append its filename, week number and actual distribution time to the snapshot
registry in `lib/leaderboard.ts`. The last two records become the active and
previous snapshots; all records are available to weekly analytics. A download
time is not a distribution time.
Include the JSON file when deploying to another server and use the Node.js runtime.
