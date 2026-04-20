FROM nginx:1.27-alpine

ARG REPO_URL

LABEL org.opencontainers.image.source=$REPO_URL

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist/ /usr/share/nginx/html/web/

EXPOSE 80
