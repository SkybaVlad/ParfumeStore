import sqlite3
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request

from . import auth, products
from .database import connect, database_path, initialize


def create_app(path: Path | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(application: FastAPI):
        application.state.db_path = path if path is not None else database_path()
        initialize(application.state.db_path)
        yield

    application = FastAPI(title="AROMA Lab 4", lifespan=lifespan)
    application.include_router(auth.router)
    application.include_router(products.router)

    @application.get("/status")
    def status():
        return {"status": "ok"}

    @application.get("/health/db", responses={503: {"description": "Database unavailable"}})
    def database_health(request: Request):
        try:
            with connect(request.app.state.db_path) as db:
                db.execute("SELECT COUNT(*) FROM products").fetchone()
        except sqlite3.Error:
            raise HTTPException(503, "Database unavailable") from None
        return {"database": "up"}

    return application


app = create_app()

