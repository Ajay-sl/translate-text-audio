document.addEventListener('DOMContentLoaded', () => {
  const langSelect = document.getElementById('default-lang');
  const saveBtn = document.getElementById('save-btn');
  const statusMsg = document.getElementById('status-msg');

  // Load existing preference
  chrome.storage.sync.get(['defaultLang'], (result) => {
    if (result.defaultLang) {
      langSelect.value = result.defaultLang;
    }
  });

  // Save new preference
  saveBtn.addEventListener('click', () => {
    const selectedLang = langSelect.value;
    chrome.storage.sync.set({ defaultLang: selectedLang }, () => {
      statusMsg.style.display = 'block';
      setTimeout(() => {
        statusMsg.style.display = 'none';
      }, 2000);
    });
  });
});
