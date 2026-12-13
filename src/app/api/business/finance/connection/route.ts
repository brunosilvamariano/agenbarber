import { onlinePaymentsPaused } from "@/server/domain/manual-mode.mjs";
import { endpoint } from "@/server/http/endpoint.mjs";
export const PUT = endpoint(async () => onlinePaymentsPaused(), {
  auth: true,
  role: "owner",
});
