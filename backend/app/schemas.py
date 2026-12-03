from decimal import Decimal
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

Label = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class Product(BaseModel):
    model_config = ConfigDict(extra="forbid")

    id: str = Field(min_length=1, max_length=200, pattern=r"^[A-Za-z0-9][A-Za-z0-9._-]*$")
    name: Label
    brand: Label
    price: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    volume: int = Field(gt=0, le=100_000, strict=True)
    description: str | None = Field(default=None, max_length=10_000)


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=1024)


class Identity(BaseModel):
    username: str


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int

