# One image per app. Build from the repository root:
#   docker build --build-arg APP=clinic   -t clingrove-web-clinic .
#   docker build --build-arg APP=platform -t clingrove-web-platform .
#   docker build --build-arg APP=intake   -t clingrove-web-intake .

ARG APP=clinic

FROM node:22-alpine AS build
ARG APP
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build ${APP} --configuration production

# Runs as non-root (uid 101) and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.29-alpine
ARG APP
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/${APP}/browser /usr/share/nginx/html
# assets/config.json is not baked per environment: mount a file over
# /usr/share/nginx/html/assets/config.json to replace it.
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/ || exit 1
