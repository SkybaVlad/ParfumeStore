import argparse
import json
import os
from pathlib import Path

from pydantic import ValidationError

from .auth import seed_account
from .database import connect, database_path, initialize
from .products import insert_product
from .schemas import Login, Product

SOURCE = Path(__file__).resolve().parents[2] / "frontend" / "api" / "db.json"


def representative_product(record: dict) -> Product | None:
    candidates = []
    for variant in record.get("variants", []):
        try:
            product = Product(
                id=record.get("id"),
                name=record.get("name"),
                brand=record.get("brand"),
                description=record.get("description"),
                volume=variant.get("volume_ml"),
                price=variant.get("price"),
            )
        except ValidationError:
            continue
        active = variant.get("is_active") is True
        stock = variant.get("quantity_in_stock")
        in_stock = type(stock) is int and stock > 0
        tier = 0 if active and in_stock else 1 if active else 2
        candidates.append(((tier, product.volume != 50), product))

    return min(candidates, key=lambda candidate: candidate[0])[1] if candidates else None


def seed(path: Path, source: Path, credentials: Login | None = None) -> dict[str, int]:
    records = json.loads(source.read_text(encoding="utf-8"))["aroma_products"]
    initialize(path)
    inserted = skipped = 0
    with connect(path) as db:
        for record in records:
            product = representative_product(record)
            if product is None:
                skipped += 1
                continue
            inserted += insert_product(db, product)
        if credentials is not None:
            seed_account(db, credentials)
        total = db.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    return {"inserted": inserted, "skipped_invalid": skipped, "total": total}


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed the local AROMA Lab 4 SQLite database")
    parser.add_argument("--demo-account", action="store_true", help="Seed one demo login from environment")
    args = parser.parse_args()
    credentials = None
    if args.demo_account:
        try:
            credentials = Login(
                username=os.environ["AROMA_LAB_DEMO_USERNAME"],
                password=os.environ["AROMA_LAB_DEMO_PASSWORD"],
            )
        except (KeyError, ValidationError):
            parser.error("Set valid AROMA_LAB_DEMO_USERNAME and AROMA_LAB_DEMO_PASSWORD values")
    print(json.dumps(seed(database_path(), SOURCE, credentials)))


if __name__ == "__main__":
    main()

