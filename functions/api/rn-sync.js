// RADIO WALL (Malik law 2026-12-08): ReverbNation/old songs are OFF the main site radio.
// Main radio = Grant Boy Records Suno 444 only. Old songs stay in Malik's library / DJ side.
// This endpoint used to copy ReverbNation songs onto the radio — permanently walled.
export async function onRequest() {
  return new Response(
    JSON.stringify({ walled: true, error: "Old/ReverbNation songs are walled off the main radio. Grant Boy Records Suno 444 only." }),
    { status: 410, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }
  );
}
