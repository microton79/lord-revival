FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    HTTP_PORT=8080 \
    TELNET_PORT=2323 \
    TZ=Europe/Berlin

COPY . /app
RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 8080 2323
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s \
  CMD wget -qO- http://127.0.0.1:8080/ >/dev/null 2>&1 || exit 1

CMD ["node", "server.js"]
