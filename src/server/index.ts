import { loadConfig } from "./config";
import { buildApp } from "./app";

async function main() {
  const config = loadConfig();
  const app = await buildApp(config);
  const close = async () => {
    await app.close();
    process.exit(0);
  };
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
  await app.listen({ port: config.port, host: config.host });
  console.log(`CK Product Maker em http://localhost:${config.port} (${app.ctx.db.dialect})`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
