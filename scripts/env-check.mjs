import { validateEnvironment } from "../src/server/config/environment.mjs";
const result = validateEnvironment(process.env, {
  production: process.env.NODE_ENV === "production",
});
if (!result.valid) {
  for (const error of result.errors) console.error(error);
  process.exitCode = 1;
} else
  console.log(
    `Variáveis de ${process.env.NODE_ENV} válidas. Nenhum valor privado foi exibido.`,
  );
