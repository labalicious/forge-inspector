# Network and permissions

This page is for a store reviewer and for a customer. It lists every network call Forge Inspector makes, and every permission the Chrome and Firefox builds ask for.

Forge Inspector is a browser extension from The Forge Labs. It is an MIT fork of Salesforce Inspector Reloaded. It talks to your Salesforce org with your own session or OAuth token. It does not send data to a Forge Labs server.

There is no `addon/manifest-template.json` in this repository. The source manifests are `addon/manifest-chrome.json` and `addon/manifest-firefox.json`. `scripts/dev-build.js` copies one of those to `addon/manifest.json`. `scripts/release-build.js` does the same, then copies `addon/` into `target/`. After `npm run chrome-release-build` and `npm run firefox-release-build`, the built manifests matched the source manifests. Neither build adds a permission. Neither manifest has optional permissions.

## How this audit was done

The audit started with `addon/ai-assistant.js` and `addon/background.js`. It then searched every file under `addon/` for `fetch(`, `XMLHttpRequest`, `new WebSocket`, `EventSource`, `navigator.sendBeacon`, `chrome.runtime.sendMessage` that leads to a fetch, `<script src>` or `<img src>` to an outside host, and iframe `src`.

It also ran `git grep -nE "https?://" addon/`. That command found **761** lines. Every line is in one of the two tables below, or in the appendix that lists every links-only hit.

- Network calls table: **10** of those grep lines, plus the background `fetch` that calls only an allow-listed AI endpoint.
- Links only (not called) table: **751** grep lines.

No code uses `new WebSocket`, `EventSource`, or `navigator.sendBeacon`. Streaming and Apex log polling use Salesforce CometD over REST to the user's org (`addon/streaming.js`, `addon/apex-runner.js`). HTML pages load React and other scripts from the extension package, not from an outside host. The popup iframe and the formula-editor iframe load extension pages (`addon/button.js:288`, `addon/formula-inline.js:169`). The test framework iframe is local and is stripped from release zips.

## Network calls

Most calls go to your own Salesforce org. Four hosts are outside that org.

