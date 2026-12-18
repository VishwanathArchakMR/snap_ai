# Snap.AI 📸🤖

> A billion-user-scale, cloud-native AI-powered platform combining image recognition, real-time chat, and intelligent recommendations.

## 🌟 Overview

Snap.AI is a next-generation multi-service platform designed for massive scale, leveraging microservices architecture to deliver:

- **AI-Powered Image Recognition**: Advanced computer vision and ML models for instant image analysis
- **Real-Time Communication**: WebSocket-based chat with AI assistant integration
- **Intelligent Recommendations**: Personalized content delivery using collaborative filtering
- **Multi-Platform Support**: Web (Next.js), Mobile (Flutter), and Backend (Node.js) services

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                     Load Balancer / CDN                     │
└─────────────────────────────────────────────────────────────┘
                              │
              ┌───────────────┼───────────────┐
              │               │               │
    ┌─────────▼────────┐ ┌───▼────────┐ ┌───▼──────────┐
    │   Next.js Web    │ │  Flutter   │ │   API        │
    │   Frontend       │ │  Mobile    │ │   Gateway    │
    └──────────────────┘ └────────────┘ └───┬──────────┘
                                             │
              ┌──────────────────────────────┼──────────────┐
              │                              │              │
    ┌─────────▼────────┐        ┌───────────▼────┐  ┌──────▼─────────┐
    │  Auth Service    │        │  Image Service │  │  Chat Service  │
    │  (Node.js)       │        │  (Node.js+AI)  │  │  (Node.js+WS)  │
    └──────────────────┘        └────────────────┘  └────────────────┘
              │                          │                    │
    ┌─────────▼────────┐        ┌───────▼────────┐  ┌────────▼────────┐
    │   PostgreSQL     │        │   S3/Storage   │  │   Redis Cache   │
    └──────────────────┘        └────────────────┘  └─────────────────┘
```

### Services

- **API Gateway**: Request routing, rate limiting, authentication
- **Auth Service**: JWT-based authentication, OAuth integration
- **Image Service**: AI/ML image processing, classification, object detection
- **Chat Service**: WebSocket real-time messaging, AI chatbot
- **Recommendation Service**: Personalized content recommendations
- **Web Frontend**: Next.js SSR/SSG application
- **Mobile App**: Flutter cross-platform mobile application

## 🚀 Quick Start

### Prerequisites

- Node.js >= 18.x
- Docker & Docker Compose
- Flutter SDK >= 3.x (for mobile development)
- PostgreSQL >= 14.x
- Redis >= 7.x

### Local Development Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/VishwanathArchakMR/snap_ai.git
   cd snap_ai
   ```

2. **Configure environment variables**
   ```bash
   # Copy example env files
   cp .env.example .env
   cp services/auth/.env.example services/auth/.env
   cp services/image/.env.example services/image/.env
   cp services/chat/.env.example services/chat/.env
   ```

3. **Start all services with Docker Compose**
   ```bash
   docker-compose up -d
   ```

4. **Or use Makefile commands**
   ```bash
   make setup      # Install dependencies
   make dev        # Start development servers
   make test       # Run tests
   make build      # Build all services
   ```

### Service URLs (Development)

- Web Frontend: http://localhost:3000
- API Gateway: http://localhost:8000
- Auth Service: http://localhost:8001
- Image Service: http://localhost:8002
- Chat Service: http://localhost:8003

## 📦 Project Structure

```
snap_ai/
├── .github/
│   └── workflows/
│       └── ci.yml              # CI/CD pipeline
├── services/
│   ├── api-gateway/            # API Gateway service
│   ├── auth/                   # Authentication service
│   ├── image/                  # Image processing service
│   ├── chat/                   # Chat service
│   └── recommendation/         # Recommendation service
├── web/                        # Next.js web application
├── mobile/                     # Flutter mobile app
├── shared/                     # Shared libraries and utilities
├── infrastructure/             # IaC (Terraform, K8s manifests)
├── docker-compose.yaml         # Local development orchestration
├── Dockerfile                  # Multi-stage Docker build
├── Makefile                    # Development commands
├── .env.example                # Environment variables template
└── README.md                   # This file
```

## 🛠️ Development

### Running Individual Services

```bash
# Auth Service
cd services/auth
npm install
npm run dev

# Image Service
cd services/image
npm install
npm run dev

# Web Frontend
cd web
npm install
npm run dev
```

### Testing

```bash
# Run all tests
make test

# Test specific service
cd services/auth
npm test

# Integration tests
make test-integration

# E2E tests
make test-e2e
```

### Code Quality

```bash
# Lint all code
make lint

# Format code
make format

# Type checking
make type-check
```

## 🏭 Production Deployment

### Container Registry

```bash
# Build and push images
make docker-build
make docker-push
```

### Kubernetes Deployment

```bash
# Apply Kubernetes manifests
kubectl apply -f infrastructure/k8s/

# Helm deployment
helm install snap-ai ./infrastructure/helm/snap-ai
```

### CI/CD

GitHub Actions automatically:
- Runs tests and linting on PRs
- Builds Docker images on main branch
- Deploys to staging/production environments
- Performs security scans

## 🔐 Security

- JWT-based authentication with refresh tokens
- Rate limiting and DDoS protection
- Input validation and sanitization
- CORS and CSP headers configured
- Secrets managed via environment variables
- Regular dependency updates and vulnerability scanning

## 📊 Monitoring & Observability

- **Logging**: Structured JSON logs with Winston
- **Metrics**: Prometheus + Grafana
- **Tracing**: OpenTelemetry integration
- **Health Checks**: `/health` endpoints on all services
- **Alerting**: PagerDuty integration

## 🌐 Scaling for Billions

- **Horizontal Scaling**: Kubernetes HPA based on CPU/memory
- **Database Sharding**: PostgreSQL with Citus extension
- **Caching**: Multi-level Redis caching strategy
- **CDN**: CloudFront for static assets
- **Message Queue**: RabbitMQ/Kafka for async processing
- **Auto-scaling**: Cloud provider auto-scaling groups

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## 📝 License

MIT License - see LICENSE file for details

## 👥 Team

Maintained by Vishwanath Archak MR

## 📧 Contact

For questions or support, please open an issue on GitHub.

---

**Built with ❤️ for scale, performance, and AI innovation**
