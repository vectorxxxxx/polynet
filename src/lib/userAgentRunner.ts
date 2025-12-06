// Client-side user agent runner: fetch markets (if possible), analyze, and save predictions locally.
type Market = any;
type AIResponse = {
    prediction: string;
    confidence: number;
    reasoning: string;
    provider_used?: string;
    model?: string;
    suggested_amount?: number;
    suggested_min?: number;
    suggested_max?: number;
};

const STORAGE_KEY = 'polynet.userAgentPredictions';
const OPENAI_KEY_STORE = 'polynet.openai_key';

function savePredictionLocally(pred: any) {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        arr.unshift(pred);
        // keep last 200
        const truncated = arr.slice(0, 200);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(truncated));
    } catch (e) {
        console.warn('Failed to save prediction locally', e);
    }
}

function deductAgentBalanceLocal(agentId: string, amount: number) {
    try {
        const raw = localStorage.getItem('polynet.lastCreatedAgent');
        if (!raw) return;
        let obj: any;
        try { obj = JSON.parse(raw); } catch { return; }
        // match by name or id loosely
        if (!obj) return;
        const balKeyCandidates = ['starting_balance', 'current_balance', 'current_balance_usdt', 'balance', 'startingBalance'];
        // find first numeric key
        let cur = null as number | null;
        for (const k of balKeyCandidates) {
            if (typeof obj[k] !== 'undefined' && obj[k] !== null) {
                const n = Number(obj[k]);
                if (!Number.isNaN(n)) { cur = n; obj[k] = Math.max(0, Math.round((n - amount) * 100) / 100); break; }
            }
        }
        // also try canonical `starting_balance`
        if (cur === null && typeof obj.starting_balance !== 'undefined') {
            const n = Number(obj.starting_balance);
            if (!Number.isNaN(n)) { obj.starting_balance = Math.max(0, Math.round((n - amount) * 100) / 100); }
        }
        localStorage.setItem('polynet.lastCreatedAgent', JSON.stringify(obj));
    } catch (e) {
        console.warn('deductAgentBalanceLocal failed', e);
    }
}

export function getLocalPredictions(): any[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : [];
    } catch (e) {
        return [];
    }
}

export function setOpenAIKey(key: string) {
    try { localStorage.setItem(OPENAI_KEY_STORE, key); } catch (e) { }
}

export function getOpenAIKey(): string | null {
    try { return localStorage.getItem(OPENAI_KEY_STORE); } catch (e) { return null; }
}

// Simple heuristic predictor when no LLM key is available.
function heuristicPredict(market: Market): AIResponse {
    // If categorical outcomes exist, pick the one with best implied probability from outcomePrices
    const outcomes = (market.outcomePrices || market.outcomes || []).slice ? market.outcomePrices || market.outcomes : null;
    if (Array.isArray(outcomes) && outcomes.length > 0) {
        // outcomePrices may be like [0.7,0.3]
        const prices = market.outcomePrices && Array.isArray(market.outcomePrices) ? market.outcomePrices.map((p: any) => Number(p)) : null;
        if (prices && prices.length > 0) {
            let bestIdx = 0;
            let bestVal = prices[0];
            for (let i = 1; i < prices.length; i++) {
                if (prices[i] > bestVal) { bestVal = prices[i]; bestIdx = i; }
            }
            return { prediction: String((market.outcomes && market.outcomes[bestIdx]) || (`OUTCOME_${bestIdx}`)), confidence: Math.min(0.9, Math.max(0.05, bestVal)), reasoning: 'Heuristic: picked outcome with highest implied price', provider_used: 'heuristic', model: 'none', suggested_amount: 1 };
        }
    }
    // Binary fallback: pick YES if yes_price > 0.5
    const yes = (market.yes_price ?? (market.outcomePrices && market.outcomePrices[0]) ?? 0.5);
    const prediction = yes > 0.5 ? 'YES' : 'NO';
    return { prediction, confidence: Math.abs(yes - 0.5) * 2, reasoning: 'Heuristic: based on yes_price', provider_used: 'heuristic', model: 'none', suggested_amount: 1 };
}

import { analyzeMarketForAgent as analyzeMarketForAgentClient } from './openaiProviderClient';
import { searchWebForMarket } from './webSearchClient';

// Runner class
export class UserAgentRunner {
    running = false;
    intervalMs = 1800000; // default to 30 minutes
    loopHandle: any = null;
    agentId: string;
    openaiKey?: string | null;

    constructor(agentId: string, opts?: { intervalMs?: number, openaiKey?: string | null }) {
        this.agentId = agentId;
        if (opts?.intervalMs) this.intervalMs = opts.intervalMs;
        this.openaiKey = opts?.openaiKey ?? getOpenAIKey();
    }

    async tick() {
        // Try to get markets via existing client helper if available
        let markets: Market[] = [];
        try {
            // dynamic import to avoid heavy firebase init if not configured
            // @ts-ignore
            const mod = await import('../utils/firebase/client');
            if (mod && typeof mod.getMarketsOnce === 'function') {
                markets = await mod.getMarketsOnce();
            }
        } catch (e) {
            // ignore and fallback to empty
        }

        if (!markets || markets.length === 0) return;

        // choose top market by volume
        const market = markets[0];
        try {
            // optionally perform web research (may be empty if no API key configured)
            try {
                const web = await searchWebForMarket(market.question || market.questionText || '');
                if (Array.isArray(web) && web.length > 0) market.webSearchResults = web;
            } catch (e) {
                // ignore web research errors
            }

            const ai = await analyzeMarketForAgentClient(this.agentId, market as any);
            const pred = {
                id: `local_${Date.now()}`,
                agent_id: this.agentId,
                agent_name: this.agentId,
                prediction: ai.prediction,
                confidence: ai.confidence,
                reasoning: ai.reasoning,
                suggested_amount: ai.suggested_amount ?? 0,
                market_id: market.id || market.market_slug || market.id,
                market_question: market.question,
                created_at: new Date().toISOString(),
                provider: ai.provider_used || 'local',
                raw_ai: ai,
            };
            savePredictionLocally(pred);
            // Deduct suggested amount from local agent balance
            try {
                const amt = Number(pred.suggested_amount || 0) || 0;
                if (amt > 0) deductAgentBalanceLocal(this.agentId, amt);
            } catch (e) { /* ignore */ }
        } catch (e) {
            console.warn('tick failed', e);
        }
    }

    start() {
        if (this.running) return;
        this.running = true;
        this.loopHandle = setInterval(() => this.tick().catch(() => { }), this.intervalMs);
        // run immediate
        this.tick().catch(() => { });
    }

    stop() {
        if (!this.running) return;
        this.running = false;
        if (this.loopHandle) clearInterval(this.loopHandle);
        this.loopHandle = null;
    }
}

export default UserAgentRunner;
