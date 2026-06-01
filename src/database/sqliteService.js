const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const databasePath = process.env.DATABASE_URL || './database/travel.db';
const resolvedDatabasePath = path.resolve(process.cwd(), databasePath);

let db;

function getDb() {
  if (!db) {
    db = new sqlite3.Database(resolvedDatabasePath);
  }

  return db;
}

function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().run(sql, params, function handleRun(error) {
      if (error) {
        reject(error);
        return;
      }

      resolve({ id: this.lastID, changes: this.changes });
    });
  });
}

function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    getDb().all(sql, params, (error, rows) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(rows);
    });
  });
}

async function initializeDatabase() {
  await run(`
    CREATE TABLE IF NOT EXISTS tourism_places (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city TEXT,
      name TEXT NOT NULL,
      category TEXT,
      description TEXT,
      estimated_cost TEXT,
      ideal_duration TEXT,
      interest_tags TEXT,
      source TEXT DEFAULT 'kaggle_csv',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS hotel_recommendations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city TEXT,
      area TEXT,
      name TEXT NOT NULL,
      hotel_type TEXT,
      rating TEXT,
      review_count TEXT,
      rating_label TEXT,
      price_idr INTEGER,
      price_text TEXT,
      facilities TEXT,
      source_platform TEXT,
      source_url TEXT,
      retrieved_date TEXT,
      notes TEXT,
      source TEXT DEFAULT 'hotel_dataset',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await run(`
    CREATE TABLE IF NOT EXISTS hotel_price_summaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      city TEXT NOT NULL,
      hotel_records INTEGER,
      min_price_idr INTEGER,
      average_price_idr INTEGER,
      max_price_idr INTEGER,
      budget_hotel_count INTEGER,
      midrange_hotel_count INTEGER,
      premium_hotel_count INTEGER,
      source_platform TEXT,
      retrieved_date TEXT,
      usage_note TEXT,
      source TEXT DEFAULT 'hotel_summary_dataset',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);
}

async function clearTourismPlaces() {
  await run('DELETE FROM tourism_places');
}

async function insertTourismPlace(place) {
  await run(
    `
      INSERT INTO tourism_places (
        city,
        name,
        category,
        description,
        estimated_cost,
        ideal_duration,
        interest_tags,
        source
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      place.city || '',
      place.name || '',
      place.category || '',
      place.description || '',
      place.estimated_cost || '',
      place.ideal_duration || '',
      place.interest_tags || '',
      place.source || 'kaggle_csv'
    ]
  );
}

async function searchTourismPlaces(destination, interests = []) {
  const normalizedDestination = `%${String(destination || '').toLowerCase()}%`;
  const interestTerms = Array.isArray(interests)
    ? interests
    : String(interests || '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);

  const rows = await all(
    `
      SELECT city, name, category, description, estimated_cost, ideal_duration, interest_tags
      FROM tourism_places
      WHERE lower(city) LIKE ?
         OR lower(name) LIKE ?
         OR lower(description) LIKE ?
      LIMIT 40
    `,
    [normalizedDestination, normalizedDestination, normalizedDestination]
  );

  if (!interestTerms.length) {
    return rows.slice(0, 12);
  }

  const loweredInterests = interestTerms.map((item) => item.toLowerCase());
  const scoredRows = rows.map((row) => {
    const haystack = `${row.category || ''} ${row.description || ''} ${row.interest_tags || ''}`.toLowerCase();
    const score = loweredInterests.reduce((total, interest) => {
      return haystack.includes(interest) ? total + 1 : total;
    }, 0);

    return { ...row, score };
  });

  return scoredRows
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map(({ score, ...row }) => row);
}

async function clearHotelRecommendations() {
  await run('DELETE FROM hotel_recommendations');
}

async function clearHotelPriceSummaries() {
  await run('DELETE FROM hotel_price_summaries');
}

async function insertHotelRecommendation(hotel) {
  await run(
    `
      INSERT INTO hotel_recommendations (
        city,
        area,
        name,
        hotel_type,
        rating,
        review_count,
        rating_label,
        price_idr,
        price_text,
        facilities,
        source_platform,
        source_url,
        retrieved_date,
        notes,
        source
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      hotel.city || '',
      hotel.area || '',
      hotel.name || '',
      hotel.hotel_type || '',
      hotel.rating || '',
      hotel.review_count || '',
      hotel.rating_label || '',
      Number.isFinite(Number(hotel.price_idr)) ? Number(hotel.price_idr) : null,
      hotel.price_text || '',
      hotel.facilities || '',
      hotel.source_platform || '',
      hotel.source_url || '',
      hotel.retrieved_date || '',
      hotel.notes || '',
      hotel.source || 'hotel_dataset'
    ]
  );
}

