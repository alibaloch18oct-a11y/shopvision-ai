require("dotenv").config();

const express = require("express");
const cors = require("cors");
const Groq = require("groq-sdk");
const db = require("./db");

const app = express();

const PORT = process.env.PORT || 5300;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const GROQ_API_KEY = process.env.GROQ_API_KEY || "";
const GROQ_MODEL = process.env.GROQ_MODEL || "llama-3.1-8b-instant";
const AI_MODE = process.env.AI_MODE || "local";

const groq = GROQ_API_KEY ? new Groq({ apiKey: GROQ_API_KEY }) : null;

const allowedOrigins = [
  FRONTEND_URL,
  "http://127.0.0.1:5173",
  "http://localhost:5173"
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);

      if (allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      if (origin.includes("vercel.app")) {
        return callback(null, true);
      }

      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true
  })
);

app.use(express.json({ limit: "2mb" }));

function getSettings() {
  return db.prepare("SELECT * FROM settings WHERE id = 1").get();
}

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function formatPrice(price) {
  return `Rs ${Number(price || 0).toLocaleString("en-PK")}`;
}

function getAllProducts() {
  return db.prepare("SELECT * FROM products ORDER BY id DESC").all();
}

function extractBudget(question) {
  const q = normalizeText(question);

  const lakhMatch = q.match(/(\d+)\s*(lakh|lac|laakh)/);
  if (lakhMatch) return Number(lakhMatch[1]) * 100000;

  const kMatch = q.match(/(\d+)\s*k/);
  if (kMatch) return Number(kMatch[1]) * 1000;

  const rsMatch = q.match(/(\d{5,7})/);
  if (rsMatch) return Number(rsMatch[1]);

  return null;
}

function findBestProduct(question) {
  const q = normalizeText(question);
  const budget = extractBudget(question);
  const products = getAllProducts();

  let bestProduct = null;
  let bestScore = 0;

  for (const product of products) {
    const productText = normalizeText(
      [
        product.name,
        product.brand,
        product.model,
        product.condition,
        product.pta_status,
        product.jv_status,
        product.warranty,
        product.colors,
        product.storage,
        product.notes
      ].join(" ")
    );

    let score = 0;

    const words = q.split(" ").filter(Boolean);

    for (const word of words) {
      if (word.length < 2) continue;
      if (productText.includes(word)) score += 2;
    }

    if (q.includes("iphone") && productText.includes("iphone")) score += 8;
    if (q.includes("samsung") && productText.includes("samsung")) score += 8;
    if (q.includes("apple") && productText.includes("apple")) score += 5;
    if (q.includes("pta") && productText.includes("pta")) score += 4;
    if (q.includes("non pta") && productText.includes("non pta")) score += 5;
    if (q.includes("cpid") && productText.includes("cpid")) score += 5;
    if (q.includes("jv") && productText.includes("jv")) score += 4;
    if (q.includes("box") && productText.includes("box")) score += 2;
    if (q.includes("kit") && productText.includes("kit")) score += 2;

    const modelWords = normalizeText(product.model).split(" ").filter(Boolean);
    for (const modelWord of modelWords) {
      if (q.includes(modelWord)) score += 6;
    }

    const storageWords = normalizeText(product.storage).split(" ").filter(Boolean);
    for (const storageWord of storageWords) {
      if (q.includes(storageWord)) score += 3;
    }

    if (budget) {
      const price = Number(product.price || 0);
      if (price <= budget) score += 6;
      if (price > budget && price <= budget + 20000) score += 3;
      if (price > budget + 50000) score -= 3;
    }

    if (Number(product.stock || 0) > 0) score += 2;

    if (score > bestScore) {
      bestScore = score;
      bestProduct = product;
    }
  }

  if (bestScore < 2) return null;

  return bestProduct;
}

