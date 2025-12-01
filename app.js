// ============================================
// GACHA TRACKER v2.0 - CollectorCrypt Live Stats
// Using CollectorCrypt API via local proxy
// ============================================

// Configuration
const CONFIG = {
    API_BASE: '/api',
    PACK_COST: 50,
    LEGENDARY_VALUE_MIN: 250,
    LEGENDARY_VALUE_AVG: 6000,
    LEGENDARY_VALUE_MAX: 10000,
    HOT_THRESHOLD: 50,
    COLD_THRESHOLD: 200,
    REFRESH_INTERVAL: 30000,
    INVENTORY_REFRESH: 60000
};

// Application State
const state = {
    allWinners: [],
    legendaries: [],
    inventory: [],
    gaps: [],
    totalSpins: 0,
    totalLegendaries: 0,
    currentGap: 0,
    avgGap: 0,
    currentPage: 1,
    pageSize: 25,
    trackedWallet: null,
    isLoading: false,
    lastUpdate: null
};

// ============================================
// Initialization
// ============================================
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initEventListeners();
    fetchAllData();
    
    // Periodic refresh
    setInterval(fetchAllData, CONFIG.REFRESH_INTERVAL);
    setInterval(fetchInventory, CONFIG.INVENTORY_REFRESH);
});

function initNavigation() {
    const navLinks = document.querySelectorAll('.nav-link');
    
    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const section = link.dataset.section;
            
            navLinks.forEach(l => l.classList.remove('active'));
            link.classList.add('active');
            
            document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
            const targetSection = document.getElementById(section);
            if (targetSection) {
                targetSection.classList.add('active');
                
                if (section === 'inventory') fetchInventory();
            }
        });
    });
}

function initEventListeners() {
    document.getElementById('refresh-ev')?.addEventListener('click', async () => {
        const btn = document.getElementById('refresh-ev');
        btn.classList.add('spinning');
        await fetchAllData();
        setTimeout(() => btn.classList.remove('spinning'), 500);
    });
    
    document.getElementById('legendaries-limit')?.addEventListener('change', (e) => {
        state.pageSize = parseInt(e.target.value);
        state.currentPage = 1;
        renderLegendariesTable();
    });
    
    document.getElementById('track-wallet')?.addEventListener('click', trackWallet);
    document.getElementById('clear-wallet')?.addEventListener('click', clearWallet);
    document.getElementById('wallet-address')?.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') trackWallet();
    });
    
    document.getElementById('refresh-inventory')?.addEventListener('click', async () => {
        const btn = document.getElementById('refresh-inventory');
        btn.classList.add('spinning');
        await fetchInventory();
        setTimeout(() => btn.classList.remove('spinning'), 500);
    });
}

// ============================================
// Data Fetching
// ============================================
async function fetchAllData() {
    if (state.isLoading) return;
    state.isLoading = true;
    updateConnectionStatus('loading');
    
    try {
        // Fetch all winners and legendaries (epic) from CollectorCrypt
        // Using higher counts for better gap calculations
        const [allRes, epicRes] = await Promise.all([
            fetch(`${CONFIG.API_BASE}/getAllWinners?epic=false&count=20000`),
            fetch(`${CONFIG.API_BASE}/getAllWinners?epic=true&count=2000`)
        ]);
        
        if (!allRes.ok || !epicRes.ok) {
            throw new Error(`API error: ${allRes.status} / ${epicRes.status}`);
        }
        
        const allData = await allRes.json();
        const epicData = await epicRes.json();
        
        // Process the data
        state.allWinners = processWinners(allData);
        
        // Filter legendaries to only include $2000+ items
        const allEpicWinners = processWinners(epicData);
        state.legendaries = allEpicWinners.filter(w => w.value >= CONFIG.LEGENDARY_VALUE_MIN);
        
        console.log(`Filtered: ${allEpicWinners.length} epic → ${state.legendaries.length} legendaries ($${CONFIG.LEGENDARY_VALUE_MIN}+)`);
        
        // Calculate statistics
        calculateStatistics();
        
        // Update all displays
        updateAllDisplays();
        
        state.lastUpdate = new Date();
        updateConnectionStatus('connected');
        updateLastUpdateTime();
        
        console.log(`Loaded: ${state.allWinners.length} winners, ${state.legendaries.length} legendaries`);
        
    } catch (error) {
        console.error('Fetch error:', error);
        updateConnectionStatus('error');
        showToast('Failed to fetch data: ' + error.message, 'error');
    } finally {
        state.isLoading = false;
    }
}

