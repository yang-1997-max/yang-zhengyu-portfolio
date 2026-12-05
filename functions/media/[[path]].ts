type AssetFetcher = {
  fetch(request: Request): Promise<Response>;
};

type FunctionContext = {
  request: Request;
  env: {
    ASSETS: AssetFetcher;
  };
};

const videoSizes: Record<string, number> = {
  "01.mp4": 22_876_806,
  "02.mp4": 22_328_751,
  "03.mp4": 22_663_437,
  "04.mp4": 22_633_955,
  "05.mp4": 22_768_211,
  "07.mp4": 22_733_169,
  "08.mp4": 22_552_575,
  "09.mp4": 23_331_153,
  "10.mp4": 2_005_274,
  "11.mp4": 4_934_302,
  "aerial-selection-v2.mp4": 2_240_454,
  "mobile/01.mp4": 7_731_169,
  "mobile/02.mp4": 5_207_477,
  "mobile/03.mp4": 6_946_051,
  "mobile/04.mp4": 2_949_745,
  "mobile/05.mp4": 5_855_599,
  "mobile/07.mp4": 6_811_019,
  "mobile/08.mp4": 6_420_931,
  "mobile/09.mp4": 6_665_009,
};

const mediaHeaders = (source: Headers, cacheControl: string) => {
  const headers = new Headers(source);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cache-Control", cacheControl);
  headers.set("Content-Type", "video/mp4");
  headers.set("X-Content-Type-Options", "nosniff");
  return headers;
};

const parseRange = (range: string, size: number) => {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || size <= 0) return null;

  let start = match[1] ? Number(match[1]) : Number.NaN;
  let end = match[2] ? Number(match[2]) : Number.NaN;

  if (Number.isNaN(start)) {
    const suffixLength = Number.isNaN(end) ? size : end;
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }

  if (start < 0 || start >= size || end < start) return null;
  return { start, end: Math.min(end, size - 1) };
};

const sliceBody = (
  body: ReadableStream<Uint8Array>,
  start: number,
  end: number,
) => {
  const reader = body.getReader();
  let offset = 0;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      while (offset <= end) {
        const { done, value } = await reader.read();
        if (done) {
          controller.close();
          return;
        }

        const chunkStart = offset;
        const chunkEnd = offset + value.byteLength - 1;
        offset += value.byteLength;

        if (chunkEnd < start) continue;

        const from = Math.max(start - chunkStart, 0);
        const to = Math.min(end - chunkStart, value.byteLength - 1);
        if (to >= from) controller.enqueue(value.slice(from, to + 1));
        if (chunkEnd >= end) {
          controller.close();
          await reader.cancel();
          return;
        }
      }
    },
    cancel() {
      return reader.cancel();
    },
  });
};

export async function onRequest({ request, env }: FunctionContext) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { Allow: "GET, HEAD" },
    });
  }

  const url = new URL(request.url);
  const filename = url.pathname.slice("/media/".length);
  if (!/^(?:mobile\/)?[a-z0-9][a-z0-9-]*\.mp4$/i.test(filename)) {
    return new Response("Not Found", { status: 404 });
  }

  const assetUrl = new URL(`/assets/showreel/${filename}`, url.origin);
  const cacheControl = filename.startsWith("mobile/")
    ? "public, max-age=604800, stale-while-revalidate=2592000"
    : "public, max-age=0, must-revalidate";
  const range = request.headers.get("Range");
  const upstream = await env.ASSETS.fetch(
    new Request(assetUrl, {
      method: request.method,
      headers: range ? { Range: range } : undefined,
    }),
  );

  if (!upstream.ok && upstream.status !== 206) return upstream;
  if (upstream.status === 206) {
    return new Response(upstream.body, {
      status: 206,
      statusText: upstream.statusText,
      headers: mediaHeaders(upstream.headers, cacheControl),
    });
  }

  const size =
    Number(upstream.headers.get("Content-Length")) || videoSizes[filename];
  const selectedRange =
    range && Number.isFinite(size) ? parseRange(range, size) : null;

  if (selectedRange) {
    const { start, end } = selectedRange;
    const headers = mediaHeaders(upstream.headers, cacheControl);
    headers.set("Content-Length", String(end - start + 1));
    headers.set("Content-Range", `bytes ${start}-${end}/${size}`);

    if (request.method === "HEAD") {
      return new Response(null, { status: 206, headers });
    }

    return new Response(upstream.body ? sliceBody(upstream.body, start, end) : null, {
      status: 206,
      headers,
    });
  }

  return new Response(upstream.body, {
    status: upstream.status,
    headers: mediaHeaders(upstream.headers, cacheControl),
  });
}
