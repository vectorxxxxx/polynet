# Multi-stage Dockerfile for building and running the Next.js app with npm
FROM node:20-alpine AS builder

WORKDIR /app

# Install build dependencies
ENV NODE_ENV=production

# Copy package manifests first to leverage layer caching
COPY package.json package-lock.json* ./

# Install with npm so CI uses npm instead of pnpm
RUN npm set progress=false && npm config set depth 0 && npm install --no-audit --prefer-offline || npm install

# Copy the rest of the source
COPY . .

# Build the Next.js app
RUN npm run build

## Runtime image
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production

# Copy only what we need from the builder
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public

EXPOSE 3000

# Start the Next.js production server
CMD ["npm", "start"]
