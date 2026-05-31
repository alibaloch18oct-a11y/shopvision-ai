const path = require("path");
const Database = require("better-sqlite3");

const dbPath = path.join(__dirname, "..", "shopvision.db");
const db = new Database(dbPath);

db.pragma("journal_mode = WAL");

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT,
    model TEXT,
    price INTEGER NOT NULL DEFAULT 0,
    stock INTEGER NOT NULL DEFAULT 0,
    condition TEXT,
    pta_status TEXT,
    jv_status TEXT,
    warranty TEXT,
    colors TEXT,
    storage TEXT,
    image_url TEXT,
    notes TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT,
    customer_phone TEXT,
    question TEXT NOT NULL,
    ai_reply TEXT NOT NULL,
    ai_mode TEXT DEFAULT 'local',
    matched_product_id INTEGER,
    status TEXT DEFAULT 'New',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    shop_name TEXT NOT NULL DEFAULT 'ShopVision Mobile Store',
    shop_tagline TEXT NOT NULL DEFAULT 'AI powered mobile shop assistant',
    whatsapp_number TEXT NOT NULL DEFAULT '923001234567',
    owner_name TEXT DEFAULT 'Shop Owner',
    address TEXT DEFAULT 'Hyderabad, Pakistan',
    ai_tone TEXT DEFAULT 'friendly',
    shop_policy TEXT DEFAULT 'Always reply in friendly Roman Urdu. Ask customer if they want box or kit. Mention final deal can be confirmed on WhatsApp.',
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT DEFAULT CURRENT_TIMESTAMP
  );
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  const names = columns.map((col) => col.name);

  if (!names.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn("products", "storage", "TEXT");
ensureColumn("products", "image_url", "TEXT");

ensureColumn("leads", "status", "TEXT DEFAULT 'New'");
ensureColumn("leads", "ai_mode", "TEXT DEFAULT 'local'");

ensureColumn("settings", "ai_tone", "TEXT DEFAULT 'friendly'");
ensureColumn(
  "settings",
  "shop_policy",
  "TEXT DEFAULT 'Always reply in friendly Roman Urdu. Ask customer if they want box or kit. Mention final deal can be confirmed on WhatsApp.'"
);

function seedSettings() {
  const existing = db.prepare("SELECT * FROM settings WHERE id = 1").get();

  if (existing) return;

  db.prepare(`
    INSERT INTO settings
    (id, shop_name, shop_tagline, whatsapp_number, owner_name, address, ai_tone, shop_policy)
    VALUES
    (
      1,
      'ShopVision Mobile Store',
      'AI powered mobile shop assistant',
      '923001234567',
      'Shop Owner',
      'Hyderabad, Pakistan',
      'friendly',
      'Always reply in friendly Roman Urdu. Ask customer if they want box or kit. Mention final deal can be confirmed on WhatsApp.'
    )
  `).run();
}

function seedProducts() {
  const count = db.prepare("SELECT COUNT(*) as total FROM products").get();

  if (count.total > 0) return;

  const insert = db.prepare(`
    INSERT INTO products 
    (name, brand, model, price, stock, condition, pta_status, jv_status, warranty, colors, storage, image_url, notes)
    VALUES 
    (@name, @brand, @model, @price, @stock, @condition, @pta_status, @jv_status, @warranty, @colors, @storage, @image_url, @notes)
  `);

  const demoProducts = [
    {
      name: "iPhone 15 JV",
      brand: "Apple",
      model: "iPhone 15",
      price: 185000,
      stock: 4,
      condition: "Like New",
      pta_status: "Non PTA",
      jv_status: "JV",
      warranty: "7 days checking warranty",
      colors: "Black, Blue, Pink",
      storage: "128GB",
      image_url: "https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=900",
      notes: "Kit available. Box price separate."
    },
    {
      name: "iPhone 14 Pro PTA",
      brand: "Apple",
      model: "iPhone 14 Pro",
      price: 265000,
      stock: 2,
      condition: "Used",
      pta_status: "PTA Approved",
      jv_status: "Not JV",
      warranty: "10 days checking warranty",
      colors: "Purple, Gold",
      storage: "256GB",
      image_url: "https://images.unsplash.com/photo-1678685888221-cda773a3dcdb?w=900",
      notes: "Battery health 88% to 92%."
    },
    {
      name: "Samsung S23 Ultra",
      brand: "Samsung",
      model: "S23 Ultra",
      price: 210000,
      stock: 3,
      condition: "Used",
      pta_status: "CPID Approved",
      jv_status: "Not JV",
      warranty: "7 days checking warranty",
      colors: "Black, Green",
      storage: "256GB",
      image_url: "https://images.unsplash.com/photo-1678911820864-e2c567c655d7?w=900",
      notes: "Original panel. Clean condition."
    }
  ];

  for (const product of demoProducts) {
    insert.run(product);
  }
}

seedSettings();
seedProducts();

module.exports = db;