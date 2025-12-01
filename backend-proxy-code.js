// ================================================
// ADD THIS CODE TO YOUR BACKEND (server.js)
// ================================================

// Add at the top with other requires:
const fetch = require('node-fetch'); // or use built-in fetch in Node 18+

// Add these proxy routes:

// Proxy for getAllWinners
app.get('/api/proxy/getAllWinners', async (req, res) => {
    try {
        const epic = req.query.epic || 'false';
        const count = req.query.count || '100';
        
        const url = `https://gacha.collectorcrypt.com/api/getAllWinners?epic=${epic}&count=${count}`;
        const response = await fetch(url);
        const data = await response.json();
        
        // Add CORS headers
        res.header('Access-Control-Allow-Origin', '*');
        res.json(data);
    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: 'Failed to fetch data' });
    }
});

// Proxy for getNfts (inventory)
app.get('/api/proxy/getNfts', async (req, res) => {
    try {
        const code = req.query.code || 'pokemon_250';
        
        const url = `https://gacha.collectorcrypt.com/api/getNfts?code=${code}`;
        const response = await fetch(url);
        const data = await response.json();
        
        res.header('Access-Control-Allow-Origin', '*');
        res.json(data);
    } catch (error) {
        console.error('Proxy error:', error);
        res.status(500).json({ error: 'Failed to fetch data' });
    }
});

// ================================================
// ALSO MAKE SURE YOU HAVE CORS ENABLED:
// ================================================

// Add near the top of your server.js:
const cors = require('cors');
app.use(cors());

