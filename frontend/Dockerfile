# Build the React app, then serve the static files on port 3000
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json ./
RUN npm install --no-audit --no-fund
COPY . .
# Lint is for development; skipping it keeps clean installs from failing on plugin versions
ENV CI=false GENERATE_SOURCEMAP=false DISABLE_ESLINT_PLUGIN=true
RUN npm run build

FROM node:20-alpine
RUN npm install -g serve@14.2.4
WORKDIR /app
COPY --from=build /app/build ./build
EXPOSE 3000
CMD ["serve", "-s", "build", "-l", "3000"]
