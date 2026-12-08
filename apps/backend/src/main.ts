import Fastify from "fastify";
import cors from "@fastify/cors";
import { database, closeDatabase } from "@pending/database";
import { InputError, taskId, taskInput } from "./task-input.js";

const server = Fastify({ logger: true });
await server.register(cors, {
  origin: ["http://frontend.localhost", "http://localhost:3000"],
  methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
});

server.get("/api/health", async () => ({ status: "ok" }));
server.get("/api/tasks", async () => database().task.findMany({ orderBy: { createdAt: "desc" } }));
server.post("/api/tasks", async (request, reply) => {
  const input = taskInput(request.body);
  const task = await database().task.create({ data: { ...input, title: input.title! } });
  return reply.code(201).send(task);
});
server.patch<{ Params: { id: string } }>("/api/tasks/:id", async request => {
  const id = taskId(request.params.id);
  return database().task.update({ where: { id }, data: taskInput(request.body, true) });
});
server.delete<{ Params: { id: string } }>("/api/tasks/:id", async (request, reply) => {
  await database().task.delete({ where: { id: taskId(request.params.id) } });
  return reply.code(204).send();
});

server.setErrorHandler((error, request, reply) => {
  if (error instanceof InputError) return reply.code(400).send({ error: error.message });
  if (typeof error === "object" && error !== null) {
    if ("code" in error && error.code === "P2025") return reply.code(404).send({ error: "Task not found." });
    if ("statusCode" in error && typeof error.statusCode === "number" && error.statusCode < 500) {
      return reply.code(error.statusCode).send({ error: "Invalid request body or content type." });
    }
  }
  request.log.error({ errorName: error instanceof Error ? error.name : "UnknownError" }, "Task operation failed");
  return reply.code(503).send({ error: "Could not access tasks. Check the PostgreSQL connection." });
});
server.addHook("onClose", async () => { await closeDatabase(); });
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => { void server.close(); });
}
try {
  await server.listen({ host: "0.0.0.0", port: Number(process.env.PORT || 3001) });
} catch (error) {
  server.log.error(error);
  process.exitCode = 1;
}
