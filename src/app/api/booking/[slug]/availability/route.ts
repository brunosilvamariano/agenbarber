import { getCustomer } from "@/server/auth/customer-session.mjs";
import { endpoint } from "@/server/http/endpoint.mjs";
import { publicAvailability } from "@/server/services/public-booking.mjs";
export const GET = endpoint(
  async ({ params, request }: { params: { slug: string }; request: Request }) =>
    await publicAvailability(
      params.slug,
      Object.fromEntries(new URL(request.url).searchParams),
      await getCustomer(request, params.slug),
    ),
);
