// Curated catalog of Yahoo Finance tickers, grouped by category.
// Format: [symbol, name, category, subcategory]
// category: index | fx | crypto | commodity | stock

const _RAW = [
    // ---------- Indexes — US ----------
    ['^GSPC',     'S&P 500',                 'index', 'US'],
    ['^DJI',      'Dow Jones Industrial',    'index', 'US'],
    ['^IXIC',     'Nasdaq Composite',        'index', 'US'],
    ['^NDX',      'Nasdaq 100',              'index', 'US'],
    ['^RUT',      'Russell 2000',            'index', 'US'],
    ['^VIX',      'CBOE Volatility (VIX)',   'index', 'US'],

    // ---------- Indexes — Europe ----------
    ['^AEX',      'AEX Amsterdam',           'index', 'Europe'],
    ['^FCHI',     'CAC 40 Paris',            'index', 'Europe'],
    ['^GDAXI',    'DAX Frankfurt',           'index', 'Europe'],
    ['^FTSE',     'FTSE 100 London',         'index', 'Europe'],
    ['^STOXX50E', 'Euro Stoxx 50',           'index', 'Europe'],
    ['^IBEX',     'IBEX 35 Madrid',          'index', 'Europe'],
    ['FTSEMIB.MI','FTSE MIB Milan',          'index', 'Europe'],
    ['^BFX',      'BEL 20 Brussels',         'index', 'Europe'],
    ['^SSMI',     'SMI Switzerland',         'index', 'Europe'],
    ['^OMX',      'OMX Stockholm 30',        'index', 'Europe'],
    ['^OSEAX',    'Oslo Børs All-Share',     'index', 'Europe'],
    ['^OMXC25',   'OMX Copenhagen 25',       'index', 'Europe'],
    ['^ATX',      'ATX Vienna',              'index', 'Europe'],

    // ---------- Indexes — Asia / Pacific ----------
    ['^N225',     'Nikkei 225 Tokyo',        'index', 'Asia'],
    ['^TOPX',     'Topix Tokyo',             'index', 'Asia'],
    ['^HSI',      'Hang Seng Hong Kong',     'index', 'Asia'],
    ['000001.SS', 'Shanghai Composite',      'index', 'Asia'],
    ['^KS11',     'KOSPI Seoul',             'index', 'Asia'],
    ['^TWII',     'TAIEX Taiwan',            'index', 'Asia'],
    ['^BSESN',    'BSE Sensex India',        'index', 'Asia'],
    ['^NSEI',     'Nifty 50 India',          'index', 'Asia'],
    ['^STI',      'Straits Times Singapore', 'index', 'Asia'],
    ['^AXJO',     'ASX 200 Sydney',          'index', 'Asia'],
    ['^NZ50',     'NZX 50 New Zealand',      'index', 'Asia'],

    // ---------- Indexes — Other ----------
    ['^GSPTSE',   'TSX Toronto',             'index', 'Americas'],
    ['^BVSP',     'Bovespa São Paulo',       'index', 'Americas'],
    ['^MXX',      'IPC Mexico',              'index', 'Americas'],
    ['^JN0U.JO',  'FTSE/JSE Top 40 SA',      'index', 'Africa'],
    ['^TA125.TA', 'TA-125 Tel Aviv',         'index', 'Middle East'],

    // ---------- Forex (USD pairs first, then majors) ----------
    ['EURUSD=X',  'EUR / USD',               'fx', 'Major'],
    ['GBPUSD=X',  'GBP / USD',               'fx', 'Major'],
    ['USDJPY=X',  'USD / JPY',               'fx', 'Major'],
    ['USDCHF=X',  'USD / CHF',               'fx', 'Major'],
    ['USDCAD=X',  'USD / CAD',               'fx', 'Major'],
    ['AUDUSD=X',  'AUD / USD',               'fx', 'Major'],
    ['NZDUSD=X',  'NZD / USD',               'fx', 'Major'],
    ['EURGBP=X',  'EUR / GBP',               'fx', 'Cross'],
    ['EURJPY=X',  'EUR / JPY',               'fx', 'Cross'],
    ['EURCHF=X',  'EUR / CHF',               'fx', 'Cross'],
    ['GBPJPY=X',  'GBP / JPY',               'fx', 'Cross'],
    ['USDSEK=X',  'USD / SEK',               'fx', 'Nordic'],
    ['USDNOK=X',  'USD / NOK',               'fx', 'Nordic'],
    ['USDDKK=X',  'USD / DKK',               'fx', 'Nordic'],
    ['USDPLN=X',  'USD / PLN',               'fx', 'Emerging'],
    ['USDCNY=X',  'USD / CNY',               'fx', 'Emerging'],
    ['USDHKD=X',  'USD / HKD',               'fx', 'Emerging'],
    ['USDINR=X',  'USD / INR',               'fx', 'Emerging'],
    ['USDBRL=X',  'USD / BRL',               'fx', 'Emerging'],
    ['USDZAR=X',  'USD / ZAR',               'fx', 'Emerging'],
    ['USDTRY=X',  'USD / TRY',               'fx', 'Emerging'],
    ['USDMXN=X',  'USD / MXN',               'fx', 'Emerging'],

    // ---------- Crypto ----------
    ['BTC-USD',   'Bitcoin / USD',           'crypto', 'Major'],
    ['ETH-USD',   'Ethereum / USD',          'crypto', 'Major'],
    ['BTC-EUR',   'Bitcoin / EUR',           'crypto', 'Major'],
    ['ETH-EUR',   'Ethereum / EUR',          'crypto', 'Major'],
    ['USDT-USD',  'Tether',                  'crypto', 'Stablecoin'],
    ['USDC-USD',  'USD Coin',                'crypto', 'Stablecoin'],
    ['BNB-USD',   'BNB',                     'crypto', 'Altcoin'],
    ['SOL-USD',   'Solana',                  'crypto', 'Altcoin'],
    ['XRP-USD',   'XRP',                     'crypto', 'Altcoin'],
    ['ADA-USD',   'Cardano',                 'crypto', 'Altcoin'],
    ['DOGE-USD',  'Dogecoin',                'crypto', 'Altcoin'],
    ['AVAX-USD',  'Avalanche',               'crypto', 'Altcoin'],
    ['DOT-USD',   'Polkadot',                'crypto', 'Altcoin'],
    ['MATIC-USD', 'Polygon',                 'crypto', 'Altcoin'],
    ['LINK-USD',  'Chainlink',               'crypto', 'Altcoin'],
    ['LTC-USD',   'Litecoin',                'crypto', 'Altcoin'],
    ['UNI-USD',   'Uniswap',                 'crypto', 'Altcoin'],
    ['ATOM-USD',  'Cosmos',                  'crypto', 'Altcoin'],

    // ---------- Commodities (futures) ----------
    ['GC=F',      'Gold (futures)',          'commodity', 'Metals'],
    ['SI=F',      'Silver (futures)',        'commodity', 'Metals'],
    ['HG=F',      'Copper (futures)',        'commodity', 'Metals'],
    ['PL=F',      'Platinum (futures)',      'commodity', 'Metals'],
    ['CL=F',      'WTI Crude Oil',           'commodity', 'Energy'],
    ['BZ=F',      'Brent Crude Oil',         'commodity', 'Energy'],
    ['NG=F',      'Natural Gas',             'commodity', 'Energy'],
    ['ZC=F',      'Corn (futures)',          'commodity', 'Agriculture'],
    ['ZW=F',      'Wheat (futures)',         'commodity', 'Agriculture'],
    ['KC=F',      'Coffee (futures)',        'commodity', 'Agriculture'],

    // ---------- US Stocks — Tech ----------
    ['AAPL',  'Apple',                'stock', 'US Tech'],
    ['MSFT',  'Microsoft',            'stock', 'US Tech'],
    ['GOOGL', 'Alphabet (Class A)',   'stock', 'US Tech'],
    ['META',  'Meta Platforms',       'stock', 'US Tech'],
    ['NVDA',  'NVIDIA',               'stock', 'US Tech'],
    ['AMZN',  'Amazon',               'stock', 'US Tech'],
    ['TSLA',  'Tesla',                'stock', 'US Tech'],
    ['AMD',   'Advanced Micro Devices','stock', 'US Tech'],
    ['INTC',  'Intel',                'stock', 'US Tech'],
    ['ORCL',  'Oracle',               'stock', 'US Tech'],
    ['ADBE',  'Adobe',                'stock', 'US Tech'],
    ['NFLX',  'Netflix',              'stock', 'US Tech'],
    ['CRM',   'Salesforce',           'stock', 'US Tech'],
    ['AVGO',  'Broadcom',             'stock', 'US Tech'],
    ['QCOM',  'Qualcomm',             'stock', 'US Tech'],
    ['CSCO',  'Cisco',                'stock', 'US Tech'],
    ['IBM',   'IBM',                  'stock', 'US Tech'],
    ['MU',    'Micron',               'stock', 'US Tech'],

    // ---------- US Stocks — Finance ----------
    ['JPM',   'JPMorgan Chase',       'stock', 'US Finance'],
    ['BAC',   'Bank of America',      'stock', 'US Finance'],
    ['WFC',   'Wells Fargo',          'stock', 'US Finance'],
    ['GS',    'Goldman Sachs',        'stock', 'US Finance'],
    ['MS',    'Morgan Stanley',       'stock', 'US Finance'],
    ['C',     'Citigroup',            'stock', 'US Finance'],
    ['BLK',   'BlackRock',            'stock', 'US Finance'],
    ['V',     'Visa',                 'stock', 'US Finance'],
    ['MA',    'Mastercard',           'stock', 'US Finance'],
    ['PYPL',  'PayPal',               'stock', 'US Finance'],
    ['AXP',   'American Express',     'stock', 'US Finance'],

    // ---------- US Stocks — Healthcare ----------
    ['JNJ',   'Johnson & Johnson',    'stock', 'US Healthcare'],
    ['PFE',   'Pfizer',               'stock', 'US Healthcare'],
    ['LLY',   'Eli Lilly',            'stock', 'US Healthcare'],
    ['UNH',   'UnitedHealth',         'stock', 'US Healthcare'],
    ['MRK',   'Merck',                'stock', 'US Healthcare'],
    ['ABBV',  'AbbVie',               'stock', 'US Healthcare'],
    ['TMO',   'Thermo Fisher',        'stock', 'US Healthcare'],

    // ---------- US Stocks — Consumer ----------
    ['KO',    'Coca-Cola',            'stock', 'US Consumer'],
    ['PEP',   'PepsiCo',              'stock', 'US Consumer'],
    ['NKE',   'Nike',                 'stock', 'US Consumer'],
    ['MCD',   "McDonald's",           'stock', 'US Consumer'],
    ['SBUX',  'Starbucks',            'stock', 'US Consumer'],
    ['WMT',   'Walmart',              'stock', 'US Consumer'],
    ['COST',  'Costco',               'stock', 'US Consumer'],
    ['PG',    'Procter & Gamble',     'stock', 'US Consumer'],
    ['DIS',   'Disney',               'stock', 'US Consumer'],
    ['HD',    'Home Depot',           'stock', 'US Consumer'],

    // ---------- US Stocks — Energy / Industrial ----------
    ['XOM',   'ExxonMobil',           'stock', 'US Energy'],
    ['CVX',   'Chevron',              'stock', 'US Energy'],
    ['BA',    'Boeing',               'stock', 'US Industrial'],
    ['CAT',   'Caterpillar',          'stock', 'US Industrial'],
    ['GE',    'GE Aerospace',         'stock', 'US Industrial'],

    // ---------- Europe Stocks — Tech ----------
    ['ASML.AS',  'ASML',              'stock', 'Europe Tech'],
    ['SAP.DE',   'SAP',               'stock', 'Europe Tech'],
    ['NOKIA.HE', 'Nokia',             'stock', 'Europe Tech'],
    ['STMPA.PA', 'STMicroelectronics','stock', 'Europe Tech'],
    ['ERIC-B.ST','Ericsson',          'stock', 'Europe Tech'],

    // ---------- Europe Stocks — Finance ----------
    ['INGA.AS',  'ING Group',         'stock', 'Europe Finance'],
    ['BNP.PA',   'BNP Paribas',       'stock', 'Europe Finance'],
    ['ISP.MI',   'Intesa Sanpaolo',   'stock', 'Europe Finance'],
    ['SAN.MC',   'Banco Santander',   'stock', 'Europe Finance'],
    ['UCG.MI',   'UniCredit',         'stock', 'Europe Finance'],
    ['BARC.L',   'Barclays',          'stock', 'Europe Finance'],
    ['HSBA.L',   'HSBC',              'stock', 'Europe Finance'],
    ['DBK.DE',   'Deutsche Bank',     'stock', 'Europe Finance'],
    ['ABN.AS',   'ABN AMRO',          'stock', 'Europe Finance'],

    // ---------- Europe Stocks — Consumer / Luxury ----------
    ['NESN.SW',  'Nestlé',            'stock', 'Europe Consumer'],
    ['MC.PA',    'LVMH',              'stock', 'Europe Consumer'],
    ['RMS.PA',   'Hermès',            'stock', 'Europe Consumer'],
    ['OR.PA',    "L'Oréal",           'stock', 'Europe Consumer'],
    ['AD.AS',    'Ahold Delhaize',    'stock', 'Europe Consumer'],
    ['HEIA.AS',  'Heineken',          'stock', 'Europe Consumer'],
    ['UNA.AS',   'Unilever',          'stock', 'Europe Consumer'],
    ['ULVR.L',   'Unilever (London)', 'stock', 'Europe Consumer'],
    ['ABI.BR',   'AB InBev',          'stock', 'Europe Consumer'],

    // ---------- Europe Stocks — Healthcare / Other ----------
    ['ROG.SW',   'Roche',             'stock', 'Europe Healthcare'],
    ['NOVN.SW',  'Novartis',          'stock', 'Europe Healthcare'],
    ['NOVO-B.CO','Novo Nordisk',      'stock', 'Europe Healthcare'],
    ['SAN.PA',   'Sanofi',            'stock', 'Europe Healthcare'],
    ['PHIA.AS',  'Philips',           'stock', 'Europe Other'],
    ['DSFIR.AS', 'DSM-Firmenich',     'stock', 'Europe Other'],
    ['KPN.AS',   'KPN',               'stock', 'Europe Other'],
    ['AKZA.AS',  'AkzoNobel',         'stock', 'Europe Other'],
    ['MT.AS',    'ArcelorMittal',     'stock', 'Europe Other'],
    ['SHEL.L',   'Shell',             'stock', 'Europe Energy'],
    ['BP.L',     'BP',                'stock', 'Europe Energy'],
    ['TTE.PA',   'TotalEnergies',     'stock', 'Europe Energy'],
    ['EQNR.OL',  'Equinor',           'stock', 'Europe Energy'],

    // ---------- Asia Stocks ----------
    ['7203.T',   'Toyota',            'stock', 'Asia'],
    ['6758.T',   'Sony',              'stock', 'Asia'],
    ['9984.T',   'SoftBank Group',    'stock', 'Asia'],
    ['9988.HK',  'Alibaba (HK)',      'stock', 'Asia'],
    ['0700.HK',  'Tencent',           'stock', 'Asia'],
    ['005930.KS','Samsung Electronics','stock', 'Asia'],
    ['TSM',      'Taiwan Semiconductor','stock', 'Asia'],
    ['BABA',     'Alibaba (NYSE ADR)','stock', 'Asia'],
];

