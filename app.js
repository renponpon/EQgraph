/**
 * IndexedDB Helper
 */
const DB = {
    name: 'PokerStudyDB',
    version: 1,
    store: 'cards',

    open() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open(this.name, this.version);
            request.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(this.store)) {
                    db.createObjectStore(this.store, { keyPath: 'id' });
                }
            };
            request.onsuccess = (e) => resolve(e.target.result);
            request.onerror = (e) => reject(e.target.error);
        });
    },

    async getAll() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(this.store, 'readonly');
            const request = transaction.objectStore(this.store).getAll();
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
    },

    async save(card) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(this.store, 'readwrite');
            const request = transaction.objectStore(this.store).put(card);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },

    async delete(id) {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(this.store, 'readwrite');
            const request = transaction.objectStore(this.store).delete(id);
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    },

    async clear() {
        const db = await this.open();
        return new Promise((resolve, reject) => {
            const transaction = db.transaction(this.store, 'readwrite');
            const request = transaction.objectStore(this.store).clear();
            request.onsuccess = () => resolve();
            request.onerror = () => reject(request.error);
        });
    }
};



class FlashcardApp {
    constructor() {
        this.allCards = [];
        this.cards = [];
        this.currentIndex = 0;
        this.isFlipped = false;
        this.srsData = JSON.parse(localStorage.getItem('poker_srs_data') || '{}');

        this.initElements();
        this.initEvents();
        this.initApp();
    }

    async initApp() {
        await this.migrateFromLocalStorage();
        this.allCards = await DB.getAll();

        if (this.allCards.length > 0) {
            this.showImportZone(); // Initially show the menu/import zone if cards exist
            this.renderLibrary();
        } else {
            this.showImportZone();
        }
    }

    async migrateFromLocalStorage() {
        const oldData = localStorage.getItem('poker_cards_data');
        if (oldData) {
            try {
                const cards = JSON.parse(oldData);
                console.log(`Migrating ${cards.length} cards to IndexedDB...`);
                for (const card of cards) {
                    await DB.save(card);
                }
                localStorage.removeItem('poker_cards_data');
                console.log('Migration complete.');
            } catch (e) {
                console.error('Migration failed:', e);
            }
        }
    }

    initElements() {
        this.uploadZone = document.getElementById('upload-zone');
        this.folderInput = document.getElementById('folder-input');
        this.studyArea = document.getElementById('study-area');
        this.flashcard = document.getElementById('flashcard');
        this.streakDisplay = document.getElementById('streak-count');

        this.librarySection = document.getElementById('library-section');
        this.libraryGrid = document.getElementById('library-grid');
        this.btnClearAll = document.getElementById('btn-clear-all');

        this.selectPot = document.getElementById('select-pot');
        this.selectOop = document.getElementById('select-oop');
        this.selectIp = document.getElementById('select-ip');
        this.selectStreet = document.getElementById('select-street');
        this.inputAction = document.getElementById('input-action');
        this.inputGtoUrl = document.getElementById('input-gto-url');

        this.filterSelect = document.getElementById('filter-select');
        this.activeCategoryLabel = document.getElementById('active-category');
        this.btnResetImport = document.getElementById('btn-reset-import');

        this.btnCorrect = document.getElementById('btn-correct');
        this.btnIncorrect = document.getElementById('btn-incorrect');

        this.imgRange = document.getElementById('img-range');
        this.imgBoard = document.getElementById('img-board');
        this.imgEq = document.getElementById('img-eq');
        this.imgAction = document.getElementById('img-action');
        this.btnGtoWizard = document.getElementById('btn-gto-wizard');

        this.btnExport = document.getElementById('btn-export');
        this.btnImportJson = document.getElementById('btn-import-json');
        this.inputJson = document.getElementById('input-json');
    }

    initEvents() {
        this.folderInput.addEventListener('change', (e) => this.handleFolderUpload(e));
        this.flashcard.addEventListener('click', () => this.toggleFlip());
        this.btnCorrect.addEventListener('click', () => this.recordResult(true));
        this.btnIncorrect.addEventListener('click', () => this.recordResult(false));
        this.btnResetImport.addEventListener('click', () => this.showImportZone());
        this.btnGtoWizard.addEventListener('click', (e) => {
            e.stopPropagation();
            this.openGtoWizard();
        });
        this.btnClearAll.addEventListener('click', () => this.clearAllData());
        this.filterSelect.addEventListener('change', (e) => this.filterByCategory(e.target.value));

        this.btnExport.addEventListener('click', () => this.exportData());
        this.btnImportJson.addEventListener('click', () => this.inputJson.click());
        this.inputJson.addEventListener('change', (e) => this.importData(e));

        window.addEventListener('keydown', (e) => {
            if (this.studyArea.classList.contains('hidden')) return;
            if (e.code === 'Space') {
                e.preventDefault();
                this.toggleFlip();
            } else if (e.code === 'KeyO' || e.code === 'ArrowRight') {
                this.recordResult(true);
            } else if (e.code === 'KeyK' || e.code === 'ArrowLeft') {
                this.recordResult(false);
            }
        });
    }

