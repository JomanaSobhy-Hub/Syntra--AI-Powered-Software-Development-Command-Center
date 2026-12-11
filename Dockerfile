# SYNTRA - one container: the Express backend also serves the built React app.
FROM node:20-bookworm-slim
WORKDIR /app
COPY . .
RUN cd frontend && npm ci --no-audit --no-fund \
 && VITE_NEXUS_API=live VITE_NEXUS_BASE_URL= npm run build
RUN cd backend && npm ci --omit=dev --no-audit --no-fund
RUN mkdir -p /tmp/syntra-data && chmod 777 /tmp/syntra-data
ENV PORT=10000 \
    NEXUS_DATA_DIR=/tmp/syntra-data \
    NEXUS_CORS_ORIGIN=*
EXPOSE 10000
CMD ["node", "backend/server.js"]
