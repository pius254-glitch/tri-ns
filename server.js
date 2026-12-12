require('dotenv').config();
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const express = require('express');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const Database = require('better-sqlite3');

const ROOT = __dirname;
const UPLOAD_DIR = path.join(ROOT, 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new Database(path.join(ROOT, 'trins.sqlite'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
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
CREATE TABLE IF NOT EXISTS inventory_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id TEXT NOT NULL,
  size TEXT NOT NULL DEFAULT '',
  change INTEGER NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(product_id) REFERENCES products(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT UNIQUE NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  delivery_location TEXT NOT NULL DEFAULT '',
  items TEXT NOT NULL DEFAULT '[]',
  total INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  notes TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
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
app.use(cookieParser());
app.use('/images', express.static(path.join(ROOT, 'images')));
app.use('/images', express.static(path.join(ROOT, 'images/products')));
app.use('/images', express.static(UPLOAD_DIR));
app.use('/images/images', express.static(path.join(ROOT, 'images')));
app.use('/images/images', express.static(UPLOAD_DIR));
app.use(session({
  name: 'trins_admin_sid',
  secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: false, maxAge: 8 * 60 * 60 * 1000 }
}));

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, Date.now() + '-' + file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'))
  }),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, /^image\/(jpeg|png|webp|gif)$/.test(file.mimetype))
});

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

function requireAdmin(req, res, next) {
  if (!req.session.adminId) return res.status(401).json({ error: 'Admin login required' });
  next();
}

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many login attempts. Try again later.' } });

app.post('/api/admin/setup', async (req, res) => {
  if (db.prepare('SELECT COUNT(*) AS c FROM admins').get().c) return res.status(403).json({ error: 'Administrator setup is already complete' });
  if (!process.env.ADMIN_SETUP_TOKEN || req.headers['x-admin-setup-token'] !== process.env.ADMIN_SETUP_TOKEN) return res.status(403).json({ error: 'Invalid setup token' });
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (username.length < 3 || password.length < 10) return res.status(400).json({ error: 'Username is required and password must be at least 10 characters' });
  const hash = await bcrypt.hash(password, 12);
  db.prepare('INSERT INTO admins (username,password_hash) VALUES (?,?)').run(username, hash);
  res.json({ ok: true });
});

