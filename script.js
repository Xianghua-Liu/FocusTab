document.addEventListener('DOMContentLoaded', () => {
    // 状态管理
    const state = {
        shortcuts: [],
        bgSource: 'bing', // 'bing' or 'local'
        bingData: null
    };

    // DOM 元素
    const els = {
        time: document.getElementById('time'),
        date: document.getElementById('date'),
        greeting: document.getElementById('greeting'),
        grid: document.getElementById('shortcuts-grid'),
        bgLayer: document.getElementById('bg-layer'),
        settingsModal: document.getElementById('settings-modal'),
        settingsToggle: document.getElementById('settings-toggle'),
        closeSettings: document.getElementById('close-settings'),
        bgSourceSelect: document.getElementById('bg-source'),
        localUploadGroup: document.getElementById('local-upload-group'),
        bgUpload: document.getElementById('bg-upload'),
        newSiteName: document.getElementById('new-site-name'),
        newSiteUrl: document.getElementById('new-site-url'),
        addSiteBtn: document.getElementById('add-site-btn')
    };

    // --- 初始化 ---
    init();

    function init() {
        loadSettings();
        updateClock();
        setInterval(updateClock, 1000);
        setupEventListeners();
    }

    // --- 数据存储 (Chrome Storage API) ---
    function loadSettings() {
        chrome.storage.local.get(['shortcuts', 'bgSource', 'localBg', 'bingCache'], (result) => {
            // 默认快捷方式
            if (!result.shortcuts) {
                state.shortcuts = [
                    { name: 'Google', url: 'https://google.com' },
                    { name: 'Bilibili', url: 'https://bilibili.com' },
                    { name: 'GitHub', url: 'https://github.com' }
                ];
                saveShortcuts();
            } else {
                state.shortcuts = result.shortcuts;
            }

            state.bgSource = result.bgSource || 'bing';
            els.bgSourceSelect.value = state.bgSource;

            renderShortcuts();
            handleBgSourceChange(state.bgSource, result);
        });
    }

    function saveShortcuts() {
        chrome.storage.local.set({ shortcuts: state.shortcuts });
        renderShortcuts();
    }

    // --- 时钟逻辑 ---
    function updateClock() {
        const now = new Date();
        const hours = String(now.getHours()).padStart(2, '0');
        const minutes = String(now.getMinutes()).padStart(2, '0');
        els.time.textContent = `${hours}:${minutes}`;

        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        els.date.textContent = now.toLocaleDateString('zh-CN', options);

        const h = now.getHours();
        let greet = 'Good Night';
        if (h >= 5 && h < 12) greet = 'Good Morning';
        else if (h >= 12 && h < 18) greet = 'Good Afternoon';
        else if (h >= 18 && h < 22) greet = 'Good Evening';
        els.greeting.textContent = greet;
    }

    // --- 壁纸逻辑 ---
    function handleBgSourceChange(source, loadedData = {}) {
        if (source === 'local') {
            els.localUploadGroup.style.display = 'block';
            // 如果内存中有本地图片，直接加载
            if (loadedData.localBg) {
                setBg(loadedData.localBg);
            } else {
                // 如果没有，尝试重新读取
                chrome.storage.local.get(['localBg'], res => {
                    if (res.localBg) setBg(res.localBg);
                });
            }
        } else {
            els.localUploadGroup.style.display = 'none';
            fetchBingImage(loadedData.bingCache);
        }
    }

    function setBg(url) {
        els.bgLayer.style.backgroundImage = `url('${url}')`;
    }

    async function fetchBingImage(cachedData) {
        // 简单的缓存逻辑：如果缓存是今天的，就用缓存
        const today = new Date().toDateString();
        
        if (cachedData && cachedData.date === today) {
            setBg(cachedData.url);
            return;
        }

        try {
            // 需要在 manifest 中配置 host_permissions
            const response = await fetch('https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN');
            const data = await response.json();
            if (data.images && data.images.length > 0) {
                const imageUrl = 'https://www.bing.com' + data.images[0].url;
                setBg(imageUrl);
                // 存入缓存
                chrome.storage.local.set({ 
                    bingCache: { date: today, url: imageUrl } 
                });
            }
        } catch (e) {
            console.error("Bing fetch failed", e);
            // 失败时的默认背景
            setBg('https://images.unsplash.com/photo-1477346611705-65d1883cee1e?auto=format&fit=crop&w=1920&q=80');
        }
    }

    function handleFileUpload(e) {
        const file = e.target.files[0];
        if (!file) return;

        // 限制文件大小 2MB，防止 storage 爆炸
        if (file.size > 2 * 1024 * 1024) {
            alert("图片太大了！请上传小于 2MB 的图片。");
            return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
            const base64String = reader.result;
            chrome.storage.local.set({ localBg: base64String });
            setBg(base64String);
        };
        reader.readAsDataURL(file);
    }

    // --- 快捷方式逻辑 ---
    function getFavicon(url) {
        // 使用 Google 的服务获取图标，虽然是外部链接，但不是 JS，是图片资源
        try {
            const domain = new URL(url).hostname;
            return `https://www.google.com/s2/favicons?sz=64&domain=${domain}`;
        } catch {
            return ''; // 错误处理
        }
    }

    function renderShortcuts() {
        els.grid.innerHTML = '';
        state.shortcuts.forEach((site, index) => {
            const a = document.createElement('a');
            a.className = 'shortcut-item';
            a.href = site.url.startsWith('http') ? site.url : `https://${site.url}`;
            
            const iconUrl = getFavicon(site.url);
            
            a.innerHTML = `
                <button class="delete-btn" data-index="${index}">×</button>
                <img src="${iconUrl}" class="shortcut-icon" onerror="this.src='data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiIGZpbGw9IiNjY2MiLz48L3N2Zz4='">
                <span class="shortcut-title">${site.name}</span>
            `;

            // 删除按钮事件
            a.querySelector('.delete-btn').addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();
                deleteShortcut(index);
            });

            els.grid.appendChild(a);
        });
    }

    function addShortcut() {
        const name = els.newSiteName.value.trim();
        let url = els.newSiteUrl.value.trim();

        if (!name || !url) return;
        if (!url.startsWith('http')) url = 'https://' + url;

        state.shortcuts.push({ name, url });
        saveShortcuts();
        
        els.newSiteName.value = '';
        els.newSiteUrl.value = '';
    }

    function deleteShortcut(index) {
        state.shortcuts.splice(index, 1);
        saveShortcuts();
    }

    // --- 事件监听 ---
    function setupEventListeners() {
        // 设置开关
        els.settingsToggle.addEventListener('click', () => {
            els.settingsModal.style.display = 'flex';
        });

        els.closeSettings.addEventListener('click', () => {
            els.settingsModal.style.display = 'none';
        });

        els.settingsModal.addEventListener('click', (e) => {
            if (e.target === els.settingsModal) {
                els.settingsModal.style.display = 'none';
            }
        });

        // 壁纸源切换
        els.bgSourceSelect.addEventListener('change', (e) => {
            const source = e.target.value;
            state.bgSource = source;
            chrome.storage.local.set({ bgSource: source });
            
            // 重新读取以获取正确的背景数据
            chrome.storage.local.get(['localBg', 'bingCache'], res => {
                handleBgSourceChange(source, res);
            });
        });

        // 本地上传
        els.bgUpload.addEventListener('change', handleFileUpload);

        // 添加快捷方式
        els.addSiteBtn.addEventListener('click', addShortcut);
    }
});