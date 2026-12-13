"""One-off: add the overtime count to every game already in data/results.json, from the API's period scores.
Reports only unless --write is given. Reads the whole season so far (about 17 API calls). Never changes a score."""
from __future__ import annotations

import argparse
import os
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import audit_schedule as aud  # noqa: E402
import cbk_ratings as cbk  # noqa: E402
import ingest_scores as ing  # noqa: E402


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--start", default="2026-11-01")
    args = ap.parse_args()
    key = os.environ.get("CBBD_API_KEY")
    if not key:
        print("CBBD_API_KEY is not set", file=sys.stderr)
        return 1
    games = aud.fetch_season(key, date.fromisoformat(args.start), date.today())
    names = ing.Names(cbk.load_json("teams.json"), cbk.load_json("ingest_aliases.json"))
    schedule, results = cbk.load_json("schedule.json"), cbk.load_json("results.json")
    rows, _new = ing.classify(games, names, schedule, results, datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"))
    upd = ing.ot_updates(rows, results)
    for r in rows:
        if r.get("rid") in upd:
            print(f'{r["sched"]}  {r["score"]}  {upd[r["rid"]]}OT')
    print(f"{len(games)} API games, {len(upd)} overtime games to mark.")
    if args.write and upd:
        (ing.DATA / "results.json").write_text(ing.serialize(ing.apply_ot(results, upd)), encoding="utf-8")
        print("Written.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
