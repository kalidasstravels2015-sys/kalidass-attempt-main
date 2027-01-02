# syntax=docker/dockerfile:1
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PORT=8080

WORKDIR /app

# Install Python dependencies
COPY antigravity-agent/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# Copy agent service & single-source-of-truth tariff/toll data
COPY antigravity-agent/ ./
COPY src/data/tariff_config.json ./data/tariff_config.json
COPY src/data/nhaiTollPlazas.json ./data/nhaiTollPlazas.json

EXPOSE 8080

CMD ["sh", "-c", "uvicorn server:app --host 0.0.0.0 --port ${PORT:-8080}"]
