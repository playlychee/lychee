# Hosted Lychee keeper (revealer + restock). Built by Railway from railway.json.
# Only the keeper's services ship in the image; the website is built by Vercel.
FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile --ignore-scripts
COPY services ./services
# Persistent restock ledger lives on the Railway volume mounted at /data.
CMD ["node", "services/keeper/keeper.mjs"]
