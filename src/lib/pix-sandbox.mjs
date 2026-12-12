// Public fixture documented by Asaas; never a substitute for checking the holder.
export const sandboxPixLookup = Object.freeze({
  type: "PHONE",
  key: "47996515839",
  formatted: "(47) 99651-5839",
});
export const sandboxPixLookupNotice =
  "No ambiente de testes do Asaas, somente a chave celular (47) 99651-5839 está disponível para consulta. Sua chave real poderá ser conferida em produção.";

export function supportsSandboxPixLookup(type, input) {
  if (type !== sandboxPixLookup.type || typeof input !== "string") return false;
  const digits = input.replace(/\D/g, "");
  return (
    digits === sandboxPixLookup.key || digits === `55${sandboxPixLookup.key}`
  );
}