async function fetchInventory() {
    try {
        // Fetch Pokemon $50 machine inventory
        const response = await fetch(`${CONFIG.API_BASE}/getNfts?code=pokemon_50`);
        
        if (response.ok) {
            const data = await response.json();
            state.inventory = data.nfts || data || [];
            updateInventory();
            console.log(`Pokemon $50 inventory loaded: ${state.inventory.length} items`);
        }
    } catch (error) {
        console.error('Inventory fetch error:', error);
    }
}

function processWinners(data) {
    // Handle different response formats
    let winnersArray = [];
    
    if (Array.isArray(data)) {
        winnersArray = data;
    } else if (data.data) {
        winnersArray = data.data;
    } else if (data.winners) {
        winnersArray = data.winners;
    }
    
    return winnersArray.map((winner, index) => {
        // Extract value
        let value = 0;
        if (winner.nft?.content?.metadata?.insuredValue) {
            value = parseFloat(winner.nft.content.metadata.insuredValue);
        } else if (winner.nft?.insuredValue) {
            value = parseFloat(winner.nft.insuredValue);
        } else if (winner.insuredValue || winner.insured_value) {
            value = parseFloat(winner.insuredValue || winner.insured_value);
        } else if (winner.value) {
            value = parseFloat(winner.value);
        }
        
        // Extract name
        let name = 'Unknown NFT';
        if (winner.nft?.content?.metadata?.name) {
            name = winner.nft.content.metadata.name;
        } else if (winner.nft?.name) {
            name = winner.nft.name;
        } else if (winner.name || winner.nft_name) {
            name = winner.name || winner.nft_name;
        }
        
        // Extract other fields
        const mint = winner.nft?.mint || winner.mint || winner.nft_mint || '';
        const wallet = winner.winner_wallet || winner.wallet || winner.recipient || '';
        const signature = winner.signature || winner.tx || '';
        const timestamp = winner.created_at || winner.timestamp || winner.block_time;
        const packNumber = winner.pack_number || winner.spin_number || 0;
        
        return {
            id: winner.id || index,
            wallet,
            name,
            mint,
            value,
            rarity: getRarityFromValue(value),
            timestamp,
            packNumber,
            signature
        };
    }).filter(w => w.name !== 'Unknown NFT' || w.value > 0);
}

function getRarityFromValue(value) {
    if (value >= 2000) return 'legendary';
    if (value >= 500) return 'epic';
    if (value >= 200) return 'rare';
    if (value >= 100) return 'uncommon';
    return 'common';
}

function calculateStatistics() {
    state.totalSpins = state.allWinners.length;
    state.totalLegendaries = state.legendaries.length;
    
    // Calculate gaps between legendaries
    if (state.legendaries.length > 1) {
        // Sort by timestamp
        const sorted = [...state.legendaries].sort((a, b) => {
            const timeA = new Date(a.timestamp || 0).getTime();
            const timeB = new Date(b.timestamp || 0).getTime();
            return timeA - timeB;
        });
        
        // Calculate gaps (using pack numbers if available, otherwise estimate)
        state.gaps = [];
        for (let i = 1; i < sorted.length; i++) {
            const gap = sorted[i].packNumber - sorted[i-1].packNumber;
            if (gap > 0 && gap < 1000) { // Sanity check
                state.gaps.push(gap);
            }
        }
        
        if (state.gaps.length > 0) {
            state.avgGap = state.gaps.reduce((a, b) => a + b, 0) / state.gaps.length;
        }
        
        // Estimate current gap
        const lastLegendary = sorted[sorted.length - 1];
        if (lastLegendary.packNumber > 0) {
            // Find max pack number from all winners
            const maxPack = Math.max(...state.allWinners.map(w => w.packNumber || 0));
            state.currentGap = maxPack - lastLegendary.packNumber;
        }
    }
    
    // Fallback: estimate based on ratio
    if (state.gaps.length === 0 && state.totalLegendaries > 0) {
        state.avgGap = Math.round(state.totalSpins / state.totalLegendaries);
        state.currentGap = Math.round(state.avgGap * 0.5); // Rough estimate
    }
}

