"""Tests for src/ingest_scores.py using fake API games. Run from the repo root:

    python -m unittest discover -s tests
"""

import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import cbk_ratings as cbk  # noqa: E402
import ingest_scores as ing  # noqa: E402

TEAMS = cbk.load_json("teams.json")
SCHEDULE = cbk.load_json("schedule.json")
NAMES = ing.Names(TEAMS, cbk.load_json("ingest_aliases.json"))
NOW = "2026-11-03T08:00:00.000Z"


def api(home, away, hp, ap, start="2026-11-03T00:30:00.000Z", **kw):
    g = {"season": 2027, "seasonLabel": "20262027", "status": "final", "homeTeam": home, "awayTeam": away,
         "homePoints": hp, "awayPoints": ap, "startDate": start, "neutralSite": False}
    g.update(kw)
    return g


def run(games, results=None):
    return ing.classify(games, NAMES, SCHEDULE, results or [], NOW)


class IngestTests(unittest.TestCase):
    def test_new_game_matches_manual_entry_format(self):
        rows, new = run([api("Duke", "Army", 90, 55)])      # 00:30Z Nov 3 = Nov 2 evening in the US
        self.assertEqual(rows[0]["status"], "NEW")
        self.assertEqual(len(new), 1)
        line = new[0].pop("line")                      # depends on current ratings, so only check it is a home-favored line
        self.assertTrue(isinstance(line, float) and line < 0)
        self.assertEqual(new, [{"date": "2026-11-02", "home": "duke", "away": "army", "neutral": False,
                                "homeScore": 90, "awayScore": 55, "ts": NOW}])

    def test_placeholder_start_time_uses_utc_date(self):
        g = api("Duke", "Army", 90, 55)
        g["startDate"] = "2026-11-02T04:59:00.000Z"    # API placeholder time: US date would be Nov 1, game date is Nov 2
        rows, new = run([g])
        self.assertEqual(rows[0]["status"], "NEW")
        self.assertEqual(new[0]["date"], "2026-11-02")

    def test_serialize_matches_site_format(self):
        text = ing.serialize([{"date": "2026-11-02", "home": "duke", "away": "army", "neutral": False,
                               "homeScore": 90, "awayScore": 55, "line": -38.5, "ts": "2026-11-03T05:12:10.000Z"}])
        self.assertEqual(text, '[\n{"date":"2026-11-02","home":"duke","away":"army","neutral":false,'
                               '"homeScore":90,"awayScore":55,"line":-38.5,"ts":"2026-11-03T05:12:10.000Z"}\n]\n')
        self.assertEqual(ing.serialize([]), "[]\n")

    def test_scores_follow_the_team_not_the_api_home_slot(self):
        # Schedule has Duke as home vs Michigan St at a neutral site; the API lists them the other way round.
        rows, new = run([api("Michigan State", "Duke", 70, 80, start="2026-11-11T01:00:00.000Z", neutralSite=True)])
        self.assertEqual(rows[0]["status"], "NEW")
        self.assertEqual((new[0]["home"], new[0]["homeScore"], new[0]["awayScore"]), ("duke", 80, 70))
        self.assertTrue(new[0]["neutral"])

    def test_non_d1_opponent(self):
        rows, new = run([api("California", "Some Small College", 88, 40)])
        self.assertEqual(rows[0]["status"], "NEW")
        self.assertEqual((new[0]["away"], new[0]["line"]), ("non-d1-opponent", None))

    def test_wrong_season_is_ignored(self):
        rows, new = run([api("Duke", "Army", 90, 55, season=2026, seasonLabel="20252026")])
        self.assertEqual((rows[0]["status"], new), ("IGNORED", []))

    def test_not_final_is_skipped(self):
        rows, new = run([api("Duke", "Army", None, None, status="scheduled")])
        self.assertEqual((rows[0]["status"], new), ("SKIPPED", []))

    def test_existing_result_is_never_overwritten(self):
        mine = [{"date": "2026-11-02", "home": "duke", "away": "army", "neutral": False,
                 "homeScore": 91, "awayScore": 55, "line": -38.5, "ts": "x"}]
        rows, new = run([api("Duke", "Army", 90, 55)], mine)
        self.assertEqual((rows[0]["status"], new), ("DIFFERS FROM YOURS", []))
        rows, new = run([api("Duke", "Army", 91, 55)], mine)
        self.assertEqual((rows[0]["status"], new), ("MATCHES YOURS", []))

    def test_unknown_name_is_reported_not_guessed(self):
        rows, new = run([api("Duke", "Armee Academy", 90, 55)])
        self.assertEqual((rows[0]["status"], new), ("UNMATCHED", []))
        self.assertIn("Armee Academy", rows[0]["note"])

    def test_game_not_on_schedule_is_not_saved(self):
        rows, new = run([api("Duke", "Army", 90, 55, start="2026-12-20T00:30:00.000Z")])
        self.assertEqual((rows[0]["status"], new), ("UNMATCHED", []))

    def test_last_season_game_cannot_slip_in(self):
        # Same teams, a date that exists on this year's schedule, but stamped as last season.
        rows, new = run([api("Duke", "Army", 90, 55, season=2026, seasonLabel="20252026")])
        self.assertEqual(new, [])

    def test_aliases_all_point_to_real_teams(self):
        for api_name, team in cbk.load_json("ingest_aliases.json").items():
            self.assertIn(team, NAMES.by_name, api_name)
        self.assertEqual(NAMES.resolve("Michigan State"), "Michigan St")
        self.assertEqual(NAMES.resolve("App State"), "Appalachian St")
        self.assertEqual(NAMES.resolve("New Orleans"), "LSU New Orleans")
        self.assertEqual(NAMES.resolve("LSU New Orleans"), "LSU New Orleans")
        self.assertIsNone(NAMES.resolve("Allegheny"))


