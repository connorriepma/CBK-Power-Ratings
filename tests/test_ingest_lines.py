"""Tests for src/ingest_lines.py using fake API games. Run from the repo root: python -m unittest discover -s tests"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))

import cbk_ratings as cbk  # noqa: E402
import ingest_lines as il  # noqa: E402
import ingest_scores as ing  # noqa: E402

TEAMS = [{"team": "Duke", "key": "duke"}, {"team": "Vermont", "key": "vermont"}]
NAMES = ing.Names(TEAMS, {})
SCHED = [{"date": "2026-11-20", "home": "Duke", "away": "Vermont", "neutral": False}]
RES = [{"date": "2026-11-20", "home": "duke", "away": "vermont", "neutral": False, "homeScore": 90, "awayScore": 60, "line": -20.5}]


def game(home="Duke", away="Vermont", lines=None, **kw):
    g = {"season": 2027, "homeTeam": home, "awayTeam": away, "startDate": "2026-11-21T00:30:00.000Z",
         "lines": lines if lines is not None else [{"provider": "Caesars", "spread": -21.5, "spreadOpen": -20, "overUnder": 140.5}]}
    g.update(kw)
    return g


class Lines(unittest.TestCase):
    def test_saves_closing_line_for_finished_game(self):
        new, rows = il.match([game()], NAMES, SCHED, RES, {})
        self.assertEqual(rows[0]["status"], "NEW")
        e = new["2026-11-20_duke_vermont"]
        self.assertEqual(e["lines"]["Caesars"], {"spread": -21.5, "open": -20.0, "total": 140.5})
        self.assertEqual((e["home"], e["away"]), ("duke", "vermont"))

    def test_not_final_is_not_saved(self):
        new, rows = il.match([game()], NAMES, SCHED, [], {})
        self.assertEqual(new, {})
        self.assertEqual(rows[0]["status"], "NOT FINAL YET")

    def test_never_overwrites(self):
        new, rows = il.match([game()], NAMES, SCHED, RES, {"2026-11-20_duke_vermont": {"lines": {}}})
        self.assertEqual(new, {})
        self.assertEqual(rows[0]["status"], "ALREADY SAVED")

    def test_flips_sign_when_api_home_differs_from_schedule(self):
        new, _ = il.match([game(home="Vermont", away="Duke")], NAMES, SCHED, RES, {})
        self.assertEqual(new["2026-11-20_duke_vermont"]["lines"]["Caesars"]["spread"], 21.5)

    def test_skips_no_spread_other_season_non_d1(self):
        _, a = il.match([game(lines=[{"provider": "x", "spread": None}])], NAMES, SCHED, RES, {})
        _, b = il.match([game(season=2026)], NAMES, SCHED, RES, {})
        _, c = il.match([game(away="Some NAIA School")], NAMES, SCHED, RES, {})
        self.assertEqual([a[0]["status"], b[0]["status"], c[0]["status"]], ["NO LINE", "IGNORED", "IGNORED"])

    def test_sanity_warns_when_signs_flipped(self):
        new = {"2026-11-20_duke_vermont": {"lines": {"Caesars": {"spread": 21.5, "open": None, "total": None}}}}
        self.assertIn("WARNING", il.sanity(new, RES))
        ok = {"2026-11-20_duke_vermont": {"lines": {"Caesars": {"spread": -21.5, "open": None, "total": None}}}}
        self.assertNotIn("WARNING", il.sanity(ok, RES))


class TipLines(unittest.TestCase):
    NOW = il.parse_time("2026-12-12T20:00:00Z")

    def entry(self, start, spread=-3.5):
        return {"date": "2026-12-12", "home": "duke", "away": "vermont", "lines": {"Draft Kings": {"spread": spread, "open": -3.0, "total": None}}, "start": start}

    def test_pre_tip_in_window_is_saved_and_refreshed(self):
        tip, n = il.tip_update({"g": self.entry("2026-12-12T20:20:00Z")}, {}, self.NOW)
        self.assertEqual((n, tip["g"]["phase"]), (1, "pre"))
        tip2, n2 = il.tip_update({"g": self.entry("2026-12-12T20:20:00Z", -4.0)}, tip, il.parse_time("2026-12-12T20:10:00Z"))
        self.assertEqual(tip2["g"]["lines"]["Draft Kings"]["spread"], -4.0)

    def test_far_from_tip_is_not_saved(self):
        tip, n = il.tip_update({"g": self.entry("2026-12-12T23:00:00Z")}, {}, self.NOW)
        self.assertEqual((n, tip), (0, {}))

    def test_after_tip_keeps_the_pre_look(self):
        tip, _ = il.tip_update({"g": self.entry("2026-12-12T20:20:00Z", -4.0)}, {}, self.NOW)
        later, n = il.tip_update({"g": self.entry("2026-12-12T20:20:00Z", -9.0)}, tip, il.parse_time("2026-12-12T20:40:00Z"))
        self.assertEqual((n, later["g"]["lines"]["Draft Kings"]["spread"], later["g"]["phase"]), (0, -4.0, "pre"))

    def test_after_tip_with_no_look_saves_once_as_post(self):
        tip, n = il.tip_update({"g": self.entry("2026-12-12T19:50:00Z")}, {}, self.NOW)
        self.assertEqual((n, tip["g"]["phase"]), (1, "post"))
        again, n2 = il.tip_update({"g": self.entry("2026-12-12T19:50:00Z", -9.0)}, tip, il.parse_time("2026-12-12T20:10:00Z"))
        self.assertEqual((n2, again["g"]["lines"]["Draft Kings"]["spread"]), (0, -3.5))

    def test_games_near_tip_gate(self):
        times = {"a": "2026-12-12T20:20:00.000Z", "b": "2026-12-13T02:00:00.000Z"}
        self.assertTrue(il.games_near_tip(times, self.NOW))
        self.assertFalse(il.games_near_tip({"b": "2026-12-13T02:00:00.000Z"}, self.NOW))
        self.assertTrue(il.games_near_tip({"c": "2026-12-12T19:45:00.000Z"}, self.NOW))
        self.assertFalse(il.games_near_tip({"c": "2026-12-12T19:20:00.000Z"}, self.NOW))


if __name__ == "__main__":
    unittest.main()


class Upcoming(unittest.TestCase):
    def test_upcoming_saves_unplayed_and_skips_played(self):
        sched = SCHED + [{"date": "2026-11-25", "home": "Vermont", "away": "Duke", "neutral": False}]
        g_future = game(home="Vermont", away="Duke", startDate="2026-11-26T00:30:00.000Z")
        new, rows = il.match([game(), g_future], NAMES, sched, RES, {}, upcoming=True)
        self.assertEqual([r["status"] for r in rows], ["ALREADY PLAYED", "NEW"])
        e = new["2026-11-25_duke_vermont"]
        self.assertEqual((e["date"], e["home"], e["away"]), ("2026-11-25", "vermont", "duke"))
        self.assertEqual(e["lines"]["Caesars"]["spread"], -21.5)

    def test_normal_mode_still_skips_unplayed(self):
        sched = SCHED + [{"date": "2026-11-25", "home": "Vermont", "away": "Duke", "neutral": False}]
        new, rows = il.match([game(home="Vermont", away="Duke", startDate="2026-11-26T00:30:00.000Z")], NAMES, sched, RES, {})
        self.assertEqual(new, {})
        self.assertEqual(rows[0]["status"], "NOT FINAL YET")
