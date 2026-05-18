const state = {
    user: null,
    assets: [],
    prices: {},
    watchlist: [],
    transactions: [],
    selectedWatchCoin: null,
    allocationChart: null,
    historyChart: null,
};

const $ = (id) => document.getElementById(id);
const money = (value) => Number(value || 0).toLocaleString("en-US", { style: "currency", currency: "USD" });

async function api(path, options = {}) {
    const response = await fetch(path, {
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        ...options,
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Something went wrong.");
    return data;
}

function toast(message) {
    const node = $("toast");
    node.textContent = message;
    node.classList.add("show");
    setTimeout(() => node.classList.remove("show"), 3200);
}

function setAuthMode(mode) {
    document.querySelectorAll(".tab").forEach((tab) => tab.classList.toggle("active", tab.dataset.mode === mode));
    document.querySelector(".signup-field").classList.toggle("hidden", mode !== "signup");
    $("authSubmit").textContent = mode === "signup" ? "Create Account" : "Login";
    $("authForm").dataset.mode = mode;
}

function showDashboard(show) {
    $("dashboard").classList.toggle("hidden", !show);
    document.querySelectorAll(".auth-only").forEach((node) => node.classList.toggle("hidden", !show));
    if (show) {
        $("auth").classList.add("hidden");
        $("welcomeTitle").textContent = `Welcome, ${state.user.name}`;
        history.replaceState(null, "", "#dashboard");
        $("dashboard").scrollIntoView({ block: "start" });
    } else {
        $("auth").classList.remove("hidden");
    }
}

async function checkSession() {
    const data = await api("/api/auth/me");
    state.user = data.user;
    showDashboard(Boolean(state.user));
    if (state.user) await loadAll();
}

async function handleAuth(event) {
    event.preventDefault();
    const mode = $("authForm").dataset.mode || "login";
    const payload = {
        email: $("email").value.trim(),
        password: $("password").value,
    };
    if (mode === "signup") payload.name = $("name").value.trim();
    try {
        const data = await api(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(payload) });
        state.user = data.user;
        $("authMessage").textContent = "";
        toast(data.message);
        showDashboard(true);
        await loadAll();
    } catch (error) {
        $("authMessage").textContent = error.message;
    }
}

async function loadAll() {
    const [assetsData, watchData, txData] = await Promise.all([
        api("/api/assets"),
        api("/api/watchlist"),
        api("/api/transactions"),
    ]);
    state.assets = assetsData.assets;
    state.watchlist = watchData.watchlist;
    state.transactions = txData.transactions;
    renderEverything();
    await loadPrices();
    renderEverything();
}

async function loadPrices() {
    const ids = [...new Set([...state.assets.map((a) => a.coin_id), ...state.watchlist.map((w) => w.coin_id)])];
    if (!ids.length) {
        state.prices = {};
        return;
    }
    try {
        state.prices = await api(`/api/coins/prices?ids=${encodeURIComponent(ids.join(","))}`);
        $("priceStatus").textContent = "Prices updated from CoinGecko.";
    } catch (error) {
        $("priceStatus").textContent = error.message;
        toast(error.message);
    }
}

function renderEverything() {
    renderStats();
    renderAssets();
    renderAllocationChart();
    renderHistorySelect();
    renderWatchlist();
    renderTransactions();
}

function assetMetrics(asset) {
    const livePrice = state.prices[asset.coin_id]?.usd || asset.buy_price;
    const investment = asset.quantity * asset.buy_price;
    const value = asset.quantity * livePrice;
    const pl = value - investment;
    const plPercent = investment ? (pl / investment) * 100 : 0;
    return { livePrice, investment, value, pl, plPercent };
}

function renderStats() {
    const totals = state.assets.reduce(
        (acc, asset) => {
            const metrics = assetMetrics(asset);
            acc.investment += metrics.investment;
            acc.value += metrics.value;
            return acc;
        },
        { investment: 0, value: 0 }
    );
    const pl = totals.value - totals.investment;
    $("totalInvestment").textContent = money(totals.investment);
    $("currentValue").textContent = money(totals.value);
    $("profitLoss").textContent = `${money(pl)} (${totals.investment ? ((pl / totals.investment) * 100).toFixed(2) : "0.00"}%)`;
    $("profitLoss").className = pl >= 0 ? "positive" : "negative";
    $("assetCount").textContent = state.assets.length;
}

function renderAssets() {
    if (!state.assets.length) {
        $("assetTable").innerHTML = `<tr><td colspan="7">No assets yet. Search and add your first coin.</td></tr>`;
        return;
    }
    $("assetTable").innerHTML = state.assets
        .map((asset) => {
            const m = assetMetrics(asset);
            const plClass = m.pl >= 0 ? "positive" : "negative";
            return `
                <tr>
                    <td><strong>${asset.name}</strong><br><span>${asset.symbol}</span></td>
                    <td>${asset.quantity}</td>
                    <td>${money(asset.buy_price)}</td>
                    <td>${money(m.livePrice)}</td>
                    <td>${money(m.value)}</td>
                    <td class="${plClass}">${money(m.pl)} (${m.plPercent.toFixed(2)}%)</td>
                    <td>
                        <div class="action-stack">
                            <button class="mini-btn" onclick="editAsset(${asset.id})">Edit</button>
                            <button class="mini-btn danger" onclick="deleteAsset(${asset.id})">Delete</button>
                        </div>
                    </td>
                </tr>
            `;
        })
        .join("");
}

function renderAllocationChart() {
    const ctx = $("allocationChart");
    const labels = state.assets.map((a) => a.symbol);
    const values = state.assets.map((a) => assetMetrics(a).value);
    if (state.allocationChart) state.allocationChart.destroy();
    state.allocationChart = new Chart(ctx, {
        type: "doughnut",
        data: {
            labels,
            datasets: [{ data: values, backgroundColor: ["#35d0a6", "#4da3ff", "#f6c35b", "#ff6170", "#a78bfa", "#22d3ee"] }],
        },
        options: {
            responsive: true,
            plugins: { legend: { labels: { color: getComputedStyle(document.body).getPropertyValue("--text") } } },
        },
    });
}

function renderHistorySelect() {
    $("historySelect").innerHTML = state.assets.map((a) => `<option value="${a.coin_id}">${a.name}</option>`).join("");
    if (state.assets.length) {
        loadHistory(state.assets[0].coin_id);
        loadPrediction(state.assets[0].coin_id);
    }
}

async function loadHistory(coinId) {
    if (!coinId) return;
    try {
        const data = await api(`/api/coins/history/${coinId}?days=14`);
        const ctx = $("historyChart");
        if (state.historyChart) state.historyChart.destroy();
        state.historyChart = new Chart(ctx, {
            type: "line",
            data: {
                labels: data.prices.map((p) => p.date),
                datasets: [{
                    label: `${coinId} price`,
                    data: data.prices.map((p) => p.price),
                    borderColor: "#35d0a6",
                    backgroundColor: "rgba(53, 208, 166, 0.12)",
                    fill: true,
                    tension: 0.36,
                }],
            },
            options: {
                responsive: true,
                scales: {
                    x: { ticks: { color: getComputedStyle(document.body).getPropertyValue("--muted") } },
                    y: { ticks: { color: getComputedStyle(document.body).getPropertyValue("--muted") } },
                },
                plugins: { legend: { labels: { color: getComputedStyle(document.body).getPropertyValue("--text") } } },
            },
        });
    } catch (error) {
        toast(error.message);
    }
}

async function loadPrediction(coinId) {
    if (!coinId) return;
    try {
        const data = await api(`/api/prediction/${coinId}`);
        const className = data.trend === "Bullish" ? "positive" : data.trend === "Bearish" ? "negative" : "";
        $("predictionBox").innerHTML = `
            <div>
                <strong class="${className}">${data.trend}</strong>
                <p>${data.confidence}% confidence</p>
                <p>${data.message}</p>
            </div>
        `;
    } catch (error) {
        $("predictionBox").textContent = error.message;
    }
}

function renderWatchlist() {
    if (!state.watchlist.length) {
        $("watchlist").innerHTML = `<p class="message">No watchlist coins added.</p>`;
        return;
    }
    $("watchlist").innerHTML = state.watchlist
        .map((item) => {
            const price = state.prices[item.coin_id]?.usd;
            const change = state.prices[item.coin_id]?.usd_24h_change;
            const cls = change >= 0 ? "positive" : "negative";
            return `
                <div class="watch-item">
                    <div><strong>${item.symbol}</strong><br><span>${item.name}</span></div>
                    <div><strong>${price ? money(price) : "N/A"}</strong><br><span class="${cls}">${change ? change.toFixed(2) : "0.00"}%</span></div>
                    <button class="mini-btn danger" onclick="removeWatch(${item.id})">Remove</button>
                </div>
            `;
        })
        .join("");
}

function renderTransactions() {
    if (!state.transactions.length) {
        $("transactions").innerHTML = `<p class="message">No transactions yet.</p>`;
        return;
    }
    $("transactions").innerHTML = state.transactions
        .map((tx) => `
            <div class="tx-item">
                <div><strong>${tx.type} ${tx.symbol}</strong><br><span>${tx.transaction_date}</span></div>
                <div>${tx.quantity} at ${money(tx.price)}</div>
            </div>
        `)
        .join("");
}

async function searchCoins(query, target) {
    if (query.trim().length < 2) {
        target.innerHTML = "";
        return [];
    }
    try {
        const data = await api(`/api/coins/search?q=${encodeURIComponent(query)}`);
        target.innerHTML = data.coins
            .map((coin) => `
                <button class="search-item" type="button" data-id="${coin.id}" data-symbol="${coin.symbol}" data-name="${coin.name}">
                    ${coin.thumb ? `<img src="${coin.thumb}" alt="">` : ""}
                    <span><strong>${coin.name}</strong><br>${coin.symbol}</span>
                </button>
            `)
            .join("");
        return data.coins;
    } catch (error) {
        target.innerHTML = `<div class="search-item">${error.message}</div>`;
        return [];
    }
}

function fillAssetCoin(coin) {
    $("coinId").value = coin.id;
    $("coinName").value = coin.name;
    $("symbol").value = coin.symbol;
    $("searchResults").innerHTML = "";
}

async function saveAsset(event) {
    event.preventDefault();
    const payload = {
        coin_id: $("coinId").value || $("coinName").value.toLowerCase(),
        name: $("coinName").value.trim(),
        symbol: $("symbol").value.trim(),
        quantity: $("quantity").value,
        buy_price: $("buyPrice").value,
        buy_date: $("buyDate").value,
        notes: $("notes").value.trim(),
    };
    const id = $("assetId").value;
    try {
        await api(id ? `/api/assets/${id}` : "/api/assets", {
            method: id ? "PUT" : "POST",
            body: JSON.stringify(payload),
        });
        toast(id ? "Asset updated." : "Asset added.");
        clearAssetForm();
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

function editAsset(id) {
    const asset = state.assets.find((item) => item.id === id);
    if (!asset) return;
    $("assetId").value = asset.id;
    $("coinId").value = asset.coin_id;
    $("coinName").value = asset.name;
    $("symbol").value = asset.symbol;
    $("quantity").value = asset.quantity;
    $("buyPrice").value = asset.buy_price;
    $("buyDate").value = asset.buy_date;
    $("notes").value = asset.notes || "";
    $("assetForm").scrollIntoView({ behavior: "smooth", block: "center" });
}

async function deleteAsset(id) {
    if (!confirm("Delete this asset?")) return;
    try {
        await api(`/api/assets/${id}`, { method: "DELETE" });
        toast("Asset deleted.");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

function clearAssetForm() {
    $("assetForm").reset();
    $("assetId").value = "";
    $("coinId").value = "";
    $("searchResults").innerHTML = "";
}

async function addWatch(event) {
    event.preventDefault();
    if (!state.selectedWatchCoin) {
        toast("Search and select a coin first.");
        return;
    }
    try {
        await api("/api/watchlist", { method: "POST", body: JSON.stringify(state.selectedWatchCoin) });
        $("watchSearch").value = "";
        state.selectedWatchCoin = null;
        toast("Added to watchlist.");
        await loadAll();
    } catch (error) {
        toast(error.message);
    }
}

async function removeWatch(id) {
    await api(`/api/watchlist/${id}`, { method: "DELETE" });
    await loadAll();
}

function exportPdf() {
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF();
    const totals = state.assets.reduce(
        (acc, asset) => {
            const metrics = assetMetrics(asset);
            acc.investment += metrics.investment;
            acc.value += metrics.value;
            return acc;
        },
        { investment: 0, value: 0 }
    );
    pdf.setFontSize(18);
    pdf.text("CryptoPilot Portfolio Report", 14, 18);
    pdf.setFontSize(11);
    pdf.text(`Generated for: ${state.user.name}`, 14, 28);
    pdf.text(`Total Investment: ${money(totals.investment)}`, 14, 38);
    pdf.text(`Current Value: ${money(totals.value)}`, 14, 46);
    pdf.text(`Profit/Loss: ${money(totals.value - totals.investment)}`, 14, 54);
    let y = 68;
    state.assets.forEach((asset) => {
        const m = assetMetrics(asset);
        pdf.text(`${asset.symbol} - Qty: ${asset.quantity}, Buy: ${money(asset.buy_price)}, Live: ${money(m.livePrice)}, P/L: ${money(m.pl)}`, 14, y);
        y += 9;
        if (y > 280) {
            pdf.addPage();
            y = 20;
        }
    });
    pdf.save("crypto-portfolio-report.pdf");
}

document.addEventListener("DOMContentLoaded", () => {
    $("authForm").dataset.mode = "login";
    document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => setAuthMode(tab.dataset.mode)));
    $("authForm").addEventListener("submit", handleAuth);
    $("logoutBtn").addEventListener("click", async () => {
        await api("/api/auth/logout", { method: "POST" });
        state.user = null;
        showDashboard(false);
        toast("Logged out.");
    });
    $("themeToggle").addEventListener("click", () => {
        document.body.classList.toggle("light");
        localStorage.setItem("theme", document.body.classList.contains("light") ? "light" : "dark");
        renderAllocationChart();
        if ($("historySelect").value) loadHistory($("historySelect").value);
    });
    if (localStorage.getItem("theme") === "light") document.body.classList.add("light");
    $("assetForm").addEventListener("submit", saveAsset);
    $("clearFormBtn").addEventListener("click", clearAssetForm);
    $("refreshBtn").addEventListener("click", loadAll);
    $("exportBtn").addEventListener("click", exportPdf);
    $("historySelect").addEventListener("change", (event) => {
        loadHistory(event.target.value);
        loadPrediction(event.target.value);
    });
    $("coinSearch").addEventListener("input", (event) => searchCoins(event.target.value, $("searchResults")));
    $("searchResults").addEventListener("click", (event) => {
        const item = event.target.closest(".search-item");
        if (item) fillAssetCoin({ id: item.dataset.id, symbol: item.dataset.symbol, name: item.dataset.name });
    });
    $("watchSearch").addEventListener("input", async (event) => {
        const coins = await searchCoins(event.target.value, $("watchResults"));
        state.selectedWatchCoin = coins[0] ? { coin_id: coins[0].id, symbol: coins[0].symbol, name: coins[0].name } : null;
    });
    $("watchResults").addEventListener("click", (event) => {
        const item = event.target.closest(".search-item");
        if (!item) return;
        state.selectedWatchCoin = { coin_id: item.dataset.id, symbol: item.dataset.symbol, name: item.dataset.name };
        $("watchSearch").value = `${item.dataset.name} (${item.dataset.symbol})`;
        $("watchResults").innerHTML = "";
    });
    $("watchForm").addEventListener("submit", addWatch);
    checkSession().catch((error) => toast(error.message));
});

window.editAsset = editAsset;
window.deleteAsset = deleteAsset;
window.removeWatch = removeWatch;
