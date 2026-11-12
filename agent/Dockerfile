FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
COPY certs ./certs

RUN mkdir -p /app/data && chown -R node:node /app
USER node

ENV BUFFER_FILE=/app/data/buffer.json
VOLUME ["/app/data"]

CMD ["node", "src/index.js"]
