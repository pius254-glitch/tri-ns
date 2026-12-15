require('dotenv').config();
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const express = require('express');
const helmet = require('helmet');
const Database = require('better-sqlite3');

const ROOT = __dirname;

const db = new Database(path.join(ROOT, 'trins.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT UNIQUE NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price INTEGER,
  category TEXT NOT NULL,
  image TEXT NOT NULL DEFAULT '',
  images TEXT NOT NULL DEFAULT '[]',
  colors TEXT NOT NULL DEFAULT '[]',
  sizes TEXT NOT NULL DEFAULT '[]',
  available_sizes TEXT NOT NULL DEFAULT '[]',
  stock TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'available',
  featured INTEGER NOT NULL DEFAULT 0,
  collection INTEGER NOT NULL DEFAULT 1,
  featured_order INTEGER NOT NULL DEFAULT 0,
  collection_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`);

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '5mb' }));
app.use('/images', express.static(path.join(ROOT, 'images')));
app.use('/images', express.static(path.join(ROOT, 'images/products')));
app.use('/images/images', express.static(path.join(ROOT, 'images')));
app.use(express.static(ROOT));

function parseArray(value, fallback = []) { try { const x = JSON.parse(value); return Array.isArray(x) ? x : fallback; } catch { return fallback; } }
function parseObject(value, fallback = {}) { try { const x = JSON.parse(value); return x && typeof x === 'object' ? x : fallback; } catch { return fallback; } }
function productRow(row) {
  if (!row) return null;
  return { ...row, price: row.price == null ? null : Number(row.price), images: parseArray(row.images), colors: parseArray(row.colors), sizes: parseArray(row.sizes), availableSizes: parseArray(row.available_sizes), stock: parseObject(row.stock), featured: !!row.featured, collection: !!row.collection };
}

function seedDatabase() {
  const count = db.prepare('SELECT COUNT(*) AS c FROM products').get().c;
  if (!count) {
    const source = fs.readFileSync(path.join(ROOT, 'products.js'), 'utf8');
    const context = { window: {} };
    vm.runInNewContext(source, context);
    const products = context.window.PRODUCTS || [];
    const insert = db.prepare(`INSERT INTO products (id,name,description,price,category,image,images,colors,sizes,available_sizes,stock,status,featured,collection,featured_order,collection_order) VALUES (@id,@name,@description,@price,@category,@image,@images,@colors,@sizes,@available_sizes,@stock,@status,@featured,@collection,@featured_order,@collection_order)`);
    db.transaction(() => products.forEach((p, i) => insert.run({
      id: p.id, name: p.name, description: p.description || '', price: p.price,
      category: p.category || 'Sneakers', image: Array.isArray(p.image) ? (p.image[0] || '') : (p.image || ''), images: JSON.stringify(Array.isArray(p.images) ? p.images : (Array.isArray(p.image) ? p.image : (p.image ? [p.image] : []))),
      colors: JSON.stringify(p.colors || []), sizes: JSON.stringify(p.sizes || []), available_sizes: JSON.stringify(p.availableSizes || []),
      stock: JSON.stringify(p.stock || {}), status: p.status || 'available', featured: p.featured ? 1 : 0, collection: 1,
      featured_order: i, collection_order: i
    })))();
  }

  const categoryCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (!categoryCount) {
    const names = ['Sneakers','Sports Shoes','Casual Shoes','Sandals','Clogs','Formal Shoes'];
    const insert = db.prepare('INSERT INTO categories (name,image,sort_order) VALUES (?,?,?)');
    db.transaction(() => names.forEach((name, i) => insert.run(name, '', i)))();
  }

  const settings = {
    shopName: 'TRI-NS Foot Hub', phone: '0727339838', whatsapp: '254727339838', location: 'Gataka Road, Ongata Rongai, Kajiado County',
    description: 'Discover stylish and affordable footwear at TRI-NS Shoe Shop.', instagram: '', facebook: '', tiktok: ''
  };
  const upsert = db.prepare('INSERT OR IGNORE INTO settings (key,value) VALUES (?,?)');
  db.transaction(() => Object.entries(settings).forEach(([key, value]) => upsert.run(key, value)))();
}
seedDatabase();

app.get('/api/public/bootstrap', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY collection_order, name').all().map(productRow);
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order,name').all();
  const settings = {};
  db.prepare('SELECT key,value FROM settings').all().forEach(r => settings[r.key] = r.value);
  res.json({ products, categories, settings });
});

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => console.log(`TRI-NS storefront running at http://localhost:${PORT}`));
