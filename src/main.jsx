import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch
} from "firebase/firestore";
import {
  Check,
  Clock,
  Edit3,
  Filter,
  Leaf,
  Plus,
  RefreshCw,
  Search,
  ShoppingBasket,
  Star,
  Trash2,
  X
} from "lucide-react";
import {
  clearRuntimeFirebaseConfig,
  getFirebaseServices,
  getInitialFirebaseConfig,
  isEnvFirebaseConfigured,
  isValidFirebaseConfig,
  saveRuntimeFirebaseConfig
} from "./firebase";
import "./styles.css";

const categories = ["食品", "日用品", "冷凍", "飲み物", "その他"];
const priorities = ["高", "中", "低"];
const emptyForm = {
  name: "",
  quantity: "1",
  category: "食品",
  priority: "中",
  dueDate: "",
  memo: ""
};

function getRoomId() {
  const params = new URLSearchParams(window.location.search);
  return params.get("room")?.trim() || "home";
}

function itemsCollection(db, roomId) {
  return collection(db, "rooms", roomId, "items");
}

function timestampToMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === "function") return value.toMillis();
  if (typeof value === "number") return value;
  return new Date(value).getTime() || 0;
}

function normalizeItem(snapshot) {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    roomId: data.roomId || getRoomId(),
    name: data.name || "",
    quantity: data.quantity || "",
    category: data.category || "その他",
    priority: data.priority || "中",
    dueDate: data.dueDate || "",
    memo: data.memo || "",
    purchased: Boolean(data.purchased),
    purchasedAt: data.purchasedAt || null,
    createdAt: data.createdAt || null,
    updatedAt: data.updatedAt || null
  };
}

function formatDate(value) {
  if (!value) return "期限なし";
  const date = new Date(`${value}T00:00:00`);
  return `${date.getMonth() + 1}月${date.getDate()}日`;
}

function formatTime(date = new Date()) {
  return date.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit" });
}

