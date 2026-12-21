# Build context is back/ (self-contained: wrangler.jsonc, sources, dependencies).
# Example: docker build -t sommelier-arena-back back
#
# Dependencies are installed inside the Linux container: workerd ships
# platform-specific binaries, so a macOS node_modules must never be copied in.
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 1999
CMD ["npx", "wrangler", "dev", "--port", "1999", "--ip", "0.0.0.0"]
