import sys, unittest
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "src"))
import ingest_window as w  # noqa: E402


def utc(s):
    return datetime.fromisoformat(s).replace(tzinfo=timezone.utc)


class RelayTests(unittest.TestCase):
    def test_active_hours_pacific(self):
        self.assertTrue(w.relay_active(utc("2026-12-05T01:00:00")))    # 5 pm PT Friday
        self.assertTrue(w.relay_active(utc("2026-12-05T07:30:00")))    # 11:30 pm PT
        self.assertFalse(w.relay_active(utc("2026-12-05T08:00:00")))   # midnight PT
        self.assertFalse(w.relay_active(utc("2026-12-05T16:59:00")))   # 8:59 am PT
        self.assertTrue(w.relay_active(utc("2026-12-05T17:00:00")))    # 9 am PT

    def test_daylight_time_handled(self):
        self.assertTrue(w.relay_active(utc("2027-05-02T06:59:00")))    # 11:59 pm PDT
        self.assertFalse(w.relay_active(utc("2027-05-02T07:00:00")))   # midnight PDT


if __name__ == "__main__":
    unittest.main()
