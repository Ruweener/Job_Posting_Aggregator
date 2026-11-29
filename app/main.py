"""FastAPI application.

Run the API locally:  uvicorn app.main:app --reload
Interactive docs:     http://127.0.0.1:8000/docs

In production the same app also serves the React front end (frontend/dist, built by the
Dockerfile's first stage), so one container on one port serves both.
"""
import os
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api import postings, stats
from app.api.deps import get_db

app = FastAPI(
    title="Internship Posting Aggregator",
    description="Internship postings from Greenhouse, Lever and Ashby, stored in PostgreSQL.",
    version="0.3.0",
)

# All API routes, collected in one router so they can be served at two prefixes (below)
api = APIRouter()


@api.get("/health", tags=["meta"])
def health(db: Session = Depends(get_db)) -> dict:
    """Liveness check that also proves the database is reachable."""
    db.execute(text("SELECT 1"))
    return {"status": "ok"}


api.include_router(postings.router)
api.include_router(stats.router)

# At the root (/postings, /stats, /health): what /docs, the tests and existing links use.
app.include_router(api)
# Again under /api (/api/postings, ...): what the React app calls. In development Vite's proxy
# strips /api; in production these routes answer it directly. Hidden from /docs so the docs
# don't list every endpoint twice.
app.include_router(api, prefix="/api", include_in_schema=False)


def mount_frontend(application: FastAPI, directory: Path) -> bool:
    """Serve the built React app from `directory`, if it exists. Returns whether it was mounted.

    html=True makes "/" return index.html. It's mounted last and at "/", so it only answers
    paths no API route matched: /postings still goes to the API, /assets/... to these files.
    """
    if not (directory / "index.html").is_file():
        return False  # no build (e.g. running the API alone in development): API only
    application.mount("/", StaticFiles(directory=directory, html=True), name="frontend")
    return True


# FRONTEND_DIR lets a deployment point somewhere else; by default it's the Vite build output
FRONTEND_DIR = Path(os.environ.get("FRONTEND_DIR", Path(__file__).resolve().parent.parent / "frontend" / "dist"))
mount_frontend(app, FRONTEND_DIR)
