import { endpoint } from "@/server/http/endpoint.mjs";
import type { EndpointContext } from "@/server/http/context";
import { ownerReconcileCharge } from "@/server/services/customer/overview.mjs";
import { cancelShopCharge } from "@/server/services/customer/payments.mjs";
export const POST = endpoint(
  async ({ user, params }: EndpointContext) =>
    await ownerReconcileCharge(user, params.id),
  { auth: true, role: "owner" },
);
export const DELETE = endpoint(
  async ({ user, params }: EndpointContext) =>
    await cancelShopCharge(user, params.id),
  { auth: true, role: "owner" },
);
