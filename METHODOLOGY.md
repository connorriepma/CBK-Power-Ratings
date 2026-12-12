# Methodology

Every rating is a point-spread number. A rating of 0 is an average Division I team (KenPom style). The difference between two teams' ratings, plus home court, is the predicted margin.

Ratings are displayed on a shifted scale (rating + 80, rounded to the nearest 0.5) so that no team shows a negative value.

## Part 1: How the preseason rating is built

The preseason rating has three layers: a seed from last season's KenPom rating, a blend toward the conference mean, and a manual roster adjustment.

### 1. Seed

Last season's final KenPom net rating (AdjEM) × 0.7. The 0.7 converts it to a point-spread scale.

### 2. Shrinkage toward the conference mean

```
regressed = 0.6 × seed + 0.4 × conference_mean
```

The conference mean is the average seed of that conference's teams, with a few exclusions:

- **Air Force** is excluded (no portal or NIL) and is not regressed.
- **Saint Francis (PA)** is excluded because it dropped to D-III.
- **West Florida** is excluded because it has no prior D-I data, so its rating is fixed by hand at -13.

This layer uses only last season's rating and the conference average. It does not use returning players or recruiting. The 0.6/0.4 weights are chosen, not fitted to data, so this is shrinkage rather than a regression.

### 3. Roster adjustment

This is the only place returning players, transfers and recruiting enter.

```
rating = regressed + adjustment
```

The adjustment is a half-point judgment, usually between -3 and +3. It measures only how this year's roster compares to last year's roster for the same program, because the team's overall strength is already in the baseline. It is scored from per-game stat lines for who left, who stayed and who arrived, plus these rules:

- Production from JUCO, NAIA and D-II transfers is discounted relative to D-I production leaving.
- Injuries and eligibility delays are priced as real subtractions.
- Retained stars count for more than lost depth.
- Recruits count only when they are notably ranked or have credible pro production.
- Coaching changes are noted but handled case by case.

### Example: Winthrop

- Seed: 1.31 × 0.7 = 0.92
- Conference mean: -5.12
- Regressed: 0.6 × 0.92 + 0.4 × (-5.12) = -1.50
- Winthrop lost a star but reloaded with several D-I transfers, so the adjustment is -1
- Final: -2.50, displayed as 77.5

A small number of ratings have been moved by hand after the preseason build when major news broke, such as a head coach retiring or a serious eligibility question. These are flagged in the `notes` column of the data file, and the `manual_adjustment` column still shows the original preseason adjustment.

Home-court advantage is stored per team.

## Part 2: How a rating updates after a game

After a game, the model compares the actual margin to the predicted margin and moves both teams by a fraction of the difference.

```
predicted margin = home rating + home court rating (0 if neutral) - away rating

**Modified home court.** A few "neutral" games are really near one team's campus. A game in `data/schedule.json` can carry `"hcaMod": {"team": ..., "pct": ...}`. That team gets `pct` x its home court rating added to its side of that one game (spread, win %, sims and the rating replay all use it). Tiers by drive time from campus to the arena: 20 min or less 75%, 21 to 75 min 50%, 76 to 125 min 25%, over 125 min 0% (no tag). `hcaMod` can be a list when both teams are near the site (the bonuses offset). Each entry records `mins`, and `est: true` marks drive times that were estimated rather than measured. Games with a tag show a double dagger on the site.
miss = actual margin - predicted margin
rating change = K × miss
```

The home team gains `K × miss` and the away team loses the same amount. If the home team beats the spread, it goes up and its opponent goes down by the same amount.

### What drives the size of the change

1. **How wrong the prediction was.** A team that wins but fails to cover still goes down. A team that loses but beats the spread goes up. The margin only matters relative to the spread.
2. **K, which depends on how many games each team has played.** Early in the season ratings are least certain, so they move the most.

   | Team's rated games | K |
   |---|---|
   | 1-8 | 0.08 |
   | 9-18 | 0.05 |
   | 19+ | 0.03 |

   Each team's K comes from its own game count, so a veteran team and a new team can move by different amounts in the same game.
3. **Caps.** A single game's miss is capped at 30 points, or 25 when the predicted spread is 25 or more. This stops one blowout from swinging a rating. The cap is applied first, then the blowout credit below.
4. **Blowout credit.** When the favorite beats the spread in a lopsided game, only part of that credit counts. A favorite keeps all of it up to a predicted spread of 10, and the share slides down in a straight line to 10% at a spread of 20 or more. Example: a 35-point favorite that beats the spread by more than the cap gets 10% of the capped miss. This only applies to a favorite beating the line. A favorite that underperforms is never reduced, and neither is anything in a game with a spread of 10 or less. The reason: a big favorite against a much weaker team plays its bench early, so the margin says little about how good the team is. The opponent's rating moves by the same amount in the other direction. **Exception (2026-12-12):** games between two teams of the same power conference (ACC, Big 12, Big Ten, SEC, Big East, Pac-12) skip this cut and count in full, because a big win over a league opponent is real information about the team. The list is `exemptSameConference` in `data/rating_config.json`. In a backtest this changed almost nothing (two games affected, season MAE 9.655 either way); it is a principle change, not an accuracy change.
5. **Skipped games.** Games against non-Division I opponents are ignored. They do not change ratings and do not count toward a team's game total.

