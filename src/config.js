export const CONFIG = {
  GEMINI_API_KEY: import.meta.env.VITE_GEMINI_API_KEY,
  // Models
  VISION_MODEL: "gemini-flash-latest",
  TTS_MODEL: "gemini-2.5-flash-preview-tts",
  
  // Voice Settings
  VOICE_NAME: "Aoede", // Options: Aoede, Charon, Fenrir, Kore, Puck
  DEFAULT_LANGUAGE: "en-US",
  TARGET_LANGUAGE: "English", // Output language for TTS and Vision
  
  // System Prompt for Vision
  VISION_PROMPT: "Analyze and describe what you see in this image. Keep your response brief, conversational, and friendly (around 1 sentence).",
  FAST_VISION_PROMPT: "Describe this image very briefly in under 5 words.",
  
  // System Prompts for TTS
  TTS_PROMPT: "Say in a warm, friendly and conversational tone: ",
  
  // Commands
  COMMANDS: {
    CAMERA: /\bcamera\b/i,
    CAMERA_ON: /\bcamera\b.*\bon\b/i,
    CAMERA_OFF: /\bcamera\b.*\boff\b/i,
    SCAN: /\b(scan|describe|detect|analyze|what)\b/i,
    FAST_SCAN: /\b(fast scan|quick scan)\b/i,
    LIVE_ON: /\b(live mode|live feed).*\b(on|start|activate)\b/i,
    LIVE_OFF: /\b(live mode|live feed).*\b(off|stop|deactivate)\b/i,
    PHOTO: /\b(photo|capture|picture|save)\b/i,
    TERMINAL: /\b(terminal|log|logs)\b/i,
    HIDE: /\b(hide|close|minimize)\b/i,
    STOP: /\b(stop|quiet|cancel|end)\b/i,
    HELP: /\b(help|support|commands)\b/i,
    CLEAR: /\b(clear|reset|wipe)\b/i,
    LANG_EN: /\b(speak english|english mode)\b/i,
    LANG_ES: /\b(speak spanish|spanish mode)\b/i,
    LANG_FR: /\b(speak french|french mode)\b/i,
    TIME: /\b(time|what time|current time)\b/i,
    DATE: /\b(day is it|what day|date|today's date)\b/i,
    WEATHER: /\b(weather|temperature|how hot|how cold)\b/i,
    ASK: /^(?:iris|ask|question|tell me)\s+(.+)$/i,
    MESSAGE: /^(?:message|chat|send)\s+(.+)$/i,
  },
  
  // General QA Prompt
  QA_PROMPT: "You are IRIS, a helpful, friendly, and concise AI assistant for a visually impaired user. Answer the following question briefly: "
};
