const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const {
  clearTourismPlaces,
  insertTourismPlace,
  searchTourismPlaces
} = require('../database/sqliteService');

const dataDirectory = path.resolve(process.cwd(), 'data');
const templateHeader = 'city,name,category,description,estimated_cost,ideal_duration,interest_tags';

function getLowerKeyMap(row) {
  const lowerKeyMap = Object.keys(row).reduce((result, key) => {
    result[key.replace(/^\uFEFF/, '').trim().toLowerCase()] = row[key];
    return result;
  }, {});

  return lowerKeyMap;
}

function buildBaliDescription(lowerKeyMap) {
  const details = [
    lowerKeyMap.kecamatan ? `Kecamatan: ${lowerKeyMap.kecamatan}` : '',
    lowerKeyMap.kabupaten_kota ? `Kabupaten/Kota: ${lowerKeyMap.kabupaten_kota}` : '',
    lowerKeyMap.rating ? `Rating: ${lowerKeyMap.rating}` : '',
    lowerKeyMap.jumlah_rating ? `Jumlah rating: ${lowerKeyMap.jumlah_rating}` : '',
    lowerKeyMap.latitude && lowerKeyMap.longitude
      ? `Koordinat: ${lowerKeyMap.latitude}, ${lowerKeyMap.longitude}`
      : '',
    lowerKeyMap.link_google_maps ? `Google Maps: ${lowerKeyMap.link_google_maps}` : ''
  ].filter(Boolean);

  return details.join('. ');
}

function normalizeStandardRow(row, sourceFile) {
  const lowerKeyMap = getLowerKeyMap(row);
  const isBaliDestinationFile = sourceFile.toLowerCase().includes('bali_tourist_destination');
  const cityFromDataset =
    lowerKeyMap.city ||
    lowerKeyMap.kota ||
    lowerKeyMap.location ||
    lowerKeyMap.lokasi ||
    lowerKeyMap.place_city ||
    lowerKeyMap.kabupaten_kota ||
    '';

  return {
    city:
      isBaliDestinationFile && cityFromDataset
        ? `${cityFromDataset}, Bali`
        : cityFromDataset,
    name:
      lowerKeyMap.name ||
      lowerKeyMap.place_name ||
      lowerKeyMap.nama ||
      lowerKeyMap.nama_tempat ||
      lowerKeyMap.nama_tempat_wisata ||
      lowerKeyMap.destination ||
      '',
    category:
      lowerKeyMap.category ||
      lowerKeyMap.kategori ||
      lowerKeyMap.type ||
      lowerKeyMap.jenis ||
      '',
    description:
      lowerKeyMap.description ||
      lowerKeyMap.deskripsi ||
      lowerKeyMap.overview ||
      lowerKeyMap.about ||
      (isBaliDestinationFile ? buildBaliDescription(lowerKeyMap) : '') ||
      '',
    estimated_cost:
      lowerKeyMap.estimated_cost ||
      lowerKeyMap.price ||
      lowerKeyMap.ticket_price ||
      lowerKeyMap.harga ||
      lowerKeyMap.biaya ||
      '',
    ideal_duration:
      lowerKeyMap.ideal_duration ||
      lowerKeyMap.duration ||
      lowerKeyMap.durasi ||
      '',
    interest_tags:
      lowerKeyMap.interest_tags ||
      lowerKeyMap.tags ||
      lowerKeyMap.interests ||
      lowerKeyMap.minat ||
      lowerKeyMap.kategori ||
      '',
    source: sourceFile
  };
}

function normalizePackageRows(row, sourceFile) {
  const lowerKeyMap = getLowerKeyMap(row);
  const packageId = lowerKeyMap.package || '';
  const city = lowerKeyMap.city || lowerKeyMap.kota || '';
  const placeColumns = Object.keys(lowerKeyMap).filter((key) => key.startsWith('place_tourism'));

  return placeColumns
    .map((key) => lowerKeyMap[key])
    .filter(Boolean)
    .map((placeName) => ({
      city,
      name: placeName,
      category: 'Paket wisata',
      description: `Tempat ini muncul dalam paket wisata ${packageId} untuk kota ${city}.`,
      estimated_cost: '',
      ideal_duration: '',
      interest_tags: 'paket wisata',
      source: sourceFile
    }));
}

function normalizeRows(row, sourceFile) {
  const lowerKeyMap = getLowerKeyMap(row);
  const hasPackageTourismColumns = Object.keys(lowerKeyMap).some((key) => key.startsWith('place_tourism'));

  if (hasPackageTourismColumns) {
    return normalizePackageRows(row, sourceFile);
  }

  return [normalizeStandardRow(row, sourceFile)].filter((normalized) => normalized.name);
}

function getCsvFiles() {
  if (!fs.existsSync(dataDirectory)) {
    return [];
  }

  return fs
    .readdirSync(dataDirectory)
    .filter((fileName) => fileName.toLowerCase().endsWith('.csv'))
    .map((fileName) => path.join(dataDirectory, fileName));
}

function hasOnlyHeaderTemplate(filePath) {
  if (!fs.existsSync(filePath)) {
    return false;
  }

  const content = fs.readFileSync(filePath, 'utf8').trim();
  return content === templateHeader;
}

async function importCsvToSQLite() {
  const csvFiles = getCsvFiles().filter((filePath) => !hasOnlyHeaderTemplate(filePath));

  if (!csvFiles.length) {
    return {
      available: false,
      importedCount: 0,
      message: 'Dataset CSV Kaggle belum tersedia atau masih berupa template. Letakkan file CSV wisata di folder data/.'
    };
  }

  const rows = [];

  for (const filePath of csvFiles) {
    const sourceFile = path.basename(filePath);

    await new Promise((resolve, reject) => {
      fs.createReadStream(filePath)
        .pipe(csv())
        .on('data', (row) => {
          const normalizedRows = normalizeRows(row, sourceFile);
          rows.push(...normalizedRows.filter((normalized) => normalized.name));
        })
        .on('end', resolve)
        .on('error', reject);
    });
  }

  await clearTourismPlaces();

  for (const row of rows) {
    await insertTourismPlace(row);
  }

  return {
    available: rows.length > 0,
    importedCount: rows.length,
    message: rows.length
      ? `Berhasil memuat ${rows.length} baris dari ${csvFiles.length} file CSV Kaggle ke SQLite.`
      : 'Dataset CSV ditemukan, tetapi tidak ada baris valid yang memiliki nama tempat wisata.'
  };
}

async function getRelevantTourismData(destination, interests) {
  const importStatus = await importCsvToSQLite();

  if (!importStatus.available) {
    return {
      status: importStatus,
      places: []
    };
  }

  const places = await searchTourismPlaces(destination, interests);

  return {
    status: importStatus,
    places
  };
}

module.exports = {
  getRelevantTourismData,
  importCsvToSQLite
};
