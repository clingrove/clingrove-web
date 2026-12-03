# Build from the repository root:
#   docker build -f projects/clinic/Dockerfile -t clingrove/web-clinic .

FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npx ng build clinic --configuration production

FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY docker/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY docker/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist/clinic/browser /usr/share/nginx/html
EXPOSE 8080
