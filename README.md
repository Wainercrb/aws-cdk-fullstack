# Pending — Nx, Next.js, Fastify, and Prisma on Floci

An npm workspace managed by Nx. The frontend uses Next.js; the backend is an independent Node.js API using Fastify and Prisma. Native AWS CDK builds and publishes two Docker images and deploys two ECS Fargate services behind one Application Load Balancer. PostgreSQL runs in the existing Floci RDS instance.

- Frontend: **http://frontend.localhost**
- API: **http://backend.localhost/api/tasks**

Both use HTTP. The `.localhost` names need no Windows DNS configuration, certificates, or administrator setup.

## Deploy

The current Floci instance and root `.env` are configured. Use Node.js 24, npm, and Docker:

```powershell
npm install
npm run cdk -- deploy --all
npx prisma migrate deploy
```

CDK owns Docker builds, ECR publishing, ECS services, target registration, and ALB routing. Database migrations use the native Prisma CLI and preserve existing records. There are no custom deployment scripts.

For a fresh checkout, copy `.env.example` to `.env` without overwriting existing settings. A fresh emulator also needs the standard CDK bootstrap:

```powershell
npm run cdk -- bootstrap aws://000000000000/us-east-1 --qualifier tasksdemo --toolkit-stack-name AwsCdkFullstackToolkit
```

## Workspace

```text
apps/
  frontend/        Next.js App Router UI and standalone Docker image
  backend/         Fastify API and its Docker image
  infrastructure/ Native CDK stacks and Floci Compose override
packages/
  database/        Prisma schema, migrations, client, and PostgreSQL adapter
```

The frontend base was generated with **create-next-app 16.5.1**. It uses standard Next.js commands and the [official standalone Docker output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output). Monorepo tracing includes the workspace root.

The backend has no Next.js runtime dependency. It imports `@pending/database`; Nx builds that package before compiling the API. Its production image contains only backend/database dependencies and compiled JavaScript. The frontend has no database credentials or Prisma imports.

Nx uses npm package scripts as targets, with build caching and dependency ordering. Nx Cloud and test tooling are not configured. Deployment targets are never cached.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run build` | Build both apps and the database package through Nx. |
| `npx nx build frontend` | Build only Next.js. |
| `npx nx build backend` | Generate/compile Prisma, then compile Fastify. |
| `npx nx graph` | View workspace dependencies. |
| `npm run lint` | Lint source files. |
| `npm run cdk -- diff --all` | Review native CDK infrastructure changes. |
| `npm run cdk -- deploy --all` | Build/publish images and deploy both stacks. |
| `npx nx run infrastructure:deploy` | Invoke the same native CDK deployment through Nx. |
| `npx prisma migrate deploy` | Apply committed migrations without resetting data. |
| `npx prisma studio` | Inspect database records. |

`npm run cdk` invokes the installed CDK CLI directly with the root `.env`. Native commands such as `synth`, `diff`, and `bootstrap` work after `--`.

For optional host development, start the backend in one terminal:

```powershell
npx nx dev backend
```

Start the frontend in another:

```powershell
$env:NEXT_PUBLIC_API_ORIGIN = "http://localhost:3001"
npx nx dev frontend
```

The host frontend uses port **3000** and the host backend uses **3001**. The backend loads the root `.env` for PostgreSQL. In ECS, both containers use port 3000 internally; the ALB exposes port 80 and routes by hostname.

## Existing Floci runtime

The original Compose file remains at `C:/oper/me/terraform-examples/docker-compose.yaml`. The declarative override preserves its data volumes, exposes Floci's native ALB and RDS ports, and configures the ECR compatibility endpoint:

```powershell
docker compose -f C:/oper/me/terraform-examples/docker-compose.yaml -f apps/infrastructure/floci.override.yaml up -d
```

This is already applied on this computer. The override contains an absolute path to this checkout's ECR configuration; update that path if moving the checkout.

Floci 2.4 advertises an unresolvable registry hostname in its ECR authorization response. The declarative `cdk-ecr` service corrects that response at `localhost:4567`. CDK uses it for the ECR API; Docker publishes images to Floci at `localhost:4566`. Image building and publishing remain native CDK operations.

Application traffic goes through the CDK-managed ALB on Floci's port 80. RDS is directly available on port 7001. No EC2 instance or Route 53 zone is used.

## Configuration and infrastructure

The root `.env` holds local endpoints, dummy AWS credentials, and database settings. It is excluded from Git and Docker builds.

| Setting | Purpose |
| --- | --- |
| `AWS_ENDPOINT_URL` | Floci API at `http://localhost:4566`. |
| `AWS_ENDPOINT_URL_S3` | Floci S3 asset publishing endpoint. |
| `AWS_ENDPOINT_URL_ECR` | ECR compatibility endpoint at `http://localhost:4567`. |
| `LOCAL_DB_PASSWORD` | Existing RDS password used by local CloudFormation parameters. |
| `DATABASE_URL` | Host Prisma connection through `127.0.0.1:7001`. |
| `NEXT_PUBLIC_API_ORIGIN` | Public API origin embedded during the frontend build. |

Keep the existing database password. Changing an environment variable does not rotate it. CDK derives the backend connection from RDS resource attributes and its password parameter; no database URL is built into either image.

| Stack | Resources |
| --- | --- |
| `AwsCdkFullstackLocal` | Existing retained PostgreSQL RDS instance and legacy ECR repository. |
| `AwsCdkFullstackAppLocal` | Two Docker image assets, VPC, ECS cluster, frontend/API services, ALB, target groups, and routing rules. |
| `AwsCdkFullstackToolkit` | CDK bootstrap and image asset repository using qualifier `tasksdemo`. |

## API

Fastify accepts requests from the deployed frontend and `http://localhost:3000` through CORS. The ALB exposes `/api/*` only on `backend.localhost`.

| Method and path | Result |
| --- | --- |
| `GET /api/health` | Liveness endpoint used by the ALB. |
| `GET /api/tasks` | Tasks ordered newest first. |
| `POST /api/tasks` | Create using `title` and optional `completed`. |
| `PATCH /api/tasks/{id}` | Update title and/or completion. |
| `DELETE /api/tasks/{id}` | Delete a task. |

The app is for local use and has no authentication. As requested, no tests are added or run. Source validation uses lint and production builds.

Unused artifacts from the earlier HTTPS setup remain in ignored `.local/tls` and the Windows Personal certificate store because automatic approval review blocked their deletion. They are not mounted or used by this deployment.
