# Build from the repository root:
#   docker build -f projects/platform/Dockerfile -t clingrove/web-platform .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build platform --configuration production

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/security-headers.conf.template /etc/nginx/templates/security-headers.conf.template
USER root
RUN mkdir -p /etc/nginx/snippets && chown 101:0 /etc/nginx/snippets && chmod 775 /etc/nginx/snippets
USER 101
# Keycloak origin allowed in the CSP connect-src (token and logout calls); override in prod.
ENV CSP_CONNECT_SRC="http://127.0.0.1:8180"     NGINX_ENVSUBST_OUTPUT_DIR=/etc/nginx/snippets
COPY --from=build /app/dist/platform/browser /usr/share/nginx/html
EXPOSE 8080
