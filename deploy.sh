#!/bin/bash
# ============================================================
# Hospital Management System - Kubernetes Deployment Script
# ============================================================

set -e   # Exit on any error

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

REGISTRY="${REGISTRY:-localhost:5000}"   # Override with your registry
IMAGE_TAG="${IMAGE_TAG:-latest}"

log()   { echo -e "${BLUE}[INFO]${NC} $1"; }
ok()    { echo -e "${GREEN}[OK]${NC}   $1"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $1"; }
error() { echo -e "${RED}[ERROR]${NC} $1"; exit 1; }

echo ""
echo -e "${CYAN}╔══════════════════════════════════════════════════════╗"
echo -e "║   🏥  Hospital Management System - K8s Deploy        ║"
echo -e "║   3-Tier Architecture: Frontend | Backend | Database ║"
echo -e "╚══════════════════════════════════════════════════════╝${NC}"
echo ""

# ---- STEP 1: Prerequisites check ----
log "Checking prerequisites..."
command -v kubectl >/dev/null 2>&1 || error "kubectl not found. Install from https://kubernetes.io/docs/tasks/tools/"
command -v docker  >/dev/null 2>&1 || error "docker not found. Install from https://docs.docker.com/get-docker/"
kubectl cluster-info >/dev/null 2>&1 || error "No Kubernetes cluster found. Start Minikube or connect to a cluster."
ok "All prerequisites met"

# ---- STEP 2: Build Docker images ----
log "Building Docker images..."

log "  Building backend image..."
docker build -t ${REGISTRY}/hospital-backend:${IMAGE_TAG} ./backend
ok "  Backend image built"

log "  Building frontend image..."
docker build -t ${REGISTRY}/hospital-frontend:${IMAGE_TAG} ./frontend
ok "  Frontend image built"

# For Minikube: load images directly
if kubectl config current-context 2>/dev/null | grep -q "minikube"; then
  log "Minikube detected — loading images into cluster..."
  minikube image load ${REGISTRY}/hospital-backend:${IMAGE_TAG}
  minikube image load ${REGISTRY}/hospital-frontend:${IMAGE_TAG}
  ok "Images loaded into Minikube"
else
  log "Pushing images to registry ${REGISTRY}..."
  docker push ${REGISTRY}/hospital-backend:${IMAGE_TAG}
  docker push ${REGISTRY}/hospital-frontend:${IMAGE_TAG}
  ok "Images pushed"
fi

# ---- STEP 3: Deploy Kubernetes resources ----
log "Deploying to Kubernetes..."

# Namespace
log "  Creating namespace..."
kubectl apply -f k8s/namespace/namespace.yaml
ok "  Namespace: hospital-system"

# Secrets & ConfigMaps
log "  Applying Secrets & ConfigMaps..."
kubectl apply -f k8s/secrets/postgres-secret.yaml
kubectl apply -f k8s/configmaps/hospital-config.yaml
ok "  Secrets & ConfigMaps applied"

# Tier 1: Database
log "  [TIER 1] Deploying PostgreSQL database..."
kubectl apply -f k8s/database/postgres.yaml
log "  Waiting for PostgreSQL to be ready..."
kubectl rollout status statefulset/postgres -n hospital-system --timeout=120s
ok "  Database tier ready"

# Tier 2: Backend
log "  [TIER 2] Deploying Backend API..."
# Update image in manifest if using registry
if [ "${REGISTRY}" != "localhost:5000" ]; then
  sed "s|hospital-backend:latest|${REGISTRY}/hospital-backend:${IMAGE_TAG}|g" \
    k8s/backend/backend.yaml | kubectl apply -f -
else
  kubectl apply -f k8s/backend/backend.yaml
fi
log "  Waiting for backend rollout..."
kubectl rollout status deployment/backend -n hospital-system --timeout=120s
ok "  Application tier ready"

# Tier 3: Frontend
log "  [TIER 3] Deploying Frontend..."
if [ "${REGISTRY}" != "localhost:5000" ]; then
  sed "s|hospital-frontend:latest|${REGISTRY}/hospital-frontend:${IMAGE_TAG}|g" \
    k8s/frontend/frontend.yaml | kubectl apply -f -
else
  kubectl apply -f k8s/frontend/frontend.yaml
fi
log "  Waiting for frontend rollout..."
kubectl rollout status deployment/frontend -n hospital-system --timeout=120s
ok "  Presentation tier ready"

# Ingress & Network Policies
log "  Applying Ingress & Network Policies..."
kubectl apply -f k8s/ingress/ingress.yaml
kubectl apply -f k8s/ingress/network-policy.yaml
ok "  Ingress & Network policies applied"

# ---- STEP 4: Status check ----
echo ""
echo -e "${CYAN}══════════════════ DEPLOYMENT STATUS ══════════════════${NC}"
kubectl get all -n hospital-system
echo ""

# ---- STEP 5: Access info ----
echo -e "${CYAN}══════════════════ ACCESS INFO ════════════════════════${NC}"

if kubectl config current-context 2>/dev/null | grep -q "minikube"; then
  FRONTEND_URL=$(minikube service frontend-service -n hospital-system --url 2>/dev/null || echo "run: minikube service frontend-service -n hospital-system")
  echo -e "${GREEN}🌐 Frontend URL:${NC} ${FRONTEND_URL}"
else
  EXTERNAL_IP=$(kubectl get svc frontend-service -n hospital-system -o jsonpath='{.status.loadBalancer.ingress[0].ip}' 2>/dev/null || echo "<pending>")
  echo -e "${GREEN}🌐 Frontend URL:${NC} http://${EXTERNAL_IP}"
  echo -e "${GREEN}📡 API URL:${NC}      http://${EXTERNAL_IP}/api"
fi

echo ""
echo -e "${GREEN}✅ Hospital Management System deployed successfully!${NC}"
echo ""
echo -e "Useful commands:"
echo -e "  kubectl get pods -n hospital-system          # Pod status"
echo -e "  kubectl logs -f deploy/backend -n hospital-system   # Backend logs"
echo -e "  kubectl logs -f deploy/frontend -n hospital-system  # Frontend logs"
echo -e "  kubectl describe pod <pod-name> -n hospital-system  # Pod details"
echo ""
