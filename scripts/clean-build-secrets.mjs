import { existsSync, readdirSync, unlinkSync } from "node:fs";
import { resolve, sep } from "node:path";
const root = resolve(".next/standalone");
if (existsSync(root)) {
  const scan = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      const path = resolve(dir, entry.name);
      if (!path.startsWith(root + sep))
        throw Error("Arquivo fora do diretório de compilação.");
      if (entry.isDirectory()) scan(path);
      else if (entry.name === ".env" || entry.name.startsWith(".env."))
        unlinkSync(path);
    }
  };
  scan(root);
}
console.log(
  "Artefato de produção verificado: arquivos .env removidos do pacote standalone.",
);
