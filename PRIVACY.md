# Privacy Policy

Forge Inspector is a browser extension from The Forge Labs. It is an MIT fork of Salesforce Inspector Reloaded by Thomas Prouvot, which builds on Salesforce Inspector by Søren Krabbe and Jesper Kristensen. The MIT copyright notice is in [LICENSE](./LICENSE).

This policy describes Forge Inspector. It replaces older wording that said the extension talks only to Salesforce and stores only a short list of items.

A longer audit of network calls and permissions is in [docs/network-and-permissions.md](./docs/network-and-permissions.md).

## What it reads

Forge Inspector reads your Salesforce org through the official Salesforce APIs. It uses the session of the user who is logged in, or an OAuth token if you set up an External Client App for that org.

It can read and change only what that Salesforce user is allowed to read and change. It reads the Salesforce `sid` cookie for Salesforce domains so it can reuse that session. The background page reads the cookie. It then passes the session value to the extension's own pages, which use it to call your org's API (the `"getSession"` message handler in `addon/background.js`, `addon/inspector.js:109`). "Login as Incognito" in the Users tab also puts the session in a URL on your own org (`/secur/frontdoor.jsp`), which it opens in an incognito window (`addon/popup.js:2229`).

It also reads settings, history, and tokens that the extension itself stored in the browser.

## Where data goes

Org data goes to your Salesforce org. Data Transfer can also send records to a second Salesforce org that you choose. That org must be one you are logged in to, or one you saved an OAuth token for (`addon/inspector.js:102`).

No data is sent to a Forge Labs server.

These calls go outside your org:

1. **Salesforce instance status.** When you open the Org tab of the popup, the extension asks `https://api.status.salesforce.com/v1/instances/<InstanceName>/status` for public status of that instance. The path contains the instance name, such as `NA45`. It does not send your session, queries, or records. There is no setting to turn this off. The default popup tab is Objects, so this call does not run until you open Org.

2. **OpenAI, Mistral, or Anthropic**, if you turn the AI assistant on and click Generate or Analyze. See the next section.

3. **A favicon image URL**, if you save a custom favicon that starts with `http`. Both the Salesforce page and the extension's own pages then load that image as their tab icon (`addon/button.js:59`, `addon/button.js:66`). The default favicon is a local icon.

Links to Salesforce help, GitHub, The Forge Labs contact page, and AI provider key pages open only if you click them.

## AI assistant

The AI assistant is off until you choose a provider in Options. Default AI Provider starts empty. No API key is stored until you type one.

If you choose OpenAI, Mistral, or Anthropic and click Generate or Analyze, the extension sends a prompt to that provider with **your** API key:

- OpenAI: `https://api.openai.com/v1/chat/completions`
- Mistral: `https://api.mistral.ai/v1/chat/completions`
- Anthropic: `https://api.anthropic.com/v1/messages`

The background page calls only those three exact URLs. Any other address on that path is refused before the request is sent.

The prompt can include the text you typed, the current query, Apex, or formula, object and field names, custom metadata, Apex class bodies you mentioned, and full Flow metadata when you analyze a flow. The Salesforce session id is not sent to those providers.

To switch it off, set Default AI Provider back to empty, or clear the API key. The Generate and Analyze actions then do not call the provider.

If you choose Agentforce, the extension sends the request only to your Salesforce org, using a prompt template in that org (`callAgentForce` in `addon/ai-assistant.js`). Salesforce then processes it under your agreement with Salesforce.

## What is stored locally

Nothing is stored on a Forge Labs server.

The extension stores data in the browser:

**`localStorage` (extension pages)**

- OAuth tokens: `<sfHost>_access__token`
- External Client App client ids: `<sfHost>_clientId`
- Temporary OAuth PKCE verifier: `<sfHost>_codeVerifier`
- Org flags: `<sfHost>_isSandbox`, `<sfHost>_orgInstance`
- Per-org settings: `<sfHost>_customFavicon`, `<sfHost>_orgLinks`, `<sfHost>_debugLogDebugLevel`
- AI settings and keys: `aiProvider_selected`, `aiProvider_openai_apiKey`, `aiProvider_mistral_apiKey`, `aiProvider_anthropic_apiKey`, `aiProvider_agentforce_promptTemplateName`, `aiProvider_agentforce_flowPromptTemplateName`, `aiProvider_agentforce_apexPromptTemplateName`, `aiProvider_agentforce_formulaPromptTemplateName`
- Query, script, and request history: `insextQueryHistory`, `insextSavedQueryHistory`, `insextScriptHistory`, `insextSavedScriptHistory`, `insextRequestHistory`, `insextSavedRequestHistory`
- Templates: `queryTemplates`, `scriptTemplates`, `requestTemplates`
- Data Transfer: `dataTransferConfigs`, `dataTransferIdMap_<targetHost>`
- Saved Apex test sets: `insextApexTestSets`
- Custom REST headers for the Inspect page: `createUpdateRestCalloutHeaders` (whatever header names and values you type)
- Other settings, for example `apiVersion`, `csvSeparator`, `openLinksInNewTab`, `cacheTTLHours`

History, saved queries, scripts, requests and templates hold whatever you typed. That can include record data, Ids and field values.

**`localStorage` of the Salesforce site (not the extension)**

The Forge Inspector button runs inside Salesforce pages. When you move or resize it, it saves its layout in the Salesforce site's own `localStorage` (`addon/button.js:274`, `:275`, `:411`, `:412`):

- `popupArrowOrientation`, `popupArrowPosition`, `popupWidth`, `popupHeight`

These are layout numbers only. The Options page writes the same keys in the extension's storage too.

**`chrome.storage.local`**

- Saved orgs for the toolbar launcher: `savedOrgs` (URL, name, optional username; never a password)
- Formula editor toggle: `formulaEditorEnabled`
- Metadata cache: keys that start with `sfInspectorCache_`

**`sessionStorage`**

- `<sfHost>_orgInfo` and `<sfHost>_instanceStatus` for the current browser tab session

API keys and OAuth tokens stay in the browser. They are not sent to The Forge Labs.

## Analytics and tracking

Forge Inspector has no analytics and no tracking. It does not load an analytics script. It does not send usage data to The Forge Labs.

## How to remove the data

Remove the extension from the browser. That removes the data in the extension's own storage. It does not remove the four layout keys kept on the Salesforce site. Clear the site data for your Salesforce domain in the browser to remove those.

You can also clear the extension's stored data in the browser without removing the extension. The Options page has a Clear cache button. That button clears the metadata cache only. It does not clear tokens, history, saved orgs, or API keys.

## Contact

Privacy questions: [https://theforgelabs.ai/contact](https://theforgelabs.ai/contact)
