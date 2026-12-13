export const paymentMethods = [
  { value: "PIX_MANUAL", label: "Pix antecipado · enviar comprovante" },
  { value: "PIX_AT_SHOP", label: "Pix na barbearia" },
  { value: "CARD_AT_SHOP", label: "Cartão na maquininha · presencial" },
  { value: "CASH", label: "Dinheiro na barbearia" },
];
export const paymentMethodLabels = Object.fromEntries([
  ...paymentMethods.map(({ value, label }) => [value, label]),
  ["AT_SHOP", "Pagar na barbearia"],
  ["PIX", "Pix online · histórico"],
  ["CREDIT_CARD", "Cartão online · histórico"],
]);
export function displayPixKey(type, key) {
  if (type === "CPF")
    return key.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, "$1.$2.$3-$4");
  if (type === "CNPJ")
    return key.replace(/^(.{2})(.{3})(.{3})(.{4})(.{2})$/, "$1.$2.$3/$4-$5");
  if (type === "PHONE")
    return key.replace(/^(\d{2})(\d{5})(\d{4})$/, "($1) $2-$3");
  return key;
}
