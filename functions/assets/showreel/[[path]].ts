type AssetFetcher = {
  fetch(request: Request): Promise<Response>;
};

type FunctionContext = {
  request: Request;
  env: {
    ASSETS: AssetFetcher;
  };
};

const withVideoHeaders = (response: Response) => {
  const headers = new Headers(response.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("X-Content-Type-Options", "nosniff");

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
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
  const range = request.headers.get("Range");
  const assetRequest = new Request(url.toString(), {
    method: request.method,
    headers: {
      Accept: "video/mp4",
      "Accept-Encoding": "identity",
      ...(range ? { Range: range } : {}),
    },
  });

  const upstream = await env.ASSETS.fetch(assetRequest);
  if (upstream.status === 206 || !range) {
    return withVideoHeaders(upstream);
  }

  const size = Number(upstream.headers.get("content-length"));
  const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!match || !Number.isFinite(size) || size <= 0) {
    return withVideoHeaders(upstream);
  }

  let start = match[1] ? Number(match[1]) : Number.NaN;
  let end = match[2] ? Number(match[2]) : Number.NaN;

  if (Number.isNaN(start)) {
    const suffixLength = Number.isNaN(end) ? size : end;
    start = Math.max(size - suffixLength, 0);
    end = size - 1;
  } else if (Number.isNaN(end)) {
    end = size - 1;
  }

  if (start < 0 || start >= size || end < start) {
    return new Response(null, {
      status: 416,
      headers: {
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes */${size}`,
      },
    });
  }

  end = Math.min(end, size - 1);
  const headers = new Headers(upstream.headers);
  headers.set("Accept-Ranges", "bytes");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Content-Length", String(end - start + 1));
  headers.set("Content-Range", `bytes ${start}-${end}/${size}`);
  headers.set("Content-Type", "video/mp4");
  headers.set("X-Content-Type-Options", "nosniff");

  if (start === 0 && end === size - 1) {
    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: 206,
      headers,
    });
  }

  if (request.method === "HEAD") {
    return new Response(null, { status: 206, headers });
  }

  const bytes = await upstream.arrayBuffer();
  return new Response(bytes.slice(start, end + 1), {
    status: 206,
    headers,
  });
}
