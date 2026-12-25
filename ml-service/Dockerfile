# Multi-stage production build for TalentIQ Internal ML Service (Python + FastAPI)
# Build context: repository root (.) so shared/skill_taxonomy.json is included.

FROM python:3.12-slim AS builder
WORKDIR /build

COPY ml-service/requirements.txt ./requirements.txt
RUN python -m venv /opt/venv \
    && /opt/venv/bin/pip install --no-cache-dir --upgrade pip \
    && /opt/venv/bin/pip install --no-cache-dir -r requirements.txt

FROM python:3.12-slim AS runtime

# System OCR dependencies for scanned/image-only PDF fallback
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-eng \
    poppler-utils \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --system --gid 1001 appgroup \
    && useradd --system --uid 1001 --gid appgroup --create-home appuser

ENV PATH="/opt/venv/bin:$PATH"
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1
ENV APP_ENV=production
ENV PORT=8000
ENV SKILL_TAXONOMY_PATH=/app/shared/skill_taxonomy.json
ENV MAX_OCR_PAGES=10
ENV MAX_OCR_FILE_MB=5
ENV OCR_TIMEOUT_SECONDS=30

WORKDIR /app

COPY --from=builder --chown=appuser:appgroup /opt/venv /opt/venv
COPY --chown=appuser:appgroup shared/skill_taxonomy.json ./shared/skill_taxonomy.json
COPY --chown=appuser:appgroup ml-service/app ./app

USER appuser
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import os, urllib.request, sys; port = os.getenv('PORT', '8000'); sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:' + port + '/health', timeout=3).status == 200 else 1)"

# Internal service only: never expose directly to browsers without Express auth proxy.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
