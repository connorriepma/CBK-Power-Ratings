"""Tests for src/audit_schedule.py plan()/apply() using fake API games."""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import audit_schedule as aud  # noqa: E402
import cbk_ratings as cbk  # noqa: E402
import ingest_scores as ing  # noqa: E402

NAMES = ing.Names(cbk.load_json("teams.json"), cbk.load_json("ingest_aliases.json"))
BRACKETS = {"events": [{"name": "E", "games": [{"id": "g1", "slots": [{"team": "Duke"}, {"team": "Army"}]}]}]}


def api(home, away, start, status="scheduled", neutral=False):
    return {"season": 2027, "seasonLabel": "20262027", "status": status, "homeTeam": home, "awayTeam": away,
            "startDate": start, "neutralSite": neutral}


def row(date, home, away, neutral=False, **kw):
    return {"date": date, "home": home, "away": away, "neutral": neutral, "conf": False, **kw}


def plan(games, schedule, results=None):
    return aud.plan(games, NAMES, schedule, results or [], BRACKETS)


class AuditTests(unittest.TestCase):
    def test_game_date_convention(self):
        self.assertEqual(aud.game_date("2027-01-07T00:00:00.000Z"), "2027-01-06")   # 7 pm ET
        self.assertEqual(aud.game_date("2027-01-07T03:00:00.000Z"), "2027-01-06")   # 10 pm ET / 7 pm PT
        self.assertEqual(aud.game_date("2026-11-23T04:59:00.000Z"), "2026-11-22")   # 23:59 ET
        self.assertEqual(aud.game_date("2027-01-07T05:00:00.000Z"), "2027-01-07")   # midnight ET stamp
        self.assertEqual(aud.game_date("2027-03-20T04:00:00.000Z"), "2027-03-20")   # midnight ET stamp in daylight time
        self.assertEqual(aud.game_date("2027-01-07T18:00:00.000Z"), "2027-01-07")

    def test_same_game_same_date_no_change(self):
        ch, _ = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z")], [row("2027-01-06", "Kentucky", "Florida")])
        self.assertEqual(ch, [])

    def test_date_moves_to_closest_meeting(self):
        sched = [row("2027-01-05", "Kentucky", "Florida"), row("2027-02-09", "Kentucky", "Florida")]
        ch, _ = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z"), api("Kentucky", "Florida", "2027-02-10T00:00:00.000Z")], sched)
        self.assertEqual([(c["row"]["date"], c["to"]) for c in ch], [("2027-01-05", "2027-01-06")])   # Feb game already matches

    def test_missing_game_is_added_and_non_d1_resolves(self):
        ch, _ = plan([api("Pepperdine", "West Coast Baptist", "2026-11-21T01:00:00.000Z")], [])
        self.assertEqual(ch[0]["type"], "add")
        self.assertEqual((ch[0]["row"]["home"], ch[0]["row"]["away"], ch[0]["row"]["date"]), ("Pepperdine", ing.NON_D1, "2026-11-20"))

    def test_row_with_result_is_never_changed(self):
        sched = [row("2027-01-05", "Kentucky", "Florida")]
        res = [{"date": "2027-01-05", "home": "kentucky", "away": "florida"}]
        ch, notes = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z")], sched, res)
        self.assertEqual(ch, [])
        self.assertTrue(any("not changed" in n for n in notes))

    def test_site_row_is_protected(self):
        sched = [row("2027-01-05", "Kentucky", "Florida", site="Somewhere")]
        ch, _ = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z")], sched)
        self.assertEqual(ch, [])

    def test_neutral_rules(self):
        d = "2027-01-07T00:00:00.000Z"
        ch, _ = plan([api("Kentucky", "Florida", d, neutral=True)], [row("2027-01-06", "Kentucky", "Florida")])
        self.assertEqual([c["type"] for c in ch], ["neutral"])
        ch, notes = plan([api("Kentucky", "Florida", d, neutral=False)], [row("2027-01-06", "Kentucky", "Florida", True)])
        self.assertEqual(ch, [])
        self.assertTrue(any("kept your neutral" in n for n in notes))

    def test_postponed_is_removed_and_listed(self):
        sched = [row("2027-01-06", "Kentucky", "Florida")]
        ch, _ = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z", status="postponed")], sched)
        new, post = aud.apply(ch, sched, [])
        self.assertEqual((new, post[0]["teams"]), ([], ["Kentucky", "Florida"]))

    def test_bracket_pair_is_left_alone(self):
        ch, notes = plan([api("Duke", "Army", "2026-11-25T05:00:00.000Z", neutral=True)], [])
        self.assertEqual(ch, [])
        self.assertTrue(any("bracket" in n for n in notes))

    def test_double_booking_is_reported_not_made(self):
        sched = [row("2027-01-05", "Kentucky", "Florida"), row("2027-01-06", "Florida", "Tennessee")]
        ch, notes = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z"), api("Florida", "Tennessee", "2027-01-07T00:00:00.000Z")], sched)
        self.assertEqual(ch, [])
        self.assertTrue(any("CONFLICT" in n for n in notes))

    def test_tournament_add_keeps_site_and_clears_placeholder(self):
        tbd = [{"team": "Temple", "date": "2026-11-21", "event": "Paradise Jam", "site": "St. Thomas, U.S. Virgin Islands"},
               {"team": "Temple", "date": "2026-11-23", "event": "Paradise Jam", "site": "St. Thomas, U.S. Virgin Islands"}]
        ch, _ = aud.plan([api("Stephen F Austin", "Temple", "2026-11-22T00:30:00.000Z", neutral=True)], NAMES, [], [], BRACKETS, tbd)
        self.assertEqual(ch[0]["row"].get("site"), "St. Thomas, U.S. Virgin Islands")
        new, _ = aud.apply(ch, [], [])
        left = aud.drop_filled_placeholders(new, tbd)
        self.assertEqual([(x["team"], x["date"]) for x in left], [("Temple", "2026-11-23")])

    def test_tied_final_is_ignored(self):
        g = api("Utah Valley", "Southern Illinois", "2026-11-21T22:30:00.000Z", status="final", neutral=True)
        g.update(homePoints=0, awayPoints=0)
        ch, notes = plan([g], [])
        self.assertEqual(ch, [])
        self.assertTrue(any("tied score" in n for n in notes))

    def test_non_d1_stand_in_is_replaced_by_the_real_game(self):
        sched = [row("2026-11-25", "Detroit Mercy", "Non D1 Opponent", True, site="Cancun, Mexico"),
                 row("2026-11-25", "Non D1 Opponent", "Northern Colorado", True)]
        g = api("Detroit Mercy", "Northern Colorado", "2026-11-25T17:30:00.000Z", status="final", neutral=True)
        g.update(homePoints=70, awayPoints=72)
        ch, notes = plan([g], sched)
        self.assertEqual([c["type"] for c in ch], ["replace"])
        new, _ = aud.apply(ch, sched, [])
        self.assertEqual([(s["away"], s["home"], s.get("site")) for s in new], [("Northern Colorado", "Detroit Mercy", "Cancun, Mexico")])

    def test_stand_in_with_a_saved_score_is_not_replaced(self):
        sched = [row("2026-11-25", "Detroit Mercy", "Non D1 Opponent")]
        res = [{"date": "2026-11-25", "home": "detroit-mercy", "away": "non-d1-opponent"}]
        g = api("Detroit Mercy", "Northern Colorado", "2026-11-25T17:30:00.000Z", status="final", neutral=True)
        g.update(homePoints=70, awayPoints=72)
        ch, _ = plan([g], sched, res)
        self.assertEqual([c["type"] for c in ch if c["type"] == "replace"], [])

    def test_apply_date_and_add(self):
        sched = [row("2027-01-05", "Kentucky", "Florida")]
        ch, _ = plan([api("Kentucky", "Florida", "2027-01-07T00:00:00.000Z"), api("Pepperdine", "West Coast Baptist", "2026-11-21T01:00:00.000Z")], sched)
        new, _ = aud.apply(ch, sched, [])
        self.assertEqual(sorted((s["date"], s["home"]) for s in new), [("2026-11-20", "Pepperdine"), ("2027-01-06", "Kentucky")])


