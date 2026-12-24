FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 poppler-utils && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production SNAP_STORAGE=sqlite SNAP_DATA_DIR=/data SNAP_LOG_JSON=1 PORT=8002
COPY services/platform-runtime/package.json ./services/platform-runtime/package.json
RUN cd services/platform-runtime && npm install --omit=dev --no-audit --no-fund
COPY --chown=node:node services/platform-runtime/ ./services/platform-runtime/
COPY --chown=node:node services/ai-service/server.mjs ./services/ai-service/server.mjs
COPY --chown=node:node services/ai-service/src/ ./services/ai-service/src/
COPY --chown=node:node services/ai-service/tool/ ./services/ai-service/tool/
COPY --chown=node:node apps/snap-ai-web/mvp/ ./apps/snap-ai-web/mvp/
COPY --chown=node:node ai-ml/knowledge-base/databases/context/pilot-guides.json ./ai-ml/knowledge-base/databases/context/pilot-guides.json
RUN mkdir -p /data && chown node:node /data && chmod 700 /data
USER node
CMD ["node","services/ai-service/server.mjs"]
