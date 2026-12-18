import unittest
from datetime import date, timedelta

from prep.nights import Snapshot, read_rows
from prep.score import forecast_errors, payment_medians, compare, baseline, night_metric, night_label

START = date(2026, 11, 25)
WEEK = [START + timedelta(days=i) for i in range(7)]


class ScoreTests(unittest.TestCase):
    def test_fixed_forecasts(self):
        rows = read_rows()
        for cutoff, legacy, expected in [
            ("20261202_0100", True, (672, 12.7, 12.4)),
            (None, True, (672, 12.8, 12.4)),
            (None, False, (654, 12.8, 12.3)),
        ]:
            with self.subTest(cutoff=cutoff, legacy=legacy):
                snap = Snapshot([r for r in rows if not cutoff or r["file_ts"] <= cutoff])
                count, city, prior = forecast_errors(snap, WEEK, legacy)
                self.assertEqual(count, expected[0])
                self.assertAlmostEqual(city, expected[1], delta=.05)
                self.assertAlmostEqual(prior, expected[2], delta=.05)

    def test_fixed_payments(self):
        values = payment_medians(read_rows(), {START + timedelta(days=i) for i in (-1, 0, 1)})
        self.assertAlmostEqual(values["POI029"], 2.56, delta=.01)
        self.assertAlmostEqual(values["POI068"], .62, delta=.01)

    def test_missing_late_and_duplicate(self):
        from prep.build_json import build
        row = dict(read_rows()[0], file_ts="20261125_0010", ppltn_time="2026-11-24 22:11",
                   cmrcl_time="20261124 2210", pay_cnt="5")
        snap = Snapshot([row, row])
        slots = snap.slots(row["place"], date(2026, 11, 24))
        self.assertEqual(slots[0]["payment"], 5)
        self.assertEqual(slots[0]["population"], "수집 없음")
        self.assertEqual(slots[1]["payment"], "갱신 없음")
        meta = build(snap)["meta"]
        self.assertEqual([meta[k] for k in ("populationDiscarded", "paymentDuplicates", "paymentLate")], [2, 1, 1])

    def test_late_payment_is_kept_once_in_its_own_slot(self):
        row = dict(read_rows()[0], file_ts="20261125_0000", ppltn_time="2026-11-24 23:30",
                   cmrcl_time="20261124 2200", pay_cnt="7")
        exactly_one_hour = dict(row, cmrcl_time="20261124 2300")
        snap = Snapshot([row, row, exactly_one_hour])
        slots = snap.slots(row["place"], date(2026, 11, 24))
        self.assertEqual([slots[i]["payment"] for i in (0, 2)], [7, 7])
        self.assertEqual(snap.payment_late, 1)
        self.assertEqual(snap.payment_duplicates, 1)

    def test_payment_floor(self):
        row = dict(read_rows()[0], file_ts="20261124_2310", pay_cnt="3")
        rows = [dict(row, cmrcl_time="20261124 " + t) for t in ("2159", "2229", "2230")]
        snap = Snapshot(rows)
        slots = snap.slots(row["place"], date(2026, 11, 24))
        self.assertEqual([s["payment"] for s in slots[:2]], [3, 3])

    def test_baseline(self):
        current = date(2026, 12, 22)
        history = {current - timedelta(weeks=i): [10*i]*7 for i in range(1, 5)}
        history[current - timedelta(weeks=3)] = [500]*7
        history[current] = [999]*7
        self.assertEqual(baseline(current, history), [[20]*7, 3])
        self.assertEqual(baseline(current, {current: [99]*7}), [[None]*7, 0])
        self.assertEqual(compare(10, None)[1], "비교할 밤 부족")

    def test_friday_baselines_exclude_future_and_use_three_prior_fridays(self):
        days = [date(2026, 11, 27) + timedelta(weeks=i) for i in range(4)]
        history = {day: [value]*7 for day, value in zip(days, [10, 30, 50, 900])}
        self.assertEqual(baseline(days[2], history), [[20]*7, 2])
        self.assertEqual(night_metric(days[0], [10]*7, history)["status"], "비교할 밤 부족")
        self.assertEqual(baseline(days[3], history), [[30]*7, 3])

    def test_removing_payment_prevents_joint_growth(self):
        day = date(2026, 12, 18)
        history = {day - timedelta(weeks=i): [10]*7 for i in (1, 2)}
        people = night_metric(day, [13]*7, history)["status"]
        for count in range(8):
            payment = night_metric(day, [13]*count + [None]*(7-count), history)["status"]
            self.assertEqual(night_label(people, payment, True) == "사람과 결제가 함께 늘어난 밤", count >= 4)

    def test_boundaries(self):
        for value, label in [(82,"내림"), (83,"내림"), (84,"비슷"), (100,"비슷"), (119,"비슷"), (120,"오름"), (121,"오름"), (130,"오름")]:
            self.assertEqual(compare(value, 100)[1], label)

    def test_raw_ratio_decides_label(self):
        # 12/16 바꿈: 반올림 전 값으로 판정하고, 둘째 자리 표시가 판정과 어긋나면 자리를 늘린다
        self.assertEqual(compare(1196, 1000), (1.196, "비슷"))
        self.assertEqual(compare(11981, 10000), (1.198, "비슷"))
        self.assertEqual(compare(1200, 1000), (1.20, "오름"))
        self.assertEqual(compare(1247, 1000), (1.25, "오름"))
        self.assertEqual(compare(834, 1000), (.834, "비슷"))
        self.assertEqual(compare(833, 1000), (.83, "내림"))

    def test_hold_each_metric(self):
        from prep.score import night_metric
        day = date(2026, 12, 18)
        for count in range(5):
            history = {day - timedelta(weeks=i): [10]*7 for i in (1, 2)}
            metric = night_metric(day, [13]*count + [None]*(7-count), history)
            self.assertEqual(metric["count"], count)
            self.assertEqual(metric["status"], f"판단 보류(7번 중 {count}번)" if count < 4 else "오름")

    def test_night_labels(self):
        from prep.score import night_label
        cases = [
            ("오름", "오름", True, "사람과 결제가 함께 늘어난 밤"),
            ("오름", "비슷", True, "사람만 온 밤(다음 행사 후보)"),
            ("오름", "내림", True, "사람만 온 밤(다음 행사 후보)"),
            ("비슷", "오름", True, "사람 비슷 · 결제 오름"),
            ("내림", "내림", True, "사람 내림 · 결제 내림"),
            ("오름", "판단 보류(7번 중 0번)", True, "결제 판단 보류(7번 중 0번)"),
            ("판단 보류(7번 중 3번)", "오름", True, "인구 판단 보류(7번 중 3번)"),
            ("오름", "결제 자료 없음", False, "결제 자료 없음"),
        ]
        for people, pay, covered, expected in cases:
            with self.subTest(people=people, pay=pay):
                self.assertEqual(night_label(people, pay, covered), expected)

    def test_payment_count_is_observed_not_matched(self):
        from prep.build_json import build
        # 고정값은 12/14 17:00 수집분까지로 잘라 센다(그 뒤 갱신해도 이 값은 그대로여야 한다. 12/16 갱신 연습 때 바꿈).
        cut = [row for row in read_rows() if row["file_ts"] <= "20261214_1700"]
        fixed = build(Snapshot(cut))["meta"]
        self.assertEqual([fixed[k] for k in ("nights", "slots", "paymentUnchanged")], [20, 3360, 474])
        data = build(Snapshot(read_rows()))
        meta = data["meta"]
        self.assertGreaterEqual(meta["nights"], 20)
        self.assertEqual(meta["slots"], meta["nights"] * 24 * 7)
        rows = data["guide"]["schedule"]["2026-12-10"]["21:00"]["POI088"]["rows"]
        self.assertIsNone(next(row["typical"] for row in rows if row["code"] == "POI114"))
        for place in data["places"]:
            for night in place["nights"]:
                observed = sum(isinstance(slot["payment"], int) for slot in night["slots"])
                payment = night["metrics"]["payment"]
                self.assertEqual(payment["count"], observed)
                if observed >= 4 and payment["used"] < 4:
                    self.assertNotEqual(night["label"], "사람만 온 밤(다음 행사 후보)")


