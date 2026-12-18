# AVOCADO ARENA – dedizierter Server
#   docker build -t avocado-arena-server arena/
#   docker run -p 8787:8787 avocado-arena-server
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
COPY src/shared ./src/shared
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/healthz || exit 1
CMD ["node", "server/index.js"]
