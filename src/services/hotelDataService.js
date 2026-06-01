const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const XLSX = require('xlsx');
const {
  clearHotelRecommendations,
  clearHotelPriceSummaries,
  insertHotelRecommendation,
  insertHotelPriceSummary,
  searchHotels,
  searchHotelPriceSummaries
} = require('../database/sqliteService');

const dataDirectory = path.resolve(process.cwd(), 'data');

function getLowerKeyMap(row) {
  return Object.keys(row).reduce((result, key) => {
    result[String(key).replace(/^\uFEFF/, '').trim().toLowerCase()] = row[key];
    return result;
  }, {});
}

function toCleanString(value) {
  if (value === null || value === undefined) {
    return '';
  }

  return String(value).trim();
}

function parseIdr(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.round(value);
  }

  const text = String(value);
  const digits = text.replace(/[^\d]/g, '');

  if (!digits) {
    return null;
  }

  return Number(digits);
}

function formatFacilities(values) {
  return values
    .map(toCleanString)
    .filter((value) => value && value.toLowerCase() !== 'fasilitas_tambahan')
    .join('; ');
}

function inferCity(row, sourceFile) {
  const lower = getLowerKeyMap(row);
  const source = sourceFile.toLowerCase();

  if (lower.destination_city || lower.city || lower.kota) {
    return toCleanString(lower.destination_city || lower.city || lower.kota);
  }

  if (lower.wilayah && String(lower.wilayah).toLowerCase().includes('yogyakarta')) {
    return 'Yogyakarta';
  }

  if (source.includes('yogyakarta')) {
    return 'Yogyakarta';
  }

  if (source.includes('lombok')) {
    return 'Lombok';
  }

  if (source.includes('bali')) {
    return 'Bali';
  }

  return '';
}

function normalizeArea(value) {
  const area = toCleanString(value);

  if (/^https?:\/\//i.test(area)) {
    return '';
  }

  return area;
}

function normalizeHotelRow(row, sourceFile) {
  const lower = getLowerKeyMap(row);
  const source = sourceFile.toLowerCase();
  const name = toCleanString(
    lower.hotel_name ||
      lower['nama hotel'] ||
      lower.nama_hotel ||
      lower.name ||
      lower.hotel ||
      lower.nama
  );

  if (!name) {
    return null;
  }

  const priceValue =
    lower.observed_price_idr_per_night ||
    lower.harga ||
    lower.price_idr ||
    lower.price ||
    lower['harga per malam'];
  const priceIdr = parseIdr(priceValue);
  const sourcePlatform = toCleanString(
    lower.source_platform ||
      (source.includes('traveloka') ? 'Traveloka' : '') ||
      (source.includes('kayak') ? 'KAYAK' : '') ||
      (source.includes('lombok') ? 'Google Hotels dataset' : '') ||
      (source.includes('xlsx') ? 'HotelFinalDataset' : '')
  );
  const facilities = formatFacilities([
    lower.facilities_displayed,
    lower.main_features,
    lower.fasilitas_1,
    lower.fasilitas_2,
    lower.fasilitas_3,
    lower.fasilitas_4
  ]);

  return {
    city: inferCity(row, sourceFile),
    area: normalizeArea(lower.area || lower.wilayah || lower.place || lower.state || lower.city),
    name,
    hotel_type: toCleanString(lower.jenis || lower.type || lower.budget_segment_derived),
    rating: toCleanString(lower.rating_score || lower['rating angka'] || lower.rating),
    review_count: toCleanString(lower.review_count || lower.reviewscount || lower.n_reviews || lower.jumlah_review),
    rating_label: toCleanString(lower.rating_label || lower.predikat),
    price_idr: source.includes('hotelfinaldataset') ? null : priceIdr,
    price_text: toCleanString(priceValue),
    facilities,
    source_platform: sourcePlatform,
    source_url: toCleanString(lower.source_url || lower.link || lower.place),
    retrieved_date: toCleanString(lower.retrieved_date),
    notes: toCleanString(lower.data_status || lower.price_basis || lower.usage_note),
    source: sourceFile
  };
}

