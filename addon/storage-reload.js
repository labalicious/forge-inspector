"use strict";

// Token keys are stored as sfHost + "_access__token" (inspector.js getSession).
// Reload only for this popup's org, and never while the person has typed text.
function shouldReloadForStorage(key, newValue, sfHost, hasTypedText) {
  if (!key || !newValue || !sfHost || hasTypedText) {
    return false;
  }
  if (key.indexOf(sfHost + "_") !== 0) {
    return false;
  }
  return key === sfHost + "_access__token";
}

if (typeof window !== "undefined") {
  window.shouldReloadForStorage = shouldReloadForStorage; // for unit tests
}
if (typeof module === "object" && module.exports) {
  module.exports = {shouldReloadForStorage};
}
