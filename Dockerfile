FROM node:24-slim AS web
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/
RUN --mount=type=secret,id=ca,target=/run/ca.pem \
    if [ -f /run/ca.pem ]; then export NODE_EXTRA_CA_CERTS=/run/ca.pem; fi; \
    npm ci --no-audit --no-fund
COPY apps/web/ apps/web/
RUN npm run build

FROM python:3.12-slim
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=4173 HOME=/tmp
COPY apps/api/requirements.txt .
RUN --mount=type=secret,id=ca,target=/run/ca.pem \
    if [ -f /run/ca.pem ]; then export PIP_CERT=/run/ca.pem; fi; \
    python -m pip install --no-cache-dir -r requirements.txt
COPY --chown=10001:10001 apps/api/ apps/api/
COPY --from=web --chown=10001:10001 /app/apps/web/dist/ apps/web/dist/
USER 10001
EXPOSE 4173
CMD ["sh", "-c", "exec gunicorn -b 0.0.0.0:${PORT} --workers 1 --threads 8 apps.api.app:app"]
