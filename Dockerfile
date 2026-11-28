# ---------- 1. Build the static site ----------
FROM node:20-alpine AS build
WORKDIR /app

# Install dependencies first so this layer is cached between builds
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

# ---------- 2. Serve it with nginx ----------
FROM nginx:1.27-alpine

# nginx.conf is a template: the entrypoint writes it to conf.d/default.conf with
# ${OPENSEA_API_KEY} filled in from the environment. Only OPENSEA_* variables are
# substituted, so nginx's own $variables stay untouched; the empty default keeps the
# config valid (and the site up) when no key is provided.
ENV OPENSEA_API_KEY="" \
    NGINX_ENVSUBST_FILTER="^OPENSEA_"
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
