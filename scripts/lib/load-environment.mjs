import nextEnv from "@next/env";
export function loadEnvironment(mode) {
  if (!["development", "production", "test"].includes(mode))
    throw new Error("Ambiente inválido. Use development, production ou test.");
  process.env.NODE_ENV = mode;
  let failed = false;
  const result = nextEnv.loadEnvConfig(
    process.cwd(),
    mode === "development",
    {
      info() {},
      error() {
        failed = true;
      },
    },
    true,
  );
  if (failed)
    throw new Error(
      "Não foi possível carregar os arquivos de ambiente. Confira a sintaxe sem compartilhar os valores privados.",
    );
  return {
    files: result.loadedEnvFiles.map((file) => file.path),
    values: result.parsedEnv || {},
  };
}