function normalizeSummaryRow(row, sourceFile) {
  const lower = getLowerKeyMap(row);

  if (!lower.destination_city || !lower.min_observed_price_idr) {
    return null;
  }

  return {
    city: toCleanString(lower.destination_city),
    hotel_records: parseIdr(lower.hotel_records) || 0,
    min_price_idr: parseIdr(lower.min_observed_price_idr) || 0,
    average_price_idr: parseIdr(lower.average_observed_price_idr) || 0,
    max_price_idr: parseIdr(lower.max_observed_price_idr) || 0,
    budget_hotel_count: parseIdr(lower.budget_hotel_count_le_500k) || 0,
    midrange_hotel_count: parseIdr(lower.midrange_hotel_count_500k_to_1m) || 0,
    premium_hotel_count: parseIdr(lower.premium_hotel_count_above_1m) || 0,
    source_platform: toCleanString(lower.source_platform),
    retrieved_date: toCleanString(lower.retrieved_date),
    usage_note: toCleanString(lower.usage_note),
    source: sourceFile
  };
}

function getHotelFiles() {
  if (!fs.existsSync(dataDirectory)) {
    return [];
  }

  return fs
    .readdirSync(dataDirectory)
    .filter((fileName) => {
      const lower = fileName.toLowerCase();
      return (
        (lower.endsWith('.csv') || lower.endsWith('.xlsx')) &&
        (lower.includes('hotel') || lower.includes('kayak'))
      );
    })
    .map((fileName) => path.join(dataDirectory, fileName));
}

function readCsvRows(filePath) {
  return new Promise((resolve, reject) => {
    const rows = [];
    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (row) => rows.push(row))
      .on('end', () => resolve(rows))
      .on('error', reject);
  });
}

function readXlsxRows(filePath) {
  const workbook = XLSX.readFile(filePath);
  return workbook.SheetNames.flatMap((sheetName) => {
    const sheet = workbook.Sheets[sheetName];
    return XLSX.utils.sheet_to_json(sheet, { defval: '' });
  });
}

async function importHotelDataToSQLite() {
  const files = getHotelFiles();

  if (!files.length) {
    return {
      available: false,
      importedHotels: 0,
      importedSummaries: 0,
      message: 'Dataset hotel belum tersedia. Letakkan file CSV/XLSX hotel di folder data/.'
    };
  }

  const hotels = [];
  const summaries = [];

  for (const filePath of files) {
    const sourceFile = path.basename(filePath);
    const rows = sourceFile.toLowerCase().endsWith('.xlsx')
      ? readXlsxRows(filePath)
      : await readCsvRows(filePath);

    for (const row of rows) {
      const summary = normalizeSummaryRow(row, sourceFile);
      if (summary) {
        summaries.push(summary);
        continue;
      }

      const hotel = normalizeHotelRow(row, sourceFile);
      if (hotel) {
        hotels.push(hotel);
      }
    }
  }

  await clearHotelRecommendations();
  await clearHotelPriceSummaries();

  for (const hotel of hotels) {
    await insertHotelRecommendation(hotel);
  }

  for (const summary of summaries) {
    await insertHotelPriceSummary(summary);
  }

  return {
    available: hotels.length > 0 || summaries.length > 0,
    importedHotels: hotels.length,
    importedSummaries: summaries.length,
    message: `Berhasil memuat ${hotels.length} hotel dan ${summaries.length} ringkasan harga dari ${files.length} file dataset hotel ke SQLite.`
  };
}

async function getRelevantHotelData(userInput) {
  const importStatus = await importHotelDataToSQLite();

  if (!importStatus.available) {
    return {
      status: importStatus,
      priceSummaries: [],
      hotels: []
    };
  }

  const [priceSummaries, hotels] = await Promise.all([
    searchHotelPriceSummaries(userInput.destination),
    searchHotels(userInput.destination, userInput.budget, userInput.people, userInput.duration)
  ]);

  return {
    status: importStatus,
    priceSummaries,
    hotels
  };
}

module.exports = {
  getRelevantHotelData,
  importHotelDataToSQLite
};
