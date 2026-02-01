// ---------------------------------------------------------
// 設定
// ---------------------------------------------------------
const API_BASE = "https://de1.api.radio-browser.info/json";

// キャッシュ設定
const CACHE_KEY = 'radio_tags_v1';
const CACHE_EXPIRY_DAYS = 3; // 3日で有効期限切れとする

// ---------------------------------------------------------
// グローバル変数 & UI参照
// ---------------------------------------------------------
let allTags = [];
const genreEl = document.getElementById('genre-display');
const stationEl = document.getElementById('station-info');
const statusEl = document.getElementById('status');
const btnEl = document.getElementById('next-btn');
const bgEl = document.getElementById('bg');
const audioPlayer = document.getElementById('audio-player');

// ---------------------------------------------------------
// 1. 起動時の処理 (キャッシュ読み込み優先)
// ---------------------------------------------------------
async function init() {
    statusEl.textContent = "Loading database...";
    
    // ローカルストレージを確認
    const cachedData = localStorage.getItem(CACHE_KEY);
    
    if (cachedData) {
        const parsed = JSON.parse(cachedData);
        const now = Date.now();
        const ageInDays = (now - parsed.timestamp) / (1000 * 60 * 60 * 24);

        if (ageInDays < CACHE_EXPIRY_DAYS) {
            // キャッシュが有効ならそれを使う
            console.log(`Using cached tags (${parsed.tags.length} items, ${ageInDays.toFixed(1)} days old)`);
            allTags = parsed.tags;
            statusEl.textContent = "Ready (Cached)";
            return;
        } else {
            console.log("Cache expired. Refreshing...");
        }
    }

    // キャッシュがない、または古い場合は取得
    await fetchAndCacheTags();
}

// ---------------------------------------------------------
// 2. タグリストの取得と保存
// ---------------------------------------------------------
async function fetchAndCacheTags() {
    try {
        statusEl.textContent = "Downloading new tag list...";
        // 2000件取得
        const response = await fetch(`${API_BASE}/tags?order=stationcount&reverse=true&limit=2000`);
        const data = await response.json();
        
        // 名前だけの配列にする（サイズ圧縮のため）
        const tagNames = data.map(t => t.name); // [{name: "jazz",...}] -> ["jazz",...]

        // 保存
        const cacheObj = {
            timestamp: Date.now(),
            tags: tagNames
        };
        localStorage.setItem(CACHE_KEY, JSON.stringify(cacheObj));
        
        allTags = tagNames;
        console.log("New tags downloaded and cached.");
        statusEl.textContent = "Database Updated";
        
    } catch (e) {
        console.error("Tag fetch failed", e);
        statusEl.textContent = "Offline Mode (or API Error)";
        // もしキャッシュがあれば、古くてもそれを使う救済措置も可能だがここでは省略
    }
}

// 強制更新ボタン用
async function forceRefreshCache() {
    btnEl.disabled = true;
    await fetchAndCacheTags();
    btnEl.disabled = false;
}

// ---------------------------------------------------------
// 3. 検索 & 再生ロジック
// ---------------------------------------------------------
async function exploreRadio() {
    if (allTags.length === 0) {
        await fetchAndCacheTags(); // データがなければ取得試行
        if (allTags.length === 0) return;
    }

    // UI更新
    btnEl.disabled = true;
    bgEl.classList.remove('bg-playing'); // 背景アニメ停止
    audioPlayer.pause();
    
    try {
        // --- STEP 1: ジャンル決定 ---
        const randomTag = allTags[Math.floor(Math.random() * allTags.length)];
        
        genreEl.textContent = randomTag.toUpperCase();
        stationEl.textContent = "Searching...";
        statusEl.textContent = `Scanning genre: ${randomTag}`;

        // --- STEP 2: 局検索 ---
        // 上位50件を取得
        const searchUrl = `${API_BASE}/stations/search?limit=50&order=votes&hidebroken=true&https=true&tag=${encodeURIComponent(randomTag)}`;
        const res = await fetch(searchUrl);
        const stations = await res.json();

        if (stations.length === 0) {
            // 見つからなければ即再検索
            console.log(`No stations for ${randomTag}, retrying...`);
            setTimeout(exploreRadio, 100); 
            return;
        }

        // --- STEP 3: 局決定 & 再生 ---
        const station = stations[Math.floor(Math.random() * stations.length)];
        
        stationEl.textContent = station.name;
        statusEl.textContent = `Connecting to ${station.country}...`;
        
        audioPlayer.src = station.url_resolved || station.url;
        
        await audioPlayer.play();
        
        // 再生成功時の処理
        statusEl.textContent = "ON AIR";
        bgEl.classList.add('bg-playing'); // 背景アニメ開始

    } catch (e) {
        console.error(e);
        statusEl.textContent = "Connection failed, Retrying...";
        setTimeout(exploreRadio, 1000); // エラー時は自動リトライ
    } finally {
        btnEl.disabled = false;
    }
}

// ストリームが途中で切れたりエラーが出た場合
audioPlayer.onerror = () => {
    console.log("Stream error. Skipping.");
    statusEl.textContent = "Stream Lost. Skipping...";
    setTimeout(exploreRadio, 1000);
};

// 開始
init();
