import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';

import { server } from '../testing/server';
import {
  HttpError,
  NetworkError,
  request,
  requestOptional,
  requestWithoutContent,
} from './client';
import {
  GENERATION_HEADER,
  watchDatabaseReplacement,
} from './databaseGeneration';

function answer(status: number, body: BodyInit | null, statusText = '') {
  server.use(
    http.post(
      '/api/things',
      () => new HttpResponse(body, { status, statusText }),
    ),
  );
}

function problem(status: number, document: object) {
  server.use(
    http.post('/api/things', () =>
      HttpResponse.json(document, {
        status,
        headers: { 'Content-Type': 'application/problem+json' },
      }),
    ),
  );
}

const post = () => request('/api/things', { method: 'POST', body: '{}' });

async function failure(): Promise<unknown> {
  try {
    await post();
  } catch (caught) {
    return caught;
  }
  throw new Error('The request did not fail.');
}

describe('request', () => {
  it('resolves to the parsed body of a successful answer', async () => {
    server.use(http.post('/api/things', () => HttpResponse.json({ id: 7 })));

    await expect(post()).resolves.toEqual({ id: 7 });
  });

  it('rejects an answer without content where it expects content', async () => {
    answer(204, null);

    await expect(post()).rejects.toThrow(
      '/api/things answered without content.',
    );
  });

  it('resolves an optional answer to null or to its body', async () => {
    answer(204, null);
    await expect(
      requestOptional('/api/things', { method: 'POST' }),
    ).resolves.toBeNull();

    answer(200, '{"id":7}');
    await expect(
      requestOptional('/api/things', { method: 'POST' }),
    ).resolves.toEqual({ id: 7 });
  });

  it('resolves an answer without content to nothing', async () => {
    answer(204, null);

    await expect(
      requestWithoutContent('/api/things', { method: 'POST' }),
    ).resolves.toBeUndefined();
  });

  it('sends a body as JSON', async () => {
    let contentType: string | null = null;
    server.use(
      http.post('/api/things', ({ request: sent }) => {
        contentType = sent.headers.get('Content-Type');
        return new HttpResponse(null, { status: 204 });
      }),
    );

    await requestWithoutContent('/api/things', { method: 'POST', body: '{}' });

    expect(contentType).toBe('application/json');
  });

  it('rejects with every validation message of a 422 problem', async () => {
    problem(422, {
      title: 'One or more validation errors occurred.',
      detail: 'The request is invalid.',
      errors: {
        company: ['Company is required.'],
        title: ['Job title is required.'],
      },
    });

    const error = await failure();

    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({
      status: 422,
      message: 'Company is required. Job title is required.',
      problem: { errors: { company: ['Company is required.'] } },
    });
  });

  it('prefers the detail of a problem to its generic title', async () => {
    problem(409, {
      title: 'Conflict',
      detail: 'This mail is already attached to this application.',
    });

    await expect(post()).rejects.toMatchObject({
      status: 409,
      message: 'This mail is already attached to this application.',
    });
  });

  it('uses the title when a problem has no detail', async () => {
    problem(404, { title: 'Not Found' });

    await expect(post()).rejects.toMatchObject({
      status: 404,
      message: 'Not Found',
    });
  });

  it('ignores an errors field that is not a map of messages', async () => {
    problem(422, { detail: 'The mail file is empty.', errors: 'broken' });

    const error = await failure();

    expect(error).toMatchObject({ message: 'The mail file is empty.' });
    expect(error instanceof HttpError && error.problem).toEqual({
      detail: 'The mail file is empty.',
    });
  });

  it('falls back to the status line for a body that is not JSON', async () => {
    answer(500, 'Something broke', 'Internal Server Error');

    const error = await failure();

    expect(error).toBeInstanceOf(HttpError);
    expect(error).toMatchObject({
      status: 500,
      message: '500 Internal Server Error',
      problem: null,
    });
  });

  it('falls back to the status line for an empty refusal', async () => {
    answer(400, null, 'Bad Request');

    await expect(post()).rejects.toMatchObject({
      status: 400,
      message: '400 Bad Request',
      problem: null,
    });
  });

  it('rejects with a network error when the server does not answer', async () => {
    server.use(http.post('/api/things', () => HttpResponse.error()));

    const error = await failure();

    expect(error).toBeInstanceOf(NetworkError);
    expect(error).not.toBeInstanceOf(HttpError);
  });

  it('passes a cancellation through instead of a network error', async () => {
    server.use(http.get('/api/things', () => HttpResponse.json([])));
    const controller = new AbortController();
    controller.abort();

    const outcome = request('/api/things', { signal: controller.signal });

    await expect(outcome).rejects.toMatchObject({ name: 'AbortError' });
    await expect(outcome).rejects.not.toBeInstanceOf(NetworkError);
  });

  it('sends the database generation that it read with later requests', async () => {
    const sent: (string | null)[] = [];
    server.use(
      http.post('/api/things', ({ request: incoming }) => {
        sent.push(incoming.headers.get(GENERATION_HEADER));
        return HttpResponse.json(
          {},
          { headers: { [GENERATION_HEADER]: 'first' } },
        );
      }),
    );

    await post();
    await post();

    expect(sent).toEqual([null, 'first']);
  });

  it('reports a replaced database when an answer names another one', async () => {
    const replaced = vi.fn();
    watchDatabaseReplacement(replaced);
    let generation = 'first';
    server.use(
      http.post('/api/things', () =>
        HttpResponse.json({}, { headers: { [GENERATION_HEADER]: generation } }),
      ),
    );

    await post();
    await post();
    expect(replaced).not.toHaveBeenCalled();
    generation = 'second';
    await post();

    expect(replaced).toHaveBeenCalledTimes(1);
  });

  it('reports a replaced database when the server refuses a stale request', async () => {
    const replaced = vi.fn();
    watchDatabaseReplacement(replaced);
    problem(412, { status: 412, detail: 'The database was replaced.' });

    await expect(post()).rejects.toMatchObject({ status: 412 });

    expect(replaced).toHaveBeenCalledTimes(1);
  });
});
