FROM node:24-bookworm-slim AS builder
WORKDIR /workspace
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_STANDALONE=1 NX_DAEMON=false
COPY package.json package-lock.json ./
COPY apps/frontend/package.json ./apps/frontend/package.json
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/infrastructure/package.json ./apps/infrastructure/package.json
COPY packages/database/package.json ./packages/database/package.json
RUN npm ci
COPY . .
ARG NEXT_PUBLIC_API_ORIGIN=http://backend.localhost
ENV NEXT_PUBLIC_API_ORIGIN=${NEXT_PUBLIC_API_ORIGIN}
RUN npx nx build frontend

FROM node:24-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /workspace/apps/frontend/.next/standalone ./
COPY --from=builder --chown=node:node /workspace/apps/frontend/.next/static ./apps/frontend/.next/static
COPY --from=builder --chown=node:node /workspace/apps/frontend/public ./apps/frontend/public
USER node
EXPOSE 3000
CMD ["node", "apps/frontend/server.js"]