function getDueStatus(dueDate, purchased) {
  if (!dueDate || purchased) return { key: "none", label: "期限なし" };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${dueDate}T00:00:00`);
  const diff = Math.round((due - today) / 86400000);

  if (diff < 0) return { key: "overdue", label: "期限切れ" };
  if (diff === 0) return { key: "today", label: "今日まで" };
  if (diff <= 3) return { key: "soon", label: `${diff}日以内` };
  return { key: "normal", label: formatDate(dueDate) };
}

function priorityRank(priority) {
  return { 高: 0, 中: 1, 低: 2 }[priority] ?? 3;
}

function App() {
  const [roomId] = useState(getRoomId);
  const [firebaseConfig, setFirebaseConfig] = useState(getInitialFirebaseConfig);
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState("すべて");
  const [hidePurchased, setHidePurchased] = useState(false);
  const [sortMode, setSortMode] = useState("期限順");
  const [searchText, setSearchText] = useState("");
  const [syncStatus, setSyncStatus] = useState("待機中");
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [setupMessage, setSetupMessage] = useState("");

  const { db, configured } = useMemo(() => getFirebaseServices(firebaseConfig), [firebaseConfig]);

  const fetchItems = async (silent = false) => {
    if (!configured) {
      setSyncStatus("Firebase未設定");
      return;
    }

    if (!silent) setSyncStatus("同期中…");
    try {
      const q = query(itemsCollection(db, roomId), orderBy("createdAt", "desc"));
      const snap = await getDocs(q);
      setItems(snap.docs.map(normalizeItem));
      setLastSyncedAt(new Date());
      setSyncStatus("同期しました");
    } catch (error) {
      console.error(error);
      setSyncStatus("同期に失敗しました");
    }
  };

  useEffect(() => {
    fetchItems();
    if (!configured) return undefined;

    const q = query(itemsCollection(db, roomId), orderBy("createdAt", "desc"));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setItems(snap.docs.map(normalizeItem));
        setLastSyncedAt(new Date());
        setSyncStatus("同期しました");
      },
      (error) => {
        console.error(error);
        setSyncStatus("同期に失敗しました");
      }
    );

    return unsubscribe;
  }, [configured, db, roomId]);

  const visibleItems = useMemo(() => {
    const keyword = searchText.trim().toLowerCase();

    return items
      .filter((item) => categoryFilter === "すべて" || item.category === categoryFilter)
      .filter((item) => !hidePurchased || !item.purchased)
      .filter((item) => {
        if (!keyword) return true;
        return [item.name, item.memo, item.quantity, item.category, item.priority].some((value) =>
          String(value || "").toLowerCase().includes(keyword)
        );
      })
      .sort((a, b) => {
        if (a.purchased !== b.purchased) return a.purchased ? 1 : -1;

        if (sortMode === "優先度順") {
          const priorityDiff = priorityRank(a.priority) - priorityRank(b.priority);
          if (priorityDiff !== 0) return priorityDiff;
        }

        const aDue = a.dueDate ? new Date(`${a.dueDate}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        const bDue = b.dueDate ? new Date(`${b.dueDate}T00:00:00`).getTime() : Number.MAX_SAFE_INTEGER;
        if (aDue !== bDue) return aDue - bDue;

        return timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt);
      });
  }, [items, categoryFilter, hidePurchased, sortMode, searchText]);

  const frequentItems = useMemo(() => {
    const counts = new Map();
    items.forEach((item) => {
      if (!item.name) return;
      const current = counts.get(item.name) || { item, count: 0 };
      counts.set(item.name, { item, count: current.count + 1 });
    });

    return [...counts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map(({ item }) => item);
  }, [items]);

  const purchasedCount = items.filter((item) => item.purchased).length;
  const openCount = items.length - purchasedCount;

  const updateForm = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const resetForm = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const saveItem = async (event) => {
    event.preventDefault();
    if (!configured) {
      setSyncStatus("Firebase未設定");
      return;
    }

    const name = form.name.trim();
    if (!name) return;

    const payload = {
      roomId,
      name,
      quantity: form.quantity.trim() || "1",
      category: form.category,
      priority: form.priority,
      dueDate: form.dueDate,
      memo: form.memo.trim(),
      updatedAt: serverTimestamp()
    };

    try {
      setSyncStatus("保存中…");
      if (editingId) {
        await updateDoc(doc(db, "rooms", roomId, "items", editingId), payload);
      } else {
        await addDoc(itemsCollection(db, roomId), {
          ...payload,
          purchased: false,
          purchasedAt: null,
          createdAt: serverTimestamp()
        });
      }
      resetForm();
      setShowForm(false);
      setSyncStatus("同期しました");
    } catch (error) {
      console.error(error);
      setSyncStatus("同期に失敗しました");
    }
  };

  const editItem = (item) => {
    setEditingId(item.id);
    setForm({
      name: item.name,
      quantity: item.quantity || "1",
      category: item.category,
      priority: item.priority,
      dueDate: item.dueDate || "",
      memo: item.memo || ""
    });
    setShowForm(true);
  };

  const togglePurchased = async (item) => {
    if (!configured) return;
    const purchased = !item.purchased;
    try {
      await updateDoc(doc(db, "rooms", roomId, "items", item.id), {
        purchased,
        purchasedAt: purchased ? serverTimestamp() : null,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error(error);
      setSyncStatus("同期に失敗しました");
    }
  };

  const removeItem = async (item) => {
    if (!configured) return;
    if (!window.confirm(`「${item.name}」を削除しますか？`)) return;

    try {
      await deleteDoc(doc(db, "rooms", roomId, "items", item.id));
    } catch (error) {
      console.error(error);
      setSyncStatus("同期に失敗しました");
    }
  };

  const clearPurchased = async () => {
    if (!configured || purchasedCount === 0) return;
    if (!window.confirm("購入済みの商品をすべて削除しますか？")) return;

    try {
      const batch = writeBatch(db);
      items
        .filter((item) => item.purchased)
        .forEach((item) => batch.delete(doc(db, "rooms", roomId, "items", item.id)));
      await batch.commit();
      setSyncStatus("同期しました");
    } catch (error) {
      console.error(error);
      setSyncStatus("同期に失敗しました");
    }
  };

  const addAgain = (item) => {
    setForm({
      name: item.name,
      quantity: item.quantity || "1",
      category: item.category || "食品",
      priority: item.priority || "中",
      dueDate: "",
      memo: item.memo || ""
    });
    setEditingId(null);
    setShowForm(true);
  };

  const saveSetup = (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextConfig = {
      apiKey: formData.get("apiKey")?.trim(),
      authDomain: formData.get("authDomain")?.trim(),
      projectId: formData.get("projectId")?.trim(),
      storageBucket: formData.get("storageBucket")?.trim(),
      messagingSenderId: formData.get("messagingSenderId")?.trim(),
      appId: formData.get("appId")?.trim()
    };

    if (!isValidFirebaseConfig(nextConfig)) {
      setSetupMessage("Firebase設定をすべて入力してください。");
      return;
    }

    saveRuntimeFirebaseConfig(nextConfig);
    setFirebaseConfig(nextConfig);
    setSetupMessage("Firebase設定を保存しました。");
    setSyncStatus("待機中");
  };

  return (
    <main className="app-shell">
      <header className="app-header">
        <div>
          <p className="room-label">Room: {roomId}</p>
          <h1>
            <ShoppingBasket size={26} aria-hidden="true" />
            ふたりの買い物リスト
          </h1>
        </div>
        <button className="icon-button sync-button" onClick={() => fetchItems()} type="button">
          <RefreshCw size={18} aria-hidden="true" />
          <span>{syncStatus === "同期中…" ? "同期中…" : "同期"}</span>
        </button>
      </header>

      <section className="status-strip" aria-live="polite">
        <span>{syncStatus}</span>
        <span>最終同期: {lastSyncedAt ? formatTime(lastSyncedAt) : "未同期"}</span>
      </section>

      {!configured && <FirebaseSetup onSubmit={saveSetup} message={setupMessage} />}

      {configured && !isEnvFirebaseConfigured && (
        <section className="setup-warning soft">
          この端末のブラウザに保存した Firebase 設定で接続中です。別の端末でも使う場合は同じ設定を入力してください。
          <button type="button" onClick={clearRuntimeFirebaseConfig}>設定を消す</button>
        </section>
      )}

      <section className="summary-grid">
        <div>
          <span>未購入</span>
          <strong>{openCount}</strong>
        </div>
        <div>
          <span>購入済み</span>
          <strong>{purchasedCount}</strong>
        </div>
        <div>
          <span>合計</span>
          <strong>{items.length}</strong>
        </div>
      </section>

      <section className={`entry-panel ${showForm ? "open" : ""}`}>
        <div className="panel-title">
          <h2>{editingId ? "商品を編集" : "買うものを追加"}</h2>
          {showForm && (
            <button className="icon-only" onClick={() => { resetForm(); setShowForm(false); }} type="button" aria-label="閉じる">
              <X size={20} />
            </button>
          )}
        </div>

        {showForm && (
          <form className="item-form" onSubmit={saveItem}>
            <label>
              商品名
              <input value={form.name} onChange={(e) => updateForm("name", e.target.value)} placeholder="牛乳" required />
            </label>
            <label>
              数量
              <input value={form.quantity} onChange={(e) => updateForm("quantity", e.target.value)} placeholder="1本" />
            </label>
            <label>
              カテゴリ
              <select value={form.category} onChange={(e) => updateForm("category", e.target.value)}>
                {categories.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
            <label>
              優先度
              <select value={form.priority} onChange={(e) => updateForm("priority", e.target.value)}>
                {priorities.map((priority) => <option key={priority}>{priority}</option>)}
              </select>
            </label>
            <label>
              期限日
              <input type="date" value={form.dueDate} onChange={(e) => updateForm("dueDate", e.target.value)} />
            </label>
            <label className="wide">
              メモ
              <textarea value={form.memo} onChange={(e) => updateForm("memo", e.target.value)} placeholder="帰りに駅前で買う" rows="3" />
            </label>
            <button className="primary-button wide" type="submit">
              <Plus size={18} aria-hidden="true" />
              {editingId ? "更新する" : "追加する"}
            </button>
          </form>
        )}
      </section>

      {frequentItems.length > 0 && (
        <section className="frequent-area">
          <h2>
            <Star size={17} aria-hidden="true" />
            よく買うもの
          </h2>
          <div className="chip-row">
            {frequentItems.map((item) => (
              <button key={item.name} type="button" onClick={() => addAgain(item)}>
                {item.name}
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="toolbar">
        <label className="search-box">
          <Search size={17} aria-hidden="true" />
          <input value={searchText} onChange={(e) => setSearchText(e.target.value)} placeholder="検索" />
        </label>
        <div className="control-row">
          <label>
            <Filter size={15} aria-hidden="true" />
            <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option>すべて</option>
              {categories.map((category) => <option key={category}>{category}</option>)}
            </select>
          </label>
          <label>
            <Clock size={15} aria-hidden="true" />
            <select value={sortMode} onChange={(e) => setSortMode(e.target.value)}>
              <option>期限順</option>
              <option>優先度順</option>
            </select>
          </label>
        </div>
        <div className="toggle-row">
          <label className="switch-label">
            <input type="checkbox" checked={hidePurchased} onChange={(e) => setHidePurchased(e.target.checked)} />
            購入済みを非表示
          </label>
          <button type="button" className="text-button" onClick={clearPurchased} disabled={purchasedCount === 0}>
            購入済みを削除
          </button>
        </div>
      </section>

      <section className="list-area">
        {visibleItems.length === 0 ? (
          <div className="empty-state">
            <Leaf size={34} aria-hidden="true" />
            <p>まだ表示できる商品がありません。</p>
          </div>
        ) : (
          visibleItems.map((item) => (
            <ItemCard
              key={item.id}
              item={item}
              onToggle={() => togglePurchased(item)}
              onEdit={() => editItem(item)}
              onDelete={() => removeItem(item)}
            />
          ))
        )}
      </section>

      <button className="floating-add" type="button" onClick={() => { resetForm(); setShowForm(true); }}>
        <Plus size={22} aria-hidden="true" />
        追加
      </button>
    </main>
  );
}

function FirebaseSetup({ onSubmit, message }) {
  return (
    <section className="setup-panel">
      <h2>Firebaseを設定</h2>
      <p>
        GitHubに秘密情報を載せずに使うため、Firebase Console の Web アプリ設定値をここに入力してください。
        保存後、このブラウザから Firestore 同期が使えるようになります。
      </p>
      <form className="setup-form" onSubmit={onSubmit}>
        <label>
          API Key
          <input name="apiKey" autoComplete="off" required />
        </label>
        <label>
          Auth Domain
          <input name="authDomain" autoComplete="off" required />
        </label>
        <label>
          Project ID
          <input name="projectId" autoComplete="off" required />
        </label>
        <label>
          Storage Bucket
          <input name="storageBucket" autoComplete="off" required />
        </label>
        <label>
          Messaging Sender ID
          <input name="messagingSenderId" autoComplete="off" required />
        </label>
        <label>
          App ID
          <input name="appId" autoComplete="off" required />
        </label>
        <button className="primary-button wide" type="submit">設定を保存して使い始める</button>
      </form>
      {message && <p className="setup-message">{message}</p>}
    </section>
  );
}

function ItemCard({ item, onToggle, onEdit, onDelete }) {
  const due = getDueStatus(item.dueDate, item.purchased);

  return (
    <article className={`item-card ${item.purchased ? "purchased" : ""} due-${due.key}`}>
      <button className="check-button" type="button" onClick={onToggle} aria-label={item.purchased ? "未購入に戻す" : "購入済みにする"}>
        {item.purchased && <Check size={18} aria-hidden="true" />}
      </button>
      <div className="item-content">
        <div className="item-main">
          <h3>{item.name}</h3>
          <span className={`priority priority-${item.priority}`}>優先度 {item.priority}</span>
        </div>
        <div className="meta-row">
          <span>{item.quantity || "1"}</span>
          <span>{item.category}</span>
          <span className="due-label">{due.label}</span>
        </div>
        {item.memo && <p className="memo">{item.memo}</p>}
        {item.purchasedAt && (
          <p className="purchased-at">購入: {new Date(timestampToMillis(item.purchasedAt)).toLocaleString("ja-JP")}</p>
        )}
      </div>
      <div className="card-actions">
        <button className="icon-only" type="button" onClick={onEdit} aria-label="編集">
          <Edit3 size={18} />
        </button>
        <button className="icon-only danger" type="button" onClick={onDelete} aria-label="削除">
          <Trash2 size={18} />
        </button>
      </div>
    </article>
  );
}

createRoot(document.getElementById("root")).render(<App />);