app.post('/api/admin/login', loginLimiter, async (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  const admin = db.prepare('SELECT * FROM admins WHERE username=?').get(username);
  if (!admin || !(await bcrypt.compare(password, admin.password_hash))) return res.status(401).json({ error: 'Invalid username or password' });
  req.session.adminId = admin.id;
  req.session.username = admin.username;
  res.json({ ok: true, username: admin.username });
});
app.post('/api/admin/logout', requireAdmin, (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/admin/me', requireAdmin, (req, res) => res.json({ username: req.session.username }));

app.get('/api/public/bootstrap', (req, res) => {
  const products = db.prepare('SELECT * FROM products ORDER BY collection_order, name').all().map(productRow);
  const categories = db.prepare('SELECT * FROM categories ORDER BY sort_order,name').all();
  const settings = {};
  db.prepare('SELECT key,value FROM settings').all().forEach(r => settings[r.key] = r.value);
  res.json({ products, categories, settings });
});

app.get('/api/admin/products', requireAdmin, (req, res) => {
  res.json(db.prepare('SELECT * FROM products ORDER BY collection_order,name').all().map(productRow));
});

app.post('/api/admin/products', requireAdmin, upload.array('images', 8), (req, res) => {
  const b = req.body;
  const id = String(b.id || '').trim() || ('shoe-' + crypto.randomBytes(6).toString('hex'));
  const existing = db.prepare('SELECT id FROM products WHERE id=?').get(id);
  if (existing) return res.status(409).json({ error: 'Product ID already exists' });
  const images = (req.files || []).map(f => '/uploads/' + f.filename);
  db.prepare(`INSERT INTO products (id,name,description,price,category,image,images,colors,sizes,available_sizes,stock,status,featured,collection,featured_order,collection_order) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, String(b.name || '').trim(), String(b.description || ''), b.price === '' ? null : Number(b.price), String(b.category || 'Sneakers'), images[0] || String(b.image || ''),
    JSON.stringify(images.length ? images : (b.images ? JSON.parse(b.images) : [])), JSON.stringify(JSON.parse(b.colors || '[]')), JSON.stringify(JSON.parse(b.sizes || '[]')),
    JSON.stringify(JSON.parse(b.availableSizes || b.sizes || '[]')), JSON.stringify(JSON.parse(b.stock || '{}')), String(b.status || 'available'), b.featured === 'true' ? 1 : 0, b.collection === 'false' ? 0 : 1,
    Number(b.featuredOrder || 0), Number(b.collectionOrder || 0)
  );
  res.status(201).json(productRow(db.prepare('SELECT * FROM products WHERE id=?').get(id)));
});

app.put('/api/admin/products/:id', requireAdmin, upload.array('images', 8), (req, res) => {
  const id = req.params.id;
  const old = db.prepare('SELECT * FROM products WHERE id=?').get(id);
  if (!old) return res.status(404).json({ error: 'Product not found' });
  const b = req.body;
  const uploaded = (req.files || []).map(f => '/uploads/' + f.filename);
  const images = uploaded.length ? uploaded : (b.images ? JSON.parse(b.images) : parseArray(old.images));
  const stock = b.stock ? JSON.parse(b.stock) : parseObject(old.stock);
  db.prepare(`UPDATE products SET name=?,description=?,price=?,category=?,image=?,images=?,colors=?,sizes=?,available_sizes=?,stock=?,status=?,featured=?,collection=?,featured_order=?,collection_order=?,updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(
    String(b.name || old.name), String(b.description ?? old.description), b.price === undefined || b.price === '' ? old.price : Number(b.price), String(b.category || old.category),
    images[0] || old.image, JSON.stringify(images), JSON.stringify(b.colors ? JSON.parse(b.colors) : parseArray(old.colors)), JSON.stringify(b.sizes ? JSON.parse(b.sizes) : parseArray(old.sizes)),
    JSON.stringify(b.availableSizes ? JSON.parse(b.availableSizes) : parseArray(old.available_sizes)), JSON.stringify(stock), String(b.status || old.status),
    b.featured === undefined ? old.featured : (b.featured === 'true' ? 1 : 0), b.collection === undefined ? old.collection : (b.collection === 'true' ? 1 : 0),
    b.featuredOrder === undefined ? old.featured_order : Number(b.featuredOrder), b.collectionOrder === undefined ? old.collection_order : Number(b.collectionOrder), id
  );
  res.json(productRow(db.prepare('SELECT * FROM products WHERE id=?').get(id)));
});

app.delete('/api/admin/products/:id', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM products WHERE id=?').run(req.params.id);
  res.json({ ok: true });
});

app.get('/api/admin/categories', requireAdmin, (req, res) => res.json(db.prepare('SELECT * FROM categories ORDER BY sort_order,name').all()));
app.post('/api/admin/categories', requireAdmin, upload.single('image'), (req, res) => {
  const image = req.file ? '/uploads/' + req.file.filename : String(req.body.image || '');
  db.prepare('INSERT INTO categories (name,image,sort_order) VALUES (?,?,?)').run(String(req.body.name || '').trim(), image, Number(req.body.sortOrder || 0));
  res.status(201).json(db.prepare('SELECT * FROM categories WHERE name=?').get(req.body.name));
});
app.put('/api/admin/categories/:id', requireAdmin, upload.single('image'), (req, res) => {
  const old = db.prepare('SELECT * FROM categories WHERE id=?').get(req.params.id);
  if (!old) return res.status(404).json({ error: 'Category not found' });
  const image = req.file ? '/uploads/' + req.file.filename : String(req.body.image || old.image);
  db.prepare('UPDATE categories SET name=?,image=?,sort_order=? WHERE id=?').run(String(req.body.name || old.name), image, Number(req.body.sortOrder ?? old.sort_order), req.params.id);
  res.json(db.prepare('SELECT * FROM categories WHERE id=?').get(req.params.id));
});
app.delete('/api/admin/categories/:id', requireAdmin, (req, res) => { db.prepare('DELETE FROM categories WHERE id=?').run(req.params.id); res.json({ ok: true }); });

app.post('/api/admin/products/:id/inventory', requireAdmin, (req, res) => {
  const size = String(req.body.size || '');
  const change = Number(req.body.change);
  if (!Number.isInteger(change) || !size) return res.status(400).json({ error: 'A valid size and integer stock change are required' });
  const row = db.prepare('SELECT stock FROM products WHERE id=?').get(req.params.id);
  if (!row) return res.status(404).json({ error: 'Product not found' });
  const stock = parseObject(row.stock);
  const oldQuantity = Number(stock[size] || 0);
  const next = Math.max(0, oldQuantity + change);
  stock[size] = next;
  db.prepare('UPDATE products SET stock=? WHERE id=?').run(JSON.stringify(stock), req.params.id);
  db.prepare('INSERT INTO inventory_log (product_id,size,change,reason) VALUES (?,?,?,?)').run(req.params.id, size, next - oldQuantity, String(req.body.reason || 'Admin stock update'));
  res.json({ stock });
});

app.get('/api/admin/orders', requireAdmin, (req, res) => res.json(db.prepare('SELECT * FROM orders ORDER BY created_at DESC').all().map(o => ({ ...o, items: parseArray(o.items), total: Number(o.total) }))));
app.post('/api/admin/orders', requireAdmin, (req, res) => {
  const b = req.body;
  const reference = String(b.reference || 'TRN-' + Date.now()).trim();
  const items = Array.isArray(b.items) ? b.items : [];
  const total = Number(b.total || items.reduce((n, i) => n + Number(i.price || 0) * Number(i.quantity || 0), 0));
  db.prepare('INSERT INTO orders (reference,customer_name,customer_phone,delivery_location,items,total,status,notes) VALUES (?,?,?,?,?,?,?,?)').run(reference, String(b.customerName || ''), String(b.customerPhone || ''), String(b.deliveryLocation || ''), JSON.stringify(items), total, String(b.status || 'Pending'), String(b.notes || ''));
  res.status(201).json({ reference });
});
app.put('/api/admin/orders/:reference', requireAdmin, (req, res) => {
  const b = req.body;
  db.prepare('UPDATE orders SET customer_name=?,customer_phone=?,delivery_location=?,items=?,total=?,status=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE reference=?').run(String(b.customerName || ''), String(b.customerPhone || ''), String(b.deliveryLocation || ''), JSON.stringify(Array.isArray(b.items) ? b.items : []), Number(b.total || 0), String(b.status || 'Pending'), String(b.notes || ''), req.params.reference);
  res.json({ ok: true });
});
app.delete('/api/admin/orders/:reference', requireAdmin, (req, res) => { db.prepare('DELETE FROM orders WHERE reference=?').run(req.params.reference); res.json({ ok: true }); });

app.get('/api/admin/settings', requireAdmin, (req, res) => { const settings = {}; db.prepare('SELECT key,value FROM settings').all().forEach(r => settings[r.key] = r.value); res.json(settings); });
app.put('/api/admin/settings', requireAdmin, (req, res) => { const upsert = db.prepare('INSERT INTO settings (key,value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value'); db.transaction(() => Object.entries(req.body).forEach(([key, value]) => upsert.run(key, String(value ?? ''))))(); res.json({ ok: true }); });

app.get('/api/admin/analytics', requireAdmin, (req, res) => {
  const products = db.prepare('SELECT * FROM products').all();
  let stockTotal = 0, lowStock = 0, outStock = 0;
  products.forEach(p => { const stock = parseObject(p.stock); const values = Object.values(stock).map(Number); const total = values.reduce((n, v) => n + v, 0); stockTotal += total; if (total === 0) outStock++; else if (total <= 5) lowStock++; });
  const orders = db.prepare('SELECT * FROM orders').all();
  const completed = orders.filter(o => o.status === 'Completed');
  res.json({ totalProducts: products.length, totalStock: stockTotal, lowStock, outStock, totalOrders: orders.length, pendingOrders: orders.filter(o => o.status === 'Pending').length, completedOrders: completed.length, revenue: completed.reduce((n, o) => n + Number(o.total), 0), ordersOverTime: orders, revenueOverTime: completed, categories: products.reduce((a,p) => (a[p.category]=(a[p.category]||0)+1,a), {}) });
});

app.post('/api/admin/change-password', requireAdmin, async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 10) return res.status(400).json({ error: 'Password must be at least 10 characters' });
  db.prepare('UPDATE admins SET password_hash=? WHERE id=?').run(await bcrypt.hash(password, 12), req.session.adminId);
  res.json({ ok: true });
});

app.use('/uploads', express.static(UPLOAD_DIR));
app.use(express.static(ROOT));
app.get('/admin', (req, res) => res.sendFile(path.join(ROOT, 'admin-login.html')));
app.get('/admin/dashboard', (req, res) => req.session.adminId ? res.sendFile(path.join(ROOT, 'admin-dashboard.html')) : res.redirect('/admin'));

const PORT = Number(process.env.PORT || 3000);
app.listen(PORT, () => console.log(`TRI-NS server running at http://localhost:${PORT}`));
