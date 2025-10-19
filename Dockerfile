# =============================================================================
# SNAP.AI - Multi-Stage Dockerfile for Cloud-Native Microservices
# =============================================================================
# This Dockerfile supports building multiple services:
# - API Gateway
# - Auth Service
# - Image Processing Service
# - Chat Service
# - Recommendation Service
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Base Image with Common Dependencies
# -----------------------------------------------------------------------------
FROM node:18-alpine AS base

# Install system dependencies for production
RUN apk add --no-cache \
    dumb-init \
    curl \
    ca-certificates \
    && rm -rf /var/cache/apk/*

# Set working directory
WORKDIR /app

# Copy package files for better caching
COPY package*.json ./

# Set production environment
ENV NODE_ENV=production

# -----------------------------------------------------------------------------
# Stage 2: Dependencies Installation
# -----------------------------------------------------------------------------
FROM base AS dependencies

# Install production dependencies only
RUN npm ci --only=production --ignore-scripts \
    && npm cache clean --force

# Install development dependencies in separate layer for building
RUN npm ci --only=development --ignore-scripts

# -----------------------------------------------------------------------------
# Stage 3: TypeScript Build Stage (if using TypeScript)
# -----------------------------------------------------------------------------
FROM dependencies AS build

WORKDIR /app

# Copy source code
COPY . .

# Build TypeScript to JavaScript (if applicable)
# RUN npm run build

# Remove development dependencies after build
RUN rm -rf node_modules

# -----------------------------------------------------------------------------
# Stage 4: Production Image
# -----------------------------------------------------------------------------
FROM base AS production

# Create non-root user for security
RUN addgroup -g 1001 -S nodejs \
    && adduser -S nodejs -u 1001

# Set working directory
WORKDIR /app

# Copy production dependencies from dependencies stage
COPY --from=dependencies --chown=nodejs:nodejs /app/node_modules ./node_modules

# Copy built application from build stage
COPY --chown=nodejs:nodejs . .
# If you built TypeScript, copy the dist folder:
# COPY --from=build --chown=nodejs:nodejs /app/dist ./dist

# Create necessary directories
RUN mkdir -p /app/logs /app/uploads /app/temp \
    && chown -R nodejs:nodejs /app

# Switch to non-root user
USER nodejs

# Expose port (configurable via build arg)
ARG PORT=8000
EXPOSE ${PORT}

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD node -e "require('http').get('http://localhost:${PORT}/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Use dumb-init to handle signals properly
ENTRYPOINT ["dumb-init", "--"]

# Start the application
CMD ["node", "index.js"]

# -----------------------------------------------------------------------------
# Stage 5: Development Image
# -----------------------------------------------------------------------------
FROM base AS development

# Install development tools
RUN apk add --no-cache \
    git \
    bash \
    vim \
    && rm -rf /var/cache/apk/*

# Install all dependencies (including dev)
COPY package*.json ./
RUN npm install

# Copy source code
COPY . .

# Expose port for development
ARG PORT=8000
EXPOSE ${PORT}

# Enable hot-reload for development
CMD ["npm", "run", "dev"]

# -----------------------------------------------------------------------------
# Stage 6: AI/ML Service (for Image Processing)
# -----------------------------------------------------------------------------
FROM python:3.11-slim AS ml-service

# Install system dependencies for ML libraries
RUN apt-get update && apt-get install -y \
    build-essential \
    curl \
    libgl1-mesa-glx \
    libglib2.0-0 \
    && rm -rf /var/lib/apt/lists/*

# Install Python ML libraries
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

# Copy ML models and code
COPY models/ ./models/
COPY ml_service/ ./ml_service/

# Expose ML service port
EXPOSE 5000

# Health check for ML service
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:5000/health || exit 1

CMD ["python", "ml_service/app.py"]

# -----------------------------------------------------------------------------
# Build Instructions:
# -----------------------------------------------------------------------------
# Build for specific service:
#   docker build --target production --build-arg SERVICE=auth -t snapai/auth:latest .
#   docker build --target production --build-arg SERVICE=image -t snapai/image:latest .
#   docker build --target production --build-arg SERVICE=chat -t snapai/chat:latest .
#
# Build for development:
#   docker build --target development -t snapai/dev:latest .
#
# Build ML service:
#   docker build --target ml-service -t snapai/ml:latest .
#
# Run container:
#   docker run -p 8000:8000 --env-file .env snapai/auth:latest
#
# Multi-platform build:
#   docker buildx build --platform linux/amd64,linux/arm64 -t snapai/auth:latest .
# =============================================================================
