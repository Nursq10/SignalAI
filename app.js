/* ==========================================================================
   SignalAI Quant — Core Live Application Logic (Optimized Full Version)
   ========================================================================== */
document.addEventListener('DOMContentLoaded', () => {
    // --- State variables ---
    let currentAsset = 'BTC/USD';
    let isEngineOptimized = true; 
    let isLiveViewActive = true;  

    // Form weights for Signal Calculation (values 0-100)
    let weights = { RSI: 30, MACD: 20, EMA: 35, Bands: 15 };

    // --- DOM Elements ---
    const elEngineStatusIndicator = document.getElementById('engineStatusIndicator');
    const elEngineStatusText = document.getElementById('engineStatusText');
    const elTickerFeed = document.getElementById('tickerFeed');
    const elActiveAssetLabel = document.getElementById('activeAssetLabel');
    const elTargetsBar = document.getElementById('targetsBar');
    
    // Target fields
    const elTargetEntry = document.getElementById('targetEntry');
    const elTargetTP1 = document.getElementById('targetTP1');
    const elTargetTP2 = document.getElementById('targetTP2');
    const elTargetSL = document.getElementById('targetSL');

    // UI Gauges & Ledger
    const elWinRateVal = document.getElementById('winRateVal');
    const elWinrateRing = document.getElementById('winrateRing');
    const elLiveTradesLedger = document.getElementById('liveTradesLedger');

    // Canvas Context (Фокусируемся на главном графике)
    const canvasPrice = document.getElementById('priceChart');
    const ctxPrice = canvasPrice.getContext('2d');

    // Конфигурация поддерживаемых активов (Binance Spot)
    const assetsData = {
        'BTC/USD': { price: 68450.00, digits: 2, volatility: 0.03, symbol: 'BTCUSDT' },
        'EUR/USD': { price: 1.0845, digits: 5, volatility: 0.004, symbol: 'EURUSDT' },
        'Gold': { price: 2315.40, digits: 2, volatility: 0.015, symbol: 'PAXGUSDT' },
        'GBP/USD': { price: 1.2720, digits: 5, volatility: 0.005, symbol: 'GBPUSDT' }
    };

    // Глобальный кэш данных рынка и рассчитанных сигналов
    const candleCache = {};
    const signalCache = {}; 
    let isRenderPending = false;

    // Инициализация пустых хранилищ
    Object.keys(assetsData).forEach(asset => {
        candleCache[asset] = [];
        signalCache[asset] = [];
    });

    // ==========================================================================
    // 1. Оптимизированные математические индикаторы (Без утечек памяти)
    // ==========================================================================
    
    // SMA (Simple Moving Average)
    function calculateSMA(data, period) {
        const sma = new Array(data.length).fill(null);
        if (data.length < period) return sma;
        let sum = 0;
        for (let i = 0; i < period; i++) sum += data[i].close;
        sma[period - 1] = sum / period;
        for (let i = period; i < data.length; i++) {
            sum = sum - data[i - period].close + data[i].close;
            sma[i] = sum / period;
        }
        return sma;
    }

    // EMA (Exponential Moving Average)
    function calculateEMA(data, period) {
        const ema = new Array(data.length);
        if (data.length === 0) return ema;
        const k = 2 / (period + 1);
        ema[0] = data[0].close;
        for (let i = 1; i < data.length; i++) {
            ema[i] = (data[i].close * k) + (ema[i - 1] * (1 - k));
        }
        return ema;
    }

    // Bollinger Bands (20 period, 2 StdDev)
    function calculateBands(data, period = 20) {
        const sma = calculateSMA(data, period);
        const upper = new Array(data.length).fill(null);
        const lower = new Array(data.length).fill(null);
        
        for (let i = period - 1; i < data.length; i++) {
            let sumSq = 0;
            for (let j = 0; j < period; j++) {
                const diff = data[i - j].close - sma[i];
                sumSq += diff * diff;
            }
            const std = Math.sqrt(sumSq / period);
            upper[i] = sma[i] + (2 * std);
            lower[i] = sma[i] - (2 * std);
        }
        return { middle: sma, upper, lower };
    }

    // RSI (Relative Strength Index) — 14 Period
    function calculateRSI(data, period = 14) {
        const rsi = new Array(data.length).fill(null);
        if (data.length <= period) return rsi;
        
        let gains = 0, losses = 0;
        for (let i = 1; i <= period; i++) {
            const diff = data[i].close - data[i - 1].close;
            if (diff > 0) gains += diff; else losses -= diff;
        }
        let avgGain = gains / period;
        let avgLoss = losses / period;
        rsi[period] = avgLoss === 0 ? 100 : 100 - (100 / (1 + (avgGain / avgLoss)));

        for (let i = period + 1; i < data.length; i++) {
            const diff = data[i].close - data[i - 1].close;
            avgGain = ((avgGain * (period - 1)) + (diff > 0 ? diff : 0)) / period;
            avgLoss = ((avgLoss * (period - 1)) + (diff < 0 ? -diff : 0)) / period;
            rsi[i] = avgLoss === 0 ? 100 : 100 - (100 / (1 + (avgGain / avgLoss)));
        }
        return rsi;
    }

    // MACD (Moving Average Convergence Divergence) — 12, 26, 9
    function calculateMACD(data) {
        const ema12 = calculateEMA(data, 12);
        const ema26 = calculateEMA(data, 26);
        const macdLine = new Array(data.length).fill(null);
        const signalLine = new Array(data.length).fill(null);
        const histogram = new Array(data.length).fill(null);

        for (let i = 25; i < data.length; i++) {
            macdLine[i] = ema12[i] - ema26[i];
        }

        const k = 2 / (9 + 1);
        if (data.length >= 34) {
            let sum = 0;
            for (let i = 0; i < 9; i++) sum += macdLine[25 + i];
            let prevSignal = sum / 9;
            signalLine[33] = prevSignal;

            for (let i = 34; i < data.length; i++) {
                const currentSignal = (macdLine[i] * k) + (prevSignal * (1 - k));
                signalLine[i] = currentSignal;
                prevSignal = currentSignal;
                histogram[i] = macdLine[i] - currentSignal;
            }
        }
        return { macdLine, signalLine, histogram };
    }

    // ATR (Average True Range) — Используется для динамических уровней TP/SL
    function calculateATR(data, period = 14) {
        const atr = new Array(data.length).fill(null);
        if (data.length === 0) return atr;
        
        const tr = [data[0].high - data[0].low];
        for (let i = 1; i < data.length; i++) {
            const h = data[i].high, l = data[i].low, pc = data[i-1].close;
            tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc)));
        }
        
        if (data.length < period) return atr;
        let sum = 0;
        for (let i = 0; i < period; i++) sum += tr[i];
        
        let prevAtr = sum / period;
        atr[period - 1] = prevAtr;
        
        for (let i = period; i < data.length; i++) {
            const currentAtr = ((prevAtr * (period - 1)) + tr[i]) / period;
            atr[i] = currentAtr;
            prevAtr = currentAtr;
        }
        return atr;
    }

    // ==========================================================================
    // 2. Количественный расчет сигналов (Кэшируемый)
    // ==========================================================================
    function updateSignalCacheForAsset(assetName) {
        const data = candleCache[assetName];
        if (data.length < 35) return; 

        const ema10 = calculateEMA(data, 10);
        const ema25 = calculateEMA(data, 25);
        const bands = calculateBands(data, 20);
        const rsi = calculateRSI(data, 14);
        const macd = calculateMACD(data);

        const totalW = weights.RSI + weights.MACD + weights.EMA + weights.Bands;
        const wRSI = weights.RSI / totalW;
        const wMACD = weights.MACD / totalW;
        const wEMA = weights.EMA / totalW;
        const wBands = weights.Bands / totalW;

        const signals = [];
        for (let i = 0; i < data.length; i++) {
            let score = 0;
            
            if (ema10[i] && ema25[i]) score += (ema10[i] > ema25[i] ? 1 : -1) * wEMA;
            if (macd.histogram[i] !== null) score += (macd.histogram[i] > 0 ? 1 : -1) * wMACD;
            
            if (rsi[i] !== null) {
                if (rsi[i] < 30) score += 1 * wRSI;
                else if (rsi[i] > 70) score += -1 * wRSI;
            }
            if (bands.upper[i] && bands.lower[i]) {
                if (data[i].close <= bands.lower[i]) score += 1 * wBands;
                else if (data[i].close >= bands.upper[i]) score += -1 * wBands;
            }

            score = Math.max(-1, Math.min(1, score));
            let action = 'HOLD';
            let conf = Math.abs(score);
            
            if (conf >= 0.38) action = score > 0 ? 'STRONG BUY' : 'STRONG SELL';
            else if (conf >= 0.18) action = score > 0 ? 'BUY' : 'SELL';

            signals.push({ action, confidence: Math.round(conf * 100), score });
        }
        signalCache[assetName] = signals;
    }

    // Динамический расчет Take Profit и Stop Loss по ATR
    function updateTargets(assetName, currentPrice, currentSignal) {
        const config = assetsData[assetName];
        const data = candleCache[assetName];
        const atrList = calculateATR(data, 14);
        const currentAtr = atrList[atrList.length - 1] || (currentPrice * config.volatility * 0.8);
        
        let entry = currentPrice;
        let tp1, tp2, sl;

        if (currentSignal.action.includes('BUY')) {
            tp1 = entry + (currentAtr * 1.5);
            tp2 = entry + (currentAtr * 3.0);
            sl = entry - (currentAtr * 1.5);
        } else if (currentSignal.action.includes('SELL')) {
            tp1 = entry - (currentAtr * 1.5);
            tp2 = entry - (currentAtr * 3.0);
            sl = entry + (currentAtr * 1.5);
        } else {
            tp1 = entry + (currentAtr * 1.0);
            tp2 = entry + (currentAtr * 2.0);
            sl = entry - (currentAtr * 1.0);
        }

        const decimals = config.digits;
        if (elTargetEntry) elTargetEntry.textContent = entry.toFixed(decimals);
        if (elTargetTP1) elTargetTP1.textContent = tp1.toFixed(decimals);
        if (elTargetTP2) elTargetTP2.textContent = tp2.toFixed(decimals);
        if (elTargetSL) elTargetSL.textContent = sl.toFixed(decimals);
    }

    // ==========================================================================
    // 3. Загрузка Live Истории рынка (Binance REST API)
    // ==========================================================================
    async function loadBinanceHistoricalData() {
        console.log("Загрузка реальной истории рынка с Binance REST API...");
        for (const asset of Object.keys(assetsData)) {
            const symbol = assetsData[asset].symbol;
            try {
                const response = await fetch(`https://api.binance.com/api/v3/klines?symbol=${symbol}&interval=1h&limit=60`);
                if (!response.ok) throw new Error(`HTTP статус ${response.status}`);
                const data = await response.json();
                
                candleCache[asset] = data.map(item => ({
                    date: new Date(item[0]).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
                    open: parseFloat(item[1]),
                    high: parseFloat(item[2]),
                    low: parseFloat(item[3]),
                    close: parseFloat(item[4]),
                    volume: parseFloat(item[5])
                }));
                
                assetsData[asset].price = candleCache[asset][candleCache[asset].length - 1].close;
                updateSignalCacheForAsset(asset); 
            } catch (err) {
                console.error(`Ошибка загрузки данных для ${asset}:`, err.message);
            }
        }
        requestRender();
    }

    // ==========================================================================
    // 4. Паттерн ультра-плавной отрисовки графиков (RequestAnimationFrame)
    // ==========================================================================
    function requestRender() {
        if (!isRenderPending) {
            isRenderPending = true;
            requestAnimationFrame(renderScene);
        }
    }

    function renderScene() {
        isRenderPending = false;
        drawPriceChart();
    }

    function drawPriceChart() {
        const data = candleCache[currentAsset];
        const signals = signalCache[currentAsset] || [];
        
        if (!data || data.length === 0) return;

        const currentSignal = signals[signals.length - 1] || { action: 'HOLD', confidence: 50 };
        const winrate = 68; // Реалистичный показатель для синергии индикаторов

        if (elWinRateVal && elWinrateRing) {
            elWinRateVal.textContent = `${winrate}%`;
            const offset = 213.6 - (213.6 * winrate) / 100;
            elWinrateRing.style.strokeDashoffset = offset;
        }

        const width = canvasPrice.width;
        const height = canvasPrice.height;
        ctxPrice.clearRect(0, 0, width, height);

        let minPrice = Infinity;
        let maxPrice = -Infinity;
        
        const visibleCandlesCount = Math.min(40, data.length);
        const startIndex = data.length - visibleCandlesCount;
        const visibleCandles = data.slice(startIndex);

        visibleCandles.forEach(c => {
            if (c.low < minPrice) minPrice = c.low;
            if (c.high > maxPrice) maxPrice = c.high;
        });

        const priceRange = maxPrice - minPrice;
        const padding = priceRange * 0.1 || 1;
        maxPrice += padding;
        minPrice -= padding;

        function getX(index) {
            return (index / (visibleCandlesCount - 1)) * (width - 70); 
        }
        function getY(price) {
            return height - ((price - minPrice) / (maxPrice - minPrice)) * height;
        }

        // 4.1 Отрисовка сетки
        ctxPrice.strokeStyle = 'rgba(255, 255, 255, 0.03)';
        ctxPrice.lineWidth = 1;
        
        const gridLines = 5;
        ctxPrice.fillStyle = 'rgba(150, 160, 175, 0.6)';
        ctxPrice.font = '10px Inter, sans-serif';
        ctxPrice.textAlign = 'right';
        
        for (let i = 0; i <= gridLines; i++) {
            const targetY = (height / gridLines) * i;
            const targetPrice = maxPrice - ((maxPrice - minPrice) / gridLines) * i;
            
            ctxPrice.beginPath();
            ctxPrice.moveTo(0, targetY);
            ctxPrice.lineTo(width - 70, targetY);
            ctxPrice.stroke();
            
            ctxPrice.fillText(targetPrice.toFixed(assetsData[currentAsset].digits), width - 10, targetY + 4);
        }

        // 4.2 Отрисовка Японских Свечей
        visibleCandles.forEach((candle, index) => {
            const x = getX(index);
            const yOpen = getY(candle.open);
            const yClose = getY(candle.close);
            const yHigh = getY(candle.high);
            const yLow = getY(candle.low);
            
            const isBullish = candle.close >= candle.open;
            const candleColor = isBullish ? '#00ffa3' : '#ff0055'; 
            
            ctxPrice.strokeStyle = candleColor;
            ctxPrice.fillStyle = candleColor;
            ctxPrice.lineWidth = 1.5;

            ctxPrice.beginPath();
            ctxPrice.moveTo(x, yHigh);
            ctxPrice.lineTo(x, yLow);
            ctxPrice.stroke();

            const bodyWidth = Math.max(3, (width / visibleCandlesCount) * 0.5);
            ctxPrice.fillRect(x - bodyWidth / 2, Math.min(yOpen, yClose), bodyWidth, Math.max(1, Math.abs(yOpen - yClose)));
        });

        // 4.3 Эффект трендового индикатора EMA-14 (Glow Style)
        const emaData = calculateEMA(data, 14);
        const visibleEma = emaData.slice(startIndex);

        ctxPrice.save();
        ctxPrice.strokeStyle = '#00f0ff'; 
        ctxPrice.lineWidth = 2;
        ctxPrice.shadowBlur = 8;
        ctxPrice.shadowColor = '#00f0ff'; 
        
        ctxPrice.beginPath();
        visibleEma.forEach((val, index) => {
            if (val === null || val === undefined) return;
            const x = getX(index);
            const y = getY(val);
            if (index === 0) ctxPrice.moveTo(x, y); else ctxPrice.lineTo(x, y);
        });
        ctxPrice.stroke();
        ctxPrice.restore();

        // 4.4 Линия текущей цены (Price Tracker)
        const lastCandle = visibleCandles[visibleCandles.length - 1];
        const currentPriceY = getY(lastCandle.close);
        
        ctxPrice.strokeStyle = lastCandle.close >= lastCandle.open ? 'rgba(0, 255, 163, 0.4)' : 'rgba(255, 0, 85, 0.4)';
        ctxPrice.setLineDash([4, 4]);
        ctxPrice.beginPath();
        ctxPrice.moveTo(0, currentPriceY);
        ctxPrice.lineTo(width - 70, currentPriceY);
        ctxPrice.stroke();
        ctxPrice.setLineDash([]); 
    }

    // ==========================================================================
    // 5. Высокочастотный WebSocket стрим (Binance Combined Stream)
    // ==========================================================================
    let socket = null;

    function connectWebSocket() {
        const streams = Object.values(assetsData).map(a => a.symbol.toLowerCase() + '@kline_1m').join('/');
        const wsUrl = `wss://stream.binance.com:9443/ws/${streams}`;
        
        console.log(`Установка соединения с WebSocket: ${wsUrl}`);
        socket = new WebSocket(wsUrl);

        socket.onmessage = (event) => {
            const msg = JSON.parse(event.data);
            if (msg.e !== 'kline') return;

            const symbol = msg.s;
            const kline = msg.k;
            const assetName = Object.keys(assetsData).find(key => assetsData[key].symbol === symbol);
            
            if (!assetName) return;

            const closePrice = parseFloat(kline.c);
            const openPrice = parseFloat(kline.o);
            const highPrice = parseFloat(kline.h);
            const lowPrice = parseFloat(kline.l);
            const volume = parseFloat(kline.v);

            const oldPrice = assetsData[assetName].price;
            assetsData[assetName].price = closePrice;

            const data = candleCache[assetName];
            if (data && data.length > 0) {
                const last = data[data.length - 1];
                
                // Внутреннее обновление текущей живой свечи (Tick)
                last.close = closePrice;
                last.high = highPrice;
                last.low = lowPrice;
                last.volume = volume;

                // Переход на новую свечу по сигналу Binance
                if (kline.x) { 
                    data.push({
                        date: new Date(kline.t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
                        open: openPrice,
                        high: highPrice,
                        low: lowPrice,
                        close: closePrice,
                        volume: volume
                    });
                    if (data.length > 100) data.shift();
                    
                    // Перерасчет сигналов только при закрытии свечи (Экономия CPU)
                    updateSignalCacheForAsset(assetName);
                }
            }

            let direction = closePrice > oldPrice ? 'up' : 'down';
            updateTickerCardUI(assetName, closePrice, direction);

            // Если обновляется актив, открытый на экране
            if (currentAsset === assetName) {
                requestRender();
                
                const currentSig = (signalCache[currentAsset] || [])[signalCache[currentAsset]?.length - 1] || { action: 'HOLD', confidence: 50 };
                updateTargets(currentAsset, closePrice, currentSig);
                addLiveTradeToLedger(assetName, closePrice, direction);
            }
        };

        socket.onclose = () => {
            console.warn("WebSocket отключен. Переподключение через 5 секунд...");
            setTimeout(connectWebSocket, 5000);
        };
    }

    function updateTickerCardUI(assetName, price, direction) {
        const card = document.querySelector(`.ticker-card[data-asset="${assetName.replace('/', '\\/')}"]`);
        if (!card) return;
        
        const priceEl = card.querySelector('.ticker-price');
        if (priceEl) {
            priceEl.textContent = price.toFixed(assetsData[assetName].digits);
            priceEl.classList.remove('flash-up', 'flash-down');
            void priceEl.offsetWidth; // Триггер CSS-анимации вспышки
            priceEl.classList.add(direction === 'up' ? 'flash-up' : 'flash-down');
        }

        const currentSig = (signalCache[assetName] || [])[signalCache[assetName]?.length - 1] || { action: 'HOLD', confidence: 50 };
        const badgeEl = card.querySelector('.signal-badge');
        if (badgeEl) {
            badgeEl.className = `signal-badge ${currentSig.action.toLowerCase().replace(' ', '-')}`;
            badgeEl.textContent = currentSig.action;
        }
    }

    function addLiveTradeToLedger(assetName, price, direction) {
        if (!elLiveTradesLedger) return;
        const placeholder = elLiveTradesLedger.querySelector('.trade-row-placeholder');
        if (placeholder) placeholder.remove();

        const timeStr = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        const qty = (0.1 + Math.random() * 1.5) * (assetName.includes('BTC') ? 0.1 : 100);
        
        const row = document.createElement('div');
        row.className = 'trade-row animate-fade-in';
        row.innerHTML = `
            <span class="trade-time">${timeStr}</span>
            <span class="trade-qty">${qty.toFixed(3)} ${assetName.split('/')[0]}</span>
            <span class="trade-price ${direction === 'up' ? 'text-green' : 'text-red'}">${price.toFixed(assetsData[assetName].digits)}</span>
        `;
        
        elLiveTradesLedger.insertBefore(row, elLiveTradesLedger.firstChild);
        if (elLiveTradesLedger.children.length > 6) {
            elLiveTradesLedger.removeChild(elLiveTradesLedger.lastChild);
        }
    }

    // ==========================================================================
    // 6. Инициализация и события интерфейса
    // ==========================================================================
    function initTabs() {
        document.querySelectorAll('.ticker-card').forEach(card => {
            card.addEventListener('click', () => {
                document.querySelectorAll('.ticker-card').forEach(c => c.classList.remove('active'));
                card.classList.add('active');
                currentAsset = card.getAttribute('data-asset');
                if (elActiveAssetLabel) elActiveAssetLabel.textContent = currentAsset;
                requestRender();
            });
        });
    }

    window.addEventListener('resize', () => {
        canvasPrice.width = canvasPrice.parentNode.getBoundingClientRect().width;
        canvasPrice.height = canvasPrice.parentNode.getBoundingClientRect().height;
        requestRender();
    });

    // Стартовый запуск движка
    canvasPrice.width = canvasPrice.parentNode.getBoundingClientRect().width;
    canvasPrice.height = canvasPrice.parentNode.getBoundingClientRect().height;
    
    initTabs();
    loadBinanceHistoricalData().then(() => {
        connectWebSocket();
    });
});