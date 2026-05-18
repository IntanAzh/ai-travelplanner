const axios = require('axios');

async function getWeatherForecast(destination) {
  const apiKey = process.env.OPENWEATHER_API_KEY;

  if (!apiKey) {
    return {
      ok: false,
      message: 'OPENWEATHER_API_KEY belum diisi di file .env.',
      forecast: []
    };
  }

  try {
    const response = await axios.get('https://api.openweathermap.org/data/2.5/forecast', {
      params: {
        q: destination,
        appid: apiKey,
        units: 'metric',
        lang: 'id'
      },
      timeout: 15000
    });

    const forecast = (response.data.list || []).slice(0, 16).map((item) => ({
      waktu: item.dt_txt,
      suhu_celsius: item.main?.temp,
      kondisi: item.weather?.[0]?.description || '',
      peluang_hujan_persen: item.pop !== undefined ? Math.round(item.pop * 100) : null,
      kelembapan_persen: item.main?.humidity
    }));

    return {
      ok: true,
      message: 'Data prakiraan cuaca OpenWeather berhasil diambil.',
      city: response.data.city?.name || destination,
      forecast
    };
  } catch (error) {
    return {
      ok: false,
      message: `Gagal mengambil data cuaca OpenWeather: ${error.response?.data?.message || error.message}`,
      forecast: []
    };
  }
}

module.exports = {
  getWeatherForecast
};
