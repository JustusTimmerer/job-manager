import {
  GENERATION_HEADER,
  noteDatabaseGeneration,
  reportDatabaseReplaced,
  sendDatabaseGeneration,
} from './databaseGeneration';

export interface ProblemDocument {
  title?: string;
  detail?: string;
  status?: number;
  errors?: Record<string, string[]>;
}

export class HttpError extends Error {
  readonly status: number;
  readonly problem: ProblemDocument | null;

  constructor(
    status: number,
    statusText: string,
    problem: ProblemDocument | null,
  ) {
    super(problemMessage(problem) ?? `${status} ${statusText}`.trim());
    this.name = 'HttpError';
    this.status = status;
    this.problem = problem;
  }
}

export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Job Manager did not answer. Make sure that the app runs.', {
      cause,
    });
    this.name = 'NetworkError';
  }
}

function problemMessage(problem: ProblemDocument | null): string | null {
  if (!problem) return null;
  const validation = Object.values(problem.errors ?? {})
    .flat()
    .join(' ');
  return validation || problem.detail || problem.title || null;
}

function isMessageMap(value: unknown): value is Record<string, string[]> {
  return (
    typeof value === 'object' &&
    value !== null &&
    Object.values(value).every(
      (messages) =>
        Array.isArray(messages) &&
        messages.every((message) => typeof message === 'string'),
    )
  );
}

function toProblemDocument(value: unknown): ProblemDocument | null {
  if (typeof value !== 'object' || value === null) return null;
  const { title, detail, status, errors } = value as Record<string, unknown>;
  return {
    ...(typeof title === 'string' && { title }),
    ...(typeof detail === 'string' && { detail }),
    ...(typeof status === 'number' && { status }),
    ...(isMessageMap(errors) && { errors }),
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function readProblem(response: Response) {
  const text = await response.text();
  return text ? toProblemDocument(parseJson(text)) : null;
}

async function fetchOrFail(path: string, init: RequestInit) {
  try {
    return await fetch(path, init);
  } catch (failure) {
    if (init.signal?.aborted) throw failure;
    throw new NetworkError(failure);
  }
}

async function respond(path: string, init: RequestInit) {
  const headers = new Headers(
    init.headers ??
      (init.body ? { 'Content-Type': 'application/json' } : undefined),
  );
  sendDatabaseGeneration(headers);
  const response = await fetchOrFail(path, { ...init, headers });
  noteDatabaseGeneration(response.headers.get(GENERATION_HEADER));
  if (response.status === 412) reportDatabaseReplaced();
  if (!response.ok) {
    throw new HttpError(
      response.status,
      response.statusText,
      await readProblem(response),
    );
  }
  return response;
}

// An answer with content. A route that can answer without content uses one
// of the two functions below.
export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await respond(path, init);
  if (response.status === 204)
    throw new Error(`${path} answered without content.`);
  return (await response.json()) as T;
}

// An answer that may have no content, which means "nothing".
export async function requestOptional<T>(
  path: string,
  init: RequestInit = {},
): Promise<T | null> {
  const response = await respond(path, init);
  if (response.status === 204) return null;
  return (await response.json()) as T;
}

export async function requestFile(
  path: string,
  init: RequestInit = {},
): Promise<Blob> {
  const response = await respond(path, init);
  return response.blob();
}

export async function requestWithoutContent(
  path: string,
  init: RequestInit = {},
): Promise<void> {
  await respond(path, init);
}

export const send = (method: string, body: unknown): RequestInit => ({
  method,
  body: JSON.stringify(body),
});