| Destination | Endpoint | File:line | What is sent | When | Can it be switched off? |
|---|---|---|---|---|---|
| User's own org | `https://<org-host>/...` on the instance host and on Salesforce hosts such as `*.salesforce.com`, `*.force.com`, `*.lightning.force.com`, `*.visual.force.com`, `*.vf.force.com`, `*.salesforce-setup.com`, `*.cloudforce.com`, `*.visualforce.com`, `*.builder.salesforce-experience.com`, China hosts `*.sfcrmapps.cn` and `*.sfcrmproducts.cn`, military hosts `*.salesforce.mil`, `*.force.mil`, `*.cloudforce.mil`, `*.visualforce.mil`, `*.crmforce.mil`, and Microsoft Defender proxy hosts `*.force.com.mcas.ms` and `*.lightning.force.com.mcas.ms` | REST: `addon/inspector.js:147` and `addon/inspector.js:151`. SOAP: `addon/inspector.js:345`. OAuth: `addon/inspector.js:22`, `addon/inspector.js:40`, `addon/inspector.js:76`. Apex test list: `addon/apex-code.js:268`. Agentforce: `callAgentForce` in `addon/ai-assistant.js`. Cookie session: `findSfHost` in `addon/background.js` and `addon/inspector.js:135`. | REST and SOAP send `Authorization: Bearer <session or OAuth token>` or `X-SFDC-Session`. Bodies are the query, record, metadata, Apex, or API request the tool needs. OAuth sends the client id, PKCE verifier, and authorization code to the org. The first session of an org also queries `Organization` for sandbox and instance name (`addon/inspector.js:119`). Data Transfer talks to a second org you are logged in to, still with that org's session. Login-as in a private window puts the session id in a frontdoor URL on the same org (`addon/popup.js:2229`). | After you open a tool, or after you use a feature on a Salesforce page. The content script asks the background page for the session when it finds a Salesforce page (`addon/button.js:18`). Org API work then runs for that tool. | You can stop using the tool, or remove the extension. There is no setting that turns off org API calls while a tool is open. OAuth starts only when a client id is stored for that org. |
| Salesforce status | `https://api.status.salesforce.com/v1/instances/<InstanceName>/status` | `addon/popup.js:2031` | A GET request. The path contains the org instance name, such as `NA45`. No session id, token, query, or record is sent. The browser still sends normal request headers, including your IP address, to Salesforce. | When you open the Org tab of the popup, if this tab session has not already stored the result in `sessionStorage` under `<sfHost>_instanceStatus`. The default popup tab is Objects, not Org (`addon/popup.js:995`). | There is no setting. Do not open the Org tab if you do not want this call. The result is reused for the rest of the browser tab session. |
| OpenAI | `https://api.openai.com/v1/chat/completions` | Endpoint: `AI_ENDPOINTS.openai` in `addon/ai-endpoints.js`. Assistant reads it: the `AIAssistant` constructor in `addon/ai-assistant.js`. Page asks background: `callOpenAICompatibleAPI` in `addon/ai-assistant.js`. Background allow-list check: the `"callAIAPI"` message handler in `addon/background.js`. Background fetch: the `"callAIAPI"` message handler in `addon/background.js`. | POST JSON. Headers: `Content-Type: application/json` and `Authorization: Bearer <your OpenAI API key>`. Body: `model` (`gpt-4o-mini`), `messages` (system prompt plus user prompt), `temperature`, `max_tokens`. The prompt can include your description, current SOQL, Apex, or formula, object and field names and labels, custom-object metadata, Apex class bodies you mentioned, and full Flow metadata when you analyze a flow. No Salesforce session id is sent. | Only when you click Generate or Analyze, OpenAI is selected, and an API key is saved. | Yes. Default AI Provider is empty (`addon/options.js:806`). Clear the provider, or clear the OpenAI API key. The AI buttons then refuse to call. |
| Mistral | `https://api.mistral.ai/v1/chat/completions` | Endpoint: `AI_ENDPOINTS.mistral` in `addon/ai-endpoints.js`. Assistant reads it: the `AIAssistant` constructor in `addon/ai-assistant.js`. Same send path as OpenAI. | Same shape as OpenAI, with model `mistral-small` and your Mistral API key. The prompt can include the same org metadata, query, code, or flow text. | Only when you click Generate or Analyze, Mistral is selected, and an API key is saved. | Yes. Same Options control. Default is off. |
| Anthropic | `https://api.anthropic.com/v1/messages` | Endpoint: `AI_ENDPOINTS.anthropic` in `addon/ai-endpoints.js`. Assistant reads it: the `AIAssistant` constructor in `addon/ai-assistant.js`. Page asks background: `callAnthropicAPI` in `addon/ai-assistant.js`. Background allow-list check: the `"callAIAPI"` message handler in `addon/background.js`. Background fetch: the `"callAIAPI"` message handler in `addon/background.js`. | POST JSON. Headers: `Content-Type: application/json`, `x-api-key: <your Anthropic API key>`, `anthropic-version: 2023-06-01`. Body: `model` (`claude-3-5-sonnet-20241022`), `max_tokens`, `system`, `messages`. The prompt can include the same org metadata, query, code, or flow text. | Only when you click Generate or Analyze, Anthropic is selected, and an API key is saved. | Yes. Same Options control. Default is off. |

Agentforce is an AI provider too. It calls your org at `/services/data/v<apiVersion>/einstein/prompt-templates/<name>/generations` (`callAgentForce` in `addon/ai-assistant.js`). That stays on the user's own org row. It runs only when you choose Agentforce, save a prompt template name, and click Generate or Analyze.

REST calls to the org set `Sforce-Call-Options: client=SalesforceInspectorAdvanced` (`addon/inspector.js:156`). SOAP calls set `CallOptions: client:SalesforceInspectorAdvanced` (`addon/inspector.js:349`). Those two lines are the only places that set that client name.

### User-chosen hosts

If you set a custom favicon to an image URL that starts with `http`, the Salesforce page and the extension's own pages load that image as their tab icon (`addon/button.js:59` and `addon/button.js:66`). The default favicon is a local SVG. This call happens only after you save such a URL.

Custom links you add in Options are links you click. The extension does not fetch them.

### What the AI prompt can contain

Data Export sends the description, up to 50 object names and labels, the current query, and custom object and field metadata gathered for the prompt (`addon/data-export.js:2337`, `buildRAGContext` in `addon/ai-assistant.js`). Apex Runner sends the description, the current script, mentioned class bodies, and mentioned object fields (`addon/apex-runner.js:982`). Formula Helper sends the description, object name, up to 100 fields, and the current formula (`addon/formula-helper.js:557`). Flow analysis sends the flow label, API name, status, and full Flow metadata (`addon/popup.js:1517`, `buildFlowDescriptionPrompt` in `addon/ai-assistant.js`).