function findSuggestedProducts(question, limit = 5) {
  const q = normalizeText(question);
  const budget = extractBudget(question);
  const products = getAllProducts();

  return products
    .map((product) => {
      let score = 0;
      const text = normalizeText(
        [
          product.name,
          product.brand,
          product.model,
          product.condition,
          product.pta_status,
          product.jv_status,
          product.colors,
          product.storage,
          product.notes
        ].join(" ")
      );

      for (const word of q.split(" ").filter(Boolean)) {
        if (word.length > 1 && text.includes(word)) score += 2;
      }

      if (budget) {
        const price = Number(product.price || 0);
        if (price <= budget) score += 8;
        if (price > budget && price <= budget + 25000) score += 4;
        if (price > budget + 50000) score -= 4;
      }

      if (Number(product.stock || 0) > 0) score += 2;

      return { ...product, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

function buildLocalAiReply(question, product) {
  const q = normalizeText(question);
  const budget = extractBudget(question);

  if (!product) {
    return [
      "Bhai is model ki exact availability abhi confirm karni hogi.",
      "Aap please model, storage, PTA/JV status aur budget bata dein.",
      "Main shop owner ko aapka message forward karwa deta hoon."
    ].join(" ");
  }

  let reply = "";

  if (Number(product.stock || 0) > 0) {
    reply += `Bhai ${product.name} available hai. `;
  } else {
    reply += `Bhai ${product.name} abhi out of stock hai, lekin demand note kar sakte hain. `;
  }

  reply += `Price ${formatPrice(product.price)} hai. `;

  if (budget) {
    if (Number(product.price) <= budget) {
      reply += `Ye aapke budget ${formatPrice(budget)} ke andar aa raha hai. `;
    } else {
      reply += `Ye aapke budget ${formatPrice(budget)} se thora upar hai, lekin deal discuss ho sakti hai. `;
    }
  }

  if (product.storage) reply += `Storage ${product.storage} hai. `;
  if (product.colors) reply += `Colors ${product.colors} available hain. `;
  if (product.condition) reply += `Condition ${product.condition} hai. `;
  if (product.pta_status) reply += `PTA status ${product.pta_status} hai. `;
  if (product.jv_status) reply += `JV status ${product.jv_status} hai. `;
  if (product.warranty) reply += `Warranty ${product.warranty} hai. `;
  if (product.notes) reply += `Note: ${product.notes} `;

  if (q.includes("box")) {
    reply += "Aap box chahte ho to box wali final availability confirm karwa deta hoon. ";
  } else if (q.includes("kit")) {
    reply += "Kit option ke liye final condition aur accessories confirm karwa deta hoon. ";
  } else {
    reply += "Aap box chahte ho ya kit? ";
  }

  reply += "Final deal ke liye WhatsApp par confirm kar sakte hain.";

  return reply.trim();
}

function productSummaryForAI(products) {
  if (!products.length) return "No products available.";

  return products
    .map((product, index) => {
      return `${index + 1}. ${product.name} | Brand: ${product.brand || "-"} | Model: ${product.model || "-"} | Price: ${formatPrice(product.price)} | Stock: ${product.stock} | Storage: ${product.storage || "-"} | Colors: ${product.colors || "-"} | Condition: ${product.condition || "-"} | PTA: ${product.pta_status || "-"} | JV: ${product.jv_status || "-"} | Warranty: ${product.warranty || "-"} | Notes: ${product.notes || "-"}`;
    })
    .join("\n");
}

async function buildGroqAiReply({ question, product, suggestedProducts, settings }) {
  if (!groq) {
    return buildLocalAiReply(question, product);
  }

  const systemPrompt = `
You are ShopVision AI, an AI salesman for a mobile/electronics shop in Pakistan.

Reply style:
- Reply in Roman Urdu.
- Sound friendly, confident, and natural like a real mobile shop salesman.
- Keep reply short but useful.
- Mention exact price, stock, PTA/JV, storage, colors, warranty if available.
- Never invent products, prices, stock, PTA/JV, warranty, colors, or storage.
- If customer asks for a product not in inventory, politely say exact availability must be confirmed.
- If customer gives budget, suggest best matching product from inventory.
- Always end with a helpful question or WhatsApp confirmation line.
- Do not use markdown bullets unless useful.
- Do not say you are an AI model.

Shop tone: ${settings.ai_tone || "friendly"}
Shop policy: ${settings.shop_policy || ""}
Shop name: ${settings.shop_name || "ShopVision Mobile Store"}
Shop address: ${settings.address || ""}
`;

  const userPrompt = `
Customer question:
"${question}"

Best matched product:
${product ? productSummaryForAI([product]) : "No direct match"}

Suggested inventory:
${productSummaryForAI(suggestedProducts)}

Write the best reply for this customer.
`;

  try {
    const completion = await groq.chat.completions.create({
      model: GROQ_MODEL,
      temperature: 0.4,
      max_tokens: 260,
      messages: [
        {
          role: "system",
          content: systemPrompt
        },
        {
          role: "user",
          content: userPrompt
        }
      ]
    });

    const reply = completion.choices?.[0]?.message?.content?.trim();

    if (!reply) {
      return buildLocalAiReply(question, product);
    }

    return reply;
  } catch (error) {
    console.error("Groq AI failed. Falling back to local reply:", error.message);
    return buildLocalAiReply(question, product);
  }
}

function cleanPhone(phone) {
  let value = String(phone || "").replace(/[^\d]/g, "");

  if (value.startsWith("03")) {
    value = "92" + value.slice(1);
  }

  if (value.startsWith("3")) {
    value = "92" + value;
  }

  return value;
}

app.get("/", (req, res) => {
  res.json({
    app: "ShopVision AI",
    status: "running",
    message: "Backend is working"
  });
});

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    app: "ShopVision AI",
    backend: "running",
    port: PORT,
    aiMode: AI_MODE,
    groqReady: Boolean(GROQ_API_KEY)
  });
});