// ============================================
// Display Updates
// ============================================
function updateAllDisplays() {
    updateOverview();
    updateLegendaries();
    updateAdvisor();
    updateLeaderboard();
}

function updateLastUpdateTime() {
    const el = document.getElementById('last-update');
    if (el && state.lastUpdate) {
        el.textContent = `Last update: ${state.lastUpdate.toLocaleTimeString()}`;
    }
}

// ============================================
// Overview Section
// ============================================
function updateOverview() {
    animateNumber('total-spins', state.totalSpins);
    animateNumber('total-legendaries', state.totalLegendaries);
    animateNumber('current-gap', state.currentGap);
    animateNumber('avg-gap', Math.round(state.avgGap));
    
    updateStreakAnalysis();
    updateEVDisplay();
    updateRecentActivity();
    updateGapChart();
}

function animateNumber(elementId, targetValue) {
    const el = document.getElementById(elementId);
    if (!el) return;
    
    const current = parseInt(el.textContent.replace(/,/g, '')) || 0;
    if (Math.abs(targetValue - current) < 2) {
        el.textContent = targetValue.toLocaleString();
        return;
    }
    
    const duration = 400;
    const steps = 15;
    const stepValue = (targetValue - current) / steps;
    let step = 0;
    
    const interval = setInterval(() => {
        step++;
        el.textContent = Math.round(current + stepValue * step).toLocaleString();
        if (step >= steps) {
            el.textContent = targetValue.toLocaleString();
            clearInterval(interval);
        }
    }, duration / steps);
}

function updateStreakAnalysis() {
    const recentGaps = state.gaps.slice(-5);
    
    const recentGapsEl = document.getElementById('recent-gaps');
    if (recentGapsEl && recentGaps.length > 0) {
        recentGapsEl.innerHTML = recentGaps.map(gap => {
            let cls = '';
            if (gap <= CONFIG.HOT_THRESHOLD) cls = 'hot';
            else if (gap >= CONFIG.COLD_THRESHOLD) cls = 'cold';
            return `<span class="gap-chip ${cls}">${gap}</span>`;
        }).join('');
    }
    
    // Streak detection
    const hotCount = recentGaps.filter(g => g <= CONFIG.HOT_THRESHOLD).length;
    const coldCount = recentGaps.filter(g => g >= CONFIG.COLD_THRESHOLD).length;
    
    const badge = document.getElementById('streak-badge');
    const message = document.getElementById('streak-message');
    const prediction = document.getElementById('streak-prediction');
    
    let streakStatus = 'normal';
    let streakMessage = '';
    
    if (hotCount >= 3) {
        streakStatus = 'hot';
        streakMessage = `🔥 Hot streak! ${hotCount} of last 5 gaps under ${CONFIG.HOT_THRESHOLD} spins.`;
    } else if (coldCount >= 2) {
        streakStatus = 'cold';
        streakMessage = `❄️ Cold streak - ${coldCount} gaps over ${CONFIG.COLD_THRESHOLD} spins.`;
    } else if (state.currentGap > state.avgGap * 1.5) {
        streakStatus = 'warming';
        streakMessage = `📈 Current gap (${state.currentGap}) is ${Math.round((state.currentGap / state.avgGap - 1) * 100)}% above average.`;
    } else {
        streakMessage = `📊 Normal variance. Current: ${state.currentGap} | Average: ${Math.round(state.avgGap)}`;
    }
    
    if (badge) {
        badge.textContent = streakStatus.toUpperCase();
        badge.className = `badge ${streakStatus}`;
    }
    if (message) message.textContent = streakMessage;
    
    if (prediction) {
        const prob = state.avgGap > 0 ? (1 / state.avgGap * 100).toFixed(2) : '--';
        prediction.innerHTML = `
            <h4>Statistical Insight</h4>
            <p>Each spin has ~<strong>${prob}%</strong> legendary probability based on ${state.gaps.length} observed gaps.</p>
            <p class="muted">Note: Each spin is independent - past results don't affect future outcomes.</p>
        `;
    }
}

