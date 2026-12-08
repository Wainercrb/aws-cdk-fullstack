import {
  App,
  Stack,
  CfnOutput,
  CfnParameter,
  DefaultStackSynthesizer,
  RemovalPolicy,
  Fn,
} from "aws-cdk-lib";
import { CfnDBInstance } from "aws-cdk-lib/aws-rds";
import { Vpc, SubnetType, Port } from "aws-cdk-lib/aws-ec2";
import {
  Cluster,
  ContainerImage,
  FargateTaskDefinition,
  FargateService,
  LogDrivers,
} from "aws-cdk-lib/aws-ecs";
import { RetentionDays } from "aws-cdk-lib/aws-logs";
import { CfnRepository } from "aws-cdk-lib/aws-ecr";
import { ApplicationLoadBalancer, ApplicationProtocol, ListenerAction, ListenerCondition } from "aws-cdk-lib/aws-elasticloadbalancingv2";
import { fileURLToPath } from "node:url";
import { DockerImageAsset } from "aws-cdk-lib/aws-ecr-assets";

if (process.env.AWS_ENDPOINT_URL !== "http://localhost:4566") {
  throw new Error(
    "Local infrastructure: run the native CDK CLI with the local .env file (npm run cdk -- deploy --all).",
  );
}

const app = new App();

const stack = new Stack(app, "AwsCdkFullstackLocal", {
  env: { account: "000000000000", region: "us-east-1" },
  synthesizer: new DefaultStackSynthesizer({ qualifier: "tasksdemo" }),
});

const password = new CfnParameter(stack, "DatabasePassword", {
  type: "String",
  noEcho: true,
  minLength: 8,
  default: process.env.LOCAL_DB_PASSWORD || "tasks_local_2026",
});

const db = new CfnDBInstance(stack, "TasksDatabase", {
  dbInstanceIdentifier: "aws-cdk-fullstack-tasks",
  dbInstanceClass: "db.t3.micro",
  engine: "postgres",
  dbName: "tasks",
  masterUsername: "tasks_admin",
  masterUserPassword: password.valueAsString,
  allocatedStorage: "20",
  backupRetentionPeriod: 0,
});

db.applyRemovalPolicy(RemovalPolicy.RETAIN);

new CfnOutput(stack, "DatabaseIdentifier", { value: db.ref });
new CfnOutput(stack, "DatabaseHost", { value: db.attrEndpointAddress });
new CfnOutput(stack, "DatabasePort", { value: db.attrEndpointPort });

const repository = new CfnRepository(stack, "AppRepository", {
  repositoryName: "aws-cdk-fullstack-app",
});

repository.applyRemovalPolicy(RemovalPolicy.RETAIN);

const appStack = new Stack(app, "AwsCdkFullstackAppLocal", {
  env: { account: "000000000000", region: "us-east-1" },
  synthesizer: new DefaultStackSynthesizer({ qualifier: "tasksdemo" }),
});

const appPassword = new CfnParameter(appStack, "DatabasePassword", {
  type: "String",
  noEcho: true,
  minLength: 8,
  default: process.env.LOCAL_DB_PASSWORD || "tasks_local_2026",
});
const databaseUrl = Fn.join("", [
  "postgresql://tasks_admin:", appPassword.valueAsString,
  "@", db.attrEndpointAddress, ":", db.attrEndpointPort, "/tasks?schema=public",
]);

const vpc = new Vpc(appStack, "AppVpc", {
  maxAzs: 2,
  natGateways: 0,
  subnetConfiguration: [{ name: "App", subnetType: SubnetType.PUBLIC }],
});

new CfnOutput(appStack, "FrontendUrl", { value: "http://frontend.localhost" });
new CfnOutput(appStack, "BackendUrl", { value: "http://backend.localhost/api/tasks" });

const cluster = new Cluster(appStack, "AppCluster", {
  vpc,
  clusterName: "aws-cdk-fullstack",
});

const task = new FargateTaskDefinition(appStack, "AppTask", {
  family: "aws-cdk-fullstack-nextjs",
  cpu: 256,
  memoryLimitMiB: 512,
});