app.post("/api/admin/login", (req, res) => {
  try {
    const { password } = req.body;

    if (String(password || "") !== ADMIN_PASSWORD) {
      return res.status(401).json({
        ok: false,
        error: "Invalid admin password"
      });
    }

    res.json({
      ok: true,
      message: "Login successful"
    });
  } catch {
    res.status(500).json({
      ok: false,
      error: "Login failed"
    });
  }
});

app.get("/api/settings", (req, res) => {
  try {
    const settings = getSettings();
    res.json({ ok: true, settings });
  } catch (error) {
    console.error("Load settings error:", error);
    res.status(500).json({ ok: false, error: "Failed to load settings" });
  }
});

app.put("/api/settings", (req, res) => {
  try {
    const current = getSettings();

    const data = {
      shop_name: String(req.body.shop_name ?? current.shop_name ?? "").trim(),
      shop_tagline: String(req.body.shop_tagline ?? current.shop_tagline ?? "").trim(),
      whatsapp_number: cleanPhone(req.body.whatsapp_number ?? current.whatsapp_number ?? ""),
      owner_name: String(req.body.owner_name ?? current.owner_name ?? "").trim(),
      address: String(req.body.address ?? current.address ?? "").trim(),
      ai_tone: String(req.body.ai_tone ?? current.ai_tone ?? "friendly").trim(),
      shop_policy: String(req.body.shop_policy ?? current.shop_policy ?? "").trim()
    };

    if (!data.shop_name) data.shop_name = "ShopVision Mobile Store";
    if (!data.whatsapp_number) data.whatsapp_number = "923001234567";
    if (!data.ai_tone) data.ai_tone = "friendly";

    db.prepare(`
      UPDATE settings SET
        shop_name = @shop_name,
        shop_tagline = @shop_tagline,
        whatsapp_number = @whatsapp_number,
        owner_name = @owner_name,
        address = @address,
        ai_tone = @ai_tone,
        shop_policy = @shop_policy,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = 1
    `).run(data);

    const settings = getSettings();

    res.json({ ok: true, settings });
  } catch (error) {
    console.error("Update settings error:", error);
    res.status(500).json({ ok: false, error: "Failed to update settings" });
  }
});

