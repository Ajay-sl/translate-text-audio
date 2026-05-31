/**
 * translator.js
 * Encapsulates the translation API logic.
 */

/**
 * Translate text using the MyMemory Free Translation API.
 * 
 * @param {string} text - The text to translate.
 * @param {string} targetLang - The target language code (e.g., 'es', 'fr').
 * @param {string} sourceLang - The source language code (default is 'autodetect').
 * @returns {Promise<string>} - The translated text.
 */
export async function translateText(text, targetLang, sourceLang = 'autodetect') {
  const MAX_LENGTH = 500;
  
  if (text.length <= MAX_LENGTH) {
    return await translateChunk(text, targetLang, sourceLang);
  }

  // Split by sentences or spaces to avoid breaking words mid-sentence
  const chunks = [];
  let currentChunk = '';
  const sentences = text.match(/[^.!?\n]+[.!?\n]*|\s+/g) || [text];

  for (let part of sentences) {
    if (currentChunk.length + part.length <= MAX_LENGTH) {
      currentChunk += part;
    } else {
      if (currentChunk) chunks.push(currentChunk);
      currentChunk = part;
      
      // If a single word or part is somehow still > 500 chars, force split it
      while (currentChunk.length > MAX_LENGTH) {
        let breakIndex = currentChunk.lastIndexOf(' ', MAX_LENGTH);
        if (breakIndex === -1) breakIndex = MAX_LENGTH; // force break at exact char if no space
        chunks.push(currentChunk.substring(0, breakIndex));
        currentChunk = currentChunk.substring(breakIndex);
      }
    }
  }
  if (currentChunk) chunks.push(currentChunk);

  // Translate all chunks sequentially to avoid hitting rate limits too quickly
  let translatedResult = '';
  for (const chunk of chunks) {
    const translatedChunk = await translateChunk(chunk, targetLang, sourceLang);
    translatedResult += translatedChunk;
  }
  
  return translatedResult;
}

async function translateChunk(text, targetLang, sourceLang) {
  // To swap to Google Translate or DeepL, you would change the endpoint and add authentication headers here.
  const langpair = sourceLang === 'autodetect' ? `autodetect|${targetLang}` : `${sourceLang}|${targetLang}`;
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${langpair}`;

  try {
    const response = await fetch(url);
    const data = await response.json();
    
    // Check for API rate limiting
    if (data && data.responseStatus === 429) {
       throw new Error('Daily translation quota exceeded.');
    }
    
    if (data && data.responseData && data.responseData.translatedText) {
      // API sometimes returns the error inside translatedText
      if (data.responseData.translatedText.includes('QUERY LENGTH LIMIT EXCEEDED')) {
         throw new Error('Query length limit exceeded.');
      }
      return data.responseData.translatedText;
    } else {
      throw new Error('Translation failed or returned unexpected format.');
    }
  } catch (error) {
    console.error("Translation API Error:", error);
    throw error;
  }
}
