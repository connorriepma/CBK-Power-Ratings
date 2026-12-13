"""Pull final scores from the CollegeBasketballData API and match them to schedule.json.

DRY RUN BY DEFAULT. Without --write this script changes nothing: it prints (and writes to the
GitHub run summary) what it found and how each game compares with data/results.json.

Safeguards, all enforced in code:
  * Only season 2027 (the 2026-27 season) is accepted. Any other season is ignored.
  * Only games marked final, with two different scores.
  * A game is saved only if it matches exactly one row of data/schedule.json (same two teams,
    date within the Eastern/Pacific local-date candidates). Anything else is reported, never guessed.
  * A result already in data/results.json is never overwritten, even if the score differs.
  * Team names resolve only by exact name, cleanup (State->St, punctuation) or data/ingest_aliases.json.
  * --write refuses to add more than --max-new games in one run.
  * --write does nothing (and makes no API call) when data/ingest_config.json says enabled=false,
    or when no D1-vs-D1 game in the look-back window is still missing a result (saves API calls).

Usage:
    python src/ingest_scores.py                  # dry run, last 3 days of games
    python src/ingest_scores.py --days 7
    python src/ingest_scores.py --write          # used by .github/workflows/ingest-scores.yml
Needs CBBD_API_KEY in the environment.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cbk_ratings as cbk  # noqa: E402

DATA = cbk.DATA_DIR
API = "https://api.collegebasketballdata.com/games"
SEASON = 2027
SEASON_LABEL = "20262027"
NON_D1 = "Non D1 Opponent"
EASTERN, PACIFIC = ZoneInfo("America/New_York"), ZoneInfo("America/Los_Angeles")


# ---------- names ----------

def norm(s: str) -> str:
    s = s.lower().replace("&", "and").replace("'", "").replace("’", "").replace(".", "")
    s = re.sub(r"\bstate\b", "st", s)
    s = re.sub(r"\bsaint\b", "st", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


class Names:
    def __init__(self, teams: list[dict], aliases: dict):
        self.by_name = {t["team"]: t for t in teams}
        by_norm: dict[str, set] = {}
        for t in teams:
            by_norm.setdefault(norm(t["team"]), set()).add(t["team"])
        self.by_norm = {k: next(iter(v)) for k, v in by_norm.items() if len(v) == 1}
        self.aliases = {k: v for k, v in aliases.items() if v in self.by_name}

    def resolve(self, api_name: str) -> str | None:
        if api_name in self.by_name:
            return api_name
        if api_name in self.aliases:
            return self.aliases[api_name]
        return self.by_norm.get(norm(api_name))


# ---------- switch and call saver ----------

def pending_games(schedule, results, days, now=None):
    """D1-vs-D1 schedule rows dated from `days` days ago through today (Pacific) with no result yet."""
    now = now or datetime.now(timezone.utc)
    today = now.astimezone(PACIFIC).date()
    lo = (today - timedelta(days=days)).isoformat()
    hi = today.isoformat()
    teams = {t["team"] for t in cbk.load_json("teams.json")}
    done = {result_id(r["date"], r["home"], r["away"]) for r in results}
    out = []
    for g in schedule:
        if not (lo <= g["date"] <= hi) or g["home"] not in teams or g["away"] not in teams:
            continue
        if result_id(g["date"], cbk_key(g["home"]), cbk_key(g["away"])) not in done:
            out.append(g)
    return out


def enabled() -> bool:
    try:
        return bool(cbk.load_json("ingest_config.json").get("enabled", False))
    except FileNotFoundError:
        return False


# ---------- API ----------

def fetch_games(key: str, days: int) -> list[dict]:
    now = datetime.now(timezone.utc)
    q = {
        "season": SEASON,
        "startDateRange": (now - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "endDateRange": (now + timedelta(days=1)).strftime("%Y-%m-%dT%H:%M:%SZ"),
    }
    req = urllib.request.Request(API + "?" + urllib.parse.urlencode(q), headers={"Authorization": "Bearer " + key})
    with urllib.request.urlopen(req, timeout=90) as r:
        return json.load(r)


# ---------- matching ----------

def local_dates(start_iso: str) -> list[str]:
    t = datetime.fromisoformat(start_iso.replace("Z", "+00:00"))
    # Eastern and Pacific, plus the UTC date: the API sometimes stamps a game at a placeholder time
    # (e.g. 04:59 UTC) that lands on the day before the real game date in US time.
    return sorted({t.astimezone(EASTERN).date().isoformat(), t.astimezone(PACIFIC).date().isoformat(),
                   t.astimezone(timezone.utc).date().isoformat()})


def result_id(date: str, a: str, b: str) -> str:
    return date + "_" + "_".join(sorted((a, b)))


def current_line(home: str, away: str, neutral: bool, date: str, ratings: dict, hc: dict, mods: dict, buy: dict | None = None, auto=None):
    """The line the site would lock for this game right now (home team's spread, negative = home favored).

    Includes the buy-game adjustment (a hand-entered override from data/buy_games.json, else the automatic rule).
    `auto` is (conf, upper, BuyAdjust). Published line only; ratings are untouched. Returns (line, bonus) via
    current_line_and_buy; this wrapper returns just the line."""
    return current_line_and_buy(home, away, neutral, date, ratings, hc, mods, buy, auto)[0]


def current_line_and_buy(home, away, neutral, date, ratings, hc, mods, buy=None, auto=None):
    """(line, bonus): the locked line and the buy-game bonus points inside it (0 if none)."""
    if home not in ratings or away not in ratings:
        return None, 0
    m = cbk.predicted_margin(ratings[home], ratings[away], hc[home], neutral)
    m += cbk.home_bonus(mods, {"date": date, "home": home, "away": away})
    conf, upper, ba = auto if auto else ({}, set(), None)
    hit = cbk.buy_for_game(date, home, away, m, buy, conf, upper, ba)
    bonus = 0
    if hit:
        favorite, bonus = hit
        m += bonus if favorite == home else -bonus
    s = cbk.spread(m)
    return (0 if s == 0 else -s), bonus


def load_postponed() -> list[dict]:
    path = DATA / "postponed.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []


def classify(games, names: Names, schedule, results, now_iso, postponed=None, adds=None):
    """Return (rows, new_entries). Each row is a dict for the report; nothing is written here.

    `postponed` is a list of {"teams": [A, B], "conf": bool}: a final score for one of those pairs that matches no
    schedule row is a rescheduled game. A schedule row is created for it on the API's date and appended to `adds`
    (a list the caller passes in), then the score is saved like any other."""
    postponed_pairs = {frozenset(p["teams"]): p for p in (postponed or [])}
    teams = list(names.by_name.values())
    key_of = {t["team"]: t["key"] for t in teams}
    start = {t["key"]: t["preseason_rating"] for t in teams}
    hc = {t["key"]: t["home_court"] for t in teams}
    cfg = cbk.Config.from_dict(cbk.load_json("rating_config.json"))
    mods = cbk.build_game_mods(schedule, teams)
    buy = cbk.load_buy_games()
    conf = {t["key"]: t.get("conference") for t in teams}
    ratings, _ = cbk.replay(start, hc, results, cfg, mods, conf)
    auto = (conf, cbk.upper_teams(ratings, conf, cfg.buy_adjust), cfg.buy_adjust)

    sched_by_date: dict[str, list[dict]] = {}
    for g in schedule:
        sched_by_date.setdefault(g["date"], []).append(g)
    existing = {result_id(r["date"], r["home"], r["away"]): r for r in results}

    rows, new, seen = [], [], set()
    for g in sorted(games, key=lambda x: x["startDate"]):
        label = f'{g["awayTeam"]} @ {g["homeTeam"]}'
        row = {"label": label, "score": f'{g.get("awayPoints")}-{g.get("homePoints")}', "status": None, "note": ""}
        rows.append(row)
        if g.get("season") != SEASON or g.get("seasonLabel") != SEASON_LABEL:
            row.update(status="IGNORED", note=f'not the 2026-27 season (season={g.get("season")})')
            continue
        if g.get("status") != "final" or g.get("homePoints") is None or g.get("awayPoints") is None:
            row.update(status="SKIPPED", note=f'not final (status={g.get("status")})')
            continue
        if g["homePoints"] == g["awayPoints"]:
            row.update(status="SKIPPED", note="tied score, not saved")
            continue
        h, a = names.resolve(g["homeTeam"]), names.resolve(g["awayTeam"])
        if h is None and a is None:
            row.update(status="IGNORED", note="neither team is Division I")
            continue
        cands = []
        for d in local_dates(g["startDate"]):
            for s in sched_by_date.get(d, []):
                if h and a and {s["home"], s["away"]} == {h, a}:
                    cands.append(s)
                elif (h is None) != (a is None):
                    d1 = h or a
                    if {s["home"], s["away"]} == {d1, NON_D1}:
                        cands.append(s)
        cands = list({(s["date"], s["home"], s["away"]): s for s in cands}.values())
        if not cands and h and a and frozenset((h, a)) in postponed_pairs:
            # Rescheduled game: date it by US Eastern, except for the API's placeholder stamp (04:59/05:59 UTC),
            # where the UTC date is the real game date (same rule local_dates() relies on above).
            st = datetime.fromisoformat(g["startDate"].replace("Z", "+00:00")).astimezone(timezone.utc)
            d = (st if (st.minute == 59 and st.hour in (4, 5)) else st.astimezone(EASTERN)).date().isoformat()
            srow = {"date": d, "home": h, "away": a, "neutral": bool(g.get("neutralSite")),
                    "conf": bool(postponed_pairs[frozenset((h, a))].get("conf", False))}
            sched_by_date.setdefault(d, []).append(srow)
            if adds is not None:
                adds.append(srow)
            cands = [srow]
        if len(cands) != 1:
            unresolved = [n for n, r in ((g["homeTeam"], h), (g["awayTeam"], a)) if r is None] if (h is None) != (a is None) else []
            why = "no schedule row matches" if not cands else "more than one schedule row matches"
            hint = f' (unrecognized name: {", ".join(unresolved)}: if it is a D1 team, add it to data/ingest_aliases.json)' if unresolved and not cands else ""
            row.update(status="UNMATCHED", note=why + hint + f' [API startDate {g["startDate"]}, neutralSite={g.get("neutralSite")}, resolved {h} / {a}]')
            continue
        s = cands[0]
        row["ot"] = overtimes(g)
        pts = {g["homeTeam"]: g["homePoints"], g["awayTeam"]: g["awayPoints"]}
        names_of = {}
        for api_name, res in ((g["homeTeam"], h), (g["awayTeam"], a)):
            names_of[res if res else NON_D1] = api_name
        home_score = pts[names_of[s["home"]]]
        away_score = pts[names_of[s["away"]]]
        hk, ak = key_of.get(s["home"], cbk_key(s["home"])), key_of.get(s["away"], cbk_key(s["away"]))
        rid = result_id(s["date"], hk, ak)
        if rid in seen:
            row.update(status="SKIPPED", note="duplicate in this pull")
            continue
        seen.add(rid)
        if bool(g.get("neutralSite")) != bool(s["neutral"]):
            row["note"] = f'neutral-site flag differs (API {g.get("neutralSite")}, schedule {s["neutral"]}); schedule used. '
        row["sched"] = f'{s["date"]} {s["away"]} @ {s["home"]}'
        row["rid"] = rid
        old = existing.get(rid)
        if old:
            same = old["homeScore"] == home_score and old["awayScore"] == away_score
            row.update(status="MATCHES YOURS" if same else "DIFFERS FROM YOURS",
                       note=row["note"] + ("" if same else f'you entered {old["awayScore"]}-{old["homeScore"]} (away-home); left untouched'))
            continue
        line, bonus = current_line_and_buy(hk, ak, bool(s["neutral"]), s["date"], ratings, hc, mods, buy, auto)
        entry = {"date": s["date"], "home": hk, "away": ak, "neutral": bool(s["neutral"]),
                 "homeScore": home_score, "awayScore": away_score, "line": line}
        if bonus:
            entry["buy"] = bonus          # buy-game points inside the locked line; the site reads it back
        if row["ot"]:
            entry["ot"] = row["ot"]       # overtimes played; the schedule shows it next to the final score
        entry["ts"] = now_iso
        row.update(status="NEW", note=row["note"] + f'would save {away_score}-{home_score} (away-home), line {line}')
        new.append(entry)
    return rows, new


def overtimes(g: dict) -> int:
    """How many overtimes the API says the game had (periods beyond the two halves), 0 when unknown."""
    hp, ap = g.get("homePeriodPoints"), g.get("awayPeriodPoints")
    if isinstance(hp, list) and isinstance(ap, list) and len(hp) == len(ap) and len(hp) > 2:
        return len(hp) - 2
    return 0


def ot_updates(rows: list[dict], results: list[dict]) -> dict:
    """{result id: overtimes} for games already saved whose API record shows more overtimes than the saved row has."""
    by_id = {result_id(r["date"], r["home"], r["away"]): r for r in results}
    out = {}
    for r in rows:
        saved = by_id.get(r.get("rid"))
        if r.get("status") == "MATCHES YOURS" and saved and r.get("ot", 0) > saved.get("ot", 0):
            out[r["rid"]] = r["ot"]
    return out


def apply_ot(results: list[dict], updates: dict) -> list[dict]:
    for r in results:
        n = updates.get(result_id(r["date"], r["home"], r["away"]))
        if n:
            r["ot"] = n
    return results


def cbk_key(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


# ---------- output ----------

def serialize(rows: list[dict]) -> str:
    """Same format as the site's js/store.js serialize()."""
    if not rows:
        return "[]\n"
    ordered = sorted(rows, key=lambda r: (r["date"], r["home"] + r["away"]))
    return "[\n" + ",\n".join(json.dumps(r, separators=(",", ":"), ensure_ascii=False) for r in ordered) + "\n]\n"


def entered_not_in_api(rows, results, games):
    """Games you entered, dated inside the pulled window, that the API did not return as a matched game."""
    if not games:
        return []
    dates = [d for g in games for d in local_dates(g["startDate"])]
    lo, hi = min(dates), max(dates)
    matched = {r["rid"] for r in rows if r.get("rid")}
    return [r for r in results if lo <= r["date"] <= hi and result_id(r["date"], r["home"], r["away"]) not in matched]


def report(rows, new, dry: bool, missing=None) -> str:
    counts: dict[str, int] = {}
    for r in rows:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    out = [f'## Score ingestion ({"DRY RUN: nothing saved" if dry else "WRITE MODE"})', "",
           f'Games pulled: {len(rows)}. ' + ", ".join(f"{k}: {v}" for k, v in sorted(counts.items())), ""]
    for status in ("DIFFERS FROM YOURS", "UNMATCHED", "NEW", "MATCHES YOURS", "SKIPPED", "IGNORED"):
        sel = [r for r in rows if r["status"] == status]
        if not sel:
            continue
        out += [f"### {status} ({len(sel)})", ""]
        if status == "IGNORED":
            out.append(f"{len(sel)} games with no Division I team or from another season.")
        else:
            for r in sel:
                out.append(f'- {r["label"]}  {r["score"]}  {r["note"]}'.rstrip())
        out.append("")
    if missing:
        out += [f"### ENTERED BY YOU, NOT MATCHED TO AN API GAME ({len(missing)})", ""]
        for r in missing:
            out.append(f'- {r["date"]} {r["away"]} @ {r["home"]}  you entered {r["awayScore"]}-{r["homeScore"]} (away-home)')
        out.append("")
    return "\n".join(out)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=3)
    ap.add_argument("--write", action="store_true", help="save NEW results to data/results.json (off by default)")
    ap.add_argument("--max-new", type=int, default=300)
    args = ap.parse_args()

    key = os.environ.get("CBBD_API_KEY")
    if not key:
        print("CBBD_API_KEY is not set", file=sys.stderr)
        return 1
    teams = cbk.load_json("teams.json")
    names = Names(teams, cbk.load_json("ingest_aliases.json"))
    schedule = cbk.load_json("schedule.json")
    results = cbk.load_json("results.json")
    if args.write:
        if not enabled():
            print("Automatic saving is PAUSED (data/ingest_config.json: enabled=false). Nothing done.")
            return 0
        if not pending_games(schedule, results, args.days) and not load_postponed():
            print("Nothing pending: every D1 game from the last %d days already has a result. No API call made." % args.days)
            return 0
    games = fetch_games(key, args.days)
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    postponed, adds = load_postponed(), []
    rows, new = classify(games, names, schedule, results, now_iso, postponed, adds)

    text = report(rows, new, dry=not args.write, missing=entered_not_in_api(rows, results, games))
    print(text)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        Path(summary).write_text(text + "\n", encoding="utf-8")

    upd = ot_updates(rows, results) if args.write else {}
    if args.write and upd and not new:
        (DATA / "results.json").write_text(serialize(apply_ot(results, upd)), encoding="utf-8")
        print(f"Added overtime to {len(upd)} saved results.")
    if args.write and new:
        if len(new) > args.max_new:
            print(f"Refusing to save {len(new)} games (limit {args.max_new}).", file=sys.stderr)
            return 1
        (DATA / "results.json").write_text(serialize(apply_ot(results, upd) + new), encoding="utf-8")
        if adds:
            (DATA / "schedule.json").write_text(json.dumps(schedule + adds, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
            done = {frozenset((s["home"], s["away"])) for s in adds}
            left = [p for p in postponed if frozenset(p["teams"]) not in done]
            (DATA / "postponed.json").write_text(json.dumps(left, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
            print("Added to the schedule (rescheduled games): " + "; ".join(f'{s["date"]} {s["away"]} @ {s["home"]}' for s in adds))
        print(f"Saved {len(new)} new results.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
