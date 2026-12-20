import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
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
    let refuseAt = src.indexOf("if (!self.isAllowedAIEndpoint(endpoint))");
    let fetchAt = src.indexOf("fetch(endpoint,");
    assert.ok(refuseAt >= 0);
    assert.ok(fetchAt > refuseAt);
  });
});
