#!/usr/bin/env python3
import csv
import sqlite3
import sys
import tempfile
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from dwaprices_apply import CSV_COLUMNS, ProductionApplier  # noqa: E402
from dwaprices_backfill import prioritized_rows  # noqa: E402
from dwaprices_common import (  # noqa: E402
    feed_signature,
    parse_drug_page,
    parse_latest_feed,
    parse_pdf_price_line,
)
from dwaprices_pdf_backfill import (  # noqa: E402
    classify_matches,
    disambiguate,
    match_records,
)
from dwaprices_public_sync import next_interval  # noqa: E402


class PdfParserTests(unittest.TestCase):
    def test_parses_normal_and_concatenated_pdf_rows(self):
        normal = parse_pdf_price_line("acless soap 100 gm 60 55")
        self.assertEqual(normal["name"], "acless soap 100 gm")
        self.assertEqual(normal["price"], 60)
        self.assertEqual(normal["old_price"], 55)

        joined = parse_pdf_price_line(
            "enterogermina 2 billion/5ml oral susp. 10 mini bottles200 180"
        )
        self.assertEqual(joined["price"], 200)
        self.assertEqual(joined["old_price"], 180)
        self.assertTrue(joined["name"].endswith("mini bottles"))

        one_price = parse_pdf_price_line("abevemy 400mg/16ml conc. vial 17081")
        self.assertEqual(one_price["price"], 17081)
        self.assertIsNone(one_price["old_price"])
        self.assertIsNone(parse_pdf_price_line("name price oldprice"))


class DrugPageParserTests(unittest.TestCase):
    def test_parses_detail_page(self):
        page = """
        <html><head><title>سعر اختبار عربي | test 10 mg - 50.00 ج.م | في مصر</title></head>
        <body>
          <p>test 10 mg price in Egypt ( 1234)</p>
          <p id="usesLink">دواعي استعمال تجريبية</p>
          <table>
            <tr><td>الاسم التجاري</td><td>test 10 mg</td></tr>
            <tr><td>الاسم العلمي</td><td>test ingredient</td></tr>
            <tr><td>التصنيف</td><td>test category</td></tr>
            <tr><td>الشركة المنتجة</td><td>test company</td></tr>
            <tr><td>السعر الحالي الجديد</td><td>50.00 ج.م</td></tr>
            <tr><td>السعر القديم</td><td>40.00 ج.م</td></tr>
            <tr><td>عدد الوحدات الكبرى</td><td>2</td></tr>
            <tr><td>عدد الوحدات الصغرى</td><td>20</td></tr>
            <tr><td>الحجم</td><td>10 ml</td></tr>
            <tr><td>التركيز</td><td>10 mg</td></tr>
            <tr><td>رمز الباركود</td><td>6221000003295</td></tr>
          </table>
          <p>السعر الجديد الحالي للعلبة: 50.00 جنيه</p>
          <p>السعر القديم: 40.00 جنيه</p>
        </body></html>
        """
        record = parse_drug_page(page, "42")
        self.assertEqual(record["id"], "42")
        self.assertEqual(record["trade_name"], "test 10 mg")
        self.assertEqual(record["arabic_name"], "اختبار عربي")
        self.assertEqual(record["active"], "test ingredient")
        self.assertEqual(record["price"], 50)
        self.assertEqual(record["old_price"], 40)
        self.assertEqual(record["units_major"], 2)
        self.assertEqual(record["units_minor"], 20)
        self.assertEqual(record["barcode"], "6221000003295")
        self.assertEqual(record["visits"], 1234)
        self.assertEqual(record["usage"], "دواعي استعمال تجريبية")
        self.assertIsNone(record["source_price_timestamp"])

    def test_parses_latest_feed_ids_and_prices(self):
        page = """
        <table class="tblformtted">
          <tr><th>N.</th><th>Name</th><th>Price</th></tr>
          <tr><td>1</td><td><a href="med.php?id=7802">Occuspyd<br>اوكيوسبيد</a></td><td>58 L.E.</td></tr>
          <tr><td>2</td><td><a href="med.php?id=7796">Mounjelly</a></td><td>350 L.E.</td></tr>
        </table>
        """
        records = parse_latest_feed(page)
        self.assertEqual(len(records), 2)
        self.assertEqual(records[0]["id"], "7802")
        self.assertEqual(records[0]["price"], 58)
        self.assertNotEqual(feed_signature(records[0]), feed_signature(records[1]))