function updateEVDisplay() {
    let avgValue = 0;
    
    if (state.allWinners.length > 0) {
        const values = state.allWinners.map(w => w.value).filter(v => v > 0);
        avgValue = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    }
    
    document.getElementById('machine-ev').textContent = `$${avgValue.toFixed(0)}`;
    document.getElementById('true-ev').textContent = `$${(avgValue * 0.85).toFixed(0)}`;
    
    const roi = ((avgValue * 0.85 - CONFIG.PACK_COST) / CONFIG.PACK_COST * 100);
    const roiEl = document.querySelector('#ev-roi .roi-value');
    if (roiEl) {
        roiEl.textContent = `${roi >= 0 ? '+' : ''}${roi.toFixed(1)}%`;
        roiEl.className = `roi-value ${roi >= 0 ? 'positive' : 'negative'}`;
    }
}

function updateRecentActivity() {
    const activityList = document.getElementById('activity-list');
    if (!activityList) return;
    
    const recent = state.allWinners.slice(0, 10);
    
    if (recent.length === 0) {
        activityList.innerHTML = '<div class="loading-placeholder">No recent activity</div>';
        return;
    }
    
    activityList.innerHTML = recent.map(winner => {
        const isLegendary = winner.value >= CONFIG.LEGENDARY_VALUE_MIN;
        return `
            <div class="activity-item ${isLegendary ? 'legendary-activity' : ''}">
                <div class="activity-icon ${isLegendary ? 'legendary' : 'spin'}">
                    ${isLegendary ? '⭐' : '🎰'}
                </div>
                <div class="activity-content">
                    <div class="activity-title">${escapeHtml(winner.name)}</div>
                    <div class="activity-wallet">${shortenWallet(winner.wallet)}</div>
                </div>
                <div class="activity-meta">
                    <span class="activity-value">$${winner.value.toLocaleString()}</span>
                    <span class="activity-time">${formatTimestamp(winner.timestamp)}</span>
                </div>
            </div>
        `;
    }).join('');
}

function updateGapChart() {
    const chart = document.getElementById('gap-chart');
    if (!chart || state.gaps.length === 0) {
        if (chart) chart.innerHTML = '<div class="loading-placeholder">No gap data available</div>';
        return;
    }
    
    const recentGaps = state.gaps.slice(-50);
    const maxGap = Math.max(...recentGaps, state.avgGap);
    
    chart.innerHTML = recentGaps.map((gap, i) => {
        const height = Math.max(5, (gap / maxGap * 100));
        const isHot = gap <= CONFIG.HOT_THRESHOLD;
        const isCold = gap >= CONFIG.COLD_THRESHOLD;
        const cls = isHot ? 'hot-bar' : (isCold ? 'cold-bar' : (gap > state.avgGap ? 'above-avg' : 'below-avg'));
        
        return `<div class="gap-bar ${cls}" style="height: ${height}%" data-value="${gap}" title="Gap: ${gap}"></div>`;
    }).join('');
    
    // Add average line
    const avgPosition = (state.avgGap / maxGap * 100);
    chart.innerHTML += `<div class="avg-line" style="bottom: ${avgPosition}%"></div>`;
}

