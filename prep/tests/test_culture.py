import unittest

from prep.culture import culture_data, culture_near, distance_m

POINT = dict(venue="V", lat="37.5718478584908", lot="126.976168275947")


def event(title, lat, lot, start="2026-12-11 00:00:00.0", end="2027-01-10 00:00:00.0", time="18:00~23:00"):
    return dict(title=title, place="곳", pro_time=time, strtdate=start, end_date=end, lat=lat, lot=lot)


class CultureTests(unittest.TestCase):
    def test_radius_and_bad_coordinates(self):
        near = event("가까움", "37.5726", "126.9758")
        far = event("멂", "37.5673", "127.0098")
        broken = event("좌표 없음", "", "")
        found = culture_near([near, far, broken], [POINT])["V"]
        self.assertEqual([e["title"] for e in found], ["가까움"])
        self.assertLess(found[0]["meters"], 500)
        self.assertGreater(distance_m(37.5718, 126.9761, 37.5673, 127.0098), 2900)

    def test_time_text_kept_verbatim(self):
        text = "18:00~22:00 / 금·토 12.24.(목)은 23시까지 연장운영"
        found = culture_near([event("DDP", POINT["lat"], POINT["lot"], time=text)], [POINT])["V"]
        self.assertEqual(found[0]["time"], text)
        self.assertEqual((found[0]["start"], found[0]["end"]), ("2026-12-11", "2027-01-10"))

    def test_saved_file(self):
        data = culture_data()
        titles = [e["title"] for e in data["venues"]["POI088"]]
        self.assertIn("2026 광화문마켓", titles)
        self.assertNotIn("POI109", data["venues"])
        self.assertIn("494행", data["source"])


class SourceTextTest(unittest.TestCase):
    """화면에 그대로 나가는 출처 문구에 내부 이름(서버·스크립트·API 이름)이 없어야 한다(일반 시민이 본다)."""

    def test_source_has_no_internal_names(self):
        from prep.culture import culture_data
        source = culture_data()["source"]
        for word in ("srv1", "fetch_culture", ".py", "culturalEventInfo"):
            self.assertNotIn(word, source)
        self.assertIn("서울시 문화행사 정보", source)
        self.assertRegex(source, r"\d{4}-\d{2}-\d{2} 받음")
