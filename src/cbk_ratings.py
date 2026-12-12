"""CBK Power Ratings engine.

Replays every stored game result, in order, on top of the preseason ratings to
produce current ratings. Nothing about current ratings is stored: they are
always recomputed from the preseason ratings plus the full results list.

See METHODOLOGY.md for the model itself.

Usage:
    python src/cbk_ratings.py            # reads data/, writes data/current_ratings.json
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parent.parent / "data"

# Typical miss of the predicted margin, in points. Used only for win
# probability, never for rating updates.
SIGMA = 11.0


@dataclass(frozen=True)
class BuyAdjust:
    """Automatic line adjustment for mismatched non-conference games (published lines only)."""

    ramp_from: float
    ramp_to: float
    max_bonus: float
    auto_from: str
    top_conferences: frozenset
    top_half_conferences: tuple

    @classmethod
    def from_dict(cls, raw: dict) -> "BuyAdjust":
        return cls(
            ramp_from=float(raw["rampFrom"]), ramp_to=float(raw["rampTo"]), max_bonus=float(raw["max"]),
            auto_from=raw["autoFrom"], top_conferences=frozenset(raw["topConferences"]),
            top_half_conferences=tuple(raw["topHalfConferences"]),
        )


@dataclass(frozen=True)
class Config:
    """Rating-update settings, loaded from data/rating_config.json."""

    k_tiers: tuple[tuple[float, float], ...]  # (up_to_game_number, k)
    mismatch_spread: float
    miss_cap_normal: float
    miss_cap_mismatch: float
    # (full_up_to, floor_at, floor) or None. See blowout_credit.
    blowout_credit: tuple[float, float, float] | None = None
    # Conferences whose games against each other skip the blowout credit cut (a big win in a league game is real
    # information, not a bench-clearing mismatch). Empty means no exemption.
    blowout_exempt: frozenset = frozenset()
    # Automatic buy-game line adjustment, or None. See auto_buy.
    buy_adjust: "BuyAdjust | None" = None
    # Dated hand adjustments to a current rating: (date, team key, points). Applied before any game on or after
    # the date, so earlier games are untouched. Used for injuries and returns; preseason ratings stay locked.
    adjustments: tuple[tuple[str, str, float], ...] = ()

    @classmethod
    def from_dict(cls, raw: dict) -> "Config":
        tiers = tuple(
            (math.inf if t["upTo"] is None else float(t["upTo"]), float(t["k"]))
            for t in raw["kTiers"]
        )
        bc = raw.get("blowoutCredit")
        return cls(
            k_tiers=tiers,
            mismatch_spread=float(raw["mismatchSpread"]),
            miss_cap_normal=float(raw["missCap"]["normal"]),
            miss_cap_mismatch=float(raw["missCap"]["mismatch"]),
            blowout_credit=(
                (float(bc["fullUpTo"]), float(bc["floorAt"]), float(bc["floor"])) if bc else None
            ),
            blowout_exempt=frozenset((bc or {}).get("exemptSameConference", [])),
            buy_adjust=BuyAdjust.from_dict(raw["buyAdjust"]) if raw.get("buyAdjust") else None,
            adjustments=tuple(
                sorted((a["date"], a["team"], float(a["points"])) for a in raw.get("adjustments", []))
            ),
        )


def k_for(games_before: int, cfg: Config) -> float:
    """K for a team's next game, based on how many rated games it has played."""
    game_number = games_before + 1
    for up_to, k in cfg.k_tiers:
        if game_number <= up_to:
            return k
    return cfg.k_tiers[-1][1]


def blowout_credit(spread: float, cfg: Config) -> float:
    """Share of a favorite's beat-the-line credit that counts, by predicted spread.

    1 up to full_up_to, then a straight line down to `floor` at floor_at and beyond.
    Always 1 when the config has no blowoutCredit.
    """
    if cfg.blowout_credit is None:
        return 1.0
    full_up_to, floor_at, floor = cfg.blowout_credit
    s = abs(spread)
    if s <= full_up_to:
        return 1.0
    if s >= floor_at:
        return floor
    return 1.0 - (1.0 - floor) * (s - full_up_to) / (floor_at - full_up_to)


def predicted_margin(home: float, away: float, home_court: float, neutral: bool) -> float:
    """Predicted home margin: home rating + home court (0 if neutral) - away rating."""
    return home + (0.0 if neutral else home_court) - away


