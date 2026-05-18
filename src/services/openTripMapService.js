const axios = require('axios');

const BASE_URL = 'https://api.opentripmap.com/0.1/en/places';

async function getDestinationCoordinates(destination) {
  const apiKey = process.env.OPENTRIPMAP_API_KEY;

  if (!apiKey) {
    return {
      ok: false,
      message: 'OPENTRIPMAP_API_KEY belum diisi di file .env.',
      data: null
    };
  }

  const response = await axios.get(`${BASE_URL}/geoname`, {
    params: {
      name: destination,
      apikey: apiKey
    },
    timeout: 15000
  });

  if (!response.data || !response.data.lat || !response.data.lon) {
    return {
      ok: false,
      message: 'Koordinat tujuan tidak ditemukan di OpenTripMap.',
      data: null
    };
  }

  return {
    ok: true,
    message: 'Koordinat tujuan ditemukan.',
    data: {
      lat: response.data.lat,
      lon: response.data.lon,
      name: response.data.name,
      country: response.data.country
    }
  };
}

async function getPlacesByDestination(destination, limit = 12) {
  try {
    const coordinateResult = await getDestinationCoordinates(destination);

    if (!coordinateResult.ok) {
      return {
        ok: false,
        message: coordinateResult.message,
        places: [],
        coordinates: null
      };
    }

    const apiKey = process.env.OPENTRIPMAP_API_KEY;
    const response = await axios.get(`${BASE_URL}/radius`, {
      params: {
        radius: 12000,
        lon: coordinateResult.data.lon,
        lat: coordinateResult.data.lat,
        kinds: 'interesting_places,cultural,natural,beaches,museums,historic,architecture',
        rate: 2,
        limit,
        format: 'json',
        apikey: apiKey
      },
      timeout: 15000
    });

    const rawPlaces = Array.isArray(response.data) ? response.data : [];
    const places = rawPlaces
      .filter((place) => place.name)
      .map((place) => ({
        name: place.name,
        kinds: place.kinds,
        distance_meters: Math.round(place.dist || 0),
        xid: place.xid,
        lat: place.point ? place.point.lat : null,
        lon: place.point ? place.point.lon : null
      }));

    return {
      ok: true,
      message: places.length
        ? 'Data destinasi OpenTripMap berhasil diambil.'
        : 'OpenTripMap tidak mengembalikan tempat wisata bernama untuk tujuan ini.',
      places,
      coordinates: coordinateResult.data
    };
  } catch (error) {
    return {
      ok: false,
      message: `Gagal mengambil data OpenTripMap: ${error.response?.data?.message || error.message}`,
      places: [],
      coordinates: null
    };
  }
}

module.exports = {
  getPlacesByDestination
};
