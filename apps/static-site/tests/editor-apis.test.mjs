import assert from "node:assert/strict";
import { mkdtempSync, rmSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { GET } from "../src/app/api/box/route.ts";
import { POST } from "../src/app/api/page-blocks/route.ts";
import { hasSafeSlotPath } from "../src/app/api/page-blocks/slot-path.ts";

const encode = (path) => Buffer.from(path).toString("base64");
const homepage = encode("@locale/en/homepage.json");
const outside = encode("../outside.json");

function setEnvironment(value) {
  if (value === undefined) Reflect.deleteProperty(process.env, "NODE_ENV");
  else process.env.NODE_ENV = value;
}

test("editor routes reject every non-development environment before processing requests", async (t) => {
  const previous = process.env.NODE_ENV;
  t.after(() => setEnvironment(previous));

  for (const env of ["production", "test", "preview", undefined]) {
    setEnvironment(env);

    for (const body of [
      JSON.stringify({ type: "get-slot", slotId: homepage }),
      JSON.stringify({ type: "get-slot", slotId: outside }),
      JSON.stringify({ type: "update-slot" }),
      JSON.stringify({ type: "delete-slot" }),
      "invalid JSON",
    ]) {
      const request = new Request("http://localhost/api/page-blocks", { method: "POST", body });
      const response = await POST(request);
      assert.equal(response.status, 404);
      assert.equal(await response.text(), "");
      assert.equal(request.bodyUsed, false);
    }

    const response = await GET(new Request("http://localhost/api/box?type=publication"));
    assert.equal(response.status, 404);
    assert.equal(await response.text(), "");
  }
});

test("local editor confines slot IDs, inner slots and new files to the slots directory", (t) => {
  const root = mkdtempSync(join(tmpdir(), "editor-slots-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  symlinkSync("..", join(root, "link"), "dir");
  const allowed = (body) => hasSafeSlotPath(root, body);

  assert.ok(allowed({ type: "get-slot", slotId: homepage }));
  assert.ok(allowed({ type: "update-block", slotId: "gridItems", parent: { slotId: homepage } }));
  assert.ok(!allowed({ type: "update-block", slotId: "gridItems", parent: { slotId: outside } }));
  for (const path of ["../outside.json", "/outside.json", "..\\outside.json", "link/file.json", "file.txt"]) {
    for (const type of ["get-slot", "update-slot", "delete-slot"]) {
      assert.ok(!allowed({ type, slotId: encode(path) }));
    }
  }

  const slot = { type: "create-slot", slot: "homepage", matches: [{ type: "exact", id: "locale", value: "en" }] };
  assert.ok(allowed(slot));
  assert.ok(!allowed({ ...slot, slot: "../outside" }));
  assert.ok(!allowed({ ...slot, matches: [{ type: "exact", id: "locale", value: "../../outside" }] }));
});