def round_half(x: float) -> float:
    """Round to the nearest 0.5, with ties going up (the display rule on the site)."""
    return math.floor(x * 2 + 0.5) / 2


def spread(margin: float) -> float:
    """Displayed spread: exact margin rounded once to 0.5, ties away from zero."""
    return math.copysign(math.floor(abs(margin) * 2 + 0.5) / 2, margin)


def win_probability(margin: float, sigma: float = SIGMA) -> float:
    """Home win probability for a predicted home margin (normal model). Display only."""
    return 0.5 * (1 + math.erf(margin / sigma / math.sqrt(2)))


def game_id(date: str, a: str, b: str) -> str:
    """Order-independent id for a game: date plus the two team keys, sorted."""
    x, y = sorted((a, b))
    return f"{date}_{x}_{y}"


def home_bonus(game_mods: dict | None, g: dict) -> float:
    """Extra points for the home side of game `g` from a modified home court, else 0.

    game_mods maps game_id -> list of (team key, points). Positive when the boosted team
    is the home team of the row, negative when it is the away team.
    """
    if not game_mods:
        return 0.0
    total = 0.0
    for team, pts in game_mods.get(game_id(g["date"], g["home"], g["away"]), ()):
        total += pts if team == g["home"] else -pts if team == g["away"] else 0.0
    return total


def load_buy_games() -> dict:
    """Buy-game adjustments from data/buy_games.json: game id -> (favorite key, bonus points).

    Published lines only. They never enter replay() or any rating.
    """
    try:
        raw = load_json("buy_games.json")
    except FileNotFoundError:
        return {}
    out = {}
    for e in raw.get("games", []):
        if e.get("bonus"):
            out[game_id(e["date"], e["home"], e["away"])] = (e["favorite"], float(e["bonus"]))
    return out


def buy_adjusted_margin(margin: float, date: str, home: str, away: str, buy: dict | None) -> float:
    """Add the buy-game bonus (if any) to the home margin, toward the named favorite."""
    if not buy:
        return margin
    hit = buy.get(game_id(date, home, away))
    if not hit:
        return margin
    favorite, bonus = hit
    return margin + (bonus if favorite == home else -bonus)


def upper_teams(ratings: dict, conf: dict, ba: "BuyAdjust | None") -> set:
    """Teams treated as upper-level: any team in a top conference, plus the top half (by current rating) of each
    top-half conference. Games between two upper-level teams get no automatic adjustment."""
    if not ba:
        return set()
    out = {t for t, c in conf.items() if c in ba.top_conferences}
    for c in ba.top_half_conferences:
        members = sorted((t for t, cc in conf.items() if cc == c and t in ratings), key=lambda t: -ratings[t])
        out.update(members[: math.ceil(len(members) / 2)])
    return out


def auto_buy(date: str, home: str, away: str, margin: float, conf: dict, upper: set, ba: "BuyAdjust | None"):
    """(favorite key, bonus points) for a game that gets the automatic adjustment, else None.

    `margin` is the rating-only home margin. Nothing for same-conference games or two upper-level teams; otherwise
    0 up to ramp_from, rising in a straight line to max_bonus at ramp_to. Rounded to 2 decimals (the site matches).
    """
    if not ba or date < ba.auto_from:
        return None
    if conf.get(home) == conf.get(away) or (home in upper and away in upper):
        return None
    t = (abs(margin) - ba.ramp_from) / (ba.ramp_to - ba.ramp_from)
    bonus = round(ba.max_bonus * min(1.0, max(0.0, t)) * 100) / 100
    if bonus < 0.05:
        return None
    return (home if margin >= 0 else away), bonus


def buy_for_game(date: str, home: str, away: str, margin: float, overrides: dict | None, conf: dict, upper: set, ba):
    """The adjustment for this game: a hand-entered override from data/buy_games.json if there is one, else the rule."""
    hit = (overrides or {}).get(game_id(date, home, away))
    if hit:
        return hit
    return auto_buy(date, home, away, margin, conf, upper, ba)


