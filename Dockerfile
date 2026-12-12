# One service: the API also serves the built web app.
FROM node:24-slim AS web
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --include=dev
COPY web/ ./
RUN npm run build

FROM node:24-slim
WORKDIR /app/server
COPY server/package.json server/package-lock.json ./
# tsx runs the TypeScript directly, and it is a dev dependency
RUN npm ci --include=dev
COPY server/ ./
COPY --from=web /app/web/dist /app/web/dist
ENV NODE_ENV=production
USER node
CMD ["node_modules/.bin/tsx", "src/server.ts"]
