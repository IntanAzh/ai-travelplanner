const { GoogleGenAI } = require('@google/genai');

function getClient() {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error('GEMINI_API_KEY belum diisi di file .env.');
  }

  return new GoogleGenAI({ apiKey });
}

async function generateWithGemini(prompt) {
  const ai = getClient();
  const model = process.env.GEMINI_MODEL || 'gemini-3-flash-preview';

  const response = await ai.models.generateContent({
    model,
    contents: prompt
  });

  return response.text || 'Gemini tidak mengembalikan teks respons.';
}

module.exports = {
  generateWithGemini
};
