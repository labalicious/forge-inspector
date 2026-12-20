import {createRequire} from "node:module";
import {describe, it} from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const {shouldReloadForStorage} = require("../addon/storage-reload.js");

const sfHost = "example.my.salesforce.com";
const tokenKey = sfHost + "_access__token";

describe("shouldReloadForStorage", () => {
  it("same org with no typed text reloads", () => {
    assert.equal(shouldReloadForStorage(tokenKey, "new-token", sfHost, false), true);
  });

  it("same org with typed text does not", () => {
    assert.equal(shouldReloadForStorage(tokenKey, "new-token", sfHost, true), false);
  });

  it("another org's token does not", () => {
    assert.equal(shouldReloadForStorage("other.my.salesforce.com_access__token", "new-token", sfHost, false), false);
  });

  it("an empty newValue does not", () => {
    assert.equal(shouldReloadForStorage(tokenKey, "", sfHost, false), false);
    assert.equal(shouldReloadForStorage(tokenKey, null, sfHost, false), false);
  });

  it("an unrelated key does not", () => {
    assert.equal(shouldReloadForStorage(sfHost + "_clientId", "saved-client-id", sfHost, false), false);
    assert.equal(shouldReloadForStorage("showExternalClientAppBanner", "true", sfHost, false), false);
  });
});
