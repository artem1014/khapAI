import { bootstrap } from "./bootstrap.js";

async function main(): Promise<void> {
  const app = await bootstrap();

  const shutdown = (signal: NodeJS.Signals): void => {
    app.logger.info({ signal }, "shutdown signal received");
    app
      .stop()
      .catch((error: unknown) => {
        app.logger.error({ err: error }, "stop failed");
      })
      .finally(() => {
        process.exit(0);
      });
  };

  process.once("SIGINT", shutdown);
  process.once("SIGTERM", shutdown);

  await app.start();
}

main().catch((error: unknown) => {
  const message =
    error instanceof Error ? error.message : String(error);
  process.stderr.write(
    `${JSON.stringify({ level: "fatal", msg: "bootstrap failed", error: message })}\n`,
  );
  process.exit(1);
});
