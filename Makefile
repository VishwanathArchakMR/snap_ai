# =============================================================================
# SNAP.AI - Makefile for Development Automation
# =============================================================================
# This Makefile provides convenient commands for common development tasks
# =============================================================================

.PHONY: help setup install clean build test lint format dev start stop restart logs docker-build docker-push deploy

# Default target
.DEFAULT_GOAL := help

# Colors for terminal output
RED := \033[0;31m
GREEN := \033[0;32m
YELLOW := \033[0;33m
BLUE := \033[0;34m
NC := \033[0m # No Color

# Project variables
PROJECT_NAME := snap-ai
DOCKER_REGISTRY := docker.io
DOCKER_ORG := snapai
VERSION := $(shell git describe --tags --always --dirty)
TIMESTAMP := $(shell date +%Y%m%d%H%M%S)

# =============================================================================
# Help Command
# =============================================================================
help: ## Display this help message
	@echo "$(BLUE)========================================$(NC)"
	@echo "$(GREEN)  SNAP.AI Development Commands$(NC)"
	@echo "$(BLUE)========================================$(NC)"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "$(YELLOW)%-20s$(NC) %s\n", $$1, $$2}'
	@echo ""

# =============================================================================
# Setup & Installation
# =============================================================================
setup: ## Initial project setup
	@echo "$(GREEN)Setting up Snap.AI development environment...$(NC)"
	@cp -n .env.example .env || true
	@cp -n services/auth/.env.example services/auth/.env || true
	@cp -n services/image/.env.example services/image/.env || true
	@cp -n services/chat/.env.example services/chat/.env || true
	@echo "$(GREEN)Environment files created. Please update them with your credentials.$(NC)"
	@make install


install: ## Install all dependencies
	@echo "$(GREEN)Installing dependencies...$(NC)"
	@npm install --prefix services/auth
	@npm install --prefix services/image
	@npm install --prefix services/chat
	@npm install --prefix services/api-gateway
	@npm install --prefix web
	@echo "$(GREEN)Dependencies installed successfully!$(NC)"

install-root: ## Install root dependencies
	@npm install

# =============================================================================
# Development Commands
# =============================================================================
dev: ## Start all services in development mode
	@echo "$(GREEN)Starting development environment...$(NC)"
	@docker-compose up -d
	@echo "$(GREEN)Services started! Access:$(NC)"
	@echo "  - API Gateway: http://localhost:8000"
	@echo "  - Web Frontend: http://localhost:3000"
	@echo "  - Grafana: http://localhost:3001"

dev-services: ## Start only backend services
	@docker-compose up -d postgres redis rabbitmq auth-service image-service chat-service api-gateway

dev-web: ## Start web frontend in development mode
	@cd web && npm run dev

dev-mobile: ## Start Flutter mobile app
	@cd mobile && flutter run

# =============================================================================
# Build Commands
# =============================================================================
build: ## Build all services
	@echo "$(GREEN)Building all services...$(NC)"
	@docker-compose build
	@echo "$(GREEN)Build completed!$(NC)"

build-auth: ## Build auth service
	@cd services/auth && npm run build

build-image: ## Build image service
	@cd services/image && npm run build

build-chat: ## Build chat service
	@cd services/chat && npm run build

build-web: ## Build web frontend
	@cd web && npm run build

build-mobile: ## Build mobile app
	@cd mobile && flutter build apk

# =============================================================================
# Testing Commands
# =============================================================================
test: ## Run all tests
	@echo "$(GREEN)Running tests...$(NC)"
	@npm test --prefix services/auth
	@npm test --prefix services/image
	@npm test --prefix services/chat
	@npm test --prefix services/api-gateway
	@npm test --prefix web
	@echo "$(GREEN)All tests passed!$(NC)"

test-auth: ## Test auth service
	@npm test --prefix services/auth

test-image: ## Test image service
	@npm test --prefix services/image

test-chat: ## Test chat service
	@npm test --prefix services/chat

test-web: ## Test web frontend
	@npm test --prefix web

test-integration: ## Run integration tests
	@npm run test:integration

test-e2e: ## Run end-to-end tests
	@npm run test:e2e

test-coverage: ## Generate test coverage report
	@npm run test:coverage

# =============================================================================
# Code Quality Commands
# =============================================================================
lint: ## Lint all code
	@echo "$(GREEN)Linting code...$(NC)"
	@npm run lint --prefix services/auth
	@npm run lint --prefix services/image
	@npm run lint --prefix services/chat
	@npm run lint --prefix services/api-gateway
	@npm run lint --prefix web
	@echo "$(GREEN)Linting completed!$(NC)"

lint-fix: ## Fix linting issues
	@npm run lint:fix --prefix services/auth
	@npm run lint:fix --prefix services/image
	@npm run lint:fix --prefix services/chat
	@npm run lint:fix --prefix services/api-gateway
	@npm run lint:fix --prefix web

format: ## Format code with Prettier
	@echo "$(GREEN)Formatting code...$(NC)"
	@npm run format --prefix services/auth
	@npm run format --prefix services/image
	@npm run format --prefix services/chat
	@npm run format --prefix services/api-gateway
	@npm run format --prefix web
	@echo "$(GREEN)Code formatted!$(NC)"

type-check: ## Run TypeScript type checking
	@echo "$(GREEN)Type checking...$(NC)"
	@npm run type-check --prefix services/auth
	@npm run type-check --prefix services/image
	@npm run type-check --prefix services/chat
	@npm run type-check --prefix services/api-gateway
	@npm run type-check --prefix web

# =============================================================================
# Docker Commands
# =============================================================================
start: ## Start all Docker containers
	@echo "$(GREEN)Starting containers...$(NC)"
	@docker-compose up -d
	@make logs

stop: ## Stop all Docker containers
	@echo "$(YELLOW)Stopping containers...$(NC)"
	@docker-compose stop

restart: ## Restart all Docker containers
	@make stop
	@make start

logs: ## View logs from all containers
	@docker-compose logs -f

logs-auth: ## View auth service logs
	@docker-compose logs -f auth-service

logs-image: ## View image service logs
	@docker-compose logs -f image-service

logs-chat: ## View chat service logs
	@docker-compose logs -f chat-service

ps: ## List all running containers
	@docker-compose ps

# =============================================================================
# Docker Build & Push Commands
# =============================================================================
docker-build: ## Build all Docker images
	@echo "$(GREEN)Building Docker images...$(NC)"
	@docker build -t $(DOCKER_ORG)/auth:$(VERSION) -f Dockerfile --target production services/auth
	@docker build -t $(DOCKER_ORG)/image:$(VERSION) -f Dockerfile --target production services/image
	@docker build -t $(DOCKER_ORG)/chat:$(VERSION) -f Dockerfile --target production services/chat
	@docker build -t $(DOCKER_ORG)/api-gateway:$(VERSION) -f Dockerfile --target production services/api-gateway
	@docker build -t $(DOCKER_ORG)/web:$(VERSION) web
	@echo "$(GREEN)Docker images built successfully!$(NC)"

docker-push: ## Push Docker images to registry
	@echo "$(GREEN)Pushing Docker images...$(NC)"
	@docker push $(DOCKER_ORG)/auth:$(VERSION)
	@docker push $(DOCKER_ORG)/image:$(VERSION)
	@docker push $(DOCKER_ORG)/chat:$(VERSION)
	@docker push $(DOCKER_ORG)/api-gateway:$(VERSION)
	@docker push $(DOCKER_ORG)/web:$(VERSION)
	@echo "$(GREEN)Images pushed successfully!$(NC)"

docker-tag-latest: ## Tag images as latest
	@docker tag $(DOCKER_ORG)/auth:$(VERSION) $(DOCKER_ORG)/auth:latest
	@docker tag $(DOCKER_ORG)/image:$(VERSION) $(DOCKER_ORG)/image:latest
	@docker tag $(DOCKER_ORG)/chat:$(VERSION) $(DOCKER_ORG)/chat:latest
	@docker tag $(DOCKER_ORG)/api-gateway:$(VERSION) $(DOCKER_ORG)/api-gateway:latest
	@docker tag $(DOCKER_ORG)/web:$(VERSION) $(DOCKER_ORG)/web:latest

# =============================================================================
# Database Commands
# =============================================================================
db-migrate: ## Run database migrations
	@npm run migrate --prefix services/auth

db-seed: ## Seed database with test data
	@npm run seed --prefix services/auth

db-reset: ## Reset database
	@npm run db:reset --prefix services/auth

db-console: ## Open database console
	@docker-compose exec postgres psql -U snap_ai_user -d snap_ai_db

# =============================================================================
# Cleanup Commands
# =============================================================================
clean: ## Clean all build artifacts
	@echo "$(YELLOW)Cleaning build artifacts...$(NC)"
	@rm -rf services/*/dist
	@rm -rf services/*/build
	@rm -rf web/.next
	@rm -rf web/out
	@rm -rf mobile/build
	@echo "$(GREEN)Cleaned!$(NC)"

clean-deps: ## Remove all node_modules
	@echo "$(RED)Removing node_modules...$(NC)"
	@find . -name "node_modules" -type d -prune -exec rm -rf {} +
	@echo "$(GREEN)Dependencies removed!$(NC)"

clean-docker: ## Remove all Docker containers and volumes
	@echo "$(RED)Removing Docker containers and volumes...$(NC)"
	@docker-compose down -v
	@docker system prune -f
	@echo "$(GREEN)Docker cleaned!$(NC)"

clean-all: clean clean-deps clean-docker ## Clean everything

# =============================================================================
# Security Commands
# =============================================================================
security-audit: ## Run security audit on dependencies
	@echo "$(GREEN)Running security audit...$(NC)"
	@npm audit
	@npm audit --prefix services/auth
	@npm audit --prefix services/image
	@npm audit --prefix services/chat
	@npm audit --prefix services/api-gateway
	@npm audit --prefix web

security-fix: ## Fix security vulnerabilities
	@npm audit fix
	@npm audit fix --prefix services/auth
	@npm audit fix --prefix services/image
	@npm audit fix --prefix services/chat
	@npm audit fix --prefix services/api-gateway
	@npm audit fix --prefix web

# =============================================================================
# Deployment Commands
# =============================================================================
deploy-staging: ## Deploy to staging environment
	@echo "$(GREEN)Deploying to staging...$(NC)"
	@kubectl apply -f infrastructure/k8s/staging/
	@echo "$(GREEN)Deployed to staging!$(NC)"

deploy-production: ## Deploy to production environment
	@echo "$(GREEN)Deploying to production...$(NC)"
	@kubectl apply -f infrastructure/k8s/production/
	@echo "$(GREEN)Deployed to production!$(NC)"

# =============================================================================
# Monitoring Commands
# =============================================================================
monitor: ## Open monitoring dashboards
	@echo "$(GREEN)Opening monitoring dashboards...$(NC)"
	@open http://localhost:9090  # Prometheus
	@open http://localhost:3001  # Grafana

health-check: ## Check health of all services
	@echo "$(GREEN)Checking service health...$(NC)"
	@curl -f http://localhost:8000/health || echo "API Gateway: $(RED)DOWN$(NC)"
	@curl -f http://localhost:8001/health || echo "Auth Service: $(RED)DOWN$(NC)"
	@curl -f http://localhost:8002/health || echo "Image Service: $(RED)DOWN$(NC)"
	@curl -f http://localhost:8003/health || echo "Chat Service: $(RED)DOWN$(NC)"

# =============================================================================
# Documentation Commands
# =============================================================================
docs: ## Generate API documentation
	@echo "$(GREEN)Generating documentation...$(NC)"
	@npm run docs

docs-serve: ## Serve documentation locally
	@npm run docs:serve

# =============================================================================
# Git Commands
# =============================================================================
pre-commit: lint test ## Run pre-commit checks
	@echo "$(GREEN)Pre-commit checks passed!$(NC)"

# =============================================================================
