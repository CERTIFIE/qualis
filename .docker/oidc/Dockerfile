# A test OpenID Connect provider for Qualis server mode (oidc-provider, development interactions).
# Never use it for anything but tests: any user name signs in, with any password.
FROM node:22-alpine
WORKDIR /oidc
RUN npm init -y >/dev/null && npm install --omit=dev oidc-provider@9
COPY server.mjs .
CMD ["node", "server.mjs"]
