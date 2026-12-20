/* global initButton */
let args = new URLSearchParams(location.search.slice(1));
let sfHost = args.get("host");
initButton(sfHost, true);
addEventListener("message", e => {
  if (e.data.insextLoaded) {
    parent.insextTestLoaded({
      getRecordId: window[0].getRecordId,
      shouldShowExternalClientAppWizard: window[0].shouldShowExternalClientAppWizard,
      shouldReloadForStorage: window[0].shouldReloadForStorage
    });
  }
});
document.querySelector(".insext-btn").click();