// ============================================
// Inventory Section
// ============================================
function updateInventory() {
    if (!state.inventory || state.inventory.length === 0) return;
    
    const totalValue = state.inventory.reduce((sum, i) => sum + (i.insured_value || 0), 0);
    const avgValue = totalValue / state.inventory.length;
    
    document.getElementById('inv-total').textContent = state.inventory.length.toLocaleString();
    document.getElementById('inv-value').textContent = `$${(totalValue / 1000).toFixed(1)}K`;
    document.getElementById('inv-avg').textContent = `$${avgValue.toFixed(0)}`;
    
    updateRarityBreakdown();
    updateTopNFTs();
}

function updateRarityBreakdown() {
    const breakdown = document.getElementById('rarity-breakdown');
    if (!breakdown) return;
    
    const counts = {
        legendary: { count: 0, value: 0 },
        epic: { count: 0, value: 0 },
        rare: { count: 0, value: 0 },
        uncommon: { count: 0, value: 0 }
    };
    
    state.inventory.forEach(item => {
        const rarity = (item.rarity || '').toLowerCase();
        const value = item.insured_value || 0;
        if (counts[rarity]) {
            counts[rarity].count++;
            counts[rarity].value += value;
        }
    });
    
    const total = state.inventory.length;
    const maxCount = Math.max(...Object.values(counts).map(c => c.count), 1);
    
    breakdown.innerHTML = Object.entries(counts)
        .filter(([_, data]) => data.count > 0)
        .map(([rarity, data]) => {
            const pct = (data.count / total * 100).toFixed(1);
            const barWidth = (data.count / maxCount * 100);
            const avg = data.count > 0 ? Math.round(data.value / data.count) : 0;
            
            return `
                <div class="rarity-row">
                    <div class="rarity-header">
                        <div class="rarity-info">
                            <span class="rarity-dot ${rarity}"></span>
                            <span class="rarity-name">${rarity.charAt(0).toUpperCase() + rarity.slice(1)}</span>
                        </div>
                        <span class="rarity-count">${data.count}</span>
                    </div>
                    <div class="rarity-bar-container">
                        <div class="rarity-bar ${rarity}" style="width: ${barWidth}%"></div>
                    </div>
                    <div class="rarity-stats">
                        <span class="rarity-stat">${pct}%</span>
                        <span class="rarity-stat">Avg: $${avg}</span>
                    </div>
                </div>
            `;
        }).join('');
}

function updateTopNFTs() {
    const list = document.getElementById('top-nfts-list');
    if (!list) return;
    
    const top10 = [...state.inventory]
        .sort((a, b) => (b.insured_value || 0) - (a.insured_value || 0))
        .slice(0, 10);
    
    if (top10.length === 0) {
        list.innerHTML = '<div class="loading-placeholder">No NFTs in inventory</div>';
        return;
    }
    
    list.innerHTML = top10.map((nft, i) => {
        const rarity = (nft.rarity || 'common').toLowerCase();
        return `
            <div class="nft-item">
                <span class="nft-rank">${i + 1}</span>
                <div class="nft-info">
                    <div class="nft-name">${escapeHtml(nft.name || 'Unknown')}</div>
                    <div class="nft-rarity-badge ${rarity}">${rarity}</div>
                </div>
                <span class="nft-value">$${(nft.insured_value || 0).toLocaleString()}</span>
                ${nft.mint ? `<a href="https://solscan.io/token/${nft.mint}" target="_blank" class="nft-link">↗</a>` : ''}
            </div>
        `;
    }).join('');
}

// ============================================
// Legendaries Section
// ============================================
function updateLegendaries() {
    renderLegendariesTable();
}

