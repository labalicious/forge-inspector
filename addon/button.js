/* exported initButton */
/* global showStdPageDetails initFormulaEditor */
"use strict";


let currentBrowser;
if (typeof browser === "undefined") {
  currentBrowser = chrome;
} else {
  currentBrowser = browser;
}

// sfdcBody = normal Salesforce page
// ApexCSIPage = Developer Console
// auraLoadingBox = Lightning / Salesforce1
if (document.querySelector("body.sfdcBody, body.ApexCSIPage, #auraLoadingBox, #studioBody, #flowContainer") || location.host.endsWith("visualforce.com")) {
  // We are in a Salesforce org
  currentBrowser.runtime.sendMessage({message: "getSfHost", url: location.href}, sfHost => {
    if (sfHost) {
      initButton(sfHost, false);
      initFormulaEditor(sfHost);
    }
  });
}

function waitForElement(selector, callback) {
  let targetElement = document.querySelector(selector);
  if (targetElement) {
    callback(targetElement);
    return;
  }
  const observer = new MutationObserver((mutations, obs) => {
    const element = document.querySelector(selector);
    if (element) {
      callback(element);
      obs.disconnect();
    }
  });

  observer.observe(document, {
    childList: true,
    subtree: true
  });
}

function onFlowWheel(e) {
  if (e.target.matches(".canvas, .builder-canvas, .flow-builder-canvas") || e.target.classList.contains("flow-container")) {
    e.stopPropagation();
  }
}

