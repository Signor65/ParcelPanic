FROM node:20-slim AS base
WORKDIR /repo
RUN corepack enable

FROM base AS deps
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* .npmrc ./
COPY packages/config/package.json packages/config/package.json
COPY packages/protocol/package.json packages/protocol/package.json
COPY packages/simulation/package.json packages/simulation/package.json
COPY packages/levels/package.json packages/levels/package.json
COPY apps/server/package.json apps/server/package.json
COPY apps/client/package.json apps/client/package.json
RUN pnpm install --frozen-lockfile || pnpm install

FROM deps AS build
COPY . .
RUN pnpm --filter @parcel-panic/config --filter @parcel-panic/protocol \
      --filter @parcel-panic/simulation --filter @parcel-panic/levels build
RUN pnpm --filter @parcel-panic/server build
RUN pnpm --filter @parcel-panic/client build

FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /repo

COPY --from=build /repo/pnpm-workspace.yaml /repo/package.json /repo/pnpm-lock.yaml* /repo/.npmrc ./
COPY --from=build /repo/packages ./packages
COPY --from=build /repo/apps/server ./apps/server
COPY --from=build /repo/apps/client/dist ./apps/client/dist

RUN pnpm install --prod --frozen-lockfile || pnpm install --prod

EXPOSE 2567
CMD ["node", "apps/server/dist/main.js"]
