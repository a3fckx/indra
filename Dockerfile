FROM node:22@sha256:a9d1a8d55c021ed343f07bf360b214da01a663c00e1ea1ab925e64b296611a31 AS base

FROM base AS scientist
WORKDIR /study/prototype/service
COPY prototype/service/experiment.mjs prototype/service/sandbox.mjs prototype/service/discovery-plan.json prototype/service/dkrz.json prototype/service/icon.f32 ./
COPY prototype/service/dsl/ ./dsl/
COPY research/icon/daily.csv /study/research/icon/daily.csv
USER node
CMD ["node", "sandbox.mjs"]

FROM base AS dependencies
WORKDIR /opt/indra/prototype
RUN test "$(node -v)" = v22.24.0
COPY prototype/package*.json ./
RUN npm ci --no-fund --no-audit

FROM dependencies AS ui
COPY design/ ../design/
COPY prototype/src/ ./src/
COPY prototype/service/dataset-intent.mjs prototype/service/public-intent.mjs prototype/service/grid-intent.mjs prototype/service/figure-intent.mjs prototype/service/discovery-plan.json prototype/service/dkrz.json prototype/service/icon.f32 prototype/service/experiment.mjs prototype/service/workflow.mjs ./service/
COPY prototype/service/dsl/ ./service/dsl/
COPY prototype/service/domain-intent.mjs ./service/
COPY research/icon/daily.csv ../research/icon/daily.csv
COPY prototype/public/ ./public/
COPY prototype/index.html prototype/vite.config.mjs ./
RUN npm run build

FROM dependencies AS engine
RUN npm prune --omit=dev --no-audit --no-fund && mkdir -p /work .indra && chown node:node /work .indra
COPY --chown=node:node schema/ ../schema/
COPY --chown=node:node research/ ../research/
COPY --chown=node:node prototype/service/ ./service/
COPY --chown=node:node prototype/plugins/ ./plugins/
COPY --chown=node:node prototype/skills/ ./skills/
USER node
CMD ["node", "service/provider.mjs"]

FROM engine AS app
COPY --from=ui /opt/indra/prototype/dist/ ./dist/
COPY prototype/indra.mjs ./
COPY prototype/src/client.mjs prototype/src/scope.mjs ./src/
COPY prototype/src/desk/coast.json prototype/src/desk/figure-export.mjs prototype/src/desk/grid-python.mjs ./src/desk/
COPY --chown=node:node prototype/agents/ ./agents/
COPY --chown=node:node prototype/components/ ./components/
CMD ["node", "service/server.mjs"]
