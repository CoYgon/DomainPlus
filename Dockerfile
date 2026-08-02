FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 2600 2601 2602 8080
CMD ["node", "server.js"]
HEALTHCHECK --interval=30s CMD curl -f http://localhost:8080/health || exit 1