import { randomUUID } from "node:crypto";
import serverless from "serverless-http";
import { createApp } from "../../../../../backend/src/create-app.js";

export const runtime = "nodejs";

type ApiGatewayResponse = {
  statusCode?: number;
  headers?: Record<string, string>;
  cookies?: string[];
  body?: string;
  isBase64Encoded?: boolean;
};

type ServerlessHandler = ReturnType<typeof serverless>;

let handlerPromise: Promise<ServerlessHandler> | undefined;

async function getHandler(): Promise<ServerlessHandler> {
  handlerPromise ??= createApp().then(async (app) => {
    await app.init();
    return serverless(app.getHttpAdapter().getInstance());
  });

  try {
    return await handlerPromise;
  } catch (error) {
    handlerPromise = undefined;
    throw error;
  }
}

async function forward(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api(?=\/|$)/, "") || "/";
  const body = Buffer.from(await request.arrayBuffer()).toString("base64");
  const forwardedFor = request.headers.get("x-forwarded-for");
  const response = (await (await getHandler())(
    {
      version: "2.0",
      routeKey: "$default",
      rawPath: path,
      rawQueryString: url.search.slice(1),
      headers: Object.fromEntries(request.headers.entries()),
      requestContext: {
        requestId: request.headers.get("x-vercel-id") ?? randomUUID(),
        stage: "$default",
        http: {
          method: request.method,
          path,
          protocol:
            request.headers.get("x-forwarded-proto") ??
            url.protocol.slice(0, -1),
          sourceIp: forwardedFor?.split(",")[0]?.trim() ?? "127.0.0.1",
          userAgent: request.headers.get("user-agent") ?? "",
        },
      },
      body,
      isBase64Encoded: true,
    },
    {},
  )) as ApiGatewayResponse;

  const headers = new Headers(response.headers);
  response.cookies?.forEach((cookie) => headers.append("set-cookie", cookie));
  const responseBody = response.isBase64Encoded
    ? Buffer.from(response.body ?? "", "base64")
    : response.body ?? "";

  return new Response(
    response.statusCode === 204 || response.statusCode === 304
      ? null
      : responseBody,
    { status: response.statusCode ?? 500, headers },
  );
}

export const GET = forward;
export const HEAD = forward;
export const POST = forward;
export const PUT = forward;
export const PATCH = forward;
export const DELETE = forward;
export const OPTIONS = forward;