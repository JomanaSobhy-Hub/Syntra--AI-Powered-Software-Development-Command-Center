# Public demonstration image: the Express process also serves the built UI.
FROM node:22-bookworm-slim AS ui
WORKDIR /src
COPY frontend/package*.json ./frontend/
RUN npm ci --prefix frontend --no-audit --no-fund
COPY frontend ./frontend
RUN VITE_NEXUS_PUBLIC_DEMO=1 VITE_NEXUS_API=live VITE_NEXUS_BASE_URL= npm run build --prefix frontend

FROM node:22-bookworm-slim
WORKDIR /app
COPY backend/package*.json ./backend/
RUN npm ci --prefix backend --omit=dev --no-audit --no-fund
COPY backend ./backend
COPY --from=ui /src/frontend/dist ./frontend/dist
ENV NODE_ENV=production PORT=10000 NEXUS_PUBLIC_DEMO=1 NEXUS_DEMO_HTTPS=1
USER node
EXPOSE 10000
CMD ["node", "backend/server.js", "--public-demo"]
