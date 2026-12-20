# Privacy Policy

Forge Inspector is a browser extension from The Forge Labs. It is an MIT fork of Salesforce Inspector Reloaded by Thomas Prouvot, which builds on Salesforce Inspector by Søren Krabbe and Jesper Kristensen. The MIT copyright notice is in [LICENSE](./LICENSE).

This policy describes Forge Inspector. It replaces older wording that said the extension talks only to Salesforce and stores only a short list of items.

A longer audit of network calls and permissions is in [docs/network-and-permissions.md](./docs/network-and-permissions.md).

## What it reads

Forge Inspector reads your Salesforce org through the official Salesforce APIs. It uses the session of the user who is logged in, or an OAuth token if you set up an External Client App for that org.

It can read and change only what that Salesforce user is allowed to read and change. It reads the Salesforce `sid` cookie for Salesforce domains so it can reuse that session. Cookie access stays in the background page.

It also reads settings, history, and tokens that the extension itself stored in the browser.

## Where data goes

Org data goes to your Salesforce org. Data Transfer can also send records to a second Salesforce org that you choose and are logged in to.

No data is sent to a Forge Labs server.

These calls go outside your org:

1. **Salesforce instance status.** When you open the Org tab of the popup, the extension asks `https://api.status.salesforce.com/v1/instances/<InstanceName>/status` for public status of that instance. The path contains the instance name, such as `NA45`. It does not send your session, queries, or records. There is no setting to turn this off. The default popup tab is Objects, so this call does not run until you open Org.

2. **OpenAI, Mistral, or Anthropic**, if you turn the AI assistant on and click Generate or Analyze. See the next section.

3. **A favicon image URL**, if you save a custom favicon that starts with `http`. The Salesforce page then loads that image. The default favicon is a local icon.

Links to Salesforce help, GitHub, The Forge Labs contact page, and AI provider key pages open only if you click them.

## AI assistant

The AI assistant is off until you choose a provider in Options. Default AI Provider starts empty. No API key is stored until you type one.

If you choose OpenAI, Mistral, or Anthropic and click Generate or Analyze, the extension sends a prompt to that provider with **your** API key:

- OpenAI: `https://api.openai.com/v1/chat/completions`
- Mistral: `https://api.mistral.ai/v1/chat/completions`
- Anthropic: `https://api.anthropic.com/v1/messages`

The prompt can include the text you typed, the current query, Apex, or formula, object and field names, custom metadata, Apex class bodies you mentioned, and full Flow metadata when you analyze a flow. The Salesforce session id is not sent to those providers.

To switch it off, set Default AI Provider back to empty, or clear the API key. The Generate and Analyze actions then do not call the provider.

If you choose Agentforce, the request stays in your Salesforce org. It uses a prompt template in that org.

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
- Other settings, for example `apiVersion`, `csvSeparator`, `popupWidth`, `popupHeight`, `openLinksInNewTab`, `cacheTTLHours`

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

Remove the extension from the browser. That removes the extension's stored data.

You can also clear the extension's stored data in the browser without removing the extension. The Options page has a Clear cache button. That button clears the metadata cache only. It does not clear tokens, history, saved orgs, or API keys.

## Contact

Privacy questions: [https://theforgelabs.ai/contact](https://theforgelabs.ai/contact)