function renderLegendariesTable() {
    const tbody = document.getElementById('legendaries-tbody');
    if (!tbody) return;
    
    const start = (state.currentPage - 1) * state.pageSize;
    const paged = state.legendaries.slice(start, start + state.pageSize);
    
    if (paged.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="loading-placeholder">No legendaries found</td></tr>';
        return;
    }
    
    tbody.innerHTML = paged.map((leg, i) => {
        const globalIndex = start + i;
        const gap = globalIndex < state.gaps.length ? state.gaps[globalIndex] : '--';
        const gapClass = typeof gap === 'number' 
            ? (gap <= CONFIG.HOT_THRESHOLD ? 'low' : (gap >= CONFIG.COLD_THRESHOLD ? 'high' : 'medium'))
            : '';
        
        return `
            <tr>
                <td><span class="pack-number">#${leg.packNumber || '--'}</span></td>
                <td>
                    <div class="legendary-nft">
                        <span class="legendary-nft-name">${escapeHtml(leg.name)}</span>
                        <span class="legendary-nft-mint">${shortenWallet(leg.mint)}</span>
                    </div>
                </td>
                <td><span class="wallet-address">${shortenWallet(leg.wallet)}</span></td>
                <td><span class="gap-badge ${gapClass}">${gap}</span></td>
                <td><span class="value-display">$${leg.value.toLocaleString()}</span></td>
                <td>${formatTimestamp(leg.timestamp)}</td>
                <td>${leg.signature ? `<a href="https://solscan.io/tx/${leg.signature}" target="_blank" class="tx-link">View</a>` : '--'}</td>
            </tr>
        `;
    }).join('');
    
    renderPagination();
}

function renderPagination() {
    const pagination = document.getElementById('legendaries-pagination');
    if (!pagination) return;
    
    const totalPages = Math.ceil(state.legendaries.length / state.pageSize);
    if (totalPages <= 1) {
        pagination.innerHTML = '';
        return;
    }
    
    const pages = getPageNumbers(state.currentPage, totalPages);
    
    pagination.innerHTML = `
        <button class="page-btn" ${state.currentPage === 1 ? 'disabled' : ''} onclick="changePage(${state.currentPage - 1})">←</button>
        ${pages.map(p => p === '...' 
            ? '<span class="page-ellipsis">...</span>'
            : `<button class="page-btn ${p === state.currentPage ? 'active' : ''}" onclick="changePage(${p})">${p}</button>`
        ).join('')}
        <button class="page-btn" ${state.currentPage === totalPages ? 'disabled' : ''} onclick="changePage(${state.currentPage + 1})">→</button>
    `;
}

function getPageNumbers(current, total) {
    if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 3) return [1, 2, 3, 4, '...', total];
    if (current >= total - 2) return [1, '...', total - 3, total - 2, total - 1, total];
    return [1, '...', current - 1, current, current + 1, '...', total];
}

window.changePage = function(page) {
    const totalPages = Math.ceil(state.legendaries.length / state.pageSize);
    state.currentPage = Math.max(1, Math.min(page, totalPages));
    renderLegendariesTable();
};

// ============================================
// Advisor Section
// ============================================
function updateAdvisor() {
    const prob = state.avgGap > 0 ? 1 / state.avgGap : 0.01;
    
    // Probability circle
    const probFill = document.getElementById('prob-fill');
    const probValue = document.getElementById('prob-value');
    
    if (probFill) {
        const circumference = 2 * Math.PI * 45;
        const scaledProb = Math.min(prob * 1000, 100); // Scale for visibility
        probFill.style.strokeDashoffset = circumference - (scaledProb / 100 * circumference);
    }
    if (probValue) probValue.textContent = `${(prob * 100).toFixed(2)}%`;
    
    // Confidence intervals
    const n = state.gaps.length;
    if (n > 5) {
        const z = 1.96;
        const p = prob;
        const denom = 1 + z * z / n;
        const center = (p + z * z / (2 * n)) / denom;
        const spread = z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n) / denom;
        
        document.getElementById('wilson-ci').textContent = 
            `[${((center - spread) * 100).toFixed(2)}%, ${((center + spread) * 100).toFixed(2)}%]`;
        
        // Bayesian
        const alpha = state.totalLegendaries + 1;
        const beta = state.totalSpins - state.totalLegendaries + 20;
        const mean = alpha / (alpha + beta);
        document.getElementById('bayes-ci').textContent = 
            `[${(mean * 0.85 * 100).toFixed(2)}%, ${(mean * 1.15 * 100).toFixed(2)}%]`;
    }
    
    // EV scenarios
    const avgNonLeg = 100;
    document.getElementById('ev-worst').textContent = `$${((prob * CONFIG.LEGENDARY_VALUE_MIN + (1 - prob) * avgNonLeg) - CONFIG.PACK_COST).toFixed(0)}`;
    document.getElementById('ev-avg').textContent = `$${((prob * CONFIG.LEGENDARY_VALUE_AVG + (1 - prob) * avgNonLeg) - CONFIG.PACK_COST).toFixed(0)}`;
    document.getElementById('ev-best').textContent = `$${((prob * CONFIG.LEGENDARY_VALUE_MAX + (1 - prob) * avgNonLeg) - CONFIG.PACK_COST).toFixed(0)}`;
    
    // Heatmap
    updateHeatmap();
    
    // Survival
    updateSurvival();
}