def build_game_mods(schedule: list[dict], teams: list[dict]) -> dict:
    """Modified home-court games from schedule.json (the optional hcaMod field).

    hcaMod = {"team": name, "pct": share of that team's home-court rating} or a list of
    those (both teams near the site). The extra points are pct x the team's home_court,
    and apply to that team only.
    """
    key = {t["team"]: t["key"] for t in teams}
    hc = {t["key"]: t["home_court"] for t in teams}
    mods = {}
    for g in schedule:
        m = g.get("hcaMod")
        if not m:
            continue
        for e in (m if isinstance(m, list) else [m]):
            k = key[e["team"]]
            mods.setdefault(game_id(g["date"], key[g["home"]], key[g["away"]]), []).append((k, e["pct"] * hc[k]))
    return mods


def replay(
    start: dict[str, float],
    home_court: dict[str, float],
    results: list[dict],
    cfg: Config,
    game_mods: dict | None = None,
    conf: dict | None = None,
) -> tuple[dict[str, float], dict[str, int]]:
    """Replay results onto preseason ratings.

    Args:
        start: team key -> preseason rating.
        home_court: team key -> home-court rating.
        results: dicts with date, home, away, neutral, homeScore, awayScore.
            home and away are team keys.
        cfg: rating-update settings.
        game_mods: optional modified home courts from build_game_mods.
        conf: optional team key -> conference. Needed only for the blowout-credit exemption in cfg.blowout_exempt.

    Returns:
        (current ratings, rated games played) keyed by team key. Games where
        either team is not in `start` (e.g. non-Division I opponents) are
        skipped: no rating change and no effect on the game count.
    """
    ratings = dict(start)
    played = {team: 0 for team in start}

    ordered = sorted(results, key=lambda g: (g["date"], g["home"] + g["away"]))
    pending = list(cfg.adjustments)

    def apply_adjustments(through: str | None) -> None:
        while pending and (through is None or pending[0][0] <= through):
            _, team, pts = pending.pop(0)
            if team in ratings:
                ratings[team] += pts

    for g in ordered:
        apply_adjustments(g["date"])
        home, away = g["home"], g["away"]
        if home not in ratings or away not in ratings:
            continue

        margin = predicted_margin(
            ratings[home], ratings[away], home_court[home], bool(g.get("neutral"))
        ) + home_bonus(game_mods, g)
        cap = cfg.miss_cap_mismatch if abs(margin) >= cfg.mismatch_spread else cfg.miss_cap_normal
        actual = g["homeScore"] - g["awayScore"]
        miss = max(-cap, min(cap, actual - margin))
        # A favorite that beats the line in a big mismatch gets only part of the credit.
        # Underperforming is never reduced.
        beat_line = miss > 0 if margin >= 0 else miss < 0
        league_game = bool(conf) and conf.get(home) == conf.get(away) and conf.get(home) in cfg.blowout_exempt
        miss *= blowout_credit(margin, cfg) if beat_line and not league_game else 1.0

        k_home = k_for(played[home], cfg)
        k_away = k_for(played[away], cfg)
        ratings[home] += k_home * miss
        ratings[away] -= k_away * miss
        played[home] += 1
        played[away] += 1

    apply_adjustments(None)
    return ratings, played


def load_json(name: str):
    with open(DATA_DIR / name, encoding="utf-8") as f:
        return json.load(f)


def build_current_ratings(results: list[dict] | None = None) -> list[dict]:
    """Load the data files, replay results and return one row per team.

    Uses data/results.json unless `results` is given.
    """
    teams = load_json("teams.json")
    cfg = Config.from_dict(load_json("rating_config.json"))
    if results is None:
        results = load_json("results.json")

    start = {t["key"]: t["preseason_rating"] for t in teams}
    home_court = {t["key"]: t["home_court"] for t in teams}
    game_mods = build_game_mods(load_json("schedule.json"), teams)
    conf = {t["key"]: t["conference"] for t in teams}
    current, played = replay(start, home_court, results, cfg, game_mods, conf)

    rows = []
    for t in teams:
        key = t["key"]
        rows.append(
            {
                "key": key,
                "team": t["team"],
                "conference": t["conference"],
                "preseason": round(start[key], 4),
                "current": round(current[key], 4),
                "change": round(current[key] - start[key], 4),
                "display": round_half(current[key]),
                "games": played[key],
            }
        )
    rows.sort(key=lambda r: -r["current"])
    return rows


def main() -> None:
    rows = build_current_ratings()
    out = DATA_DIR / "current_ratings.json"
    with open(out, "w", encoding="utf-8") as f:
        json.dump(rows, f, indent=1)
        f.write("\n")
    print(f"Wrote {len(rows)} teams to {out}")


if __name__ == "__main__":
    main()
