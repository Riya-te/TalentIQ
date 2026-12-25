# Multi-stage production build for TalentIQ Backend (Node.js + Express 5 + Mongoose 9)
# Build context: repository root (.) so shared/skill_taxonomy.json is included.

FROM node:22-alpine AS deps
WORKDIR /app

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=5000
ENV SKILL_TAXONOMY_PATH=/app/shared/skill_taxonomy.json
ENV UPLOAD_DIR=/app/uploads

COPY --from=deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node backend/package.json backend/package-lock.json ./
COPY --chown=node:node backend/src ./src
COPY --chown=node:node shared/skill_taxonomy.json ./shared/skill_taxonomy.json

# Pre-create private uploads directory owned by non-root `node` user
RUN mkdir -p /app/uploads && chown -R node:node /app/uploads

USER node
EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "const port = process.env.PORT || 5000; fetch('http://127.0.0.1:' + port + '/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
