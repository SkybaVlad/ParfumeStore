import json
from decimal import Decimal

import pytest

from app.database import connect
from app.seed import SOURCE, representative_product, seed
from conftest import CREDENTIALS


def variant(volume, active, stock, price="10.10"):
    return dict(volume_ml=volume, is_active=active, quantity_in_stock=stock, price=price)


@pytest.mark.parametrize(
    ("variants", "volume"),
    [
        ([variant(25, True, 7), variant(50, True, 2)], 50),
        ([variant(50, True, 0), variant(25, True, 7)], 25),
        ([variant(50, False, 7), variant(25, True, 0)], 25),
        ([variant(25, True, 0), variant(50, True, 0)], 50),
        ([variant(50, False, 7, "bad"), variant(25, False, 0)], 25),
        ([], None),
    ],
)
def test_representative_variant(variants, volume):
    product = representative_product(dict(id="sample", name="Sample", brand="Test", variants=variants))
    if volume is None:
        assert product is None
    else:
        assert product.volume == volume
        assert product.price == Decimal("10.10")


def test_seed_is_idempotent(tmp_path):
    path = tmp_path / "seed.sqlite3"
    source = json.loads(SOURCE.read_text(encoding="utf-8"))
    expected = {product["id"] for product in source["aroma_products"]}
    assert seed(path, SOURCE, CREDENTIALS) == {
        "inserted": len(expected), "skipped_invalid": 0, "total": len(expected),
    }
    assert seed(path, SOURCE, CREDENTIALS) == {
        "inserted": 0, "skipped_invalid": 0, "total": len(expected),
    }
    with connect(path) as db:
        assert {row[0] for row in db.execute("SELECT id FROM products")} == expected
        assert db.execute("SELECT COUNT(*) FROM demo_account").fetchone()[0] == 1
        assert db.execute("SELECT price_minor FROM products WHERE id = 'golden-reverie'").fetchone()[0] == 489000

