import worker from "../../cloudflare-worker.js";

function withSameOriginFallback(context) {
  const { request, env } = context;
  if (env.ALLOWED_ORIGIN) return env;
  return { ...env, ALLOWED_ORIGIN: new URL(request.url).origin };
}

export function onRequestPost(context) {
  return worker.fetch(context.request, withSameOriginFallback(context));
}

export function onRequestOptions(context) {
  return worker.fetch(context.request, withSameOriginFallback(context));
}
