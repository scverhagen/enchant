import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { checkForUpdate, selectUpdate, downloadInstaller, verifyInstaller } from "../src/core/updates.mjs";

const name = "Enchant-Bedrock-Setup-0.10.0.exe";
const bytes = Buffer.from("sample");
const asset = {
  name, size: bytes.length,
  digest: "sha256:" + createHash("sha256").update(bytes).digest("hex"),
  browser_download_url: "https://github.com/scverhagen/enchant/releases/download/v0.10.0/" + name
};
const release = { tag_name: "v0.10.0", assets: [asset] };

test("only newer stable releases from this repository with verifiable assets are offered", async () => {
  const update = await checkForUpdate("0.9.9", async url => {
    assert.equal(url, "https://api.github.com/repos/scverhagen/enchant/releases/latest");
    return Response.json(release);
  });
  assert.equal(update.version, "0.10.0");
  for (const current of ["0.10.0","0.10.1","1.0.0"]) assert.equal(selectUpdate(current,release),null);
  for (const change of [{draft:true},{prerelease:true},{tag_name:"v0.10.0-beta"}]) {
    assert.equal(selectUpdate("0.4.0",{...release,...change}),null);
  }
  for (const change of [{digest:null},{size:0},{browser_download_url:"https://example.org/setup.exe"}]) {
    assert.throws(() => selectUpdate("0.4.0",{...release,assets:[{...asset,...change}]}),/verifiable/);
  }
  await assert.rejects(checkForUpdate("0.4.0",async () => new Response("",{status:403})),/GitHub/);
});

test("download rejects corrupt or truncated files and detects changes before launch", async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(),"update-test-"));
  t.after(() => fs.rm(dir,{recursive:true,force:true}));
  const update = selectUpdate("0.4.0",release);
  const response = body => async url => ({ status:200, url, body:new Response(body).body });
  for (const bad of ["short","broken","oversized"]) {
    await assert.rejects(downloadInstaller(update,dir,()=>{},response(bad)));
    assert.deepEqual(await fs.readdir(dir),[]);
  }
  const events = [];
  const file = await downloadInstaller(update,dir,n=>events.push(n),response(bytes));
  assert.equal(events.at(-1),100);
  await verifyInstaller(file,update);
  await fs.writeFile(file,"broken");
  await assert.rejects(verifyInstaller(file,update),/verification/);
});