function updateHeatmap() {
    const heatmap = document.getElementById('hourly-heatmap');
    if (!heatmap) return;
    
    const hourCounts = new Array(24).fill(0);
    state.legendaries.forEach(leg => {
        if (leg.timestamp) {
            const date = new Date(leg.timestamp);
            hourCounts[date.getUTCHours()]++;
        }
    });
    
    const maxCount = Math.max(...hourCounts, 1);
    
    heatmap.innerHTML = hourCounts.map((count, hour) => {
        const intensity = count / maxCount;
        const bg = intensity > 0 ? `rgba(0, 245, 212, ${intensity * 0.8 + 0.1})` : 'rgba(30, 30, 50, 0.5)';
        const localHour = new Date(Date.UTC(2025, 0, 1, hour)).toLocaleTimeString([], { hour: 'numeric' });
        return `<div class="heatmap-cell" style="background: ${bg}" title="${localHour} (${hour}:00 UTC) - ${count} hits">${hour}</div>`;
    }).join('');
    
    const tzInfo = document.getElementById('timezone-info');
    if (tzInfo) tzInfo.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) + ' Local';
    
    const insights = document.getElementById('heatmap-insights');
    if (insights) {
        const best = hourCounts.indexOf(Math.max(...hourCounts));
        insights.innerHTML = `<p>🎯 Most hits at <strong>${best}:00 UTC</strong> (${hourCounts[best]} legendaries)</p>`;
    }
}

function updateSurvival() {
    if (state.gaps.length === 0) return;
    
    const sorted = [...state.gaps].sort((a, b) => a - b);
    const percentile = (p) => sorted[Math.max(0, Math.ceil(p / 100 * sorted.length) - 1)];
    
    document.getElementById('median-gap').textContent = percentile(50);
    document.getElementById('p75-gap').textContent = percentile(75);
    document.getElementById('p95-gap').textContent = percentile(95);
    document.getElementById('max-gap').textContent = Math.max(...sorted);
}

// ============================================
// Leaderboard Section
// ============================================
function updateLeaderboard() {
    const walletStats = {};
    
    state.legendaries.forEach(leg => {
        if (!leg.wallet) return;
        if (!walletStats[leg.wallet]) {
            walletStats[leg.wallet] = { count: 0, value: 0, lastWin: null };
        }
        walletStats[leg.wallet].count++;
        walletStats[leg.wallet].value += leg.value || CONFIG.LEGENDARY_VALUE_AVG;
        if (!walletStats[leg.wallet].lastWin || new Date(leg.timestamp) > new Date(walletStats[leg.wallet].lastWin)) {
            walletStats[leg.wallet].lastWin = leg.timestamp;
        }
    });
    
    const leaderboard = Object.entries(walletStats)
        .map(([wallet, stats]) => ({ wallet, ...stats }))
        .sort((a, b) => b.count - a.count || b.value - a.value);
    
    updatePodium(leaderboard.slice(0, 3));
    updateLeaderboardTable(leaderboard);
}

