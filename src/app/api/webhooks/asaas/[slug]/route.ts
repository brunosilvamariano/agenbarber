import { receiveAsaasEvent } from "@/server/services/customer/payments.mjs";
import { HttpError } from "@/server/http/errors.mjs";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 100000)
      return Response.json(
        { error: "Notificação muito grande." },
        { status: 413 },
      );
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return Response.json({ error: "JSON inválido." }, { status: 400 });
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      return Response.json({ error: "Evento inválido." }, { status: 400 });
    const result = await receiveAsaasEvent(
      (await params).slug,
      request.headers.get("asaas-access-token"),
      body,
    );
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return Response.json(
      {
        error:
          error instanceof HttpError
            ? error.message
            : "Não foi possível conciliar a notificação.",
      },
      {
        status: error instanceof HttpError ? error.status : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
