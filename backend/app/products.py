import sqlite3
from decimal import Decimal
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from .auth import authenticate
from .database import get_db
from .schemas import Product

router = APIRouter(prefix="/products", tags=["products"])


def insert_product(db: sqlite3.Connection, product: Product) -> bool:
    result = db.execute(
        """INSERT INTO products (id, name, brand, price_minor, volume, description)
           VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING""",
        (product.id, product.name, product.brand, int(product.price * 100),
         product.volume, product.description),
    )
    return result.rowcount == 1


def from_row(row: sqlite3.Row) -> Product:
    data = dict(row)
    data["price"] = Decimal(data.pop("price_minor")).scaleb(-2)
    return Product(**data)


@router.get("")
def list_products(
    brand: Annotated[str | None, Query(min_length=1, max_length=200)] = None,
    db: sqlite3.Connection = Depends(get_db),
) -> list[Product]:
    if brand is None:
        rows = db.execute("SELECT * FROM products ORDER BY id")
    else:
        rows = db.execute(
            "SELECT * FROM products WHERE brand = ? COLLATE NOCASE ORDER BY id",
            (brand,),
        )
    return [from_row(row) for row in rows]


@router.get("/{product_id}")
def get_product(product_id: str, db: sqlite3.Connection = Depends(get_db)) -> Product:
    row = db.execute("SELECT * FROM products WHERE id = ?", (product_id,)).fetchone()
    if row is None:
        raise HTTPException(404, "Product not found")
    return from_row(row)


@router.post("", status_code=201, dependencies=[Depends(authenticate)])
def create_product(product: Product, db: sqlite3.Connection = Depends(get_db)) -> Product:
    with db:
        if not insert_product(db, product):
            raise HTTPException(409, "Product ID already exists")
        return get_product(product.id, db)


@router.delete("/{product_id}", status_code=204, dependencies=[Depends(authenticate)])
def delete_product(product_id: str, db: sqlite3.Connection = Depends(get_db)) -> Response:
    with db:
        result = db.execute("DELETE FROM products WHERE id = ?", (product_id,))
        if result.rowcount == 0:
            raise HTTPException(404, "Product not found")
    return Response(status_code=204)