The API keys stay in `localStorage` as `aiProvider_openai_apiKey`, `aiProvider_mistral_apiKey`, and `aiProvider_anthropic_apiKey`. They are sent only to the matching provider.

The background page calls only these three exact URLs (`AI_ENDPOINTS` in `addon/ai-endpoints.js`, the `"callAIAPI"` message handler in `addon/background.js`):

- `https://api.openai.com/v1/chat/completions`
- `https://api.mistral.ai/v1/chat/completions`
- `https://api.anthropic.com/v1/messages`

Any other `endpoint` on a `callAIAPI` message is refused before `fetch`, and the page receives `{success: false, error: "AI endpoint is not allowed"}`. The allowed call is sent with `redirect: "error"`, so a redirect to any other address fails instead of being followed. Firefox loads `addon/ai-endpoints.js` before `addon/background.js` (`background.scripts` in `addon/manifest-firefox.json`). Chrome runs `addon/background.js` as a classic service worker (`background.service_worker` in `addon/manifest-chrome.json`), and that file loads `ai-endpoints.js` with `importScripts` (the `importScripts` call at the top in `addon/background.js`). A service worker may not use `import()`, so the manifest does not declare `"type": "module"`.

## Links only (not called)

These grep hits are not network calls by the extension. The appendix lists every one of the 751 lines.

| Kind | Hits | Why it is not a call |
|---|---|---|
| Documentation links the user can click | 195 | `addon/links.js` and a few help links. The browser opens them only if the user clicks. |
| Manifest Salesforce host patterns | 137 | Host permissions, content-script matches, and web-accessible matches in `addon/manifest-chrome.json`, `addon/manifest-firefox.json`, and `addon/manifest.json`. |
| Namespace URIs | 122 | SVG, SOAP, XML Schema, and Metadata namespaces such as `http://www.w3.org/2000/svg` and `http://soap.sforce.com/2006/04/metadata`. |
| Vendored React text | 119 | Comments and error strings in `addon/react.js` and `addon/react-dom.js` (and the minified copies). React is loaded from a local file. |
| Links and constructed URLs on the user's org | 70 | Setup links, record links, and similar strings. They open the org when clicked. They are not third-party calls. |
| Unit-test fixture URLs | 53 | `addon/popup-test.js`. Tests are stripped from the release zip. |
| Flame-chart comments | 11 | Vendored library comments. |
| Manifest AI host permissions | 9 | `api.openai.com`, `api.mistral.ai`, `api.anthropic.com` in the three manifests. The permission is not itself a request. |
| Other clickable links | 8 | GitHub, The Forge Labs contact page, and AI provider key pages. |
| Salesforce documentation comments | 5 | Comments that cite Salesforce docs. |
| Other comments | 4 | Developer comments. |
| React download notes | 4 | `addon/sources.txt` records unpkg.com URLs. Runtime loads local React files. |
| Background comments or `https://` checks | 2 | `addon/background.js`. |
| Salesforce status page links | 2 | `https://status.salesforce.com/instances/...` links on the Org tab. The fetch goes to `api.status.salesforce.com`, which is in the network table. |
| Salesforce documentation help fields | 2 | Help URLs that are not fetched unless clicked. |
| Flow test metadata | 2 | Sample URLs in `addon/testing/Hardcoded_Url.flow-meta.xml`. Tests are stripped from the release zip. |
| Cookie lookup URL | 1 | The `"getSession"` message handler in `addon/background.js` reads the `sid` cookie. It does not fetch that URL. |
| Explore API sample CSV | 1 | `https://ft.com/...` is sample text. It goes to the user's org only if the user runs that sample. |
| PKCE RFC comment | 1 | `addon/inspector.js:35`. |
| Placeholders and a dummy parse URL | 3 | `addon/options.js:1275`, `addon/org-launcher.html:15`, `addon/org-launcher.js:98`. |

## Permissions

No permission in the Chrome or Firefox build is unused. There are no optional permissions.

### Chrome (`addon/manifest-chrome.json`, same in `target/chrome/dist/addon/manifest.json`)

| Permission | Why it is needed | Used at |
|---|---|---|
| `cookies` | Read the Salesforce `sid` cookie so the tools can call the org as the logged-in user. | `findSfHost` in `addon/background.js`, the `"getSessionHosts"` message handler in `addon/background.js`, the `"getSession"` message handler in `addon/background.js` |
| `storage` | Save the org launcher list, the formula-editor toggle, and the metadata cache in `chrome.storage.local`. | `addon/org-launcher.js:33`, `addon/formula-inline.js:26`, `addon/cache.js:33` |

