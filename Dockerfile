FROM node:24-alpine
RUN apk add --no-cache nginx su-exec && mkdir -p /run/nginx
WORKDIR /app
COPY run-card/package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY run-card/*.cjs ./run-card/
COPY run-card/web ./run-card/web
COPY api ./api
ENV NODE_ENV=production
ENV KU_GOOGLE_PUBLIC=true KU_GOOGLE_CREDENTIALS=/data/ku-wallet/signer.json KU_GOOGLE_CLASS_ID=3388000000023281903.kassel_united
ENV KU_ORIGIN=https://kassel-united.de KU_DATA=/data PORT=3422
COPY nginx.conf /etc/nginx/http.d/default.conf
WORKDIR /usr/share/nginx/html
COPY *.html *.css *.js *.txt *.xml *.webp *.jpg ./
COPY assets ./assets
COPY galerie ./galerie
RUN cat index.html navigation.js gallery.js galerie.html theme.css /app/api/server.mjs /etc/nginx/http.d/default.conf admin.html admin.js /app/run-card/web/index.html /app/run-card/web/app.js /app/run-card/web/card.css /app/run-card/server.cjs /app/run-card/profile.cjs /app/api/registration.mjs | sha256sum | cut -d ' ' -f1 > build-version.txt
WORKDIR /app
EXPOSE 80
CMD ["sh","-ec","grep -q ' /data ' /proc/self/mountinfo && chown node:node /data || exit 1; nginx; exec su-exec node node api/server.mjs"]
