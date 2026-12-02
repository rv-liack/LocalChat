import { buildApp } from "./app.js";
import { loadConfig, securityWarning } from "./config.js";

const config = loadConfig();
const app = await buildApp(config);

const warning = securityWarning(config);
if (warning) app.log.warn(warning);

try {
  await app.listen({ host: config.host, port: config.port });
  app.log.info(`Colector LocalChat escuchando en http://${config.host}:${config.port} · datos en ${config.dataDir}`);
} catch (error: unknown) {
  app.log.error(error, "No se pudo arrancar el colector");
  process.exit(1);
}

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    void app.close().then(() => process.exit(0));
  });
}
