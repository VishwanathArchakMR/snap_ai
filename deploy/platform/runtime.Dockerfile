FROM node:22-bookworm-slim
WORKDIR /app
COPY services/platform-runtime/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY --chown=node:node services/platform-runtime/ ./
RUN ln -s /app /platform-runtime
COPY --chown=node:node services/ai-service/server.mjs /ai-service/server.mjs
COPY --chown=node:node services/ai-service/src/ /ai-service/src/
COPY --chown=node:node ai-ml/knowledge-base/databases/context/ /ai-ml/knowledge-base/databases/context/
USER node
CMD ["node","server.mjs"]
