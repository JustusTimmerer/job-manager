export async function requestField<Value>(
  request: Request,
  name: string,
  accepts: (value: unknown) => value is Value,
): Promise<Value> {
  const body: unknown = await request.json();
  const value: unknown =
    typeof body === 'object' && body !== null
      ? new Map<string, unknown>(Object.entries(body)).get(name)
      : undefined;
  if (!accepts(value)) {
    throw new Error(`The request sent ${name} = ${JSON.stringify(value)}.`);
  }
  return value;
}
