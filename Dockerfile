FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=dev
COPY . .
RUN mkdir -p /app/.data && chown -R node:node /app
USER node
EXPOSE 5173
CMD ["sh", "-c", "node scripts/docker-init.js && exec npm run dev -- --host 0.0.0.0 --port 5173 --strictPort"]
