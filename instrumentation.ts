/** Runs once per server instance, before it serves requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { publishAppVersion } = await import("@/lib/server/app-version");
  await publishAppVersion();
}
