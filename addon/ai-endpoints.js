"use strict";

// Exact URLs the background page may call for the AI assistant.
// addon/ai-assistant.js reads the same object, so the allow-list has one source.
const AI_ENDPOINTS = {
  openai: "https://api.openai.com/v1/chat/completions",
  mistral: "https://api.mistral.ai/v1/chat/completions",
  anthropic: "https://api.anthropic.com/v1/messages"
};

function isAllowedAIEndpoint(endpoint) {
  return endpoint === AI_ENDPOINTS.openai
    || endpoint === AI_ENDPOINTS.mistral
    || endpoint === AI_ENDPOINTS.anthropic;
}

if (typeof self !== "undefined") {
  self.AI_ENDPOINTS = AI_ENDPOINTS;
  self.isAllowedAIEndpoint = isAllowedAIEndpoint;
}
if (typeof module === "object" && module.exports) {
  module.exports = {AI_ENDPOINTS, isAllowedAIEndpoint};
}
