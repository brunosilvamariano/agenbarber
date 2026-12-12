import test from "node:test";
import assert from "node:assert/strict";
import {
  formatDocumentInput,
  formatPostalCodeInput,
  formatReais,
  parseReaisToCents,
} from "../src/lib/brazilian-formats.mjs";
import { activationProfile } from "../src/server/domain/payment-activation.mjs";

test("renda em reais preserva a unidade e os centavos entre entrada, conferência e API", () => {
  for (const [input, cents] of [
    ["300", 30000],
    ["300,50", 30050],
    ["300.50", 30050],
    ["1.000", 100000],
    ["5.000,00", 500000],
    ["R$ 1.500,25", 150025],
    ["0,01", 1],
    ["1000000000", 100000000000],
  ]) {
    assert.equal(parseReaisToCents(input), cents);
    assert.equal(parseReaisToCents(formatReais(input)), cents);
  }
  assert.equal(formatReais("300").replace(/\s/g, " "), "R$ 300,00");
  for (const invalid of [
    "-300",
    "1e3",
    "NaN",
    "Infinity",
    "1,234",
    "1,000.00",
    "1.50,25",
    "12,34,56",
    "",
  ])
    assert.equal(parseReaisToCents(invalid), null);
  const profile = {
    person_type: "individual",
    name: "Titular de Testes",
    email: "test@example.test",
    document: "529.982.247-25",
    phone: "(47) 99999-0011",
    income: "R$ 300,50",
    birthday: "12/05/1990",
    address: "Rua de Testes",
    address_number: "100",
    province: "Centro",
    postal_code: "89223-005",
  };
  const normalized = activationProfile(profile, true);
  assert.equal(normalized.income, "300.5");
  assert.equal(normalized.document, "52998224725");
  assert.equal(normalized.phone, "47999990011");
  assert.equal(normalized.postal_code, "89223005");
});

test("documento formatado preserva zeros, letras de CNPJ e dígitos incompletos", () => {
  assert.equal(formatDocumentInput("01234567890"), "012.345.678-90");
  assert.equal(formatDocumentInput("529.982.247-25"), "529.982.247-25");
  assert.equal(formatDocumentInput("12345"), "123.45");
  assert.equal(formatDocumentInput(""), "");
  assert.equal(
    formatDocumentInput("12abc34501de35", "cnpj"),
    "12.ABC.345/01DE-35",
  );
  assert.equal(
    formatDocumentInput("12345678000195", "cnpj"),
    "12.345.678/0001-95",
  );
  assert.equal(formatPostalCodeInput("89223005"), "89223-005");
});
