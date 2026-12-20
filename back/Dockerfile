# Build context must be the repo root so wrangler.jsonc and back/ are both accessible.
# Example: docker build -f back/Dockerfile -t sommelier-arena-back .
#
# Dependencies are installed inside the Linux container: workerd ships
# platform-specific binaries, so a macOS node_modules must never be copied in.
FROM node:24-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY wrangler.jsonc ./
COPY back/ ./back/
EXPOSE 1999
CMD ["npx", "wrangler", "dev", "--port", "1999", "--ip", "0.0.0.0"]