### Example

Utah State (90.79, home court 4.0) hosts Denver (79.30) in game 1 for both teams.

- Predicted margin: 90.79 + 4.0 - 79.30 = **Utah State by 15.49**
- Actual: Utah State wins 86-76, a margin of 10
- Miss: 10 - 15.49 = **-5.49**
- Change: 0.08 × -5.49 = **-0.44**

Utah State goes from 90.79 to 90.35 and Denver from 79.30 to 79.74, because Utah State won but by less than expected.

### Display

Ratings are stored at full precision and shown to the nearest 0.5, so small changes can move the exact rating without moving the displayed one.

### Buy-game line adjustment (published lines only)

In mismatches the market runs several points above the rating-based line, and the model's favorites were beating its lines by 5-7 points in the 18-24 range. For games from 2026-11-16 on, the site adds points to the favorite's **published** line automatically, so the Schedule, Matchup, win probability and the line locked for ATS all reflect it.

- **Ramp.** The bonus is 0 up to a 14-point rating line, rising in a straight line to +4 at a 20-point line, and +4 beyond that. It is measured on the rating-only line.
- **Exempt.** Two teams from the same conference get nothing. Two upper-level teams get nothing. Upper-level means any team in the ACC, Big 12, Big Ten, SEC, Big East or Pac-12, plus the top half (by current rating) of the A10, Mountain West, WCC, AAC and Missouri Valley.
- **Overrides.** An entry in `data/buy_games.json` (`date`, `home`, `away`, `favorite`, `bonus`) beats the rule for that game; the entries from before the rule are kept this way. A bonus of 0 forces no adjustment.
- **Locked.** When a score is ingested, the adjusted line is stored in `results.json` (`line`) with the points it carried (`buy`), so a finished game keeps its line even after ratings move.
- Adjusted lines are marked with an asterisk (for example -35.0*) wherever they are shown.
- It never changes a rating. The rating update uses the rating-only margin, which is why it does not double-count with the blowout credit above. Model Accuracy and Biggest Misses measure each game against the line that was published.
- The settings live in `data/rating_config.json` under `buyAdjust`. The rule was fit on about 640 games from the first two weeks, so it will be refit as more games come in.

### Model vs Market

The Model vs Market tab compares the published line with the market's closing line on every finished game that has one. Lines come from the CollegeBasketballData API (`src/ingest_lines.py`, `.github/workflows/ingest-lines.yml`) and are saved to `data/market_lines.json` once a game is final: Draft Kings and Bovada, with the spread, the opening spread and the total. A saved line is never overwritten. The tab uses Draft Kings. The API has no Caesars line, and it is not certain that the line it returns after a game is the true closing line, so treat the figures as approximate. It reports MAE for the model and the market on the same games, and how a bet on the model's side of the market line does against that line, grouped by how far apart the two are. It never changes a rating or line.

### Suggested plays

The bottom of the Plays tab lists upcoming games where the model's published line is at least 2.5 points from the current Draft Kings line (a selector offers 3, 4 and 5). The market lines come from `src/ingest_lines.py --upcoming`, run three times a day by `.github/workflows/refresh-upcoming-lines.yml`, and are saved to `data/upcoming_lines.json`, which each run replaces. Each row shows the side the model likes, the market number for that side, the model's number for the same side and the gap. It is a list of disagreements with the market, not a recommendation, and it never changes a rating or line.

## Known limitations

- Conference-mean shrinkage over-regresses strong programs in weak conferences (Gonzaga is the clearest case). Replacing it with each program's own multi-year baseline was considered and shelved.
- The adjustment is subjective, and there is no minutes-weighted or portal-ranking model behind it.
- Fifth-year eligibility cases are tracked but held until the legal picture settles.
- The ratings have not been backtested yet. The plan is to fit a compression factor against closing lines once games start.

**Preseason lock.** A team's preseason rating (`data/teams.json`) can be edited until its first rated game is entered. After that it is recorded in `data/preseason_locks.json` and must not change, since every rating is replayed from it. Run `python src/lock_preseason.py` after scores are entered: it adds locks for teams that now have a game and fails if a locked rating was edited. The unit tests run the same check.

**Long conference trips (note only).** Non-neutral conference games where the road team travels 1,500 miles or more (straight line between campuses, every league, coordinates in `data/campuses.json`) carry `travelMiles` in `data/schedule.json` and show a plane marker with the miles. This is a note for grading later. It does not change any rating, spread or win %. Re-run `python src/travel_miles.py` after the schedule changes.

**Altitude (note only).** Teams with `elevation_ft` of 5,000 or more in `data/teams.json` (Wyoming, Air Force, Northern Arizona, Southern Utah, Colorado, Colorado St, Denver, New Mexico) get a mountain marker on non-neutral home games. On the Schedule page it sits next to the host. On a team's own schedule it shows only on that team's road games. It does not change any rating, spread or win %.

### Injury and return adjustments (in-season)
Preseason ratings are locked once a team plays. Injuries and returns are recorded as dated entries in `adjustments` in `data/rating_config.json` (`date`, `team`, `points`, `note`). Each is added to the team's current rating before any game on or after its date, so earlier games are untouched. Both the Python and browser replays apply them.