class AlldayTest(unittest.TestCase):
    def test_mode_ties_go_busier_and_weekday_is_calendar(self):
        from datetime import datetime
        from prep.allday import COMMERCE, allday, mode
        self.assertEqual(mode(["한산한", "바쁜"], COMMERCE), ("바쁜", 1))
        self.assertEqual(mode(["", None], COMMERCE), (None, 0))

        class Snap:
            population = {("P", datetime(2026, 12, 12, 22, 0)): (0, 100.0, "여유"),
                          ("P", datetime(2026, 12, 13, 0, 0)): (0, 50.0, "보통")}
            commerce = {("P", datetime(2026, 12, 12, 22, 0)): "바쁜"}
        out = allday(Snap())
        self.assertEqual(out["P"]["6"]["22:00"], [100.0, 1, "여유", 1, 1, "바쁜", 1, 1])   # 12/12 토요일
        self.assertEqual(out["P"]["0"]["00:00"][:3], [50.0, 1, "보통"])                    # 자정 넘으면 일요일


class WeatherTest(unittest.TestCase):
    def test_night_weather_counts_wet_slots_and_range(self):
        from datetime import date
        from prep.nights import Snapshot
        rows = []
        for i, (t, temp, pr) in enumerate([("22:00", "3.0", "-"), ("22:30", "2.5", "~1mm"), ("23:00", "2.0", "1.0mm"), ("23:30", "", "-")]):
            rows.append(dict(day="20261212", file=f"f{i}", place="P", file_ts=f"20261212_{t.replace(':','')}", parse="ok", area_nm="가",
                             ppltn_time="", pmin="", pmax="", congest="", cmrcl_time="", pay_cnt="", cmrcl_lvl="",
                             weather_time=f"2026-12-12 {t}", temp=temp, precip=pr))
        s = Snapshot(rows)
        self.assertEqual(s.night_weather("P", date(2026, 12, 12)), dict(seen=4, wet=2, low=2.0, high=3.0))
        self.assertIsNone(s.night_weather("P", date(2026, 12, 13)))

    def test_slot_is_wet_if_any_observation_in_it_is_wet(self):
        from datetime import date
        from prep.nights import Snapshot
        rows = [dict(day="20261212", file=f"f{i}", place="P", file_ts=f"20261212_{t.replace(':','')}", parse="ok", area_nm="가",
                     ppltn_time="", pmin="", pmax="", congest="", cmrcl_time="", pay_cnt="", cmrcl_lvl="",
                     weather_time=f"2026-12-12 {t}", temp=temp, precip=pr)
                for i, (t, temp, pr) in enumerate([("23:30", "4.0", "~1mm"), ("23:50", "1.0", "-")])]
        s = Snapshot(rows)
        self.assertEqual(s.night_weather("P", date(2026, 12, 12)), dict(seen=1, wet=1, low=1.0, high=4.0))

    def test_weather_slots_are_floored_to_half_hour(self):
        from datetime import date
        from prep.nights import Snapshot
        rows = [dict(day="20261212", file="f0", place="P", file_ts="20261212_2220", parse="ok", area_nm="가",
                     ppltn_time="", pmin="", pmax="", congest="", cmrcl_time="", pay_cnt="", cmrcl_lvl="",
                     weather_time="2026-12-12 22:20", temp="3.0", precip="-")]
        s = Snapshot(rows)
        self.assertEqual(s.night_weather("P", date(2026, 12, 12)), dict(seen=1, wet=0, low=3.0, high=3.0))
