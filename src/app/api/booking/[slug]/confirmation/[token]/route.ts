import { endpoint } from "@/server/http/endpoint.mjs";
import { publicReceipt } from "@/server/services/public-booking.mjs";
export const GET = endpoint(
  async ({ params }: { params: { slug: string; token: string } }) =>
    await publicReceipt(params.slug, params.token),
);
