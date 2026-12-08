FROM node:24-bookworm-slim AS dependencies
WORKDIR /workspace
COPY package.json package-lock.json ./
COPY apps/frontend/package.json ./apps/frontend/package.json
COPY apps/backend/package.json ./apps/backend/package.json
COPY apps/infrastructure/package.json ./apps/infrastructure/package.json
COPY packages/database/package.json ./packages/database/package.json
RUN npm ci --omit=dev --workspace backend --workspace @pending/database --include-workspace-root=false

FROM node:24-bookworm-slim AS builder
WORKDIR /workspace
ENV NX_DAEMON=false
COPY --from=dependencies /workspace/package.json /workspace/package-lock.json ./
COPY --from=dependencies /workspace/apps ./apps
COPY --from=dependencies /workspace/packages ./packages
RUN npm ci
COPY . .
RUN npx nx build backend

FROM node:24-bookworm-slim AS runner
WORKDIR /workspace
ENV NODE_ENV=production PORT=3000
COPY --from=dependencies --chown=node:node /workspace/node_modules ./node_modules
COPY --from=builder --chown=node:node /workspace/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder --chown=node:node /workspace/apps/backend/dist ./apps/backend/dist
COPY --from=builder --chown=node:node /workspace/packages/database/package.json ./packages/database/package.json
COPY --from=builder --chown=node:node /workspace/packages/database/dist ./packages/database/dist
USER node
EXPOSE 3000
CMD ["node", "apps/backend/dist/main.js"]