if __name__ == "__main__":
    unittest.main()



class PostponedTests(unittest.TestCase):
    PP = [{"teams": ["UNC Greensboro", "Cornell"], "conf": False}]
    SCHED = [g for g in SCHEDULE if {g["home"], g["away"]} != {"UNC Greensboro", "Cornell"}]

    def go(self, games, postponed=None):
        adds = []
        rows, new = ing.classify(games, NAMES, self.SCHED, [], NOW, self.PP if postponed is None else postponed, adds)
        return rows, new, adds

    def test_rescheduled_game_is_added_and_saved(self):
        rows, new, adds = self.go([api("Cornell", "UNC Greensboro", 70, 65, start="2026-12-06T00:00:00.000Z")])
        self.assertEqual(rows[0]["status"], "NEW")
        self.assertEqual(adds, [{"date": "2026-12-05", "home": "Cornell", "away": "UNC Greensboro", "neutral": False, "conf": False}])
        self.assertEqual((new[0]["date"], new[0]["home"], new[0]["homeScore"]), ("2026-12-05", "cornell", 70))

    def test_placeholder_stamp_uses_utc_date(self):
        _, _, adds = self.go([api("Cornell", "UNC Greensboro", 70, 65, start="2026-12-06T04:59:00.000Z")])
        self.assertEqual(adds[0]["date"], "2026-12-06")

    def test_pair_not_listed_is_still_unmatched(self):
        rows, new, adds = self.go([api("Cornell", "UNC Greensboro", 70, 65, start="2026-12-06T00:00:00.000Z")], postponed=[])
        self.assertEqual((rows[0]["status"], new, adds), ("UNMATCHED", [], []))

    def test_scheduled_game_does_not_create_a_row(self):
        rows, new, adds = self.go([api("Duke", "Army", 90, 55)])
        self.assertEqual((rows[0]["status"], adds), ("NEW", []))

    def test_repo_postponed_list_is_valid(self):
        names = {t["team"] for t in TEAMS} | {ing.NON_D1}
        for p in ing.load_postponed():
            self.assertEqual(len(p["teams"]), 2)
            self.assertTrue(set(p["teams"]) <= names)
            if ing.NON_D1 in p["teams"]:        # a non-D1 pairing repeats on the schedule, so it can't be checked by pair
                continue
            self.assertFalse([g for g in SCHEDULE if {g["home"], g["away"]} == set(p["teams"])],
                             "listed as postponed but also on the schedule")

