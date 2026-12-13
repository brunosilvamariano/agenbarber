import { fail } from "../http/errors.mjs";
// New sales use the manual workflow. Existing provider callbacks and history remain valid.
export function onlinePaymentsPaused() {
  fail(
    409,
    "Os pagamentos estão no modo manual. Cadastre seu Pix em Recebimentos e confirme os recebimentos diretamente com seus clientes.",
  );
}
