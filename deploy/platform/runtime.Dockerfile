FROM node:22-bookworm-slim
WORKDIR /app
COPY services/platform-runtime/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY --chown=node:node services/platform-runtime/ ./
COPY --chown=node:node services/ai-service/src/ /ai-service/src/
USER node
CMD ["node","server.mjs"]