export const TICKERS = _RAW.map(([code, name, category, subcategory]) =>
    ({ code, name, category, subcategory }));

const _BY_CODE = Object.fromEntries(TICKERS.map(t => [t.code.toUpperCase(), t]));

export function lookupTicker(code) {
    if (!code) return null;
    return _BY_CODE[code.toUpperCase()] ?? null;
}

export function searchTickers(query, limit = 25) {
    if (!query) return [];
    const q = query.toLowerCase().trim();
    if (!q) return [];
    const scored = [];
    for (const t of TICKERS) {
        const code = t.code.toLowerCase();
        const name = t.name.toLowerCase();
        const sub = t.subcategory.toLowerCase();
        let score = 0;
        if (code === q) score = 100;
        else if (code.startsWith(q)) score = 80;
        else if (name === q) score = 75;
        else if (name.startsWith(q)) score = 60;
        else if (name.includes(q)) score = 35;
        else if (code.includes(q)) score = 25;
        else if (sub.includes(q)) score = 15;
        if (score > 0) scored.push({ t, score });
    }
    scored.sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name));
    return scored.slice(0, limit).map(s => s.t);
}

export const POPULAR_TICKERS = [
    '^GSPC', '^AEX', '^N225',
    'BTC-USD', 'ETH-USD',
    'EURUSD=X', 'GC=F',
    'AAPL', 'ASML.AS', 'MSFT',
];

export function yahooUrl(code) {
    return `https://finance.yahoo.com/quote/${encodeURIComponent(code)}`;
}