    showImportZone() {
        this.uploadZone.classList.remove('hidden');
        this.librarySection.classList.remove('hidden');
        this.studyArea.classList.add('hidden');
        this.renderLibrary();
    }

    setupStudyMode() {
        this.updateFilterOptions();
        this.uploadZone.classList.add('hidden');
        this.librarySection.classList.add('hidden');
        this.studyArea.classList.remove('hidden');
    }

    updateFilterOptions() {
        const categories = new Set();
        this.allCards.forEach(c => {
            if (c.category) categories.add(c.category);
        });

        this.filterSelect.innerHTML = '<option value="all">すべてのカテゴリを表示</option>';
        Array.from(categories).sort().forEach(cat => {
            const opt = document.createElement('option');
            opt.value = cat;
            opt.textContent = cat;
            this.filterSelect.appendChild(opt);
        });
    }

    filterByCategory(category) {
        if (category === 'all') {
            this.cards = [...this.allCards];
            this.activeCategoryLabel.textContent = 'All Categories';
        } else {
            this.cards = this.allCards.filter(c => c.category === category);
            this.activeCategoryLabel.textContent = category;
        }

        this.sortCards();
        this.currentIndex = 0;
        if (this.cards.length > 0) {
            this.showCurrentCard();
            this.updateStats();
        }
    }

    renderLibrary() {
        this.libraryGrid.innerHTML = '';

        if (this.allCards.length === 0) {
            this.libraryGrid.innerHTML = '<p class="empty-msg">まだインポートされたデータはありません</p>';
            return;
        }

        const counts = {};
        const mistakes = {};
        this.allCards.forEach(c => {
            counts[c.category] = (counts[c.category] || 0) + 1;
            const score = this.srsData[c.id]?.score || 0;
            if (score < 0) {
                mistakes[c.category] = (mistakes[c.category] || 0) + 1;
            }
        });

        // ソート順の定義
        const potOrder = { 'SRP': 1, '3BP': 2, '4BP': 3 };
        const posOrder = { 'SB': 1, 'BB': 2, 'UTG': 3, 'HJ': 4, 'CO': 5, 'BU': 6 };
        const streetOrder = { 'Flop': 1, 'Turn': 2, 'River': 3 };

        const sortedCategories = Object.keys(counts).sort((a, b) => {
            const partsA = a.split('_'); // [Pot, Pos, Street]
            const partsB = b.split('_');

            // 1. Pot Size
            const potA = potOrder[partsA[0]] || 99;
            const potB = potOrder[partsB[0]] || 99;
            if (potA !== potB) return potA - potB;

            // 2. Position (OOPvsIP) - OOPの優先度で比較
            const oopA = partsA[1] ? partsA[1].split('vs')[0] : '';
            const oopB = partsB[1] ? partsB[1].split('vs')[0] : '';
            const pA = posOrder[oopA] || 99;
            const pB = posOrder[oopB] || 99;
            if (pA !== pB) return pA - pB;

            // IPの優先度で比較 (OOPが同じ場合)
            const ipA = partsA[1] ? partsA[1].split('vs')[1] : '';
            const ipB = partsB[1] ? partsB[1].split('vs')[1] : '';
            const iA = posOrder[ipA] || 99;
            const iB = posOrder[ipB] || 99;
            if (iA !== iB) return iA - iB;

            // 3. Street
            const sA = streetOrder[partsA[2]] || 99;
            const sB = streetOrder[partsB[2]] || 99;
            return sA - sB;
        });

        sortedCategories.forEach(cat => {
            const item = document.createElement('div');
            item.className = 'library-item';
            item.innerHTML = `
                <div class="item-info">
                    <div class="item-name">${cat}</div>
                    <div class="item-meta">
                        <span class="item-count">${counts[cat]} boards</span>
                        ${mistakes[cat] ? `<span class="item-mistakes">${mistakes[cat]} mistakes</span>` : ''}
                    </div>
                </div>
                <div class="item-actions">
                    <button class="btn-icon edit-url-btn" title="GTO URL設定">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
                            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
                        </svg>
                    </button>
                    <button class="btn-icon delete-btn" title="削除">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            `;

            item.onclick = (e) => {
                if (e.target.closest('.delete-btn') || e.target.closest('.edit-url-btn')) return;
                this.filterByCategory(cat);
                this.setupStudyMode();
                this.filterSelect.value = cat;
            };

            item.querySelector('.edit-url-btn').onclick = (e) => {
                e.stopPropagation();
                const currentUrl = this.allCards.find(c => c.category === cat)?.gtoTemplate || '';
                const newUrl = prompt(`${cat} のGTO Wizard URLテンプレートを入力してください:`, currentUrl);
                if (newUrl !== null) {
                    this.updateCategoryGtoUrl(cat, newUrl.trim());
                }
            };

            item.querySelector('.delete-btn').onclick = async (e) => {
                e.stopPropagation();
                if (confirm(`${cat} の全データを削除してもよろしいですか？`)) {
                    await this.deleteCategory(cat);
                }
            };

            this.libraryGrid.appendChild(item);
        });
    }