class SwitchTests(unittest.TestCase):
    def test_pending_ignores_saved_games_and_non_d1(self):
        from datetime import datetime, timezone
        now = datetime(2026, 11, 3, 18, 0, tzinfo=timezone.utc)
        p = ing.pending_games(ing.cbk.load_json("schedule.json"), [], 0, now)
        self.assertTrue(p and all(g["date"] == "2026-11-03" for g in p))
        self.assertTrue(all(g["home"] != ing.NON_D1 and g["away"] != ing.NON_D1 for g in p))
        done = [{"date": g["date"], "home": ing.cbk_key(g["home"]), "away": ing.cbk_key(g["away"])} for g in p]
        self.assertEqual(ing.pending_games(ing.cbk.load_json("schedule.json"), done, 0, now), [])

    def test_config_switch_is_on_in_repo(self):
        self.assertTrue(ing.enabled())


class WindowTests(unittest.TestCase):
    def test_windows(self):
        from datetime import datetime
        sys.path.insert(0, str(ROOT / "src")) if "ROOT" in globals() else None
        import ingest_window as w
        t = lambda s: w.seconds_to_loop(datetime.fromisoformat(s))
        self.assertGreater(t("2026-11-07T01:07:00+00:00"), 4 * 3600)   # Friday evening: loops
        self.assertEqual(t("2026-11-10T23:22:00+00:00"), 0)            # Tuesday 3 pm: single check
        self.assertEqual(t("2026-11-07T15:22:00+00:00"), 0)            # Saturday 7 am: before the window
        self.assertEqual(t("2026-11-07T17:07:00+00:00"), w.CAP_MINUTES * 60)  # Saturday 9 am: capped
        self.assertLess(t("2026-11-08T04:25:00+00:00"), w.CAP_MINUTES * 60)   # Saturday night: runs to midnight


class OvertimeTests(unittest.TestCase):
    def test_overtimes_from_period_points(self):
        self.assertEqual(ing.overtimes({"homePeriodPoints": [30, 30], "awayPeriodPoints": [28, 32]}), 0)
        self.assertEqual(ing.overtimes({"homePeriodPoints": [39, 36, 10], "awayPeriodPoints": [42, 33, 7]}), 1)
        self.assertEqual(ing.overtimes({"homePeriodPoints": [34, 35, 10, 9], "awayPeriodPoints": [38, 31, 10, 5]}), 2)
        self.assertEqual(ing.overtimes({}), 0)
        self.assertEqual(ing.overtimes({"homePeriodPoints": [30, 30, 5], "awayPeriodPoints": [30, 30]}), 0)

    def test_apply_ot_marks_only_matching_rows(self):
        rid = ing.result_id("2026-12-11", "south-florida", "jacksonville")
        res = [{"date": "2026-12-11", "home": "south-florida", "away": "jacksonville", "homeScore": 85, "awayScore": 82},
               {"date": "2026-12-11", "home": "a", "away": "b", "homeScore": 70, "awayScore": 60}]
        out = ing.apply_ot(res, {rid: 1})
        self.assertEqual(out[0]["ot"], 1)
        self.assertNotIn("ot", out[1])

    def test_ot_updates_skips_rows_already_marked(self):
        rid = ing.result_id("2026-12-11", "south-florida", "jacksonville")
        res = [{"date": "2026-12-11", "home": "south-florida", "away": "jacksonville", "homeScore": 85, "awayScore": 82, "ot": 1}]
        rows = [{"rid": rid, "status": "MATCHES YOURS", "ot": 1}]
        self.assertEqual(ing.ot_updates(rows, res), {})
        res[0].pop("ot")
        self.assertEqual(ing.ot_updates(rows, res), {rid: 1})
