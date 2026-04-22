import { CONFIG } from '../config';

/**
 * Service for interacting with Google Gemini API
 */
class GeminiService {
  constructor() {
    this.apiKey = CONFIG.GEMINI_API_KEY;
    this.baseUrl = "https://generativelanguage.googleapis.com/v1beta";
  }

  /**
   * Generates a conversational description of an image
   * @param {string} base64Data - Clean base64 image data (no prefix)
   * @returns {Promise<string>}
   */
  async analyzeImage(base64Data, targetLanguage = "English", isFast = false) {
    const url = `${this.baseUrl}/models/${CONFIG.VISION_MODEL}:generateContent?key=${this.apiKey}`;
    const basePrompt = isFast ? CONFIG.FAST_VISION_PROMPT : CONFIG.VISION_PROMPT;
    const languagePrompt = `\nTranslate and output your response entirely in ${targetLanguage}.`;
    const finalPrompt = basePrompt + languagePrompt;
    
    const payload = {
      contents: [{
        role: "user",
        parts: [
          { text: finalPrompt },
          { inlineData: { mimeType: "image/jpeg", data: base64Data } }
        ]
      }]
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Gemini Vision API Error");
      }

      return data?.candidates?.[0]?.content?.parts?.[0]?.text || "I'm sorry, I couldn't see anything clearly.";
    } catch (error) {
      console.error("Gemini Vision Error:", error);
      throw error;
    }
  }

  /**
   * Generates a conversational answer to a general text question
   * @param {string} question - The user's question
   * @param {string} targetLanguage - Target response language
   * @returns {Promise<string>}
   */
  async askQuestion(question, targetLanguage = "English") {
    const url = `${this.baseUrl}/models/${CONFIG.VISION_MODEL}:generateContent?key=${this.apiKey}`;
    const languagePrompt = `\nAnswer strictly in ${targetLanguage}.`;
    const finalPrompt = CONFIG.QA_PROMPT + " " + question + languagePrompt;
    
    const payload = {
      contents: [{
        role: "user",
        parts: [{ text: finalPrompt }]
      }]
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error?.message || "Gemini QA API Error");
      }

      return data?.candidates?.[0]?.content?.parts?.[0]?.text || "I'm sorry, I couldn't process that question.";
    } catch (error) {
      console.error("Gemini QA Error:", error);
      throw error;
    }
  }

  /**
   * Generates audio from text using Gemini's TTS capabilities
   * @param {string} text - The text to speak
   * @returns {Promise<Blob>} - Audio blob (WAV)
   */
  async generateSpeech(text, targetLanguage = "English") {
    const url = `${this.baseUrl}/models/${CONFIG.TTS_MODEL}:generateContent?key=${this.apiKey}`;
    const languageInstruction = `\nYou must speak entirely in ${targetLanguage}. Text to speak: `;
    const payload = {
      contents: [{ parts: [{ text: `${CONFIG.TTS_PROMPT}${languageInstruction}${text}` }] }],
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: CONFIG.VOICE_NAME } }
        }
      }
    };

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error?.message || "Gemini TTS API Error");
      }

      const inlineData = result?.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inlineData || !inlineData.data) {
        throw new Error("No audio data received from Gemini");
      }

      const rateMatch = inlineData.mimeType?.match(/rate=(\d+)/);
      const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;

      // Decode Base64 to PCM
      const binaryString = atob(inlineData.data);
      const pcmBytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        pcmBytes[i] = binaryString.charCodeAt(i);
      }

      // Convert PCM to WAV
      return this._createWavBlob(pcmBytes, sampleRate);
    } catch (error) {
      console.error("Gemini TTS Error:", error);
      throw error;
    }
  }

  /**
   * Internal helper to wrap PCM data in a WAV container
   */
  _createWavBlob(pcmBytes, sampleRate) {
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
    const blockAlign = (numChannels * bitsPerSample) / 8;
    const dataSize = pcmBytes.length;
    
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeString = (v, offset, str) => {
      for (let i = 0; i < str.length; i++) {
        v.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeString(view, 8, 'WAVE');
    writeString(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    writeString(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    const pcmView = new Uint8Array(buffer, 44);
    pcmView.set(pcmBytes);

    return new Blob([buffer], { type: 'audio/wav' });
  }
}

export const gemini = new GeminiService();
