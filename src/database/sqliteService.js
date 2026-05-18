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

module.exports = {
  initializeDatabase,
  clearTourismPlaces,
  insertTourismPlace,
  searchTourismPlaces
};
