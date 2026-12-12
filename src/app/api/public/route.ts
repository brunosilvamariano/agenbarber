import { endpoint } from "@/server/http/endpoint.mjs";
import { needsSetup } from "@/server/services/accounts.mjs";
import { MONTHLY_PRICE } from "@/server/services/subscriptions.mjs";
export const dynamic = "force-dynamic";
export const GET = endpoint(async () => ({
  needsSetup: await needsSetup(),
  monthlyPrice: MONTHLY_PRICE,
}));
