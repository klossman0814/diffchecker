# ============================================================
# Stage 1 — Build the Vite + React app
# ============================================================
FROM node:22-alpine AS builder

WORKDIR /app

# Copy dependency manifests first (cache layers across builds)
COPY package.json package-lock.json ./
RUN npm ci

# Copy source
COPY tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts ./
COPY index.html ./
COPY public/ public/
COPY src/ src/

# Build for production
RUN npm run build

# ============================================================
# Stage 2 — Serve with nginx
# ============================================================
FROM nginx:alpine

# Custom nginx config → port 4100, SPA fallback
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built static assets from builder stage
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 4100

CMD ["nginx", "-g", "daemon off;"]