const appImage = new DockerImageAsset(appStack, "NextjsImage", {
  directory: fileURLToPath(new URL("../../", import.meta.url)),
  file: "apps/frontend/Dockerfile",
  buildArgs: { NEXT_PUBLIC_API_ORIGIN: "http://backend.localhost" },
});
// The Docker daemon reaches Floci's ECR through its published local registry.
// CDK still builds and publishes this DockerImageAsset through its asset manifest.
const localImageUri = `localhost:4566/000000000000/us-east-1/${appImage.repository.repositoryName}:${appImage.assetHash}`;
appImage.repository.grantPull(task.obtainExecutionRole());

task.addContainer("App", {
  image: ContainerImage.fromRegistry(localImageUri),
  portMappings: [{ containerPort: 3000 }],
  logging: LogDrivers.awsLogs({
    streamPrefix: "nextjs",
    logRetention: RetentionDays.ONE_WEEK,
  }),
});

const service = new FargateService(appStack, "WebService", {
  cluster,
  taskDefinition: task,
  serviceName: "aws-cdk-fullstack-web",
  desiredCount: 1,
  assignPublicIp: true,
  minHealthyPercent: 100,
  circuitBreaker: { rollback: true },
  vpcSubnets: { subnetType: SubnetType.PUBLIC },
});

const backendTask = new FargateTaskDefinition(appStack, "BackendTask", {
  family: "aws-cdk-fullstack-api",
  cpu: 256,
  memoryLimitMiB: 512,
});
const backendImage = new DockerImageAsset(appStack, "BackendImage", {
  directory: fileURLToPath(new URL("../../", import.meta.url)),
  file: "apps/backend/Dockerfile",
});
backendImage.repository.grantPull(backendTask.obtainExecutionRole());
backendTask.addContainer("Api", {
  image: ContainerImage.fromRegistry(`localhost:4566/000000000000/us-east-1/${backendImage.repository.repositoryName}:${backendImage.assetHash}`),
  environment: { DATABASE_URL: databaseUrl, PORT: "3000" },
  portMappings: [{ containerPort: 3000 }],
  logging: LogDrivers.awsLogs({ streamPrefix: "api", logRetention: RetentionDays.ONE_WEEK }),
});
const backendService = new FargateService(appStack, "BackendService", {
  cluster,
  taskDefinition: backendTask,
  serviceName: "aws-cdk-fullstack-api",
  desiredCount: 1,
  assignPublicIp: true,
  minHealthyPercent: 100,
  circuitBreaker: { rollback: true },
  vpcSubnets: { subnetType: SubnetType.PUBLIC },
});

const loadBalancer = new ApplicationLoadBalancer(appStack, "AppLoadBalancer", {
  vpc,
  internetFacing: true,
  loadBalancerName: "aws-cdk-fullstack",
});
const listener = loadBalancer.addListener("Http", {
  port: 80,
  defaultAction: ListenerAction.fixedResponse(404, { contentType: "text/plain", messageBody: "Not found" }),
});
listener.addTargets("Nextjs", {
  port: 3000,
  protocol: ApplicationProtocol.HTTP,
  targets: [service],
  priority: 30,
  conditions: [ListenerCondition.hostHeaders(["frontend.localhost"])],
  healthCheck: { path: "/", healthyHttpCodes: "200" },
});
listener.addTargets("Api", {
  port: 3000,
  protocol: ApplicationProtocol.HTTP,
  targets: [backendService],
  priority: 11,
  conditions: [ListenerCondition.hostHeaders(["backend.localhost"]), ListenerCondition.pathPatterns(["/api/*"])],
  healthCheck: { path: "/api/health", healthyHttpCodes: "200" },
});
listener.addAction("BlockFrontendApi", {
  priority: 20,
  conditions: [ListenerCondition.hostHeaders(["frontend.localhost"]), ListenerCondition.pathPatterns(["/api/*"])],
  action: ListenerAction.fixedResponse(404, { contentType: "text/plain", messageBody: "Use http://backend.localhost for API requests." }),
});
service.connections.allowFrom(loadBalancer, Port.tcp(3000));
backendService.connections.allowFrom(loadBalancer, Port.tcp(3000));
new CfnOutput(appStack, "ClusterName", { value: cluster.clusterName });
new CfnOutput(appStack, "ServiceName", { value: service.serviceName });
new CfnOutput(appStack, "BackendServiceName", { value: backendService.serviceName });
