FROM node:24-bookworm-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG API_URL
ENV NEXT_PUBLIC_API_URL=$API_URL
RUN npm run build && chown -R node:node /app/.next
ENV NODE_ENV=production
USER node
CMD ["node","next-run.cjs","start","--hostname","0.0.0.0","--port","3000"]