if __name__ == "__main__":
    unittest.main()


class TipTimeTests(unittest.TestCase):
    def setUp(self):
        self.names = ing.Names(cbk.load_json("teams.json"), cbk.load_json("ingest_aliases.json"))

    def g(self, home, away, start, tbd=False):
        return {"homeTeam": home, "awayTeam": away, "startDate": start, "startTimeTbd": tbd}

    def test_real_time_kept_placeholders_dropped(self):
        self.assertEqual(aud.real_start(self.g("A", "B", "2026-12-05T19:00:00.000Z")), "2026-12-05T19:00:00.000Z")
        self.assertIsNone(aud.real_start(self.g("A", "B", "2026-12-05T05:00:00.000Z", tbd=True)))
        self.assertIsNone(aud.real_start(self.g("A", "B", "2026-12-05T04:59:00.000Z")))

    def test_collect_matches_schedule_row_and_flipped_home_away(self):
        sched = [{"date": "2026-12-05", "home": "Drexel", "away": "La Salle", "neutral": True, "conf": False}]
        out = aud.collect_times([self.g("La Salle", "Drexel", "2026-12-05T19:00:00.000Z")], self.names, sched)
        self.assertEqual(out, {"2026-12-05|Drexel|La Salle": "2026-12-05T19:00:00.000Z"})

    def test_evening_game_keeps_the_schedule_date(self):
        sched = [{"date": "2026-12-05", "home": "Drexel", "away": "La Salle", "neutral": False, "conf": False}]
        out = aud.collect_times([self.g("Drexel", "La Salle", "2026-12-06T00:30:00.000Z")], self.names, sched)
        self.assertEqual(list(out), ["2026-12-05|Drexel|La Salle"])

    def test_no_schedule_row_no_time(self):
        self.assertEqual(aud.collect_times([self.g("Drexel", "La Salle", "2026-12-05T19:00:00.000Z")], self.names, []), {})

    def test_merge_prunes_old(self):
        merged = aud.merge_times({"2026-11-01|A|B": "x", "2026-12-04|A|B": "y"}, {"2026-12-06|C|D": "z"}, date(2026, 12, 5))
        self.assertEqual(sorted(merged), ["2026-12-04|A|B", "2026-12-06|C|D"])


