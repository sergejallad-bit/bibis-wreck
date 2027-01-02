FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY public public
COPY server server
USER node
EXPOSE 8080
CMD ["node", "server/index.js"]
