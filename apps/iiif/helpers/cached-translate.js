// Keep the current Delft metadata labels stable across preview builds.
// Unfamiliar labels still use the normal lookup and rate-limit handling.
const cache = {
  "nl-en-Chemische formule": "Chemical formula",
  "nl-en-Nickel-Strunz classificatie": "Nickel-Strunz classification",
  "nl-en-Nickel-Strunz classificaties": "Nickel-Strunz classifications",
};
// The build runs in a fresh process. Stop sending new requests after a 429,
// but keep serving translations already obtained during this build.
let rateLimited = false;
export async function cachedTranslate(
  _text,
  from,
  to,
  request = globalThis.fetch,
) {
  const text = _text.trim();
  const key = `${from}-${to}-${text}`;
  if (cache[key]) {
    return cache[key];
  }
  if (rateLimited) return text;
  const url = new URL("https://translate.googleapis.com/translate_a/single");
  url.search = new URLSearchParams({
    client: "gtx",
    sl: from,
    tl: to,
    dt: "t",
    q: text,
  }).toString();
  const response = await request(url);
  if (response.status === 429) {
    if (!rateLimited) console.warn("Translation rate limit reached. Keeping original metadata labels for this build.");
    rateLimited = true;
    return text;
  }
  if (!response.ok) {
    throw new Error(`Translation request failed (${response.status})`);
  }
  const json = await response.json();
  const result = json?.[0]
    ?.map((part) => part?.[0])
    .filter(Boolean)
    .join("");
  if (!result) {
    throw new Error("Translation not found");
  }
  cache[key] = result;
  return result;
}
