import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import vm from "node:vm";
import {describe, it} from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const {AI_ENDPOINTS, isAllowedAIEndpoint} = require("../addon/ai-endpoints.js");

describe("isAllowedAIEndpoint", () => {
  it("allows the OpenAI chat completions URL", () => {
    assert.equal(isAllowedAIEndpoint("https://api.openai.com/v1/chat/completions"), true);
  });
  it("allows the Mistral chat completions URL", () => {
    assert.equal(isAllowedAIEndpoint("https://api.mistral.ai/v1/chat/completions"), true);
  });
  it("allows the Anthropic messages URL", () => {
    assert.equal(isAllowedAIEndpoint("https://api.anthropic.com/v1/messages"), true);
  });
  it("refuses a lookalike host", () => {
    assert.equal(isAllowedAIEndpoint("https://api.openai.com.evil.example/v1/chat/completions"), false);
  });
  it("refuses http://", () => {
    assert.equal(isAllowedAIEndpoint("http://api.openai.com/v1/chat/completions"), false);
  });
  it("refuses a different path", () => {
    assert.equal(isAllowedAIEndpoint("https://api.openai.com/v1/models"), false);
  });
  it("refuses an empty value", () => {
    assert.equal(isAllowedAIEndpoint(""), false);
    assert.equal(isAllowedAIEndpoint(undefined), false);
  });
});

describe("allow-list matches the AI assistant", () => {
  it("uses the same three URLs the assistant sends", () => {
    assert.equal(AI_ENDPOINTS.openai, "https://api.openai.com/v1/chat/completions");
    assert.equal(AI_ENDPOINTS.mistral, "https://api.mistral.ai/v1/chat/completions");
    assert.equal(AI_ENDPOINTS.anthropic, "https://api.anthropic.com/v1/messages");
    let src = readFileSync(new URL("../addon/ai-assistant.js", import.meta.url), "utf8");
    assert.match(src, /endpoint: self\.AI_ENDPOINTS\.openai/);
    assert.match(src, /endpoint: self\.AI_ENDPOINTS\.mistral/);
    assert.match(src, /endpoint: self\.AI_ENDPOINTS\.anthropic/);
  });
  it("background.js refuses a disallowed endpoint before fetch", () => {
    let src = readFileSync(new URL("../addon/background.js", import.meta.url), "utf8");
    let refuseAt = src.indexOf("!self.isAllowedAIEndpoint(endpoint)");
    let fetchAt = src.indexOf("fetch(endpoint,");
    assert.ok(refuseAt >= 0);
    assert.ok(fetchAt > refuseAt);
  });
});

// Runs the real background.js in a sandbox the way each browser loads it.
function loadBackground({chromeWorker}) {
  let dir = new URL("../addon/", import.meta.url);
  let read = name => readFileSync(new URL(name, dir), "utf8");
  let listeners = [];
  let fetched = [];
  let imported = [];
  let inits = [];
  let ctx = {
    console,
    chrome: {
      runtime: {onMessage: {addListener: fn => listeners.push(fn)}},
      commands: {onCommand: {addListener() {}}},
      tabs: {query() {}, reload() {}},
    },
    fetch: (url, init) => {
      fetched.push(url);
      inits.push(init);
      return Promise.resolve({ok: true, json: () => Promise.resolve({ok: 1})});
    },
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  if (chromeWorker) {
    // Chrome: a classic service worker; background.js calls importScripts itself.
    ctx.importScripts = name => { imported.push(name); vm.runInContext(read(name), ctx); };
  } else {
    // Firefox: manifest-firefox.json lists ai-endpoints.js before background.js.
    vm.runInContext(read("ai-endpoints.js"), ctx);
  }
  vm.runInContext(read("background.js"), ctx);
  let send = endpoint => new Promise(resolve => {
    let keepOpen = listeners[0]({message: "callAIAPI", endpoint, body: {}, headers: {}}, {}, r => resolve(JSON.parse(JSON.stringify(r))));
    assert.equal(keepOpen, true);
  });
  return {send, fetched, imported, inits};
}

for (let chromeWorker of [true, false]) {
  describe(`background.js callAIAPI (${chromeWorker ? "Chrome service worker" : "Firefox background scripts"})`, () => {
    it("refuses an endpoint outside the allow-list without fetching", async () => {
      let bg = loadBackground({chromeWorker});
      for (let bad of ["https://api.openai.com.evil.example/v1/chat/completions", "https://evil.example/", ""]) {
        assert.deepEqual(await bg.send(bad), {success: false, error: "AI endpoint is not allowed"});
      }
      assert.equal(bg.fetched.length, 0);
    });
    it("calls each allowed endpoint", async () => {
      let bg = loadBackground({chromeWorker});
      for (let good of ["https://api.openai.com/v1/chat/completions", "https://api.mistral.ai/v1/chat/completions", "https://api.anthropic.com/v1/messages"]) {
        assert.equal((await bg.send(good)).success, true);
      }
      assert.equal(bg.fetched.length, 3);
      for (let init of bg.inits) {
        assert.equal(init.redirect, "error", "an allowed call must not follow a redirect to another host");
      }
      assert.deepEqual([...bg.imported], chromeWorker ? ["ai-endpoints.js"] : []);
    });
  });
}

describe("committed manifests", () => {
  it("addon/manifest.json matches manifest-chrome.json (README installs addon/ unbuilt)", () => {
    let read = name => JSON.parse(readFileSync(new URL(`../addon/${name}`, import.meta.url), "utf8"));
    assert.deepEqual(read("manifest.json"), read("manifest-chrome.json"));
  });
  it("Chrome runs background.js as a classic service worker, so importScripts works", () => {
    let manifest = JSON.parse(readFileSync(new URL("../addon/manifest-chrome.json", import.meta.url), "utf8"));
    assert.equal(manifest.background.service_worker, "background.js");
    assert.equal(manifest.background.type, undefined);
  });
});
