import { endpoint } from "@/server/http/endpoint.mjs";
import { publicLogo } from "@/server/services/public-booking.mjs";
export const GET = endpoint(
  async ({ params }: { params: { slug: string } }) =>
    await publicLogo(params.slug),
);