class CancelledTests(unittest.TestCase):
    def test_cancelled_game_is_not_added(self):
        g = {"season": ing.SEASON, "seasonLabel": ing.SEASON_LABEL, "status": "cancelled", "homeTeam": "Creighton",
             "awayTeam": "Oral Roberts", "startDate": "2026-12-02T01:00:00.000Z", "neutralSite": False,
             "homePoints": None, "awayPoints": None}
        changes, notes = aud.plan([g], NAMES, [], [], BRACKETS)
        self.assertEqual(changes, [])
        self.assertTrue(any("cancelled" in n for n in notes))


class SuppressedTests(unittest.TestCase):
    def test_never_add_list_blocks_the_add(self):
        g = {"season": ing.SEASON, "seasonLabel": ing.SEASON_LABEL, "status": "scheduled", "homeTeam": "USC Upstate",
             "awayTeam": "Paine", "startDate": "2026-12-18T22:00:00.000Z", "neutralSite": False,
             "homePoints": None, "awayPoints": None}
        changes, _ = aud.plan([g], NAMES, [], [], BRACKETS)
        self.assertEqual([c["type"] for c in changes], ["add"])
        sup = [{"date": "2026-12-18", "teams": ["USC Upstate", "Non D1 Opponent"]}]
        changes, notes = aud.plan([g], NAMES, [], [], BRACKETS, None, sup)
        self.assertEqual(changes, [])
        self.assertTrue(any("never-add" in n for n in notes))


class PostponedBackTests(unittest.TestCase):
    def test_add_drops_the_pair_from_the_postponed_list(self):
        change = {"type": "add", "row": row("2027-01-06", "Troy", "Georgia St", conf=True), "final": False}
        post = [{"teams": ["Troy", "Georgia St"], "conf": True, "note": "x"}, {"teams": ["Oregon", "Pepperdine"], "conf": False, "note": "y"}]
        sched, new_post = aud.apply([change], [], post)
        self.assertEqual(len(sched), 1)
        self.assertEqual([p["teams"] for p in new_post], [["Oregon", "Pepperdine"]])
