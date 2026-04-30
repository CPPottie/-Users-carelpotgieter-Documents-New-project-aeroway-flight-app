FROM node:24-alpine

WORKDIR /app
COPY . .

ENV HOST=0.0.0.0
ENV PORT=5174

EXPOSE 5174
CMD ["node", "server.js"]
