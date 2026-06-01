require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const { initializeDatabase } = require('./src/database/sqliteService');
const { getPlacesByDestination } = require('./src/services/openTripMapService');
const { getWeatherForecast } = require('./src/services/openWeatherService');
const { getRelevantTourismData } = require('./src/services/kaggleDataService');
const { getRelevantHotelData } = require('./src/services/hotelDataService');
const { generateWithGemini } = require('./src/services/geminiService');
const { buildTravelPlanPrompt, buildChatPrompt } = require('./src/utils/promptBuilder');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

function getTodayDateString() {
  const now = new Date();
  const localDate = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return localDate.toISOString().split('T')[0];
}

function validateTravelInput(body) {
  const requiredFields = [
    'destination',
    'startDate',
    'duration',
    'budget',
    'people',
    'interests',
    'travelStyle',
    'transportation'
  ];

  const missingFields = requiredFields.filter((field) => !body[field]);

  if (missingFields.length) {
    return `Field wajib belum lengkap: ${missingFields.join(', ')}.`;
  }

  if (Array.isArray(body.interests) && body.interests.length === 0) {
    return 'Minat wisata wajib dipilih.';
  }

  if (Number(body.duration) < 1 || Number(body.people) < 1 || Number(body.budget) < 1) {
    return 'Durasi, jumlah orang, dan budget harus lebih dari 0.';
  }

  if (body.startDate < getTodayDateString()) {
    return 'Tanggal mulai tidak boleh di masa lampau. Pilih minimal hari ini.';
  }

  return null;
}

app.post('/generate-travel-plan', async (req, res) => {
  const validationError = validateTravelInput(req.body);

  if (validationError) {
    return res.status(400).json({
      success: false,
      message: validationError
    });
  }

  const userInput = {
    destination: req.body.destination,
    startDate: req.body.startDate,
    duration: Number(req.body.duration),
    budget: Number(req.body.budget),
    people: Number(req.body.people),
    interests: Array.isArray(req.body.interests)
      ? req.body.interests
      : String(req.body.interests).split(',').map((item) => item.trim()).filter(Boolean),
    travelStyle: req.body.travelStyle,
    transportation: req.body.transportation
  };

  try {
    // Semua sumber data dikumpulkan lebih dulu agar prompt Gemini transparan dan terstruktur.
    const [openTripMapData, weatherData, kaggleData, hotelData] = await Promise.all([
      getPlacesByDestination(userInput.destination),
      getWeatherForecast(userInput.destination),
      getRelevantTourismData(userInput.destination, userInput.interests),
      getRelevantHotelData(userInput)
    ]);

    const prompt = buildTravelPlanPrompt({
      userInput,
      openTripMapData,
      weatherData,
      kaggleData,
      hotelData
    });

    const plan = await generateWithGemini(prompt);

    return res.json({
      success: true,
      plan,
      sources: {
        openTripMap: {
          ok: openTripMapData.ok,
          message: openTripMapData.message,
          totalPlaces: openTripMapData.places.length
        },
        openWeather: {
          ok: weatherData.ok,
          message: weatherData.message,
          totalForecastItems: weatherData.forecast.length
        },
        kaggleSQLite: {
          ok: kaggleData.status.available,
          message: kaggleData.status.message,
          totalPlaces: kaggleData.places.length
        },
        hotelSQLite: {
          ok: hotelData.status.available,
          message: hotelData.status.message,
          totalHotels: hotelData.hotels.length,
          totalPriceSummaries: hotelData.priceSummaries.length
        }
      },
      context: {
        userInput,
        openTripMapData,
        weatherData,
        kaggleData,
        hotelData
      }
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Terjadi kesalahan saat membuat travel planner.'
    });
  }
});

app.post('/chat-travel', async (req, res) => {
  const { question, previousPlan, userInput, contextData } = req.body;

  if (!question || !previousPlan) {
    return res.status(400).json({
      success: false,
      message: 'Pertanyaan dan itinerary sebelumnya wajib dikirim.'
    });
  }

  try {
    const prompt = buildChatPrompt({
      question,
      previousPlan,
      userInput: userInput || {},
      contextData: contextData || {}
    });

    const answer = await generateWithGemini(prompt);

    return res.json({
      success: true,
      answer
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || 'Terjadi kesalahan saat memproses chat travel.'
    });
  }
});

initializeDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`AI Travel Planner berjalan di http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Gagal menyiapkan SQLite:', error.message);
    process.exit(1);
  });
