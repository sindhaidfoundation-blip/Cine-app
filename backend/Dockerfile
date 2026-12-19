FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY src ./src
RUN mkdir -p /media
ENV NODE_ENV=production
VOLUME ["/media"]
EXPOSE 10000
CMD ["npm","start"]