FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /ayam
COPY package.json package-lock.json ./
COPY app/package.json app/
COPY game/package.json game/
COPY api/package.json api/
RUN npm ci --omit=dev -w api --no-audit --no-fund && npm cache clean --force
COPY game/src game/src
COPY api/src api/src
# Volume baru mewarisi pemilik folder ini.
RUN mkdir /data && chown node:node /data
USER node
WORKDIR /ayam/api
CMD ["node", "src/index.ts"]
