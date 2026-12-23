import assert from "node:assert/strict";
import { test } from "node:test";
import { cachedTranslate } from "../helpers/cached-translate.js";

test("a translation rate limit preserves source labels and previously cached translations", async () => {
  const translated = async () => Response.json([[["Title"]]]);
  const limited = async () => new Response(null, { status: 429 });
  const unexpected = () => assert.fail("No further requests should be sent after a 429");

  assert.equal(await cachedTranslate("Titel", "nl", "en", translated), "Title");
  assert.equal(await cachedTranslate("Materiaal", "nl", "en", limited), "Materiaal");
  assert.equal(await cachedTranslate("Datering", "nl", "en", unexpected), "Datering");
  assert.equal(await cachedTranslate("Titel", "nl", "en", unexpected), "Title");
});

test("Delft metadata labels are available offline", async () => {
  const offline = () => assert.fail("Expected a pinned metadata label");
  for (const [label, expected] of [
    ["Chemische formule", "Chemical formula"],
    ["Nickel-Strunz classificatie", "Nickel-Strunz classification"],
    ["Nickel-Strunz classificaties", "Nickel-Strunz classifications"],
  ]) {
    assert.equal(await cachedTranslate(label, "nl", "en", offline), expected);
  }
});