async function insertHotelPriceSummary(summary) {
  await run(
    `
      INSERT INTO hotel_price_summaries (
        city,
        hotel_records,
        min_price_idr,
        average_price_idr,
        max_price_idr,
        budget_hotel_count,
        midrange_hotel_count,
        premium_hotel_count,
        source_platform,
        retrieved_date,
        usage_note,
        source
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      summary.city || '',
      Number(summary.hotel_records || 0),
      Number(summary.min_price_idr || 0),
      Number(summary.average_price_idr || 0),
      Number(summary.max_price_idr || 0),
      Number(summary.budget_hotel_count || 0),
      Number(summary.midrange_hotel_count || 0),
      Number(summary.premium_hotel_count || 0),
      summary.source_platform || '',
      summary.retrieved_date || '',
      summary.usage_note || '',
      summary.source || 'hotel_summary_dataset'
    ]
  );
}

async function searchHotels(destination, budgetTotal = 0, people = 1, duration = 1) {
  const normalizedDestination = `%${String(destination || '').toLowerCase()}%`;
  const rows = await all(
    `
      SELECT
        city,
        area,
        name,
        hotel_type,
        rating,
        review_count,
        rating_label,
        price_idr,
        price_text,
        facilities,
        source_platform,
        source_url,
        retrieved_date,
        notes,
        source
      FROM hotel_recommendations
      WHERE lower(city) LIKE ?
         OR lower(area) LIKE ?
         OR lower(name) LIKE ?
         OR lower(notes) LIKE ?
      LIMIT 120
    `,
    [normalizedDestination, normalizedDestination, normalizedDestination, normalizedDestination]
  );

  const nights = Math.max(Number(duration) - 1, 1);
  const perNightBudgetHint = Number(budgetTotal) > 0
    ? Math.round(Number(budgetTotal) * 0.35 / nights)
    : 0;

  return rows
    .map((row) => {
      const price = Number(row.price_idr || 0);
      const priceScore = perNightBudgetHint && price
        ? Math.max(0, 100 - Math.abs(price - perNightBudgetHint) / Math.max(perNightBudgetHint, 1) * 100)
        : 0;
      const ratingScore = Number(row.rating || 0) * 10;
      const sourceScore = String(row.source_platform || '').toLowerCase().includes('traveloka') ? 8 : 0;

      return {
        ...row,
        estimated_total_for_trip_idr: price ? price * nights : null,
        budget_fit_note: perNightBudgetHint
          ? `Patokan hotel sekitar Rp ${perNightBudgetHint.toLocaleString('id-ID')} per malam berdasarkan 35% budget total dan ${nights} malam.`
          : 'Patokan budget hotel tidak dihitung karena budget tidak tersedia.',
        score: priceScore + ratingScore + sourceScore
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 10)
    .map(({ score, ...row }) => row);
}

async function searchHotelPriceSummaries(destination) {
  const normalizedDestination = `%${String(destination || '').toLowerCase()}%`;

  return all(
    `
      SELECT
        city,
        hotel_records,
        min_price_idr,
        average_price_idr,
        max_price_idr,
        budget_hotel_count,
        midrange_hotel_count,
        premium_hotel_count,
        source_platform,
        retrieved_date,
        usage_note,
        source
      FROM hotel_price_summaries
      WHERE lower(city) LIKE ?
      LIMIT 6
    `,
    [normalizedDestination]
  );
}

module.exports = {
  initializeDatabase,
  clearTourismPlaces,
  insertTourismPlace,
  searchTourismPlaces,
  clearHotelRecommendations,
  clearHotelPriceSummaries,
  insertHotelRecommendation,
  insertHotelPriceSummary,
  searchHotels,
  searchHotelPriceSummaries
};
