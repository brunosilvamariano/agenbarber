import { requireCustomer } from "@/server/auth/customer-session.mjs";
import { endpoint } from "@/server/http/endpoint.mjs";
import {
  publicCatalog,
  createPublicBooking,
} from "@/server/services/public-booking.mjs";
type Context = {
  params: { slug: string };
  body: Record<string, unknown>;
  request: Request;
};
export const dynamic = "force-dynamic";
export const GET = endpoint(
  async ({ params }: Context) => await publicCatalog(params.slug),
);
export const POST = endpoint(
  async ({ params, body, request }: Context) =>
    await createPublicBooking(
      params.slug,
      body,
      await requireCustomer(request, params.slug),
    ),
);
