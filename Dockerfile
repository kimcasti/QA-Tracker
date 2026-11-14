ARG NODE_VERSION=24.22.3
FROM node:${NODE_VERSION}-bookworm-slim AS build
WORKDIR /app

ARG VITE_API_URL
ARG VITE_API_IDENTIFIER
ARG VITE_API_PASSWORD
ARG VITE_USE_SERVICE_AUTH=false
ARG VITE_CLOUDINARY_CLOUD_NAME
ARG VITE_CLOUDINARY_UPLOAD_PRESET

ENV VITE_API_URL=$VITE_API_URL
ENV VITE_API_IDENTIFIER=$VITE_API_IDENTIFIER
ENV VITE_API_PASSWORD=$VITE_API_PASSWORD
ENV VITE_USE_SERVICE_AUTH=$VITE_USE_SERVICE_AUTH
ENV VITE_CLOUDINARY_CLOUD_NAME=$VITE_CLOUDINARY_CLOUD_NAME
ENV VITE_CLOUDINARY_UPLOAD_PRESET=$VITE_CLOUDINARY_UPLOAD_PRESET

COPY . .

RUN rm -rf node_modules package-lock.json

# Recreate a clean Linux dependency tree inside the container so native optional
# packages like Rollup and Lightning CSS resolve correctly on Railway.
RUN test "$(yarn --version)" = "1.22.22" && yarn install --frozen-lockfile

RUN npm run build

FROM nginx:1.27-alpine AS runtime
ENV PORT=8080

COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 8080
