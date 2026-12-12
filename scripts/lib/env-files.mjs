import { parseEnv } from "node:util";
export function renderEnvironment(template, values) {
  return template.replace(/^([A-Z][A-Z0-9_]*)=(.*)$/gm, (line, key) => {
    if (values[key] === undefined) return line;
    const value = String(values[key]);
    if (/[\r\n]/.test(value))
      throw new Error(`A variável ${key} deve ter uma única linha.`);
    return `${key}=${value.replace(/\$/g, "\\$")}`;
  });
}
export function parseEnvironment(text) {
  return parseEnv(text);
}
