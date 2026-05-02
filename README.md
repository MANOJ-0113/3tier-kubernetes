# 🏥 Hospital Management System — Kubernetes 3-Tier Architecture

A production-ready Hospital Management System built with a full 3-tier architecture deployed on Kubernetes.

---

## 🏗️ Architecture Overview

```
┌─────────────────────────────────────────────────────────┐
│                   KUBERNETES CLUSTER                     │
│  Namespace: hospital-system                             │
│                                                         │
│  ┌──────────────────────────────────────────────────┐   │
│  │  TIER 3 – PRESENTATION LAYER                     │   │
│  │  ┌─────────────┐  ┌─────────────┐               │   │
│  │  │  Frontend   │  │  Frontend   │  (x2 replicas) │   │
│  │  │  Pod (Nginx)│  │  Pod (Nginx)│               │   │
│  │  └─────────────┘  └─────────────┘               │   │
│  │        frontend-service (LoadBalancer :80)       │   │
│  └──────────────────┬───────────────────────────────┘   │
│                     │ HTTP /api/*                       │
│  ┌──────────────────▼───────────────────────────────┐   │
│  │  TIER 2 – APPLICATION LAYER                      │   │
│  │  ┌─────────────┐  ┌─────────────┐               │   │
│  │  │  Backend    │  │  Backend    │  (x2 replicas) │   │
│  │  │  Pod        │  │  Pod        │  HPA: 2-6      │   │
│  │  │  (Node.js)  │  │  (Node.js)  │               │   │
│  │  └─────────────┘  └─────────────┘               │   │
│  │        backend-service (ClusterIP :5000)         │   │
│  └──────────────────┬───────────────────────────────┘   │
│                     │ PostgreSQL :5432                   │
│  ┌──────────────────▼───────────────────────────────┐   │
│  │  TIER 1 – DATABASE LAYER                         │   │
│  │  ┌─────────────────────┐                         │   │
│  │  │  PostgreSQL         │  StatefulSet             │   │
│  │  │  StatefulSet Pod    │  PVC: 10Gi               │   │
│  │  └─────────────────────┘                         │   │
│  │        postgres-service (ClusterIP :5432)        │   │
│  └──────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────┘
```

---

## 📁 Project Structure

```
hospital-management/
├── frontend/
│   ├── src/
│   │   └── index.html          # Full HMS UI (Dashboard, Patients, Doctors, Appointments)
│   ├── nginx.conf              # Nginx with API reverse proxy
│   └── Dockerfile              # Multi-stage nginx build
│
├── backend/
│   ├── src/
│   │   └── server.js           # Express REST API
│   ├── package.json
│   └── Dockerfile              # Multi-stage node build
│
├── k8s/
│   ├── namespace/
│   │   └── namespace.yaml      # hospital-system namespace
│   ├── secrets/
│   │   └── postgres-secret.yaml # DB credentials
│   ├── configmaps/
│   │   └── hospital-config.yaml # App configuration
│   ├── database/
│   │   └── postgres.yaml       # StatefulSet + PVC + Services
│   ├── backend/
│   │   └── backend.yaml        # Deployment + HPA + Service
│   ├── frontend/
│   │   └── frontend.yaml       # Deployment + HPA + Service
│   └── ingress/
│       ├── ingress.yaml        # Nginx Ingress
│       └── network-policy.yaml # 3-tier isolation policies
│
├── docker-compose.yml          # Local dev stack
├── deploy.sh                   # One-click deploy script
└── README.md
```

---

## 🚀 Quick Start

### Option A: Local with Minikube

```bash
# 1. Start Minikube
minikube start --memory=4096 --cpus=2

# 2. Enable addons
minikube addons enable ingress
minikube addons enable metrics-server

# 3. Deploy everything
chmod +x deploy.sh
./deploy.sh

# 4. Open in browser
minikube service frontend-service -n hospital-system
```

### Option B: Docker Compose (Development)

