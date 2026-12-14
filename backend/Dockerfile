FROM python:3.12-slim
COPY --from=ghcr.io/astral-sh/uv:0.9.18 /uv /usr/local/bin/uv
WORKDIR /backend
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev
ENV PATH="/backend/.venv/bin:$PATH"
COPY . .
CMD ["sh","-c","alembic upgrade head && python -m app.scripts.import_infrastructure && exec uvicorn app.main:app --host 0.0.0.0 --port 8000"]