### Firefox (`addon/manifest-firefox.json`, same in `target/firefox/dist/manifest.json`)

| Permission | Why it is needed | Used at |
|---|---|---|
| `cookies` | Same Salesforce `sid` cookie read as Chrome. | `findSfHost` in `addon/background.js` |
| `storage` | Same `chrome.storage.local` use as Chrome. | `addon/org-launcher.js:33`, `addon/formula-inline.js:26`, `addon/cache.js:33` |
| `unlimitedStorage` | Lets the metadata cache grow past the default storage quota. | `addon/cache.js:40` writes describe and dependency data to `chrome.storage.local`. Chrome does not request this permission. |

### Host permissions (Chrome `host_permissions`; Firefox lists the same hosts in `permissions`)

| Host | Why it is needed | Used at |
|---|---|---|
| `https://*.salesforce.com/*` | Call the org API, read the session cookie, and run on Salesforce pages. | `addon/inspector.js:151`, `findSfHost` in `addon/background.js` |
| `https://*.force.com/*` | Lightning, Visualforce, and other Force.com hosts of the org. | `addon/inspector.js:151`, `findSfHost` in `addon/background.js` |
| `https://*.cloudforce.com/*` | Older Salesforce cloud hosts. | `findSfHost` in `addon/background.js` |
| `https://*.visualforce.com/*` | Visualforce pages of the org. | `addon/button.js:16`, `findSfHost` in `addon/background.js` |
| `https://*.sfcrmapps.cn/*` | Salesforce China hosts. | `findSfHost` in `addon/background.js` |
| `https://*.sfcrmproducts.cn/*` | Salesforce China product hosts. | `findSfHost` in `addon/background.js` |
| `https://*.salesforce.mil/*` | Salesforce military hosts. | `findSfHost` in `addon/background.js` |
| `https://*.force.mil/*` | Military Force.com hosts. Used for cookie lookup. Content scripts do not list this pattern; they list the Lightning and Visualforce military hosts. | `findSfHost` in `addon/background.js` |
| `https://*.cloudforce.mil/*` | Military cloud hosts. | `findSfHost` in `addon/background.js` |
| `https://*.visualforce.mil/*` | Military Visualforce hosts. | `findSfHost` in `addon/background.js` |
| `https://*.crmforce.mil/*` | Military CRM hosts. | `findSfHost` in `addon/background.js` |
| `https://*.force.com.mcas.ms/*` | Salesforce behind Microsoft Defender for Cloud Apps. | `findSfHost` in `addon/background.js` |
| `https://*.salesforce-setup.com/*` | Setup pages of the org. | `addon/button.js:16`, `findSfHost` in `addon/background.js` |
| `https://*.builder.salesforce-experience.com/*` | Experience Builder pages. | `addon/button.js:16` |
| `https://api.openai.com/*` | AI generation when you choose OpenAI and click Generate. | `AI_ENDPOINTS.openai` in `addon/ai-endpoints.js`, the `"callAIAPI"` message handler in `addon/background.js` |
| `https://api.mistral.ai/*` | AI generation when you choose Mistral and click Generate. | `AI_ENDPOINTS.mistral` in `addon/ai-endpoints.js`, the `"callAIAPI"` message handler in `addon/background.js` |
| `https://api.anthropic.com/*` | AI generation when you choose Anthropic and click Generate. | `AI_ENDPOINTS.anthropic` in `addon/ai-endpoints.js`, the `"callAIAPI"` message handler in `addon/background.js` |

`https://api.status.salesforce.com/*` is **not** in the manifest. The Org tab still requests that public status URL from the extension page (`addon/popup.js:2031`). The fetch works without a host permission because the status API answers CORS for any origin. Evidence:

```
curl -sI -H "Origin: chrome-extension://abc" https://api.status.salesforce.com/v1/instances/NA45/status
```

That HEAD request returns HTTP 405 (`Allow: GET`) and still includes `access-control-allow-origin: *`. A GET of the same URL, which is the request the Org tab makes, returns HTTP 200 with the same `access-control-allow-origin: *` header.

### Content-script matches (Chrome and Firefox, same list)

The content scripts are `button.js`, `inspect-inline.js`, and `formula-inline.js`. They add the Inspector button, field details on Setup, and the optional formula editor. `addon/button.js:16` checks that the page is a Salesforce page before it asks for the session.

