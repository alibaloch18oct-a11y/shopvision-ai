import { useEffect, useMemo, useState } from "react";
import axios from "axios";
import {
  Bot,
  BrainCircuit,
  Copy,
  ExternalLink,
  ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageCircle,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserRound,
  Warehouse
} from "lucide-react";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5300";

const emptyProduct = {
  name: "",
  brand: "",
  model: "",
  price: "",
  stock: "",
  condition: "",
  pta_status: "",
  jv_status: "",
  warranty: "",
  colors: "",
  storage: "",
  image_url: "",
  notes: ""
};

const emptySettings = {
  shop_name: "ShopVision Mobile Store",
  shop_tagline: "AI powered mobile shop assistant",
  whatsapp_number: "923001234567",
  owner_name: "Shop Owner",
  address: "Hyderabad, Pakistan",
  ai_tone: "friendly",
  shop_policy:
    "Always reply in friendly Roman Urdu. Ask customer if they want box or kit. Mention final deal can be confirmed on WhatsApp."
};

const quickQuestions = [
  "bhai iphone 15 jv kitne ka ha?",
  "iphone 14 pro pta available ha?",
  "mere budget 2 lakh tak best phone konsa ha?",
  "samsung s23 ultra cpid price?",
  "iphone box pack available ha?"
];

function money(value) {
  return `Rs ${Number(value || 0).toLocaleString("en-PK")}`;
}

function normalizePhone(phone) {
  let value = String(phone || "").replace(/[^\d]/g, "");
  if (value.startsWith("03")) value = "92" + value.slice(1);
  if (value.startsWith("3")) value = "92" + value;
  return value;
}