class MatchingTests(unittest.TestCase):
    def test_duplicate_name_is_resolved_with_price_evidence(self):
        candidates = [
            {"id": "old", "trade_name": "beclo spray", "price": "49", "old_price": ""},
            {"id": "new", "trade_name": "beclo spray", "price": "71", "old_price": "48.5"},
        ]
        record = {"name": "beclo spray", "price": 71, "old_price": 48.5}
        selected, method = disambiguate(candidates, record)
        self.assertEqual(selected["id"], "new")
        self.assertIn("current_and_old", method)

    def test_matches_reordered_tokens(self):
        records = [{"name": "rosmira spray 60 ml", "price": 65, "old_price": 49, "raw": "x"}]
        local = [{
            "id": "10523", "trade_name": "rosmira 60 ml spray", "price": "65",
            "old_price": "49", "last_price_update": "2026-02-25",
        }]
        matched, unmatched, ambiguous = match_records(records, local)
        self.assertEqual(len(matched), 1)
        self.assertEqual(matched[0]["local"]["id"], "10523")
        self.assertFalse(unmatched)
        self.assertFalse(ambiguous)

    def test_relaxed_match_allows_missing_strength_only_when_unique(self):
        records = [{
            "name": "methyl folate 600 mcg (ora) 30 caps", "price": 123,
            "old_price": 110, "raw": "x",
        }]
        local = [{
            "id": "31782", "trade_name": "methyl folate (ora) 30 caps",
            "price": "123", "old_price": "110", "last_price_update": "2026-03-17",
        }]
        matched, unmatched, ambiguous = match_records(records, local)
        self.assertEqual(matched[0]["local"]["id"], "31782")
        self.assertEqual(matched[0]["match_method"], "relaxed_exact")
        self.assertFalse(unmatched)
        self.assertFalse(ambiguous)

    def test_snapshot_does_not_roll_back_newer_local_price(self):
        record = {
            "name": "drug", "price": 100, "old_price": 80,
            "local": {"id": "1", "trade_name": "drug", "price": "110", "last_price_update": "2026-04-01"},
        }
        groups = classify_matches([record], date(2026, 3, 23))
        self.assertEqual(len(groups["keep_newer_local"]), 1)
        self.assertFalse(groups["needs_live_verification"])


class ProductionApplyTests(unittest.TestCase):
    def test_upsert_preserves_enrichment_and_inserts_incomplete_records(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            meds = root / "meds.csv"
            existing = {column: "" for column in CSV_COLUMNS}
            existing.update({
                "id": "1", "trade_name": "old drug", "arabic_name": "قديم",
                "active": "keep ingredient", "price": "32", "old_price": "19.5",
                "last_price_update": "2024-01-01", "indication": "keep enriched indication",
                "updated_at": "100",
            })
            with meds.open("w", encoding="utf-8", newline="") as handle:
                writer = csv.DictWriter(handle, fieldnames=CSV_COLUMNS)
                writer.writeheader()
                writer.writerow(existing)

            database = root / "core.db"
            connection = sqlite3.connect(database)
            connection.execute(
                f"CREATE TABLE drugs (id INTEGER PRIMARY KEY, {','.join(CSV_COLUMNS[1:])})"
            )
            connection.execute("CREATE TABLE drug_interactions (id INTEGER)")
            connection.close()

            applier = ProductionApplier(meds, sqlite_paths=[database], backup=False)
            result = applier.apply_records([
                {
                    "id": "1", "source_id": "1", "trade_name": "new drug",
                    "arabic_name": "جديد", "price": 40, "old_price": 32,
                    "active": "", "visits": 500,
                },
                {
                    "id": "7802", "source_id": "7802", "trade_name": "incomplete is allowed",
                    "arabic_name": "غير مكتمل", "price": 58, "old_price": 0,
                    "active": "", "company": "",
                },
            ])
            self.assertEqual(result["inserted"], 1)
            self.assertEqual(result["updated"], 1)
            self.assertEqual(len(result["changed_ids"]), 2)

            updated = applier.index["1"]
            self.assertEqual(updated["price"], 40)
            self.assertEqual(updated["old_price"], 32)
            self.assertEqual(updated["active"], "keep ingredient")
            self.assertEqual(updated["indication"], "keep enriched indication")
            self.assertEqual(applier.index["7802"]["price"], 58)
            self.assertEqual(applier.index["7802"]["active"], "")

            # Reapplying the same source state is idempotent, including updated_at.
            second = applier.apply_records([{
                "id": "1", "source_id": "1", "trade_name": "new drug",
                "arabic_name": "جديد", "price": 40, "old_price": 32,
                "active": "", "visits": 500,
            }])
            self.assertEqual(second["unchanged"], 1)
            self.assertEqual(second["updated"], 0)

            sqlite_report = applier.sync_sqlite()[0]
            self.assertEqual(sqlite_report["drugs"], 2)
            connection = sqlite3.connect(database)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM drugs").fetchone()[0], 2)
            self.assertEqual(connection.execute("SELECT COUNT(*) FROM drug_interactions").fetchone()[0], 0)
            connection.close()


class AdaptiveScheduleTests(unittest.TestCase):
    def test_interval_modes(self):
        base = {"changed_records": 1, "quiet_iterations": 0}
        surge = {"changed_records": 9, "quiet_iterations": 0}
        idle = {"changed_records": 0, "quiet_iterations": 3}
        self.assertEqual(next_interval(base, 300, 60, 900, 8, 3), 300)
        self.assertEqual(next_interval(surge, 300, 60, 900, 8, 3), 60)
        self.assertEqual(next_interval(idle, 300, 60, 900, 8, 3), 900)


if __name__ == "__main__":
    unittest.main()
