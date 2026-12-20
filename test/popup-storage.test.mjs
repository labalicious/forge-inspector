import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {describe, it} from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const {tokenStorageAction, handleTokenStorage} = require("../addon/storage-reload.js");

const myDomainHost = "example.my.salesforce.com";
const tokenKey = myDomainHost + "_access__token";

describe("tokenStorageAction", () => {
  it("same org with no typed text reloads", () => {
    assert.equal(tokenStorageAction(tokenKey, "new-token", myDomainHost, false), "reload");
  });
  it("same org with typed text swaps the token in without a reload", () => {
    assert.equal(tokenStorageAction(tokenKey, "new-token", myDomainHost, true), "swap");
  });
  it("another org's token is ignored, typed text or not", () => {
    assert.equal(tokenStorageAction("other.my.salesforce.com_access__token", "new-token", myDomainHost, false), "ignore");
    assert.equal(tokenStorageAction("other.my.salesforce.com_access__token", "new-token", myDomainHost, true), "ignore");
  });
  it("an empty value is ignored", () => {
    assert.equal(tokenStorageAction(tokenKey, "", myDomainHost, false), "ignore");
    assert.equal(tokenStorageAction(tokenKey, null, myDomainHost, false), "ignore");
  });
  it("an unrelated key is ignored", () => {
    assert.equal(tokenStorageAction(myDomainHost + "_clientId", "saved-client-id", myDomainHost, false), "ignore");
    assert.equal(tokenStorageAction("showExternalClientAppBanner", "true", myDomainHost, false), "ignore");
  });
  it("matches only the normalized host the token is stored under", () => {
    // The token is stored under getMyDomain(sfHost); a raw Lightning host would never match.
    assert.equal(tokenStorageAction(tokenKey, "new-token", "example.lightning.force.com", false), "ignore");
  });
});

function fakePopup({bannerShown}) {
  let classes = {invalidTokenBanner: new Set(bannerShown ? [] : ["hide"]), mainTabs: new Set(bannerShown ? ["mask"] : [])};
  let input = {value: "Ada Love"};
  let doc = {
    getElementById: id => classes[id] && {classList: {add: c => classes[id].add(c), remove: c => classes[id].delete(c)}}
  };
  let calls = {reload: 0, notifyParent: 0};
  return {
    classes,
    input,
    doc,
    calls,
    opts: extra => ({
      myDomainHost,
      hasTypedText: input.value !== "",
      doc,
      wizardShown: false,
      reload: () => calls.reload++,
      notifyParent: () => calls.notifyParent++,
      ...extra
    })
  };
}

describe("handleTokenStorage, token expired during a search", () => {
  it("same org, typed text: text kept, new token used, expired banner and mask cleared, no reload", () => {
    let conn = {sessionId: "expired-token"};
    let p = fakePopup({bannerShown: true});
    let action = handleTokenStorage(tokenKey, "new-token", p.opts({conn}));
    assert.equal(action, "swap");
    assert.equal(conn.sessionId, "new-token");
    assert.equal(p.input.value, "Ada Love");
    assert.equal(p.calls.reload, 0);
    assert.ok(p.classes.invalidTokenBanner.has("hide"));
    assert.ok(!p.classes.mainTabs.has("mask"));
    assert.equal(p.calls.notifyParent, 1);
  });
  it("same org, no typed text: reloads as master does", () => {
    let conn = {sessionId: "expired-token"};
    let p = fakePopup({bannerShown: true});
    p.input.value = "";
    assert.equal(handleTokenStorage(tokenKey, "new-token", p.opts({conn})), "reload");
    assert.equal(p.calls.reload, 1);
  });
  it("another org's token: nothing changes", () => {
    let conn = {sessionId: "expired-token"};
    let p = fakePopup({bannerShown: true});
    assert.equal(handleTokenStorage("other.my.salesforce.com_access__token", "new-token", p.opts({conn})), "ignore");
    assert.equal(conn.sessionId, "expired-token");
    assert.equal(p.calls.reload, 0);
    assert.ok(!p.classes.invalidTokenBanner.has("hide"));
  });
  it("leaves the banner alone while it shows the secure-app wizard", () => {
    let conn = {sessionId: "old-token"};
    let p = fakePopup({bannerShown: true});
    handleTokenStorage(tokenKey, "new-token", p.opts({conn, wizardShown: true}));
    assert.equal(conn.sessionId, "new-token");
    assert.ok(!p.classes.invalidTokenBanner.has("hide"));
    assert.equal(p.calls.notifyParent, 0);
  });
});

describe("popup.js wiring", () => {
  it("passes the normalized host (getMyDomain) and the live connection", () => {
    let src = readFileSync(new URL("../addon/popup.js", import.meta.url), "utf8");
    assert.match(src, /myDomainHost: getMyDomain\(this\.props\.sfHost\)/);
    assert.match(src, /conn: sfConn,/);
  });
});