app.get("/api/products", (req, res) => {
  try {
    const products = getAllProducts();
    res.json({ ok: true, products });
  } catch (error) {
    console.error("Load products error:", error);
    res.status(500).json({ ok: false, error: "Failed to load products" });
  }
});

app.post("/api/products", (req, res) => {
  try {
    const {
      name,
      brand,
      model,
      price,
      stock,
      condition,
      pta_status,
      jv_status,
      warranty,
      colors,
      storage,
      image_url,
      notes
    } = req.body;

    if (!String(name || "").trim()) {
      return res.status(400).json({ ok: false, error: "Product name is required" });
    }

    const result = db.prepare(`
      INSERT INTO products 
      (name, brand, model, price, stock, condition, pta_status, jv_status, warranty, colors, storage, image_url, notes)
      VALUES 
      (@name, @brand, @model, @price, @stock, @condition, @pta_status, @jv_status, @warranty, @colors, @storage, @image_url, @notes)
    `).run({
      name: String(name || "").trim(),
      brand: String(brand || "").trim(),
      model: String(model || "").trim(),
      price: Number(price || 0),
      stock: Number(stock || 0),
      condition: String(condition || "").trim(),
      pta_status: String(pta_status || "").trim(),
      jv_status: String(jv_status || "").trim(),
      warranty: String(warranty || "").trim(),
      colors: String(colors || "").trim(),
      storage: String(storage || "").trim(),
      image_url: String(image_url || "").trim(),
      notes: String(notes || "").trim()
    });

    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(result.lastInsertRowid);
    res.json({ ok: true, product });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({ ok: false, error: "Failed to create product" });
  }
});

app.put("/api/products/:id", (req, res) => {
  try {
    const id = Number(req.params.id);
    const oldProduct = db.prepare("SELECT * FROM products WHERE id = ?").get(id);

    if (!oldProduct) {
      return res.status(404).json({ ok: false, error: "Product not found" });
    }

    const updated = {
      id,
      name: String(req.body.name ?? oldProduct.name ?? "").trim(),
      brand: String(req.body.brand ?? oldProduct.brand ?? "").trim(),
      model: String(req.body.model ?? oldProduct.model ?? "").trim(),
      price: Number(req.body.price ?? oldProduct.price ?? 0),
      stock: Number(req.body.stock ?? oldProduct.stock ?? 0),
      condition: String(req.body.condition ?? oldProduct.condition ?? "").trim(),
      pta_status: String(req.body.pta_status ?? oldProduct.pta_status ?? "").trim(),
      jv_status: String(req.body.jv_status ?? oldProduct.jv_status ?? "").trim(),
      warranty: String(req.body.warranty ?? oldProduct.warranty ?? "").trim(),
      colors: String(req.body.colors ?? oldProduct.colors ?? "").trim(),
      storage: String(req.body.storage ?? oldProduct.storage ?? "").trim(),
      image_url: String(req.body.image_url ?? oldProduct.image_url ?? "").trim(),
      notes: String(req.body.notes ?? oldProduct.notes ?? "").trim()
    };

    if (!updated.name) {
      return res.status(400).json({ ok: false, error: "Product name is required" });
    }

    db.prepare(`
      UPDATE products SET
        name = @name,
        brand = @brand,
        model = @model,
        price = @price,
        stock = @stock,
        condition = @condition,
        pta_status = @pta_status,
        jv_status = @jv_status,
        warranty = @warranty,
        colors = @colors,
        storage = @storage,
        image_url = @image_url,
        notes = @notes,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = @id
    `).run(updated);

    const product = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
    res.json({ ok: true, product });
  } catch (error) {
    console.error("Update product error:", error);
    res.status(500).json({ ok: false, error: "Failed to update product" });
  }
});

