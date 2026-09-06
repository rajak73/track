/**
 * Next.js startup hook.
 *
 * Configuration is validated once, in the server runtime only, before any request is served.
 * A forbidden combination (demo data in production, live payment keys outside production,
 * local disk storage in staging) stops the boot instead of surfacing as a strange bug later.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { assertBootConfig, describeConfig } = await import("@growthos/shared");
  const report = assertBootConfig();
  for (const warning of report.warnings) {
    console.warn(
      JSON.stringify({
        ts: new Date().toISOString(),
        level: "warn",
        service: "web",
        msg: "config warning",
        warning,
      }),
    );
  }
  console.log(
    JSON.stringify({
      ts: new Date().toISOString(),
      level: "info",
      service: "web",
      msg: "web starting",
      config: describeConfig(report),
    }),
  );
}
