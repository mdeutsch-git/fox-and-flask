export function reply(
  data: unknown,
  status = 200,
  headers: Record<string, string> = {},
) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", ...headers },
  });
}

export function failure(status: number, error: string, code?: string) {
  return reply(
    { error, code },
    status,
    status === 401 ? { "WWW-Authenticate": "Bearer" } : {},
  );
}

export const unavailable = (code?: string) =>
  failure(503, "Household service unavailable. Try again later.", code);

// Count bytes even if the sender omits Content-Length or uses a stream.
export async function readLimited(request: Request, limit: number) {
  const tooLarge = () =>
    failure(413, "Request too large. Reduce the size and try again.");
  if (Number(request.headers.get("content-length")) > limit) return tooLarge();
  const reader = request.body?.getReader();
  if (!reader) return "";
  let size = 0,
    text = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        return tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
  } catch {
    return failure(400, "Invalid request body.");
  } finally {
    reader.releaseLock();
  }
}