app.delete("/api/products/:id", (req, res) => {
  try {
    db.prepare("DELETE FROM products WHERE id = ?").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error("Delete product error:", error);
    res.status(500).json({ ok: false, error: "Failed to delete product" });
  }
});

app.post("/api/chat", async (req, res) => {
  try {
    const { question, customer_name, customer_phone } = req.body;

    if (!String(question || "").trim()) {
      return res.status(400).json({ ok: false, error: "Question is required" });
    }

    const settings = getSettings();
    const product = findBestProduct(question);
    const suggestedProducts = findSuggestedProducts(question, 5);

    const shouldUseGroq = AI_MODE === "groq" && Boolean(GROQ_API_KEY);

    const aiReply = shouldUseGroq
      ? await buildGroqAiReply({
          question,
          product,
          suggestedProducts,
          settings
        })
      : buildLocalAiReply(question, product);

    const usedMode = shouldUseGroq ? "groq" : "local";

    const result = db.prepare(`
      INSERT INTO leads
      (customer_name, customer_phone, question, ai_reply, ai_mode, matched_product_id, status)
      VALUES
      (@customer_name, @customer_phone, @question, @ai_reply, @ai_mode, @matched_product_id, 'New')
    `).run({
      customer_name: String(customer_name || "").trim(),
      customer_phone: cleanPhone(customer_phone || ""),
      question: String(question || "").trim(),
      ai_reply: aiReply,
      ai_mode: usedMode,
      matched_product_id: product ? product.id : null
    });

    const whatsappText = encodeURIComponent(aiReply);
    const whatsappUrl = `https://wa.me/${settings.whatsapp_number}?text=${whatsappText}`;

    res.json({
      ok: true,
      reply: aiReply,
      aiMode: usedMode,
      groqReady: Boolean(GROQ_API_KEY),
      matchedProduct: product,
      suggestedProducts,
      leadId: result.lastInsertRowid,
      whatsappNumber: settings.whatsapp_number,
      whatsappUrl
    });
  } catch (error) {
    console.error("Chat error:", error);
    res.status(500).json({ ok: false, error: "Chat failed" });
  }
});

app.get("/api/leads", (req, res) => {
  try {
    const leads = db.prepare(`
      SELECT 
        leads.*,
        products.name as matched_product_name
      FROM leads
      LEFT JOIN products ON products.id = leads.matched_product_id
      ORDER BY leads.id DESC
    `).all();

    res.json({ ok: true, leads });
  } catch (error) {
    console.error("Load leads error:", error);
    res.status(500).json({ ok: false, error: "Failed to load leads" });
  }
});

app.put("/api/leads/:id/status", (req, res) => {
  try {
    const id = Number(req.params.id);
    const status = String(req.body.status || "New").trim();

    const allowed = ["New", "Contacted", "Closed"];
    const safeStatus = allowed.includes(status) ? status : "New";

    db.prepare("UPDATE leads SET status = ? WHERE id = ?").run(safeStatus, id);

    const lead = db.prepare("SELECT * FROM leads WHERE id = ?").get(id);

    res.json({ ok: true, lead });
  } catch (error) {
    console.error("Update lead status error:", error);
    res.status(500).json({ ok: false, error: "Failed to update lead status" });
  }
});

app.delete("/api/leads/:id", (req, res) => {
  try {
    db.prepare("DELETE FROM leads WHERE id = ?").run(Number(req.params.id));
    res.json({ ok: true });
  } catch (error) {
    console.error("Delete lead error:", error);
    res.status(500).json({ ok: false, error: "Failed to delete lead" });
  }
});

app.listen(PORT, () => {
  console.log(`ShopVision AI backend running on http://localhost:${PORT}`);
  console.log(`AI_MODE=${AI_MODE}`);
  console.log(`Groq ready: ${Boolean(GROQ_API_KEY)}`);
});