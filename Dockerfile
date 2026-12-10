# Stage 1: Build Frontend & Backend
FROM node:22-alpine AS builder
WORKDIR /app

# Build client
COPY client/package*.json ./client/
RUN npm --prefix client ci
COPY client/ ./client/
RUN npm --prefix client run build

# Build server
COPY server/package*.json ./server/
RUN npm --prefix server ci
COPY server/ ./server/
RUN npm --prefix server run build

# Stage 2: Production Runtime
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY server/package*.json ./server/
RUN npm --prefix server ci --omit=dev

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/client/dist ./client/dist

USER node
EXPOSE 8080
CMD ["node", "server/dist/index.js"]