function updatePodium(top3) {
    const podium = document.getElementById('podium');
    if (!podium || top3.length < 3) {
        if (podium) podium.innerHTML = '<div class="loading-placeholder">Not enough data</div>';
        return;
    }
    
    const ordered = [top3[1], top3[0], top3[2]];
    const classes = ['silver', 'gold', 'bronze'];
    const medals = ['🥈', '🥇', '🥉'];
    const places = [2, 1, 3];
    
    podium.innerHTML = ordered.map((p, i) => `
        <div class="podium-item ${classes[i]}">
            <div class="podium-avatar">${medals[i]}</div>
            <div class="podium-wallet">${shortenWallet(p.wallet)}</div>
            <div class="podium-stats">
                <div class="podium-count">${p.count} ⭐</div>
                <div class="podium-value">$${(p.value / 1000).toFixed(1)}K</div>
            </div>
            <div class="podium-stand">${places[i]}</div>
        </div>
    `).join('');
}

function updateLeaderboardTable(leaderboard) {
    const tbody = document.getElementById('leaderboard-tbody');
    if (!tbody) return;
    
    if (leaderboard.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="loading-placeholder">No data</td></tr>';
        return;
    }
    
    tbody.innerHTML = leaderboard.slice(0, 20).map((p, i) => {
        const rankClass = i === 0 ? 'gold' : (i === 1 ? 'silver' : (i === 2 ? 'bronze' : ''));
        return `
            <tr>
                <td><span class="rank-badge ${rankClass}">${i + 1}</span></td>
                <td>${shortenWallet(p.wallet)}</td>
                <td><strong>${p.count}</strong></td>
                <td>$${p.value.toLocaleString()}</td>
                <td>${formatTimestamp(p.lastWin)}</td>
            </tr>
        `;
    }).join('');
}

// ============================================
// Wallet Tracking
// ============================================
function trackWallet() {
    const input = document.getElementById('wallet-address');
    const wallet = input?.value.trim();
    
    if (!wallet || wallet.length < 32) {
        showToast('Please enter a valid Solana wallet address', 'error');
        return;
    }
    
    state.trackedWallet = wallet;
    showToast(`Tracking: ${shortenWallet(wallet)}`, 'success');
    
    // Filter and display wallet-specific data
    const walletLegendaries = state.legendaries.filter(l => l.wallet === wallet);
    showToast(`Found ${walletLegendaries.length} legendaries for this wallet`, 'info');
}

function clearWallet() {
    state.trackedWallet = null;
    const input = document.getElementById('wallet-address');
    if (input) input.value = '';
    showToast('Wallet tracking cleared', 'info');
}

// ============================================
// UI Helpers
// ============================================
function updateConnectionStatus(status) {
    const el = document.getElementById('connection-status');
    if (!el) return;
    
    const dot = el.querySelector('.status-dot');
    const text = el.querySelector('.status-text');
    
    if (dot) dot.className = 'status-dot';
    
    switch (status) {
        case 'connected':
            dot?.classList.add('connected');
            if (text) text.textContent = 'Live';
            break;
        case 'loading':
            if (text) text.textContent = 'Syncing...';
            break;
        case 'error':
            dot?.classList.add('error');
            if (text) text.textContent = 'Offline';
            break;
    }
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;
    
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `<span class="toast-icon">${type === 'success' ? '✓' : type === 'error' ? '✕' : 'ℹ'}</span><span class="toast-message">${message}</span>`;
    
    container.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function shortenWallet(wallet) {
    if (!wallet || wallet.length <= 12) return wallet || 'Unknown';
    return `${wallet.slice(0, 4)}...${wallet.slice(-4)}`;
}

function formatTimestamp(timestamp) {
    if (!timestamp) return '--';
    try {
        const date = new Date(timestamp);
        const now = new Date();
        const diff = now - date;
        
        if (diff < 60000) return 'Just now';
        if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
        if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
        if (diff < 604800000) return `${Math.floor(diff / 86400000)}d ago`;
        
        return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    } catch {
        return '--';
    }
}

function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Export for debugging
window.gachaState = state;
