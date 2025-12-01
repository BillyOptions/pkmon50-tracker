const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// CollectorCrypt API
const COLLECTORCRYPT_API = 'https://gacha.collectorcrypt.com/api';

// Enable CORS for all routes
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});

// Parse JSON bodies
app.use(express.json());

// Serve static files with no caching in development
app.use(express.static(__dirname, {
    etag: false,
    maxAge: 0,
    setHeaders: (res, path) => {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
    }
}));

// ================================================
// PROXY ROUTES - Forward requests to CollectorCrypt API
// ================================================

// Proxy for getAllWinners - Pokemon $50 machine only
app.get('/api/getAllWinners', async (req, res) => {
    try {
        const epic = req.query.epic || 'false';
        const count = req.query.count || '100';
        
        // Always filter by pokemon_50 machine
        const url = `${COLLECTORCRYPT_API}/getAllWinners?epic=${epic}&count=${count}&code=pokemon_50`;
        console.log('Fetching Pokemon $50 winners:', url);
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log(`Got ${Array.isArray(data) ? data.length : 'unknown'} Pokemon $50 results`);
        res.json(data);
    } catch (error) {
        console.error('Proxy error (getAllWinners):', error.message);
        res.status(500).json({ error: 'Failed to fetch data', message: error.message });
    }
});

// Proxy for getNfts (inventory) - Pokemon $50 machine only
app.get('/api/getNfts', async (req, res) => {
    try {
        // Always use pokemon_50 for this dashboard
        const url = `${COLLECTORCRYPT_API}/getNfts?code=pokemon_50`;
        console.log('Fetching Pokemon $50 inventory:', url);
        
        const response = await fetch(url);
        const data = await response.json();
        
        console.log(`Got ${data.nfts ? data.nfts.length : 'unknown'} NFTs`);
        res.json(data);
    } catch (error) {
        console.error('Proxy error (getNfts):', error.message);
        res.status(500).json({ error: 'Failed to fetch inventory', message: error.message });
    }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString()
    });
});

// Serve index.html for all other routes (SPA support)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, () => {
    console.log(`
╔═══════════════════════════════════════════════════════════════╗
║        🎴 Pokemon $50 Gacha Tracker Started! 🎴              ║
╠═══════════════════════════════════════════════════════════════╣
║  Server running on: http://localhost:${PORT}                     ║
║                                                               ║
║  Tracking: CollectorCrypt Pokemon $50 Machine                 ║
║  Pack Cost: $50                                               ║
║                                                               ║
║  API Endpoints:                                               ║
║  • /api/getAllWinners  - Recent wins                          ║
║  • /api/getNfts        - Pokemon $50 inventory                ║
╚═══════════════════════════════════════════════════════════════╝
    `);
});