| Match | Why it is needed |
|---|---|
| `https://*.salesforce.com/*` | Classic and My Domain Salesforce pages. |
| `https://*.visual.force.com/*` | Visualforce pages. |
| `https://*.vf.force.com/*` | Enhanced-domain Visualforce pages. |
| `https://*.lightning.force.com/*` | Lightning pages. |
| `https://*.cloudforce.com/*` | Older cloud hosts. |
| `https://*.visualforce.com/*` | Visualforce.com pages. |
| `https://*.sfcrmapps.cn/*` | China Lightning and related hosts. |
| `https://*.sfcrmproducts.cn/*` | China product hosts. |
| `https://*.salesforce.mil/*` | Military Salesforce pages. |
| `https://*.visual.force.mil/*` | Military Visualforce pages. |
| `https://*.vf.force.mil/*` | Military enhanced-domain Visualforce pages. |
| `https://*.lightning.force.mil/*` | Military Lightning pages. |
| `https://*.cloudforce.mil/*` | Military cloud pages. |
| `https://*.visualforce.mil/*` | Military Visualforce.com pages. |
| `https://*.crmforce.mil/*` | Military CRM pages. |
| `https://*.lightning.force.com.mcas.ms/*` | Lightning behind Microsoft Defender for Cloud Apps. |
| `https://*.salesforce-setup.com/*` | Setup pages. |
| `https://*.builder.salesforce-experience.com/*` | Experience Builder. |
| `https://*.force.com/*` | Other Force.com pages of the org, including hosts already named above. |

## Appendix: every links-only grep hit

This list uses line numbers because it is a snapshot of the grep. The sections above name functions instead, so they stay right when lines move.

`git grep -nE "https?://" addon/` found 761 lines. The 10 lines in the network-calls table are:

- `addon/ai-endpoints.js:6` — OpenAI chat completions endpoint. Called only when the user asks the AI assistant to generate text and OpenAI is the selected provider.
- `addon/ai-endpoints.js:7` — Mistral chat completions endpoint. Called only when the user asks the AI assistant to generate text and Mistral is the selected provider.
- `addon/ai-endpoints.js:8` — Anthropic messages endpoint. Called only when the user asks the AI assistant to generate text and Anthropic is the selected provider.
- `addon/apex-code.js:268` — Developer Console test-class servlet on the user's org. Called when Apex Code loads the test list.
- `addon/inspector.js:22` — OAuth PKCE generator on the user's org. Called when the user starts External Client App login.
- `addon/inspector.js:40` — OAuth authorize URL on the user's org. Opened when the user starts External Client App login.
- `addon/inspector.js:76` — OAuth token URL on the user's org. Called after Salesforce redirects back with an authorization code.
- `addon/inspector.js:151` — Base URL of the user's org for REST API calls.
- `addon/inspector.js:346` — SOAP API URL on the user's org.
- `addon/popup.js:2031` — Salesforce public instance-status API. Called when the user opens the Org tab of the popup.

The other 751 lines are links only:

| File:line | Why it is not a call |
|---|---|
| `addon/apex-code.js:167` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/apex-runner.js:1443` | Documentation link the user can click. The extension does not fetch it. |
| `addon/background.js:17` | Comment or a check that a tab URL starts with https://. Not a network call. |
| `addon/background.js:77` | Cookie lookup URL for the Salesforce sid cookie. The background page reads the cookie. It does not fetch this URL. |
| `addon/background.js:137` | Comment or a check that a tab URL starts with https://. Not a network call. |
| `addon/button.js:63` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/button.js:70` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/button.js:200` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/button.js:232` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/data-export.js:1705` | Comment citing Salesforce documentation. Not a network call. |
| `addon/data-export.js:2969` | Documentation link the user can click. The extension does not fetch it. |
| `addon/data-export.js:2970` | Documentation link the user can click. The extension does not fetch it. |
| `addon/data-export.js:3461` | Documentation link the user can click. The extension does not fetch it. |
| `addon/data-import.js:811` | Comment. Not a network call. |
| `addon/data-import.js:815` | Comment. Not a network call. |
| `addon/data-import.js:1090` | Comment. Not a network call. |
| `addon/data-import.js:1801` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/data-transfer.js:30` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:517` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/dependency.js:571` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:573` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:576` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:578` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:580` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:582` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:584` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:586` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:589` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:591` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:593` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:597` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:599` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:602` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:604` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/dependency.js:607` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/editor.js:273` | Comment. Not a network call. |
| `addon/explore-api.js:85` | Sample CSV text in an Explore API request template. Sent to the user's org only if the user runs that sample request. |
| `addon/explore-api.js:743` | Documentation link the user can click. The extension does not fetch it. |
| `addon/flamechart/color-string.js:68` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/color.js:254` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/flamechart/color.js:267` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/flamechart/color.js:288` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/color.js:343` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/color.js:368` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/conversions.js:174` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/conversions.js:370` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/plugins/utils/__snapshots__/tree-clusters.spec.ts.snap:1` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/route.js:16` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/route.js:21` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/route.js:31` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/flamechart/simple-swizzle.js:23` | Comment in the vendored flame-chart library. Not a network call. |
| `addon/images/advanced_function.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/anchor.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/boolean.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/call.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/checkin.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/clock.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/copy.svg:4` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/currency.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/date-time.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/date.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/down.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/edit.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/email.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/help.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/home.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/link.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/location.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/lock.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/multi-picklist.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/number.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/percent.svg:1` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/picklist.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/question_mark.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/quotation_marks.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/record_lookup.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/relate.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/salesforce-inspector-logo.svg:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/salesforce-inspector-logo.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/salesforce1.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/save.svg:4` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/search.svg:4` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/settings.svg:1` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/sobject.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/steps.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/string.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/textarea.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/up.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/images/variable.svg:3` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspect.js:245` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/inspect.js:248` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/inspect.js:254` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/inspect.js:996` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/inspector.js:33` | Link the user can click. The extension does not fetch this URL. |
| `addon/inspector.js:35` | Comment citing the OAuth PKCE RFC. Not a network call. |
| `addon/inspector.js:285` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspector.js:291` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspector.js:313` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspector.js:314` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspector.js:315` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/inspector.js:318` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/links.js:373` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:374` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:375` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:376` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:377` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:378` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:379` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:380` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:381` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:382` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:383` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:384` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:385` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:386` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:387` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:388` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:389` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:390` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:391` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:392` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:393` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:394` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:395` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:396` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:397` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:398` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:399` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:400` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:401` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:402` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:403` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:404` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:405` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:406` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:407` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:408` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:409` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:411` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:412` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:413` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:414` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:415` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:416` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:417` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:418` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:419` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:420` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:421` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:422` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:423` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:424` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:425` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:426` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:427` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:428` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:429` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:430` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:431` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:432` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:433` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:434` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:435` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:436` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:437` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:438` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:439` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:440` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:441` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:442` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:443` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:445` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:446` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:447` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:448` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:449` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:450` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:451` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:452` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:453` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:454` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:455` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:456` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:457` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:458` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:459` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:460` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:461` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:462` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:464` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:465` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:466` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:467` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:468` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:469` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:470` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:471` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:472` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:473` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:474` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:475` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:476` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:477` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:478` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:479` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:480` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:481` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:482` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:483` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:484` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:485` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:486` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:487` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:488` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:489` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:490` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:491` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:492` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:493` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:494` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:495` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:496` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:497` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:498` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:499` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:500` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:501` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:502` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:503` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:504` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:505` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:506` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:507` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:508` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:509` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:510` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:511` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:512` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:513` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:514` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:515` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:516` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:517` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:518` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:519` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:520` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:521` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:522` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:523` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:524` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:525` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:526` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:527` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:528` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:529` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:530` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:531` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:532` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:533` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:534` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:535` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:536` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:537` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:538` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:539` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:540` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:541` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:542` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:543` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:544` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:545` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:546` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:547` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:548` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:549` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:550` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:551` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:552` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:553` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:554` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:555` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:556` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:557` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:558` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:559` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:560` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:561` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:562` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:563` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:564` | Documentation link the user can click. The extension does not fetch it. |
| `addon/links.js:565` | Documentation link the user can click. The extension does not fetch it. |
| `addon/log.js:36` | Comment citing Salesforce documentation. Not a network call. |
| `addon/manifest-chrome.json:66` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:67` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:68` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:69` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:70` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:71` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:72` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:73` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:74` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:75` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:76` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:77` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:78` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:79` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:80` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-chrome.json:81` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-chrome.json:82` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-chrome.json:87` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:88` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:89` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:90` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:91` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:92` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:93` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:94` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:95` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:96` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:97` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:98` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:99` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:100` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:101` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:102` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:103` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:104` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:105` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:143` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:144` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:145` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:146` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:147` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:148` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:149` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:150` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:151` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:152` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:153` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:154` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:155` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:156` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:157` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:158` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:159` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:160` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-chrome.json:161` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:32` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:33` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:34` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:35` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:36` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:37` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:38` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:39` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:40` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:41` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:42` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:43` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:44` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:45` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:46` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-firefox.json:47` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-firefox.json:48` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest-firefox.json:53` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:54` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:55` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:56` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:57` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:58` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:59` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:60` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:61` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:62` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:63` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:64` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:65` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:66` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:67` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:68` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:69` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:70` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest-firefox.json:71` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:66` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:67` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:68` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:69` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:70` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:71` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:72` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:73` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:74` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:75` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:76` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:77` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:78` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:79` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:80` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest.json:81` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest.json:82` | Manifest host permission for the AI API calls in the network table. The permission line itself is not a request. |
| `addon/manifest.json:87` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:88` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:89` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:90` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:91` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:92` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:93` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:94` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:95` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:96` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:97` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:98` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:99` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:100` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:101` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:102` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:103` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:104` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:105` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:143` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:144` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:145` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:146` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:147` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:148` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:149` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:150` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:151` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:152` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:153` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:154` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:155` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:156` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:157` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:158` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:159` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:160` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/manifest.json:161` | Manifest host permission, content-script match, or web-accessible match for the user's Salesforce org. Not a request by itself. |
| `addon/metadata-retrieve.js:8` | Comment citing Salesforce documentation. Not a network call. |
| `addon/metadata-retrieve.js:694` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/options.js:1033` | Link the user can click. The extension does not fetch this URL. |
| `addon/options.js:1035` | Link the user can click. The extension does not fetch this URL. |
| `addon/options.js:1037` | Link the user can click. The extension does not fetch this URL. |
| `addon/options.js:1275` | Placeholder text in the custom-link URL field. Not a network call. |
| `addon/org-analyzer.js:2056` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/org-launcher.html:15` | Placeholder text in the org URL field. Not a network call. |
| `addon/org-launcher.js:67` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/org-launcher.js:78` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/org-launcher.js:98` | Dummy base URL used only to parse a path. Not a network call. |
| `addon/org-launcher.js:172` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/packages/force-app/main/default/genAiPromptTemplates/AnalyzeFlow.genAiPromptTemplate-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/packages/force-app/main/default/genAiPromptTemplates/GenerateApex.genAiPromptTemplate-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/packages/force-app/main/default/genAiPromptTemplates/GenerateFormula.genAiPromptTemplate-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/packages/force-app/main/default/genAiPromptTemplates/GenerateSOQL.genAiPromptTemplate-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/packages/package.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/page-header.js:7` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup-test.js:34` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:35` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:36` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:37` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:38` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:39` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:40` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:41` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:42` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:43` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:44` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:45` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:46` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:47` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:49` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:50` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:51` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:52` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:53` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:54` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:55` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:56` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:57` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:58` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:59` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:60` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:61` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:62` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:63` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:64` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:66` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:67` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:68` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:69` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:70` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:71` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:72` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:73` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:74` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:75` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:76` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:77` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:79` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:80` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:81` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:82` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:83` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:85` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:87` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:88` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:89` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:90` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup-test.js:91` | Unit-test fixture URL. Tests are not shipped in the release zip and do not call this host at runtime. |
| `addon/popup.js:587` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:616` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:648` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:661` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:734` | Link the user can click. The extension does not fetch this URL. |
| `addon/popup.js:894` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:906` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:932` | Link the user can click. The extension does not fetch this URL. |
| `addon/popup.js:955` | Link the user can click. The extension does not fetch this URL. |
| `addon/popup.js:969` | Link the user can click. The extension does not fetch this URL. |
| `addon/popup.js:1440` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:1952` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2056` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2060` | Link the user can click. Opens the public Salesforce status page. The extension does not fetch this URL. |
| `addon/popup.js:2084` | Link the user can click. Opens the public Salesforce status page. The extension does not fetch this URL. |
| `addon/popup.js:2175` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2190` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2196` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2201` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2206` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2211` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2216` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2229` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2687` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2689` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2691` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2693` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2697` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2703` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2705` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2707` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2712` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2714` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2717` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2722` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2724` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2729` | Salesforce documentation URL in a comment or help field. Not fetched unless the user clicks a link that uses it. |
| `addon/popup.js:2731` | Salesforce documentation URL in a comment or help field. Not fetched unless the user clicks a link that uses it. |
| `addon/popup.js:2742` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2850` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2853` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:2893` | Comment citing Salesforce documentation. Not a network call. |
| `addon/popup.js:3223` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/popup.js:3438` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/react-dom.js:26` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:371` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:489` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:599` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:1061` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:1568` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:1669` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:1670` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:1671` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:1810` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:1811` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:2447` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:3533` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:3539` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4104` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4127` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4144` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4172` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4191` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4234` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4236` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:4328` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5414` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5419` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5433` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5596` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5784` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:5954` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:5955` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6017` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6115` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:6116` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:6117` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:6119` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:6856` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:6900` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6904` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6930` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6934` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:6992` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7004` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7025` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7129` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7131` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7477` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7610` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:7977` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:8311` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:8313` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:8519` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:8556` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:8970` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:9768` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:10026` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:10043` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:10712` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:10726` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:10768` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:12145` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:12997` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:12998` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13551` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:13611` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13698` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:13736` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13737` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:13775` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13813` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13849` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:13895` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14064` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:14133` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:14153` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14189` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14230` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14313` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14384` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14427` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14428` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:14468` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14525` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:14943` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:14945` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15071` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15072` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15265` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15323` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15325` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15475` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15495` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:15575` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:15633` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16075` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16131` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16216` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16326` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16638` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16648` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16651` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16654` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16659` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16662` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16692` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16731` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16741` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16742` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16746` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16750` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16756` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16760` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16764` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16768` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:16777` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:17060` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:17231` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:17651` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.js:17809` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:18026` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:18162` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:18169` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.js:18181` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react-dom.min.js:12` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.min.js:14` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react-dom.min.js:15` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/react.js:230` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:333` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:410` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:437` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:450` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1086` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1101` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1282` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1385` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1889` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1903` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:1997` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2073` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2094` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2160` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2283` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2630` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:2671` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3094` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3130` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3132` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3255` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3294` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3684` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3691` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.js:3703` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/react.min.js:12` | Vendored React comment or error-message text. React is loaded from a local file. The extension does not fetch this URL. |
| `addon/record-table.js:1249` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:8` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:10` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:11` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:20` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:24` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/setup-links.js:25` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/sources.txt:1` | Note of where the vendored React files were downloaded. The extension loads local react.js files, not unpkg.com. |
| `addon/sources.txt:2` | Note of where the vendored React files were downloaded. The extension loads local react.js files, not unpkg.com. |
| `addon/sources.txt:3` | Note of where the vendored React files were downloaded. The extension loads local react.js files, not unpkg.com. |
| `addon/sources.txt:4` | Note of where the vendored React files were downloaded. The extension loads local react.js files, not unpkg.com. |
| `addon/streaming.js:77` | URL on the user's own Salesforce org, used as a link, a constructed address, or a string. Not a third-party call. |
| `addon/styles/slds/slds.css:5` | Comment citing Salesforce documentation. Not a network call. |
| `addon/symbols.svg:1` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Copy_API_Name.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Copy_API_Name_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Create_Record_In_A_Loop.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Cyclomatic_Complexity.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/FlowNamingConvention.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Flow_Naming_Convention_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Get_All_Elements_Flow_ALL_FIELDS.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Get_Record_In_A_Loop.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Get_Record_In_A_Loop_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Hardcoded_Id.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Hardcoded_Id_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Hardcoded_Url.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Hardcoded_Url.flow-meta.xml:8` | Flow-analyzer test metadata. Sample text or a SOAP namespace. Not a runtime request. Tests are stripped from the release zip. |
| `addon/testing/Hardcoded_Url.flow-meta.xml:62` | Flow-analyzer test metadata. Sample text or a SOAP namespace. Not a runtime request. Tests are stripped from the release zip. |
| `addon/testing/Missing_Fault_Path.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Missing_Fault_Path_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Missing_Flow_Description.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Missing_Flow_Description_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Missing_Null_Handler.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Missing_Null_Handler_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/No_Missing_Null_Handler.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Old_API_version.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Old_API_version_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Recursive_After_Update.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Same_Record_Field_Updates.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unconnected_Element.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unconnected_Element_Async.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unconnected_Element_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unsafe_Running_Context.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unsafe_Running_Context_Default.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unsafe_Running_Context_WithSharing.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unused_Variable.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
| `addon/testing/Unused_Variable_Fixed.flow-meta.xml:2` | Namespace URI in SVG, SOAP, XML, or metadata. The browser does not fetch it. |
