import vinextHandler from "vinext/server/fetch-handler";

import { expireUnpaidOrders } from "@/lib/payment-expiry";
import { getOrderRepository } from "@/lib/orders-repo";

type ScheduledControllerLike = {
  scheduledTime: number;
  cron: string;
};

type ExecutionContextLike = {
  waitUntil(promise: Promise<unknown>): void;
};

type FetchHandler = (
  request: Request,
  env: unknown,
  ctx: ExecutionContextLike,
) => Response | Promise<Response>;

function resolveFetch(handler: unknown): FetchHandler {
  if (typeof handler === "function") {
    return handler as FetchHandler;
  }
  if (
    handler &&
    typeof handler === "object" &&
    "fetch" in handler &&
    typeof (handler as { fetch?: unknown }).fetch === "function"
  ) {
    const fetchFn = (handler as { fetch: FetchHandler }).fetch;
    return fetchFn.bind(handler) as FetchHandler;
  }
  throw new Error("vinext fetch handler is missing.");
}

async function runUnpaidExpiry(): Promise<void> {
  try {
    const result = await expireUnpaidOrders(getOrderRepository());
    if (result.cancelledCount > 0) {
      console.info(`cancelled ${result.cancelledCount} unpaid order(s)`);
    }
  } catch (error) {
    console.error("expire unpaid orders failed", error instanceof Error ? error.message : "unknown");
  }
}

export default {
  fetch: resolveFetch(vinextHandler),
  async scheduled(
    _controller: ScheduledControllerLike,
    _env: unknown,
    ctx: ExecutionContextLike,
  ): Promise<void> {
    ctx.waitUntil(runUnpaidExpiry());
  },
};
