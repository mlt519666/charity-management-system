FROM node:24-bookworm-slim AS frontend
WORKDIR /workspace
RUN npm install --global pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/org/package.json apps/org/
COPY apps/admin/package.json apps/admin/
RUN pnpm install --frozen-lockfile
COPY apps/ apps/
COPY contracts/ contracts/
COPY scripts/check-contract.mjs scripts/
COPY services/backend/src/main/java/cn/charity/platform/LocalApi.java services/backend/src/main/java/cn/charity/platform/
RUN pnpm contract:check \
    && pnpm --filter @charity/web build \
    && pnpm --filter @charity/org build --base=/org/ \
    && pnpm --filter @charity/admin build --base=/admin/

FROM maven:3.9-eclipse-temurin-21 AS backend
WORKDIR /workspace
COPY services/backend/pom.xml ./
RUN mvn -B -ntp dependency:go-offline
COPY services/backend/src/ src/
COPY --from=frontend /workspace/apps/web/dist/ src/main/resources/static/
COPY --from=frontend /workspace/apps/org/dist/ src/main/resources/static/org/
COPY --from=frontend /workspace/apps/admin/dist/ src/main/resources/static/admin/
RUN mvn -B -ntp package

FROM eclipse-temurin:21-jre-alpine
WORKDIR /app
RUN addgroup -S charity && adduser -S -G charity charity
COPY --from=backend /workspace/target/*-boot.jar app.jar
USER charity
EXPOSE 8080
ENTRYPOINT ["java","-jar","app.jar"]
