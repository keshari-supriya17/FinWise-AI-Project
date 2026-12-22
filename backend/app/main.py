from contextlib import asynccontextmanager
import json
import os
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine, String, Text, select
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker

BASE_DIR = Path(__file__).resolve().parents[1]
DB_PATH = Path(os.getenv("FINWISE_DB_PATH", str(BASE_DIR / "finwise.db")))
DB_PATH.parent.mkdir(parents=True, exist_ok=True)
engine = create_engine(f"sqlite:///{DB_PATH.as_posix()}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)

class Base(DeclarativeBase):
    pass

class AppState(Base):
    __tablename__ = "app_state"
    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)

class StatePayload(BaseModel):
    value: Any

ALLOWED_KEYS = {"profile", "transactions", "commitments", "goals", "scenarios", "settings"}

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(engine)
    yield

app = FastAPI(title="FinWise AI API", version="1.0.0", lifespan=lifespan,
              description="Local prototype API for FinWise AI financial planning data.")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/health")
def health():
    return {"status": "ok", "database": "SQLite", "message": "FinWise AI backend is running"}

@app.get("/api/state")
def get_all_state():
    with SessionLocal() as db:
        rows = db.scalars(select(AppState)).all()
        return {row.key: json.loads(row.value) for row in rows}

@app.put("/api/state/{key}")
def save_state(key: str, payload: Any = Body(...)):
    if key not in ALLOWED_KEYS:
        raise HTTPException(status_code=404, detail="Unknown data section")
    # The frontend sends the JSON value directly (object or array).
    try:
        encoded = json.dumps(payload, ensure_ascii=False)
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="Value must be valid JSON")
    with SessionLocal() as db:
        row = db.get(AppState, key)
        if row:
            row.value = encoded
        else:
            db.add(AppState(key=key, value=encoded))
        db.commit()
    return {"saved": True, "section": key}

@app.delete("/api/state")
def clear_state():
    with SessionLocal() as db:
        db.query(AppState).delete()
        db.commit()
    return {"cleared": True}
