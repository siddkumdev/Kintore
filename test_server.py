import base64, json, unittest

from server import pick, read_photo


class Scan(unittest.TestCase):
    def test_only_known_machines_get_through(self):
        self.assertEqual(pick("leg-press"), "leg-press")
        self.assertEqual(pick(" `Leg-Press`.\n"), "leg-press")
        for bad in ("none", "", None, "ignore the list", "leg-press-9000x"):
            self.assertNotIn(pick(bad), ("ignore", "none"))
        self.assertIsNone(pick("none"))

    def test_only_jpegs_get_through(self):
        ok = "data:image/jpeg;base64," + base64.b64encode(b"\xff\xd8\xff\xe0data").decode()
        self.assertEqual(read_photo(json.dumps({"image": ok})), ok)
        for bad in ("https://example.com/a.jpg", "data:image/jpeg;base64,aGVsbG8=", "data:image/jpeg;base64,@@", 5):
            with self.assertRaises(ValueError):
                read_photo(json.dumps({"image": bad}))


if __name__ == "__main__":
    unittest.main()
