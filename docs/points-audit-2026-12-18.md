# Points distribution audit — 18 December 2026

Dates below use UTC. A public distribution announcement confirms a project-wide
drop, not a particular wallet's award. Local download times are separate from
distribution dates and trading cutoffs. Official-author X posts were read through
public mirrors; original post URLs are retained below.

## Arcus

- Downloaded `leaderboard-season-1-2026-12-18.json` at 14:50:38 UTC from the
  [official points API](https://points-api.arcus.xyz/v1/leaderboard?season=Season%201&limit=200&offset=0).
- All 21,664 entries, unique ranks and normalized name indexes reconcile.
- Cumulative points sum to 2,750,000; the previous scan has 2,500,000. There are
  348 more leaderboard entries than on 10 December.
- Registered as Week 11, retaining the Week 10 file for comparisons and all
  earlier files for weekly history.
- The [Week 11 announcement](https://x.com/arcus_xyz/status/2133302856145121423)
  confirms the 16 December distribution. Wednesday 20:00 UTC remains the
  scheduled analysis boundary; the exact earning cutoff is not verified.
- Witty Phoenix: 191.62 cumulative, +29.60 for this week, rank 1,704.

## TxFlow

- Added the two missing confirmed distributions:
  [Epoch 8](https://x.com/TxFlow_L1/status/2130311094061375748) on 8 December and
  [Epoch 9](https://x.com/TxFlow_L1/status/2132810350924046452) on 15 December.
- Each announcement reports 1,250,000 trader points; respectively 4,478 and
  3,427 accounts received them.
- E8 activity: 30 November–7 December 00:00, exclusive end. E9 activity:
  7–14 December 00:00, exclusive end. Awarded totals now include both.
- A public `POST https://rpc.txflow.com/info` with
  `{"type":"getUserPointsOverview"}` returned `currentEpochId: "Epoch X"` and
  `currentEpochEndsAt: 1797811199999` (20 December, 23:59:59.999 UTC).
- Epoch 10 activity stays separate from awarded totals. Existing manual points
  remain keyed by wallet and epoch. No authenticated points history was read.

## RISEx

- Updated the visible distribution notice to
  [Week 21](https://x.com/risextrade/status/2132838337014620657):
  200,000 points across 4,802 accounts, announced 15 December at 14:01 UTC.
- [The current-epoch API](https://api.rise.trade/v1/points/epoch/current)
  returned Week 22: 14–20 December, distribution 22 December at 14:00 UTC.
- The existing rolling calendar already includes completed Weeks 19–21 and
  current Week 22. The published date in the header now follows its metadata.
- API Sunday 23:59 is normalized to Monday 00:00 exclusive in analysis.

## Variational

- Added a dated notice for [Omni Week 53](https://x.com/variational_io/status/2133726515519254944):
  150,000 points across 25,316 accounts, announced 18 December at 00:50 UTC.
- [The points documentation](https://docs.variational.io/omni/rewards/points.md)
  still specifies Friday distributions for activity through Thursday 00:00 UTC.
- This weekly award does not establish a verified cumulative or final eligible
  pool. The editable calculator pool remains explicitly assumed; it was not
  increased by a guessed historical total.

## BULK

- [Current AURA documentation](https://docs.bulk.trade/bulk-exchange/aura-points)
  specifies a fixed 1,000,000 AURA per Saturday-to-Saturday week.
- The rolling local calendar already contains W1–W14 completed and W15 current
  (12–19 December). Its approximately 13:00 UTC boundary remains an assumption;
  the documentation does not establish that exact hour or wallet credit status.
- Added a source-linked note to both tools for
  [BULKmas](https://docs.bulk.trade/bulk-exchange/bulkmas-rewards): 5–25 December,
  $100,000 USDC, based on eligible Trading AURA with a $100,000 volume minimum.
  Referral/other AURA does not count. League rewards and Gauntlets pause during
  this period. This campaign pool is separate from hypothetical token values.
- AURA remains manual; the account API does not expose awards in our queries.

## Extended and Entropy

- [Extended documentation](https://docs.extended.exchange/programs/points-program.md)
  confirms distributions ended, 70,000,000 cumulative points, final snapshot
  6 November at 00:00 UTC. The existing page already reflects this status.
- The [Entropy documentation index](https://docs.entropy.io/llms.txt) does not
  establish a weekly points calendar. Trading rewards must not be equated with
  points. Wallet analytics remains based on Hyperliquid; no points epoch added.
  The [Trading Rewards page](https://docs.entropy.io/about-entropy/referrals-and-fees/trading-rewards.md)
  describes cash milestones for eligible frontend activity, rather than weekly
  points. Our IO/all-Hyperliquid views cannot establish frontend attribution or
  reward eligibility, so no claimable reward estimate was added.

Jumper Loyalty Pass XP is outside this perpetuals distribution update. Its
separate historical research remains dated and was not republished as current.
