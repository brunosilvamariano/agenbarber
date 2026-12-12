import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { walletStatement } from "@/server/services/business/wallet.mjs";
export const GET = endpoint(
  async ({ user, request }: EndpointContext) =>
    await walletStatement(
      user,
      Object.fromEntries(new URL(request.url).searchParams),
    ),
  { auth: true, role: "owner" },
);