function ProductImage({ src, alt }) {
  if (!src) {
    return (
      <div className="image-placeholder">
        <ImageIcon size={26} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      className="product-img"
      onError={(event) => {
        event.currentTarget.style.display = "none";
      }}
    />
  );
}

function App() {
  const [view, setView] = useState("shop");
  const [activeAdminTab, setActiveAdminTab] = useState("dashboard");
  const [backendOk, setBackendOk] = useState(false);
  const [loading, setLoading] = useState(false);

  const [serverAiMode, setServerAiMode] = useState("local");
  const [groqReady, setGroqReady] = useState(false);
  const [lastAiMode, setLastAiMode] = useState("");

  const [settings, setSettings] = useState(emptySettings);
  const [settingsForm, setSettingsForm] = useState(emptySettings);

  const [products, setProducts] = useState([]);
  const [leads, setLeads] = useState([]);

  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(
    localStorage.getItem("shopvision_admin") === "yes"
  );
  const [adminPassword, setAdminPassword] = useState("");

  const [productForm, setProductForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);
  const [productSearch, setProductSearch] = useState("");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [question, setQuestion] = useState("bhai iphone 15 jv kitne ka ha?");
  const [chatReply, setChatReply] = useState("");
  const [matchedProduct, setMatchedProduct] = useState(null);
  const [suggestedProducts, setSuggestedProducts] = useState([]);
  const [whatsappUrl, setWhatsappUrl] = useState("");

  const filteredProducts = useMemo(() => {
    const q = productSearch.toLowerCase().trim();

    if (!q) return products;

    return products.filter((product) => {
      const text = [
        product.name,
        product.brand,
        product.model,
        product.price,
        product.stock,
        product.condition,
        product.pta_status,
        product.jv_status,
        product.warranty,
        product.colors,
        product.storage,
        product.notes
      ]
        .join(" ")
        .toLowerCase();

      return text.includes(q);
    });
  }, [products, productSearch]);

  const dashboardStats = useMemo(() => {
    const totalProducts = products.length;
    const totalStock = products.reduce((sum, item) => sum + Number(item.stock || 0), 0);
    const totalValue = products.reduce(
      (sum, item) => sum + Number(item.price || 0) * Number(item.stock || 0),
      0
    );

    const newLeads = leads.filter((lead) => lead.status === "New").length;
    const contactedLeads = leads.filter((lead) => lead.status === "Contacted").length;
    const closedLeads = leads.filter((lead) => lead.status === "Closed").length;
    const groqLeads = leads.filter((lead) => lead.ai_mode === "groq").length;
    const localLeads = leads.filter((lead) => lead.ai_mode !== "groq").length;

    return {
      totalProducts,
      totalStock,
      totalValue,
      totalLeads: leads.length,
      newLeads,
      contactedLeads,
      closedLeads,
      groqLeads,
      localLeads
    };
  }, [products, leads]);

  async function checkBackend() {
    try {
      const res = await axios.get(`${API_URL}/api/health`);
      setBackendOk(Boolean(res.data.ok));
      setServerAiMode(res.data.aiMode || "local");
      setGroqReady(Boolean(res.data.groqReady));
    } catch {
      setBackendOk(false);
      setServerAiMode("local");
      setGroqReady(false);
    }
  }

  async function loadSettings() {
    try {
      const res = await axios.get(`${API_URL}/api/settings`);
      const data = res.data.settings || emptySettings;
      setSettings(data);
      setSettingsForm(data);
    } catch {
      setSettings(emptySettings);
      setSettingsForm(emptySettings);
    }
  }

  async function loadProducts() {
    try {
      const res = await axios.get(`${API_URL}/api/products`);
      setProducts(res.data.products || []);
    } catch {
      alert("Products load nahi ho rahe. Backend check karo.");
    }
  }

  async function loadLeads() {
    try {
      const res = await axios.get(`${API_URL}/api/leads`);
      setLeads(res.data.leads || []);
    } catch {
      alert("Leads load nahi ho rahe. Backend check karo.");
    }
  }

  async function refreshAll() {
    setLoading(true);
    await checkBackend();
    await loadSettings();
    await loadProducts();
    await loadLeads();
    setLoading(false);
  }

  useEffect(() => {
    refreshAll();
  }, []);

  async function loginAdmin(event) {
    event.preventDefault();

    try {
      const res = await axios.post(`${API_URL}/api/admin/login`, {
        password: adminPassword
      });

      if (res.data.ok) {
        localStorage.setItem("shopvision_admin", "yes");
        setIsAdminLoggedIn(true);
        setAdminPassword("");
        setView("admin");
      }
    } catch {
      alert("Wrong admin password.");
    }
  }

  function logoutAdmin() {
    localStorage.removeItem("shopvision_admin");
    setIsAdminLoggedIn(false);
    setView("shop");
    setActiveAdminTab("dashboard");
  }

  function updateProductField(field, value) {
    setProductForm((prev) => ({
      ...prev,
      [field]: value
    }));
  }

  function updateSettingsField(field, value) {
    setSettingsForm((prev) => ({
      ...prev,
      [field]: value
    }));
  }

  function resetProductForm() {
    setEditingId(null);
    setProductForm(emptyProduct);
  }

  function startEdit(product) {
    setEditingId(product.id);

    setProductForm({
      name: product.name || "",
      brand: product.brand || "",
      model: product.model || "",
      price: product.price || "",
      stock: product.stock || "",
      condition: product.condition || "",
      pta_status: product.pta_status || "",
      jv_status: product.jv_status || "",
      warranty: product.warranty || "",
      colors: product.colors || "",
      storage: product.storage || "",
      image_url: product.image_url || "",
      notes: product.notes || ""
    });

    setActiveAdminTab("inventory");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(event) {
    event.preventDefault();

    if (!productForm.name.trim()) {
      alert("Product name required hai.");
      return;
    }

    try {
      const payload = {
        ...productForm,
        price: Number(productForm.price || 0),
        stock: Number(productForm.stock || 0)
      };

      if (editingId) {
        await axios.put(`${API_URL}/api/products/${editingId}`, payload);
      } else {
        await axios.post(`${API_URL}/api/products`, payload);
      }

      resetProductForm();
      await loadProducts();

      alert(editingId ? "Product update ho gaya." : "Product add ho gaya.");
    } catch {
      alert("Product save nahi hua. Backend check karo.");
    }
  }

  async function deleteProduct(id) {
    const yes = confirm("Delete this product?");
    if (!yes) return;

    try {
      await axios.delete(`${API_URL}/api/products/${id}`);
      await loadProducts();
    } catch {
      alert("Product delete nahi hua.");
    }
  }

  async function saveSettings(event) {
    event.preventDefault();

    try {
      const res = await axios.put(`${API_URL}/api/settings`, settingsForm);
      setSettings(res.data.settings || settingsForm);
      setSettingsForm(res.data.settings || settingsForm);
      alert("Shop settings save ho gayi.");
    } catch {
      alert("Settings save nahi hui.");
    }
  }

  async function askAI(event) {
    event.preventDefault();

    if (!question.trim()) {
      alert("Customer question likho.");
      return;
    }

    setLoading(true);
    setChatReply("");
    setMatchedProduct(null);
    setSuggestedProducts([]);
    setWhatsappUrl("");
    setLastAiMode("");

    try {
      const res = await axios.post(`${API_URL}/api/chat`, {
        customer_name: customerName,
        customer_phone: customerPhone,
        question
      });

      setChatReply(res.data.reply || "");
      setMatchedProduct(res.data.matchedProduct || null);
      setSuggestedProducts(res.data.suggestedProducts || []);
      setWhatsappUrl(res.data.whatsappUrl || "");
      setLastAiMode(res.data.aiMode || "local");

      await loadLeads();
      await checkBackend();
    } catch {
      alert("AI reply nahi de raha. Backend check karo.");
    } finally {
      setLoading(false);
    }
  }

  async function copyReply() {
    if (!chatReply) return;
    await navigator.clipboard.writeText(chatReply);
    alert("Reply copy ho gaya.");
  }

  async function updateLeadStatus(id, status) {
    try {
      await axios.put(`${API_URL}/api/leads/${id}/status`, { status });
      await loadLeads();
    } catch {
      alert("Lead status update nahi hua.");
    }
  }

  async function deleteLead(id) {
    const yes = confirm("Delete this lead?");
    if (!yes) return;

    try {
      await axios.delete(`${API_URL}/api/leads/${id}`);
      await loadLeads();
    } catch {
      alert("Lead delete nahi hua.");
    }
  }

  function customerWhatsappLink(lead) {
    const phone = normalizePhone(lead.customer_phone);
    const message = encodeURIComponent(
      lead.ai_reply || "Assalam o Alaikum, aap ne product ke bare mein poocha tha."
    );
    if (!phone) return "";
    return `https://wa.me/${phone}?text=${message}`;
  }

  function renderAiModeBadge(mode) {
    if (mode === "groq") {
      return (
        <span className="ai-mode-badge groq">
          <Sparkles size={14} />
          Groq AI
        </span>
      );
    }

    return (
      <span className="ai-mode-badge local">
        <Bot size={14} />
        Local AI
      </span>
    );
  }

  if (view === "login") {
    return (
      <div className="login-page">
        <div className="login-card">
          <div className="login-logo">
            <Lock size={34} />
          </div>

          <h1>Admin Login</h1>
          <p>Shop owner dashboard access</p>

          <form onSubmit={loginAdmin} className="form">
            <label>Password</label>
            <input
              type="password"
              value={adminPassword}
              onChange={(event) => setAdminPassword(event.target.value)}
              placeholder="Enter admin password"
            />

            <button className="primary-btn">
              <ShieldCheck size={18} />
              Login
            </button>

            <button type="button" className="secondary-btn" onClick={() => setView("shop")}>
              Back to Customer Shop
            </button>
          </form>

          <div className="hint-box">
            Default password: <strong>admin123</strong>
          </div>
        </div>
      </div>
    );
  }

  if (view === "shop") {
    return (
      <div className="public-page">
        <header className="public-header">
          <div className="public-brand">
            <div className="brand-icon">
              <Bot size={28} />
            </div>

            <div>
              <h1>{settings.shop_name}</h1>
              <p>{settings.shop_tagline}</p>
            </div>
          </div>

          <div className="public-actions">
            <span className={backendOk ? "public-status online" : "public-status offline"}>
              {backendOk ? "AI Online" : "AI Offline"}
            </span>

            {renderAiModeBadge(serverAiMode === "groq" && groqReady ? "groq" : "local")}

            <button onClick={() => (isAdminLoggedIn ? setView("admin") : setView("login"))}>
              Admin
            </button>
          </div>
        </header>

        <main className="public-main">
          <section className="hero-card">
            <div>
              <span className="hero-badge">Roman Urdu AI Salesman</span>
              <h2>Ask price, PTA, JV, color, stock — AI jawab dega.</h2>
              <p>
                Example: <strong>bhai iphone 15 jv kitne ka ha?</strong>
              </p>

              <div className="hero-mini-grid">
                <div>
                  <strong>{products.length}</strong>
                  <span>Products</span>
                </div>

                <div>
                  <strong>{settings.address}</strong>
                  <span>Shop Location</span>
                </div>

                <div>
                  <strong>WhatsApp</strong>
                  <span>{settings.whatsapp_number}</span>
                </div>
              </div>
            </div>
          </section>

          <section className="customer-layout">
            <div className="customer-chat-card">
              <div className="panel-title">
                <MessageCircle />
                <div>
                  <h3>Customer Chat</h3>
                  <p>Roman Urdu mein apna question likhein.</p>
                </div>
              </div>

              <div className="quick-questions">
                {quickQuestions.map((item) => (
                  <button key={item} type="button" onClick={() => setQuestion(item)}>
                    {item}
                  </button>
                ))}
              </div>

              <form onSubmit={askAI} className="form">
                <label>Your Name optional</label>
                <input
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Ali, Ahmed..."
                />

                <label>Your Phone optional</label>
                <input
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="03xxxxxxxxx"
                />

                <label>Question</label>
                <textarea
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  placeholder="bhai iphone 15 jv kitne ka ha?"
                  rows={6}
                />

                <button className="primary-btn" disabled={loading}>
                  <Bot size={18} />
                  {loading ? "AI thinking..." : "Ask ShopVision AI"}
                </button>
              </form>
            </div>

            <div className="customer-reply-card">
              <div className="panel-title">
                <BrainCircuit />
                <div>
                  <h3>AI Reply</h3>
                  <p>Inventory ke hisaab se jawab.</p>
                </div>
              </div>

              {!chatReply && (
                <div className="empty-box">
                  Question send karein. AI reply yahan show hoga.
                </div>
              )}

              {chatReply && (
                <>
                  <div className="reply-meta">
                    {renderAiModeBadge(lastAiMode)}
                  </div>

                  <div className="reply-box">{chatReply}</div>

                  {matchedProduct && (
                    <div className="matched-card matched-product-large">
                      <ProductImage src={matchedProduct.image_url} alt={matchedProduct.name} />
                      <div>
                        <h4>Matched Product</h4>
                        <p>{matchedProduct.name}</p>
                        <strong>{money(matchedProduct.price)}</strong>
                      </div>
                    </div>
                  )}

                  {suggestedProducts.length > 1 && (
                    <div className="suggested-row">
                      <h4>Suggested Options</h4>
                      <div className="suggested-grid">
                        {suggestedProducts.slice(0, 3).map((product) => (
                          <div key={product.id} className="suggested-card">
                            <strong>{product.name}</strong>
                            <span>{money(product.price)}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="actions-row">
                    <button onClick={copyReply} className="secondary-btn">
                      <Copy size={18} />
                      Copy Reply
                    </button>

                    {whatsappUrl && (
                      <a href={whatsappUrl} target="_blank" className="whatsapp-btn">
                        <ExternalLink size={18} />
                        Open Shop WhatsApp
                      </a>
                    )}
                  </div>
                </>
              )}
            </div>
          </section>

          <section className="public-products">
            <div className="section-head">
              <h3>Available Products</h3>
              <p>Customer ko shop ki available inventory ka idea milega.</p>
            </div>

            <div className="public-product-grid">
              {products.slice(0, 8).map((product) => (
                <div key={product.id} className="public-product-card">
                  <ProductImage src={product.image_url} alt={product.name} />

                  <h4>{product.name}</h4>
                  <p>
                    {product.storage} · {product.condition}
                  </p>

                  <div className="tags">
                    <span>{product.pta_status || "PTA N/A"}</span>
                    <span>{product.jv_status || "JV N/A"}</span>
                  </div>

                  <strong>{money(product.price)}</strong>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">
            <Bot size={28} />
          </div>

          <div>
            <h1>ShopVision AI</h1>
            <p>Owner Dashboard</p>
          </div>
        </div>

        <button
          className={activeAdminTab === "dashboard" ? "nav-btn active" : "nav-btn"}
          onClick={() => setActiveAdminTab("dashboard")}
        >
          <LayoutDashboard size={20} />
          Dashboard
        </button>

        <button
          className={activeAdminTab === "inventory" ? "nav-btn active" : "nav-btn"}
          onClick={() => setActiveAdminTab("inventory")}
        >
          <Warehouse size={20} />
          Inventory
        </button>

        <button
          className={activeAdminTab === "leads" ? "nav-btn active" : "nav-btn"}
          onClick={() => setActiveAdminTab("leads")}
        >
          <UserRound size={20} />
          Leads
        </button>

        <button
          className={activeAdminTab === "settings" ? "nav-btn active" : "nav-btn"}
          onClick={() => setActiveAdminTab("settings")}
        >
          <Settings size={20} />
          Settings
        </button>

        <div className="status-card">
          <p>Backend Status</p>

          <strong className={backendOk ? "online" : "offline"}>
            {backendOk ? "Connected" : "Offline"}
          </strong>

          <div className="status-mini">
            {renderAiModeBadge(serverAiMode === "groq" && groqReady ? "groq" : "local")}
          </div>

          <button onClick={refreshAll}>
            <RefreshCw size={16} />
            Refresh
          </button>
        </div>

        <button className="sidebar-bottom-btn" onClick={() => setView("shop")}>
          Customer Shop
        </button>

        <button className="sidebar-bottom-btn danger" onClick={logoutAdmin}>
          <LogOut size={16} />
          Logout
        </button>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h2>
              {activeAdminTab === "dashboard" && "Admin Dashboard"}
              {activeAdminTab === "inventory" && "Product Inventory"}
              {activeAdminTab === "leads" && "Customer Leads"}
              {activeAdminTab === "settings" && "Shop Settings"}
            </h2>

            <p>
              {settings.shop_name} · {settings.whatsapp_number}
            </p>
          </div>

          <div className="api-pill">API: {API_URL}</div>
        </header>

        {activeAdminTab === "dashboard" && (
          <section>
            <div className="stats-grid">
              <div className="stat-card">
                <Package />
                <span>Total Products</span>
                <strong>{dashboardStats.totalProducts}</strong>
              </div>

              <div className="stat-card">
                <Warehouse />
                <span>Total Stock</span>
                <strong>{dashboardStats.totalStock}</strong>
              </div>

              <div className="stat-card">
                <UserRound />
                <span>Total Leads</span>
                <strong>{dashboardStats.totalLeads}</strong>
              </div>

              <div className="stat-card">
                <ShoppingBag />
                <span>Inventory Value</span>
                <strong>{money(dashboardStats.totalValue)}</strong>
              </div>
            </div>

            <div className="stats-grid small-stats">
              <div className="stat-card">
                <span>New Leads</span>
                <strong>{dashboardStats.newLeads}</strong>
              </div>

              <div className="stat-card">
                <span>Contacted</span>
                <strong>{dashboardStats.contactedLeads}</strong>
              </div>

              <div className="stat-card">
                <span>Closed</span>
                <strong>{dashboardStats.closedLeads}</strong>
              </div>

              <div className="stat-card">
                <span>Groq Replies</span>
                <strong>{dashboardStats.groqLeads}</strong>
              </div>

              <div className="stat-card">
                <span>Local Replies</span>
                <strong>{dashboardStats.localLeads}</strong>
              </div>
            </div>

            <div className="panel">
              <div className="panel-title">
                <BrainCircuit />
                <div>
                  <h3>AI Mode</h3>
                  <p>
                    Current mode: <strong>{serverAiMode}</strong> · Groq key:{" "}
                    <strong>{groqReady ? "Ready" : "Not added"}</strong>
                  </p>
                </div>
              </div>

              <div className="ai-help-box">
                To enable real AI: add GROQ_API_KEY in backend .env and set AI_MODE=groq, then restart backend.
              </div>
            </div>
          </section>
        )}

        {activeAdminTab === "inventory" && (
          <section className="admin-layout">
            <div className="panel">
              <div className="panel-title">
                <Plus />
                <div>
                  <h3>{editingId ? "Edit Product" : "Add Product"}</h3>
                  <p>Add mobile/electronics shop inventory.</p>
                </div>
              </div>

              <form onSubmit={saveProduct} className="form">
                <div className="form-grid">
                  <div>
                    <label>Product Name</label>
                    <input
                      value={productForm.name}
                      onChange={(event) => updateProductField("name", event.target.value)}
                      placeholder="iPhone 15 JV"
                    />
                  </div>

                  <div>
                    <label>Brand</label>
                    <input
                      value={productForm.brand}
                      onChange={(event) => updateProductField("brand", event.target.value)}
                      placeholder="Apple"
                    />
                  </div>

                  <div>
                    <label>Model</label>
                    <input
                      value={productForm.model}
                      onChange={(event) => updateProductField("model", event.target.value)}
                      placeholder="iPhone 15"
                    />
                  </div>

                  <div>
                    <label>Storage</label>
                    <input
                      value={productForm.storage}
                      onChange={(event) => updateProductField("storage", event.target.value)}
                      placeholder="128GB / 256GB"
                    />
                  </div>

                  <div>
                    <label>Price</label>
                    <input
                      type="number"
                      value={productForm.price}
                      onChange={(event) => updateProductField("price", event.target.value)}
                      placeholder="185000"
                    />
                  </div>

                  <div>
                    <label>Stock</label>
                    <input
                      type="number"
                      value={productForm.stock}
                      onChange={(event) => updateProductField("stock", event.target.value)}
                      placeholder="5"
                    />
                  </div>

                  <div>
                    <label>Condition</label>
                    <input
                      value={productForm.condition}
                      onChange={(event) => updateProductField("condition", event.target.value)}
                      placeholder="New / Used / Like New"
                    />
                  </div>

                  <div>
                    <label>PTA Status</label>
                    <input
                      value={productForm.pta_status}
                      onChange={(event) => updateProductField("pta_status", event.target.value)}
                      placeholder="PTA Approved / Non PTA / CPID"
                    />
                  </div>

                  <div>
                    <label>JV Status</label>
                    <input
                      value={productForm.jv_status}
                      onChange={(event) => updateProductField("jv_status", event.target.value)}
                      placeholder="JV / Not JV"
                    />
                  </div>

                  <div>
                    <label>Warranty</label>
                    <input
                      value={productForm.warranty}
                      onChange={(event) => updateProductField("warranty", event.target.value)}
                      placeholder="7 days checking warranty"
                    />
                  </div>

                  <div>
                    <label>Colors</label>
                    <input
                      value={productForm.colors}
                      onChange={(event) => updateProductField("colors", event.target.value)}
                      placeholder="Black, Blue, Pink"
                    />
                  </div>

                  <div>
                    <label>Image URL</label>
                    <input
                      value={productForm.image_url}
                      onChange={(event) => updateProductField("image_url", event.target.value)}
                      placeholder="https://image-link.com/phone.jpg"
                    />
                  </div>
                </div>

                <label>Notes</label>
                <textarea
                  value={productForm.notes}
                  onChange={(event) => updateProductField("notes", event.target.value)}
                  placeholder="Box available, kit available, battery health, accessories etc."
                  rows={4}
                />

                <div className="actions-row">
                  <button className="primary-btn">
                    <Package size={18} />
                    {editingId ? "Update Product" : "Add Product"}
                  </button>

                  {editingId && (
                    <button type="button" className="secondary-btn" onClick={resetProductForm}>
                      Cancel Edit
                    </button>
                  )}
                </div>
              </form>
            </div>

            <div className="panel">
              <div className="panel-title">
                <Search />
                <div>
                  <h3>Products</h3>
                  <p>{products.length} products saved.</p>
                </div>
              </div>

              <input
                value={productSearch}
                onChange={(event) => setProductSearch(event.target.value)}
                placeholder="Search iPhone, Samsung, JV, PTA..."
                className="search-input"
              />

              <div className="product-list">
                {filteredProducts.map((product) => (
                  <div key={product.id} className="product-card with-image">
                    <ProductImage src={product.image_url} alt={product.name} />

                    <div className="product-info">
                      <h4>{product.name}</h4>

                      <p>
                        {product.brand} {product.model} · {product.storage} · {product.condition}
                      </p>

                      <div className="tags">
                        <span>{product.pta_status || "PTA N/A"}</span>
                        <span>{product.jv_status || "JV N/A"}</span>
                        <span>Stock {product.stock}</span>
                      </div>
                    </div>

                    <div className="product-right">
                      <strong>{money(product.price)}</strong>

                      <div className="mini-actions">
                        <button onClick={() => startEdit(product)}>
                          <Pencil size={16} />
                        </button>

                        <button onClick={() => deleteProduct(product.id)}>
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}

                {filteredProducts.length === 0 && (
                  <div className="empty-box">No products found.</div>
                )}
              </div>
            </div>
          </section>
        )}

        {activeAdminTab === "leads" && (
          <section className="panel">
            <div className="panel-title">
              <UserRound />
              <div>
                <h3>Customer Leads</h3>
                <p>Every customer question is saved here.</p>
              </div>
            </div>

            <div className="lead-list">
              {leads.map((lead) => {
                const waLink = customerWhatsappLink(lead);

                return (
                  <div key={lead.id} className="lead-card">
                    <div className="lead-head">
                      <div>
                        <h4>{lead.customer_name || "Unknown Customer"}</h4>
                        <p>{lead.customer_phone || "No phone added"}</p>
                      </div>

                      <div className="lead-head-right">
                        {renderAiModeBadge(lead.ai_mode || "local")}
                        <span>{lead.created_at}</span>
                      </div>
                    </div>

                    <div className="lead-status-row">
                      <select
                        value={lead.status || "New"}
                        onChange={(event) => updateLeadStatus(lead.id, event.target.value)}
                      >
                        <option value="New">New</option>
                        <option value="Contacted">Contacted</option>
                        <option value="Closed">Closed</option>
                      </select>

                      <span className={`lead-status ${String(lead.status || "New").toLowerCase()}`}>
                        {lead.status || "New"}
                      </span>
                    </div>

                    <div className="lead-question">
                      <strong>Question:</strong> {lead.question}
                    </div>

                    <div className="lead-reply">
                      <strong>AI Reply:</strong> {lead.ai_reply}
                    </div>

                    {lead.matched_product_name && (
                      <div className="lead-match">Matched: {lead.matched_product_name}</div>
                    )}

                    <div className="actions-row">
                      {waLink && (
                        <a href={waLink} target="_blank" className="whatsapp-btn">
                          <ExternalLink size={18} />
                          WhatsApp Customer
                        </a>
                      )}

                      <button className="secondary-btn danger-text" onClick={() => deleteLead(lead.id)}>
                        <Trash2 size={18} />
                        Delete Lead
                      </button>
                    </div>
                  </div>
                );
              })}

              {leads.length === 0 && <div className="empty-box">No leads yet.</div>}
            </div>
          </section>
        )}

        {activeAdminTab === "settings" && (
          <section className="panel settings-panel">
            <div className="panel-title">
              <Settings />
              <div>
                <h3>Shop Settings</h3>
                <p>Customer page, WhatsApp number, and AI tone yahan se control hoga.</p>
              </div>
            </div>

            <form onSubmit={saveSettings} className="form">
              <div className="form-grid">
                <div>
                  <label>Shop Name</label>
                  <input
                    value={settingsForm.shop_name}
                    onChange={(event) => updateSettingsField("shop_name", event.target.value)}
                    placeholder="iHub Store"
                  />
                </div>

                <div>
                  <label>Owner Name</label>
                  <input
                    value={settingsForm.owner_name}
                    onChange={(event) => updateSettingsField("owner_name", event.target.value)}
                    placeholder="Shop Owner"
                  />
                </div>

                <div>
                  <label>WhatsApp Number</label>
                  <input
                    value={settingsForm.whatsapp_number}
                    onChange={(event) => updateSettingsField("whatsapp_number", event.target.value)}
                    placeholder="923001234567"
                  />
                </div>

                <div>
                  <label>Address</label>
                  <input
                    value={settingsForm.address}
                    onChange={(event) => updateSettingsField("address", event.target.value)}
                    placeholder="Hyderabad, Pakistan"
                  />
                </div>

                <div>
                  <label>AI Tone</label>
                  <select
                    value={settingsForm.ai_tone || "friendly"}
                    onChange={(event) => updateSettingsField("ai_tone", event.target.value)}
                  >
                    <option value="friendly">Friendly</option>
                    <option value="professional">Professional</option>
                    <option value="premium">Premium Salesman</option>
                    <option value="short">Short Reply</option>
                  </select>
                </div>
              </div>

              <label>Shop Tagline</label>
              <input
                value={settingsForm.shop_tagline}
                onChange={(event) => updateSettingsField("shop_tagline", event.target.value)}
                placeholder="Best mobile phones, PTA/JV, accessories and deals"
              />

              <label>Shop Policy / AI Instructions</label>
              <textarea
                value={settingsForm.shop_policy || ""}
                onChange={(event) => updateSettingsField("shop_policy", event.target.value)}
                rows={5}
                placeholder="Example: Always reply in Roman Urdu. Mention warranty. Ask customer if they want box or kit."
              />

              <button className="primary-btn">
                <Save size={18} />
                Save Settings
              </button>
            </form>
          </section>
        )}
      </main>
    </div>
  );
}

export default App;