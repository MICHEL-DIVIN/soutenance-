export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { demarrerOrdonnanceur } = await import("./lib/server/planificateur");
    demarrerOrdonnanceur();
  }
}