```bash
# Start all 3 tiers locally
docker compose up --build

# Access at http://localhost:3000
```

### Option C: Cloud Kubernetes (EKS/GKE/AKS)

```bash
# Set your registry
export REGISTRY=your-ecr-or-dockerhub

# Deploy
./deploy.sh
```

---

## 📡 REST API Endpoints

| Method | Endpoint                        | Description            |
|--------|---------------------------------|------------------------|
| GET    | /api/health                     | Health check           |
| GET    | /api/stats                      | Dashboard statistics   |
| GET    | /api/patients                   | List all patients      |
| POST   | /api/patients                   | Register new patient   |
| PUT    | /api/patients/:id               | Update patient         |
| DELETE | /api/patients/:id               | Delete patient         |
| GET    | /api/doctors                    | List all doctors       |
| POST   | /api/doctors                    | Add new doctor         |
| DELETE | /api/doctors/:id                | Remove doctor          |
| GET    | /api/appointments               | List appointments      |
| POST   | /api/appointments               | Schedule appointment   |
| PUT    | /api/appointments/:id/status    | Update status          |
| GET    | /api/departments                | List departments       |

---

## ⚙️ Kubernetes Resources

| Resource             | Kind            | Replicas   | Purpose                          |
|----------------------|-----------------|------------|----------------------------------|
| postgres             | StatefulSet     | 1          | Persistent database              |
| postgres-service     | Service/CIP     | -          | Internal DB access               |
| backend              | Deployment      | 2 (HPA 6)  | API server                       |
| backend-service      | Service/CIP     | -          | Internal backend access          |
| frontend             | Deployment      | 2 (HPA 5)  | Web UI                           |
| frontend-service     | Service/LB      | -          | External access                  |
| hospital-ingress     | Ingress         | -          | URL routing                      |
| Network Policies     | NetworkPolicy   | -          | 3-tier traffic isolation         |

---

## 🔒 Security

- **Network Policies**: Frontend ↔ Backend ↔ Database isolation enforced
- **Secrets**: DB credentials stored as K8s Secrets (use Vault in production)
- **Non-root containers**: Both frontend and backend run as non-root users
- **Helm Healthchecks**: Readiness & Liveness probes on all pods
- **Resource Limits**: CPU and memory limits on every container

---

## 📈 Scaling

```bash
# Scale backend manually
kubectl scale deployment backend --replicas=4 -n hospital-system

# HPA kicks in automatically at 70% CPU
kubectl get hpa -n hospital-system

# Watch pods scale
kubectl get pods -n hospital-system -w
```

---

## 🛠️ Useful Commands

```bash
# View all resources
kubectl get all -n hospital-system

# Stream backend logs
kubectl logs -f deployment/backend -n hospital-system

# Stream frontend logs
kubectl logs -f deployment/frontend -n hospital-system

# Port-forward backend for testing
kubectl port-forward svc/backend-service 5000:5000 -n hospital-system

# Port-forward frontend
kubectl port-forward svc/frontend-service 3000:80 -n hospital-system

# Check DB pod
kubectl exec -it statefulset/postgres -n hospital-system -- psql -U hospitaluser -d hospitaldb

# Delete everything
kubectl delete namespace hospital-system
```

---

## 🌩️ Production Checklist

- [ ] Replace `imagePullPolicy: IfNotPresent` with `Always` + private registry
- [ ] Use `cert-manager` for TLS/HTTPS on Ingress
- [ ] Set up `Prometheus + Grafana` for monitoring
- [ ] Enable `PostgreSQL replication` or use managed DB (RDS, Cloud SQL)
- [ ] Replace K8s Secrets with `HashiCorp Vault` or `AWS Secrets Manager`
- [ ] Set up `PodDisruptionBudgets` for HA
- [ ] Configure `backup CronJob` for PostgreSQL

---

*Built with ❤️ — Node.js + PostgreSQL + Nginx + Kubernetes*
