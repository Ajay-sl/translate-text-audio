import { translateText } from './translator.js';

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "translate") {
    const { text, targetLang } = request;
    
    // Call the translator logic
    translateText(text, targetLang)
      .then(translatedText => {
        sendResponse({ success: true, translatedText });
      })
      .catch(error => {
        sendResponse({ success: false, error: error.message });
      });
      
    // Return true to indicate we wish to send a response asynchronously
    return true; 
  }
});
