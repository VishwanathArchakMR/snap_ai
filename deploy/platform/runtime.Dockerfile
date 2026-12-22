FROM node:22-bookworm-slim
WORKDIR /app
COPY services/platform-runtime/package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY --chown=node:node services/platform-runtime/ ./
USER node
CMD ["node","server.mjs"]