function updateFavIcon(iFrameLocalStorage) {

  let fav = iFrameLocalStorage.customFavicon;
  if (fav) {
    let favicon = null;
    if (!location.protocol.startsWith("http")) {
      //extension icons
      if (fav.substring(0, 4).toLowerCase() == "http"){
        favicon = fav;
      } else {
        // The Forge Labs flame mark; the per-org color tints the charcoal square.
        favicon = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${fav}"/><path transform="translate(3.2 6.8) scale(2.4)" d="M12 2C12 2 6 7 6 13a6 6 0 0 0 12 0c0-2.3-1.2-4-2.4-5.4C14.8 9.2 14 10 13 10c1.2-2.6-1-6.4-1-8z" fill="#E8590C"/></svg>`);
      }
    } else if (iFrameLocalStorage.customFaviconSF != "false"){
      if (fav.substring(0, 4).toLowerCase() == "http"){
        favicon = fav;
      } else {
        //default fill "#00A1E0"
        favicon = "data:image/svg+xml;base64," + btoa(`<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" fill="${fav}" stroke="${fav}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`);
      }
    }
    if (favicon != null) {
      document.querySelectorAll("link[rel='icon']").forEach(l => l.remove());
      document.querySelectorAll("link[rel='shortcut icon']").forEach(l => l.remove());
      //TODO if url is chrome-extension used the extension fav icon
      let link = document.createElement("link");
      link.setAttribute("rel", "icon");
      link.orgType = "image/x-icon";
      link.href = favicon;
      document.head.appendChild(link);
    }
  }
}
function initButton(sfHost, inInspector) {
  let rootEl = document.createElement("div");
  rootEl.id = "insext";
  let btn = document.createElement("div");
  let iFrameLocalStorage = {};
  btn.className = "insext-btn";
  btn.tabIndex = 0;
  btn.accessKey = "i";
  btn.title = "Show Salesforce details (Alt+I / Shift+Alt+I)";
  loadPopup();
  rootEl.appendChild(btn);
  document.body.appendChild(rootEl);

  addFlowScrollability();


  function addFlowScrollability(popupEl) {
    const currentUrl = window.location.href;
    // Check the current URL for the string "builder_platform_interaction"
    if (currentUrl.includes("builder_platform_interaction")) {
      // Create a new checkbox element
      const headerFlow = document.querySelector("builder_platform_interaction-container-common");
      const overflowCheckbox = document.createElement("input");
      overflowCheckbox.type = "checkbox";
      overflowCheckbox.id = "overflow-checkbox";
      const checkboxState = iFrameLocalStorage.scrollOnFlowBuilder;
      // Check local storage for the checkbox state
      (checkboxState != null) ? (overflowCheckbox.checked = checkboxState) : (overflowCheckbox.checked = true);

      // Create a new label element for the checkbox
      const overflowLabel = document.createElement("label");
      overflowLabel.textContent = "Enable flow scrollability";
      overflowLabel.htmlFor = "overflow-checkbox";
      overflowCheckbox.classList.add("headerFixed");
      overflowLabel.classList.add("headerFixed");
      overflowCheckbox.classList.add("checkboxScroll");
      overflowLabel.classList.add("labeCheckboxScroll");
      if (currentUrl.includes("sandbox")){
        overflowCheckbox.classList.add("checkboxScrollSandbox");
        overflowLabel.classList.add("labelCheckboxScrollSandbox");
      } else {
        overflowCheckbox.classList.add("checkboxScrollProd");
        overflowLabel.classList.add("labeCheckboxScrollProd");
      }
      // Get a reference to the <head> element
      const head = document.head;
      // Create a new <style> element
      const style = document.createElement("style");
      // Set the initial text content of the <style> element
      style.textContent = ".canvas {overflow : auto!important ; }";
      // Append the <style> element to the <head> element
      head.appendChild(style);
      // Append the checkbox and label elements to the body of the document
      headerFlow.appendChild(overflowCheckbox);
      headerFlow.appendChild(overflowLabel);
      // Set the overflow property to "auto"
      overflowCheckbox.checked ? style.textContent = ".canvas {overflow : auto!important ; }" : style.textContent = ".canvas {overflow : hidden!important ; }";
      const allowedOrigin = chrome.runtime.getURL("").replace(/\/$/, "");

      // Listen for changes to the checkbox state
      overflowCheckbox.addEventListener("change", function() {
        // Check if the checkbox is currently checked
        // Save the checkbox state to local storage
        popupEl.contentWindow.postMessage({
          updateLocalStorage: true,
          key: "scrollOnFlowBuilder",
          value: JSON.stringify(this.checked)
        }, allowedOrigin);
        // Set the overflow property to "auto"
        this.checked ? style.textContent = ".canvas {overflow : auto!important ; }" : style.textContent = ".canvas {overflow : hidden!important ; }";
        waitForElement(".canvas, .builder-canvas, .flow-builder-canvas", (canvas) => {
          if (overflowCheckbox.checked) {
            canvas.addEventListener("wheel", onFlowWheel, {capture: true, passive: false});
          } else {
            canvas.removeEventListener("wheel", onFlowWheel);
          }
        });
      });
      if (overflowCheckbox.checked) {
        waitForElement(".canvas, .builder-canvas, .flow-builder-canvas", (canvas) => {
          canvas.addEventListener("wheel", onFlowWheel, {capture: true, passive: false});
        });
      }
    }
  }

  function updateButtonCSSPropertiesFromStorage(rootElement, buttonElement, popupEl) {
    let popupArrowOrientation = iFrameLocalStorage.popupArrowOrientation ? iFrameLocalStorage.popupArrowOrientation : "vertical";
    let popupArrowPosition = iFrameLocalStorage.popupArrowPosition ? (iFrameLocalStorage.popupArrowPosition) : "15";
    updateButtonCSSPropertiesIfNeeded(rootElement, buttonElement, popupEl, popupArrowOrientation, popupArrowPosition);
  }

  function updateButtonCSSPropertiesIfNeeded(rootElement, buttonElement, popupEl, popupArrowOrientation, popupArrowPosition) {

    if (popupArrowOrientation == "vertical") {
      rootElement.style.top = popupArrowPosition + "%";

      popupEl.classList.remove("insext-popup-horizontal");
      popupEl.classList.remove("insext-popup-horizontal-left");
      popupEl.classList.remove("insext-popup-horizontal-right");
      popupEl.classList.remove("insext-popup-horizontal-centered");

      popupEl.classList.add("insext-popup-vertical");
      if (popupArrowPosition >= 55) {
        popupEl.classList.add("insext-popup-vertical-up");
      } else {
        popupEl.classList.remove("insext-popup-vertical-up");
      }

      if (!(buttonElement.classList.contains("insext-btn-vertical"))) {
        rootElement.style.right = "0px";
        buttonElement.classList.add("insext-btn-vertical");
        buttonElement.classList.remove("insext-btn-horizontal");
        buttonElement.innerText = "";
        let img = document.createElement("img");
        img.src = "data:image/svg+xml;base64," + btoa("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m15 18-6-6 6-6\"/></svg>");
        buttonElement.appendChild(img);
      }
    } else {
      // horizontal
      rootElement.style.right = popupArrowPosition + "%";

      if (popupArrowPosition < 8) {
        popupEl.classList.add("insext-popup-horizontal-left");
        popupEl.classList.remove("insext-popup-horizontal-right");
        popupEl.classList.remove("insext-popup-horizontal-centered");
      } else if (popupArrowPosition >= 90) {
        popupEl.classList.remove("insext-popup-horizontal-left");
        popupEl.classList.add("insext-popup-horizontal-right");
        popupEl.classList.remove("insext-popup-horizontal-centered");
      } else {
        popupEl.classList.remove("insext-popup-horizontal-left");
        popupEl.classList.remove("insext-popup-horizontal-right");
        popupEl.classList.add("insext-popup-horizontal-centered");
      }

      popupEl.classList.add("insext-popup-horizontal");
      popupEl.classList.remove("insext-popup-vertical");
      popupEl.classList.remove("insext-popup-vertical-up");

      if (!(buttonElement.classList.contains("insext-btn-horizontal"))) {
        rootElement.style.bottom = "0px";
        rootElement.style.top = "";
        buttonElement.classList.add("insext-btn-horizontal");
        buttonElement.classList.remove("insext-btn-vertical");
        buttonElement.innerText = "";
        let img = document.createElement("img");
        img.src = "data:image/svg+xml;base64," + btoa("<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"24\" height=\"24\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#ffffff\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"m18 15-6-6-6 6\"/></svg>");
        buttonElement.appendChild(img);
      }
    }
  }

  function shouldShowBannerForPathname(pathname) {
    // Test the same pathname conditions as getBannerMessage in popup.js
    if (pathname.includes("/lightning/setup/ManageExternalClientApplication")) {
      return true;
    }
    if (pathname.includes("/ecapp/externalClientAppManageConsumer.apexp")) {
      return true;
    }
    if (pathname.includes("/options.html")) {
      return true;
    }
    return false;
  }

  function loadPopup() {
    btn.addEventListener("click", () => {
      if (!rootEl.classList.contains("insext-active")) {
        openPopup();
      } else {
        closePopup();
      }
    });
    let popupArrowOrientation = localStorage.getItem("popupArrowOrientation");
    let popupWrapper = document.createElement("div");
    let popupEl = document.createElement("iframe");
    popupEl.classList.add("insext-popup-iframe");
    function onButtonMove(event) {
      let popupArrowPosition;
      // if above the diagonal
      if (event.clientY > (event.clientX / document.documentElement.clientWidth) * document.documentElement.clientHeight) {
        popupArrowOrientation = "horizontal";
        popupArrowPosition = 100 - Math.floor(event.clientX * 100 / document.documentElement.clientWidth);
      } else {
        popupArrowOrientation = "vertical";
        popupArrowPosition = Math.floor(event.clientY * 100 / document.documentElement.clientHeight);
      }
      localStorage.setItem("popupArrowOrientation", popupArrowOrientation);
      localStorage.setItem("popupArrowPosition", popupArrowPosition);
      updateButtonCSSPropertiesIfNeeded(rootEl, btn, popupWrapper, popupArrowOrientation, popupArrowPosition);

    }
    function endMove() {
      window.removeEventListener("mousemove", onButtonMove);
      window.removeEventListener("mouseup", endMove);
    }
    btn.addEventListener("mousedown", () => {
      window.addEventListener("mousemove", onButtonMove);
      window.addEventListener("mouseup", endMove);
    });

    let popupSrc = chrome.runtime.getURL("popup.html");
    popupWrapper.className = "insext-popup";
    popupWrapper.classList.add(popupArrowOrientation == "horizontal" ? "insext-popup-horizontal" : "insext-popup-vertical");

    popupEl.src = popupSrc;
    const allowedOrigin = chrome.runtime.getURL("").replace(/\/$/, "");
    addEventListener("message", e => {
      if (e.source != popupEl.contentWindow) {
        return;
      }
      if (e.data.insextInitRequest) {
        // Set CSS classes for arrow button position
        iFrameLocalStorage = e.data.iFrameLocalStorage;

        updateButtonCSSPropertiesFromStorage(rootEl, btn, popupWrapper);
        addFlowScrollability(popupEl);
        popupEl.contentWindow.postMessage({
          insextInitResponse: true,
          sfHost,
          inDevConsole: !!document.querySelector("body.ApexCSIPage"),
          inLightning: !!document.querySelector("#auraLoadingBox"),
          inInspector,
          contextUrl: location.href
        }, allowedOrigin);

        // Open popup by default if showInvalidTokenBanner is true and pathname matches banner conditions
        let showInvalidTokenBanner = iFrameLocalStorage.showInvalidTokenBanner;
        if (showInvalidTokenBanner) {
          let url = new URL(location.href);
          let pathname = url.pathname;
          if (shouldShowBannerForPathname(pathname)) {
            openPopup();
          }
        }
      }
      if (e.data.mouseX) {
        let boundingClientRect = popupEl.getBoundingClientRect();
        let evt = new CustomEvent("mousemove", {bubbles: true, cancelable: false});
        evt.clientX = e.data.mouseX + boundingClientRect.left;
        evt.clientY = e.data.mouseY + boundingClientRect.top;
        onResizeMove(evt);
      }
      if (e.data.trackMouseMove == false) {
        endResizeMove({skipMessage: true});
      }
      if (e.data.insextClosePopup) {
        closePopup();
      }
      if (e.data.showInvalidTokenBanner !== undefined) {
        iFrameLocalStorage.showInvalidTokenBanner = e.data.showInvalidTokenBanner;
      }
      if (e.data.insextShowStdPageDetails) {
        showStdPageDetails(e.data.insextData, e.data.insextAllFieldSetupLinks);
      }
      if (e.data.insextShowApiName) {
        let apiNamesClass = "field-api-name";
        if (e.data.btnLabel.startsWith("Show")){
          document.querySelectorAll("record_flexipage-record-field > div, records-record-layout-item > div, div .forcePageBlockItemView").forEach(field => {
            let label = field.querySelector("span");
            if (field.dataset.targetSelectionName && label.querySelector("mark") == null){
              label.innerText = label.innerText + " ";
              const fieldApiName = document.createElement("mark");
              fieldApiName.className = apiNamesClass;
              fieldApiName.style.cursor = "copy";
              fieldApiName.innerText = field.dataset.targetSelectionName.split(".")[2];
              label.appendChild(fieldApiName);
              label.addEventListener("click", copy);
            }
          });
        } else {
          document.querySelectorAll("." + apiNamesClass).forEach(e => e.remove());
        }
      }
      if (e.data.updateIcon){
        updateFavIcon(e.data.iFrameLocalStorage);
      }
    });
    popupWrapper.appendChild(popupEl);
    let resizeHandler = document.createElement("div");
    resizeHandler.classList.add("resizable");
    popupWrapper.style.width = (localStorage.getItem("popupWidth") || "280") + "px";
    popupWrapper.style.height = (localStorage.getItem("popupHeight") || "600") + "px";
    let resizeX = 0;
    let resizeY = 0;
    let resizeHeight = 0;
    let resizeWidth = 0;
    function onResizeMove(event) {
      if (resizeX == 0 && resizeY == 0) {
        resizeX = event.clientX;
        resizeY = event.clientY;
        resizeHeight = popupWrapper.clientHeight;
        resizeWidth = popupWrapper.clientWidth;
      } else {
        let popupHeight;
        if (popupWrapper.classList.contains("insext-popup-horizontal")) {
          popupHeight = resizeHeight + (resizeY - event.clientY);
        } else {
          popupHeight = resizeHeight - (resizeY - event.clientY);
        }
        let popupWidth = resizeWidth - (event.clientX - resizeX);
        let boundingClientRect = popupEl.getBoundingClientRect();
        if (popupArrowOrientation == "vertical") {
          if (popupHeight > window.innerHeight - boundingClientRect.top - 50) {
            popupHeight = window.innerHeight - boundingClientRect.top - 50;
          }
          if (popupWidth > window.innerWidth - 50) {
            popupWidth = window.innerWidth - 50;
          }
        } else if (popupArrowOrientation == "horizontal") {
          if (popupHeight > window.innerHeight - 50) {
            popupHeight = window.innerHeight - 50;
          }
          if (popupWidth > window.innerWidth - boundingClientRect.left - 50) {
            popupWidth = window.innerWidth - boundingClientRect.left - 50;
          }
        }

        if (popupHeight < 0) {
          popupHeight = 50;
        }
        if (popupWidth < 0) {
          popupWidth = 50;
        }
        localStorage.setItem("popupWidth", popupWidth);
        localStorage.setItem("popupHeight", popupHeight);
        popupWrapper.style.width = popupWidth + "px";
        popupWrapper.style.height = popupHeight + "px";
      }
    }
    function endResizeMove(evt) {
      window.removeEventListener("mousemove", onResizeMove);
      window.removeEventListener("mouseup", endResizeMove);
      if (!evt.skipMessage) {
        popupEl.contentWindow.postMessage({
          trackMouseMove: false
        }, allowedOrigin);
      }
      resizeX = 0;
      resizeY = 0;
    }
    popupWrapper.addEventListener("mousedown", () => {
      window.addEventListener("mousemove", onResizeMove);
      window.addEventListener("mouseup", endResizeMove);
      popupEl.contentWindow.postMessage({
        trackMouseMove: true
      }, allowedOrigin);
    });


    popupWrapper.appendChild(resizeHandler);
    rootEl.appendChild(popupWrapper);
    // Function to handle copy action
    function copy(e) {
      // Retrieve the text content of the target element triggered by the event
      const originalText = e.target.innerText; // Save the original text
      // Attempt to copy the text to the clipboard
      navigator.clipboard.writeText(originalText).then(() => {
        // Create a new span element to show the copy success indicator
        const copiedIndicator = document.createElement("span");
        copiedIndicator.textContent = "Copied ✓"; // Set the text content to indicate success
        copiedIndicator.className = "copiedText"; // Assign a class for styling purposes

        // Add the newly created span right after the clicked element in the DOM
        if (e.target.nextSibling) {
          // If the target has a sibling, insert the indicator before the sibling
          e.target.parentNode.insertBefore(copiedIndicator, e.target.nextSibling);
        } else {
          // If no sibling, append the indicator as the last child of the parent
          e.target.parentNode.appendChild(copiedIndicator);
        }

        // Remove the indicator span after 2 seconds
        setTimeout(() => {
          if (copiedIndicator.parentNode) {
            // Ensure the element still has a parent before removing
            copiedIndicator.parentNode.removeChild(copiedIndicator);
          }
        }, 2000); // Set timeout for 2 seconds
      }).catch(err => {
        // Log an error message if the copy action fails
        console.error("Copy failed: ", err);
      });
    }
    function openPopup() {
      let activeContentElem = document.querySelector("div.windowViewMode-normal.active, section.oneConsoleTab div.windowViewMode-maximized.active.lafPageHost");
      let isFieldsPresent = activeContentElem ? !!activeContentElem.querySelector("record_flexipage-record-field > div, records-record-layout-item > div, div .forcePageBlockItemView") : false;
      popupEl.contentWindow.postMessage({insextUpdateRecordId: true,
        locationHref: location.href,
        isFieldsPresent
      }, allowedOrigin);
      rootEl.classList.add("insext-active");
      // These event listeners are only enabled when the popup is active to avoid interfering with Salesforce when not using the inspector
      //addEventListener("click", outsidePopupClick);
      addEventListener("popstate", onLocationChange);
      addEventListener("mouseup", outsidePopupClick);
      popupEl.focus();
    }
    function closePopup() {
      rootEl.classList.remove("insext-active");
      //removeEventListener("click", outsidePopupClick);
      removeEventListener("popstate", onLocationChange);
      removeEventListener("mouseup", outsidePopupClick);
      popupEl.blur();
    }
    function onLocationChange() {
      closePopup();
      openPopup();
    }
    function outsidePopupClick(e) {
      // Close the popup when clicking outside it, unless the invalid token banner
      // is actually being shown on a pathname where it should stay visible
      let keepOpenForBanner = iFrameLocalStorage.showInvalidTokenBanner && shouldShowBannerForPathname(location.pathname);
      if (!rootEl.contains(e.target) && !keepOpenForBanner) {
        closePopup();
      }
    }
  }

}
