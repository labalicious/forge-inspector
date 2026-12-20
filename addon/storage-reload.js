"use strict";

// What the popup does when another tab stores a value in the shared extension localStorage.
// Token keys are stored as getMyDomain(sfHost) + "_access__token" (inspector.js getSession),
// so `myDomainHost` must be the popup's host after the same normalization.
//   "reload": a new token for this org and nothing typed: reload to restart every call with it.
//   "swap":   a new token for this org while text is typed: use it now without reloading.
//   "ignore": anything else (another org, an empty value, an unrelated key).
function tokenStorageAction(key, newValue, myDomainHost, hasTypedText) {
  if (!key || !newValue || !myDomainHost) {
    return "ignore";
  }
  if (key !== myDomainHost + "_access__token") {
    return "ignore";
  }
  return hasTypedText ? "swap" : "reload";
}

// Applies tokenStorageAction. On "swap" the connection takes the new token at once, and the
// expired-token banner and the mask over the tabs are cleared, so the next call uses the new
// token and the typed text stays. The banner is left alone while it shows the secure-app wizard.
function handleTokenStorage(key, newValue, {myDomainHost, hasTypedText, conn, doc, wizardShown, reload, notifyParent}) {
  let action = tokenStorageAction(key, newValue, myDomainHost, hasTypedText);
  if (action === "reload") {
    reload();
  } else if (action === "swap") {
    conn.sessionId = newValue;
    if (!wizardShown) {
      let banner = doc.getElementById("invalidTokenBanner");
      if (banner) { banner.classList.add("hide"); }
      let tabs = doc.getElementById("mainTabs");
      if (tabs) { tabs.classList.remove("mask"); }
      notifyParent();
    }
  }
  return action;
}

if (typeof window !== "undefined") {
  window.tokenStorageAction = tokenStorageAction; // for unit tests
  window.handleTokenStorage = handleTokenStorage;
}
if (typeof module === "object" && module.exports) {
  module.exports = {tokenStorageAction, handleTokenStorage};
}
