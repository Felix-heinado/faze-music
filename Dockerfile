FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8080 ENABLE_GENERAL_UNBLOCK=false
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY server ./server
COPY LICENSE THIRD_PARTY_NOTICES.md ./
USER node
EXPOSE 8080
CMD ["node", "server/index.cjs"]
