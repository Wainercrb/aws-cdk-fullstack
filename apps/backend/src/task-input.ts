export class InputError extends Error {}

export function taskInput(body: unknown, partial = false) {
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new InputError("Invalid input.");
  const value = body as Record<string, unknown>;
  const data: { title?: string; completed?: boolean } = {};
  if (!partial || "title" in value) {
    if (
      typeof value.title !== "string" ||
      !value.title.trim() ||
      value.title.trim().length > 200
    ) {
      throw new InputError("The title must contain between 1 and 200 characters.");
    }
    data.title = value.title.trim();
  }
  if ("completed" in value) {
    if (typeof value.completed !== "boolean")
      throw new InputError("Completed must be a boolean.");
    data.completed = value.completed;
  }
  if (!Object.keys(data).length)
    throw new InputError("Provide a title or a completed status.");
  return data;
}

export function taskId(id: string) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
  ) {
    throw new InputError("Invalid task ID.");
  }
  return id;
}
