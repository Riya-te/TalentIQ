FROM python:3.12-slim

# System OCR dependencies for scanned/image-only PDF fallback
RUN apt-get update && apt-get install -y --no-install-recommends \
    tesseract-ocr \
    tesseract-ocr-eng \
    poppler-utils \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY ml-service/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY shared ./shared
COPY ml-service/app ./app

ENV APP_ENV=production
ENV PORT=8000
ENV SKILL_TAXONOMY_PATH=/app/shared/skill_taxonomy.json
ENV MAX_OCR_PAGES=10
ENV MAX_OCR_FILE_MB=5
ENV OCR_TIMEOUT_SECONDS=30

EXPOSE 8000

# Internal service only: never expose directly to browsers without Express auth proxy.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
