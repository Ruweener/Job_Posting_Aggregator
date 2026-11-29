# Container image for the app: the FastAPI API plus the built React front end.
# Also used for one-off commands (migrations, ingest) with the same code.
# Build:  docker build -t jobagg-api .
# Run:    docker compose up    (starts Postgres and the app together)
#
# Two stages ("multi-stage build"): stage 1 uses Node to build the React app into static files;
# stage 2 is the Python image and copies in only those files. Node and node_modules never reach
# the final image, so it stays small.

# ---- Stage 1: build the front end ----
FROM node:22-slim AS frontend
WORKDIR /frontend

# Same caching trick as pip below: install packages before copying the source, so editing a
# component doesn't re-download every package. `npm ci` installs exactly what package-lock.json says.
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
# Type-checks, then writes the optimized site to /frontend/dist
RUN npm run build


# ---- Stage 2: the Python app ----
# Small official Python image: Debian with only what Python needs. Pinned to 3.12 like CI.
FROM python:3.12-slim

# Don't write .pyc files (useless in a container), and print logs immediately instead of
# buffering them, so `docker logs` shows output as it happens.
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

WORKDIR /app

# Install dependencies BEFORE copying the code. Docker caches each step, so editing code
# only re-runs the steps after this and the slow pip install is reused.
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy only what the app needs at run time (not tests, docs or the front end's source)
COPY app/ app/
COPY alembic/ alembic/
COPY alembic.ini companies.yaml skills.yaml ./
# The built front end from stage 1. app/main.py serves it at "/" (see FRONTEND_DIR there).
COPY --from=frontend /frontend/dist/ frontend/dist/

# Run as an ordinary user, not root, so a bug in the app can't change the container's system files.
RUN useradd --create-home appuser
USER appuser

# Documents the port the app listens on; `ports:` in docker-compose.yml actually publishes it.
EXPOSE 8000

# 0.0.0.0 = accept connections from outside the container (127.0.0.1 would only accept
# connections from inside it). No --reload: that's for development, not a running service.
# DATABASE_URL must be given at run time as an environment variable; it is never in the image.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
