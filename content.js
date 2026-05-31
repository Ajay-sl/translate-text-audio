let toolbar = null;
let currentSelection = null;
let currentRange = null;

const LANGUAGES = {
  'es': { name: 'Spanish', speechLocales: ['es-ES', 'es-MX', 'es'] },
  'fr': { name: 'French', speechLocales: ['fr-FR', 'fr'] },
  'de': { name: 'German', speechLocales: ['de-DE', 'de'] },
  'hi': { name: 'Hindi', speechLocales: ['hi-IN', 'hi'] },
  'ta': { name: 'Tamil', speechLocales: ['ta-IN', 'ta'] }
};

function createToolbar() {
  if (toolbar) return toolbar;
  
  toolbar = document.createElement('div');
  toolbar.id = 'inline-translator-toolbar';
  toolbar.style.display = 'none';

  const select = document.createElement('select');
  select.id = 'inline-translator-lang';
  Object.keys(LANGUAGES).forEach(code => {
    const option = document.createElement('option');
    option.value = code;
    option.textContent = LANGUAGES[code].name;
    select.appendChild(option);
  });
  
  chrome.storage.sync.get(['defaultLang'], function(result) {
    if(result.defaultLang && LANGUAGES[result.defaultLang]) {
      select.value = result.defaultLang;
    }
  });

  const translateBtn = document.createElement('button');
  translateBtn.id = 'inline-translator-btn-translate';
  translateBtn.textContent = 'Translate';

  const speakBtn = document.createElement('button');
  speakBtn.id = 'inline-translator-btn-speak';
  speakBtn.innerHTML = '🔊';
  speakBtn.title = 'Speak Translated Text';
  speakBtn.style.display = 'none'; // hidden initially until translated

  const closeBtn = document.createElement('button');
  closeBtn.id = 'inline-translator-btn-close';
  closeBtn.textContent = '✕';

  toolbar.appendChild(select);
  toolbar.appendChild(translateBtn);
  toolbar.appendChild(speakBtn);
  toolbar.appendChild(closeBtn);

  document.body.appendChild(toolbar);

  // Events
  translateBtn.addEventListener('click', handleTranslate);
  speakBtn.addEventListener('click', handleSpeak);
  closeBtn.addEventListener('click', hideToolbar);

  // Stop mousedown from hiding toolbar when clicking inside it
  toolbar.addEventListener('mousedown', (e) => e.stopPropagation());
  toolbar.addEventListener('mouseup', (e) => e.stopPropagation());

  return toolbar;
}

function showToolbar(x, y) {
  const tb = createToolbar();
  tb.style.display = 'flex';
  tb.style.top = `${y + window.scrollY + 15}px`;
  tb.style.left = `${x + window.scrollX}px`;
  
  // reset speak button state
  document.getElementById('inline-translator-btn-speak').style.display = 'none';
  tb.removeAttribute('data-translated-text');
  tb.removeAttribute('data-translated-lang');
}

function hideToolbar() {
  if (toolbar) {
    toolbar.style.display = 'none';
  }
}

document.addEventListener('mouseup', (e) => {
  // If we clicked inside the toolbar, ignore
  if (toolbar && toolbar.contains(e.target)) return;

  // Use a small timeout to let the selection settle
  setTimeout(() => {
    const selection = window.getSelection();
    if (!selection) return;
    
    const text = selection.toString().trim();

    if (text.length > 0) {
      currentSelection = text;
      if (selection.rangeCount > 0) {
        currentRange = selection.getRangeAt(0).cloneRange();
        // Position toolbar near mouse
        showToolbar(e.clientX, e.clientY);
      }
    } else {
      hideToolbar();
    }
  }, 10);
}, true);

// Also hide on mousedown outside
document.addEventListener('mousedown', (e) => {
  if (toolbar && toolbar.contains(e.target)) return;
  hideToolbar();
}, true);

async function handleTranslate() {
  if (!currentSelection || !currentRange) return;

  const btn = document.getElementById('inline-translator-btn-translate');
  const langSelect = document.getElementById('inline-translator-lang');
  const speakBtn = document.getElementById('inline-translator-btn-speak');
  const targetLang = langSelect.value;

  btn.textContent = 'Translating...';
  btn.disabled = true;

  try {
    // Send message to background script
    const response = await chrome.runtime.sendMessage({
      action: 'translate',
      text: currentSelection,
      targetLang: targetLang
    });

    if (response && response.success) {
      const translatedText = response.translatedText;

      // Replace text inline
      currentRange.deleteContents();
      const textNode = document.createTextNode(translatedText);
      currentRange.insertNode(textNode);
      
      // Select the new text to make it clear what was changed
      const sel = window.getSelection();
      sel.removeAllRanges();
      const newRange = document.createRange();
      newRange.selectNodeContents(textNode);
      sel.addRange(newRange);

      btn.textContent = 'Translated';
      
      // Store translated text for speech
      toolbar.setAttribute('data-translated-text', translatedText);
      toolbar.setAttribute('data-translated-lang', targetLang);
      speakBtn.style.display = 'block';
    } else {
      console.error('Translation error:', response.error);
      btn.textContent = 'Error';
    }
  } catch (err) {
    console.error('Extension message error:', err);
    btn.textContent = 'Error';
  } finally {
    setTimeout(() => {
      if (btn.textContent !== 'Translating...') {
        btn.textContent = 'Translate';
        btn.disabled = false;
      }
    }, 2000);
  }
}

function handleSpeak() {
  const text = toolbar.getAttribute('data-translated-text');
  const lang = toolbar.getAttribute('data-translated-lang');
  
  if (!text || !lang) return;

  // Stop any ongoing speech
  window.speechSynthesis.cancel();

  const msg = new SpeechSynthesisUtterance(text);
  
  // Try to find an appropriate voice
  const locales = LANGUAGES[lang].speechLocales;
  let voices = window.speechSynthesis.getVoices();
  
  // sometimes getVoices() is empty on first call due to async loading in some browsers
  if (voices.length === 0) {
      window.speechSynthesis.onvoiceschanged = () => {
          handleSpeak();
      };
      return;
  }
  
  let selectedVoice = null;
  for (let locale of locales) {
      selectedVoice = voices.find(v => v.lang.startsWith(locale) || v.lang.replace('_', '-').startsWith(locale));
      if (selectedVoice) break;
  }
  
  if (selectedVoice) {
      msg.voice = selectedVoice;
  } else {
      // fallback to basic lang code
      msg.lang = locales[0];
  }
  
  window.speechSynthesis.speak(msg);
}

// Listen for changes from the popup to update the language dropdown dynamically without reloading the page
chrome.storage.onChanged.addListener((changes, namespace) => {
  if (namespace === 'sync' && changes.defaultLang) {
    const select = document.getElementById('inline-translator-lang');
    if (select && LANGUAGES[changes.defaultLang.newValue]) {
      select.value = changes.defaultLang.newValue;
    }
  }
});
