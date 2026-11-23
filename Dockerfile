# Multi-stage production build
FROM node:24-alpine AS builder

WORKDIR /app

# Copy dependency specifications
COPY package*.json ./
RUN npm ci

# Copy source code and build configs
COPY . .

# Build Vite client and TypeScript server
RUN npm run build

# Production runtime stage
FROM node:24-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000

COPY package*.json ./
RUN npm ci --omit=dev

# Copy compiled files from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/data ./data

# Expose default port
EXPOSE 3000

# Start unified server
CMD ["node", "dist/server/index.js"]