    async deleteCategory(category) {
        const toDelete = this.allCards.filter(c => c.category === category);
        for (const card of toDelete) {
            await DB.delete(card.id);
        }
        this.allCards = this.allCards.filter(c => c.category !== category);
        Object.keys(this.srsData).forEach(id => {
            if (id.startsWith(category + '_')) delete this.srsData[id];
        });
        localStorage.setItem('poker_srs_data', JSON.stringify(this.srsData));
        this.renderLibrary();
        this.updateFilterOptions();
    }

    async updateCategoryGtoUrl(category, newUrl) {
        let count = 0;
        for (let i = 0; i < this.allCards.length; i++) {
            if (this.allCards[i].category === category) {
                this.allCards[i].gtoTemplate = newUrl;
                await DB.save(this.allCards[i]);
                count++;
            }
        }
        alert(`${category} の ${count} 枚のカードにURLを設定しました。`);
        this.renderLibrary();
    }

    async exportData() {
        const cards = await DB.getAll();
        const data = {
            cards: cards,
            srs: this.srsData,
            version: 1,
            exportedAt: new Date().toISOString()
        };
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `poker-study-data-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
    }

    async importData(e) {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const data = JSON.parse(event.target.result);
                if (!data.cards || !data.srs) throw new Error('Invalid data format');

                if (confirm('現在のデータをすべて上書きしてインポートしますか？')) {
                    await DB.clear();
                    for (const card of data.cards) {
                        await DB.save(card);
                    }
                    this.srsData = data.srs;
                    localStorage.setItem('poker_srs_data', JSON.stringify(this.srsData));

                    alert('データのインポートが完了しました。');
                    location.reload();
                }
            } catch (err) {
                alert('データの読み込みに失敗しました: ' + err.message);
            }
        };
        reader.readAsText(file);
    }

    async clearAllData() {
        if (confirm('すべての画像データと学習記録を削除してもよろしいですか？')) {
            await DB.clear();
            this.allCards = [];
            this.srsData = {};
            localStorage.setItem('poker_srs_data', JSON.stringify(this.srsData));
            this.renderLibrary();
            this.showImportZone();
        }
    }

    async handleFolderUpload(event) {
        const files = Array.from(event.target.files);
        if (files.length === 0) return;

        const pot = this.selectPot.value;
        const oop = this.selectOop.value;
        const ip = this.selectIp.value;
        const street = this.selectStreet.value;
        const action = this.inputAction.value.trim() || '';
        const gtoUrlTemplate = this.inputGtoUrl.value.trim() || '';

        if (oop === ip) {
            alert('OOPとIPに同じポジションは選択できません。');
            return;
        }

        // ポジションの正規化 (SB > BB > UTG > HJ > CO > BU の順でソート)
        const posOrder = ['SB', 'BB', 'UTG', 'HJ', 'CO', 'BU'];
        const sortedPos = [oop, ip].sort((a, b) => posOrder.indexOf(a) - posOrder.indexOf(b));
        const normalizedPos = `${sortedPos[0]}vs${sortedPos[1]}`;

        const serializedAction = action ? ` (${action})` : '';
        const categoryName = `${pot}_${normalizedPos}_${street}${serializedAction}`;

        const groups = {};
        const filePromises = files.map(file => {
            return new Promise((resolve) => {
                const pathParts = file.webkitRelativePath.split('/');
                if (pathParts.length < 2) return resolve();
                const boardDir = pathParts[pathParts.length - 2];
                const fileName = pathParts[pathParts.length - 1].toLowerCase();

                let type = null;
                if (fileName.includes('range')) type = 'range';
                else if (fileName.includes('board')) type = 'board';
                else if (fileName.includes('eq')) type = 'eq';
                else if (fileName.includes('action')) type = 'action';

                if (type) {
                    if (!groups[boardDir]) {
                        groups[boardDir] = {
                            id: `${categoryName}_${boardDir}`,
                            category: categoryName,
                            gtoTemplate: gtoUrlTemplate,
                            range: null, board: null, eq: null, action: null
                        };
                    }
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        groups[boardDir][type] = e.target.result;
                        resolve();
                    };
                    reader.readAsDataURL(file);
                } else resolve();
            });
        });

        await Promise.all(filePromises);
        const newCards = Object.values(groups).filter(g => g.range && g.board && g.eq && g.action);

        for (const card of newCards) {
            await DB.save(card);
            if (!this.allCards.find(c => c.id === card.id)) {
                this.allCards.push(card);
            }
        }

        this.filterByCategory(categoryName);
        this.setupStudyMode();
        this.filterSelect.value = categoryName;
    }

    sortCards() {
        // 重み付けランダムシャッフル
        // スコアが低い（苦手）カードほど前に来やすく、かつランダムな順序にする
        this.cards.sort((a, b) => {
            const scoreA = this.srsData[a.id]?.score || 0;
            const scoreB = this.srsData[b.id]?.score || 0;

            // 重み（出現しやすさ）の計算
            // スコアがマイナス（苦手）なものは、乱数範囲を極端に小さくして最優先にする
            // score < 0  -> range 0~5
            // score 0    -> range 0~100
            // score 5    -> range 0~150
            const rangeA = scoreA < 0 ? 5 : (100 + scoreA * 10);
            const rangeB = scoreB < 0 ? 5 : (100 + scoreB * 10);

            const weightA = Math.random() * rangeA;
            const weightB = Math.random() * rangeB;

            return weightA - weightB;
        });
    }

    showCurrentCard() {
        if (this.cards.length === 0) return;
        const card = this.cards[this.currentIndex];
        this.imgRange.src = card.range;
        this.imgBoard.src = card.board;
        this.imgEq.src = card.eq;
        this.imgAction.src = card.action;

        // Ensure GTO button is visible (it's on the back face)
        if (this.btnGtoWizard) this.btnGtoWizard.style.display = 'flex';

        this.flashcard.classList.add('no-transition');
        this.isFlipped = false;
        this.flashcard.classList.remove('is-flipped', 'is-transitioning');
        void this.flashcard.offsetWidth;
        this.flashcard.classList.remove('no-transition');
    }

    toggleFlip() {
        this.isFlipped = !this.isFlipped;
        this.flashcard.classList.toggle('is-flipped');
    }

    async recordResult(isCorrect) {
        if (this.cards.length === 0 || this.flashcard.classList.contains('is-transitioning')) return;
        const card = this.cards[this.currentIndex];
        if (!this.srsData[card.id]) this.srsData[card.id] = { score: 0, attempts: 0 };
        this.srsData[card.id].attempts += 1;
        if (isCorrect) this.srsData[card.id].score += 1;
        else this.srsData[card.id].score -= 2;
        localStorage.setItem('poker_srs_data', JSON.stringify(this.srsData));

        if (this.isFlipped) {
            this.flashcard.classList.add('is-transitioning');
            this.isFlipped = false;
            this.flashcard.classList.remove('is-flipped');
            await new Promise(r => setTimeout(r, 450));
            this.flashcard.classList.remove('is-transitioning');
        }
        this.nextCard();
    }

    nextCard() {
        this.currentIndex++;
        if (this.currentIndex >= this.cards.length) {
            this.currentIndex = 0;
            this.sortCards();
            this.showImportZone();
            return;
        }
        this.showCurrentCard();
        this.updateStats();
    }

    updateStats() {
        this.streakDisplay.textContent = `Cards: ${this.currentIndex + 1} / ${this.cards.length}`;
    }

    openGtoWizard() {
        const card = this.cards[this.currentIndex];

        if (!card.gtoTemplate) {
            alert('このカテゴリにはGTO Wizard URLが設定されていません。インポート時にURLを入力してください。');
            return;
        }

        // Extract board from ID (Format: Category_Board)
        const board = card.id.split('_').pop();

        try {
            const url = new URL(card.gtoTemplate);
            url.searchParams.set('board', board);
            window.open(url.toString(), '_blank');
        } catch (e) {
            alert('有効なGTO Wizard URLではありません。');
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.app = new FlashcardApp();
});
