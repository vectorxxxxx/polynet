// Client-side copy of the server's openaiProvider.analyzeMarketForAgent
// WARNING: Calling OpenAI from the browser exposes your API key to the client.
// Preferred: use a server-side proxy. If you still want client-side calls,
// set NEXT_PUBLIC_OPENAI_API_KEY in your environment (will be compiled into the bundle)
// or store a key in localStorage under 'polynet.openai_key'.

type MarketData = { question: string; description?: string; currentOdds: number; volume?: number; webSearchResults?: any[]; outcomes?: string[]; outcomePrices?: number[]; raw?: any; yes_price?: number };

function getMarketOutcomes(m: any): string[] | undefined {
    try {
        if (!m) return undefined;
        if (Array.isArray(m.outcomes) && m.outcomes.length > 0) return m.outcomes;
        if (m.raw) {
            const r = m.raw;
            if (Array.isArray(r.outcomes) && r.outcomes.length > 0) return r.outcomes;
            if (typeof r.outcomes === 'string' && r.outcomes.trim().startsWith('[')) {
                try { return JSON.parse(r.outcomes); } catch { /* ignore */ }
            }
        }
    } catch (e) { /* ignore */ }
    return undefined;
}

function getMarketOutcomePrices(m: any): number[] | undefined {
    try {
        if (!m) return undefined;
        const candidates = [m.outcomePrices, m.outcome_prices, m.outcomePrice, m.prices, m.priceArray, m.price_array];
        for (const c of candidates) {
            if (c === undefined || c === null) continue;
            if (Array.isArray(c) && c.length > 0) return c.map((x: any) => Number(x));
            if (typeof c === 'string' && c.trim().startsWith('[')) {
                try {
                    const parsed = JSON.parse(c);
                    if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((x: any) => Number(x));
                } catch { /* ignore */ }
            }
        }
        if (m.raw) {
            const r = m.raw;
            const rc = [r.outcomePrices, r.outcome_prices, r.outcomePrice, r.prices, r.priceArray, r.price_array];
            for (const c of rc) {
                if (c === undefined || c === null) continue;
                if (Array.isArray(c) && c.length > 0) return c.map((x: any) => Number(x));
                if (typeof c === 'string' && c.trim().startsWith('[')) {
                    try {
                        const parsed = JSON.parse(c);
                        if (Array.isArray(parsed) && parsed.length > 0) return parsed.map((x: any) => Number(x));
                    } catch { /* ignore */ }
                }
            }
        }
    } catch (e) { /* ignore */ }
    return undefined;
}

const DEFAULT_MODEL = 'gpt-4o';
const PREDICTION_DELAY_MS = (typeof window !== 'undefined' && (window as any).__POLYNET_PREDICTION_DELAY_MS__)
    ? Number((window as any).__POLYNET_PREDICTION_DELAY_MS__)
    : 10000;
let lastAnalyzeCallAt = 0;

function sleep(ms: number) { return new Promise((res) => setTimeout(res, ms)); }

const AGENT_PERSONAS: Record<string, { name: string; tone: string; model?: string; temperature?: number; systemAddendum?: string }> = {
    GPT_5: { name: 'GPT_5', tone: 'Analytical, careful, step-by-step', model: 'gpt-4o', temperature: 0.2 },
    CLAUDE_4_5: { name: 'CLAUDE_4_5', tone: 'Concise, high-level, conservative', model: 'gpt-4o', temperature: 0.25 },
    GEMINI_2_5: { name: 'GEMINI_2_5', tone: 'Exploratory and evidence-focused', model: 'gpt-4o', temperature: 0.3 },
};

function buildSystemPrompt(agentId: string, personaOverride?: string) {
    const persona = AGENT_PERSONAS[agentId] || { name: agentId, tone: 'Analytical', model: DEFAULT_MODEL, temperature: 0.3 };
    const add = persona.systemAddendum ? `\n${persona.systemAddendum}` : '';
    return `You are ${persona.name}. Tone: ${persona.tone}.${add}\n\nRespond in valid JSON only with the following schema (MUST include a numeric \"suggested_amount\" in dollars):\n{\n  \"prediction\": string (the exact outcome label to bet on, or the text \"YES\"/\"NO\" for binary markets),\n  \"confidence\": 0.0-1.0,\n  \"reasoning\": \"short 1-3 sentence explanation\",\n  \"suggested_amount\": number (dollars) - REQUIRED (choose an integer between 1 and 100),\n  \"suggested_min\": optional number (dollars),\n  \"suggested_max\": optional number (dollars)\n}\n\nImportant: pick a single integer dollar amount between 1 and 100 (inclusive) to use as the recommended bet size and place it in 'suggested_amount'. The client will cap any value to the agent's available balance minus $10 and a global maximum of $100. If you cannot determine a sensible amount, return 'suggested_amount': 0 and explain why in 'reasoning'. Always return valid JSON.` + (personaOverride ? `\n\nNote: ${personaOverride}` : '');
}

function buildUserPrompt(m: MarketData) {
    const webBlock = Array.isArray(m.webSearchResults) && m.webSearchResults.length > 0
        ? '\n\nWeb Research:\n' + m.webSearchResults.slice(0, 3).map((r: any) => `- ${r.title || r.source || 'Source'}: ${r.snippet || ''} (${r.url || ''})`).join('\n')
        : '';
    const detectedOutcomes = getMarketOutcomes(m as any);
    const detectedOutcomePrices = getMarketOutcomePrices(m as any);
    const outcomesBlock = Array.isArray(detectedOutcomes) && detectedOutcomes.length > 0
        ? '\n\nPossible outcomes: ' + JSON.stringify(detectedOutcomes)
        : '';
    const outcomePricesBlock = Array.isArray(detectedOutcomePrices) && detectedOutcomePrices.length > 0
        ? '\n\nOutcome prices: ' + JSON.stringify(detectedOutcomePrices)
        : '';
    return `Market Question: ${m.question}\nDescription: ${m.description || ''}\nCurrent YES odds: ${(m.currentOdds ?? (m.yes_price ?? (m.outcomePrices && m.outcomePrices[0]) ?? 0.5)) * 100}%\n24h Volume: $${(m.volume || 0).toLocaleString()}${outcomesBlock}${webBlock}`;
}

async function callOpenAI(model: string, systemPrompt: string, userPrompt: string, temperature = 0.3, timeoutMs = 30000): Promise<string> {
    // Use build-time/public env var only. Do NOT fall back to localStorage here.
    const key = (process.env.NEXT_PUBLIC_OPENAI_API_KEY as string) || '';
    if (!key) throw new Error('OpenAI API key not configured for client. Set NEXT_PUBLIC_OPENAI_API_KEY in your .env (will be inlined into the client bundle).');

    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
            body: JSON.stringify({ model, messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }], temperature, max_tokens: 1000 }),
            signal: controller.signal as any,
        });
        if (!res.ok) {
            const t = await res.text().catch(() => '');
            throw new Error(`OpenAI error: ${res.status} ${res.statusText} - ${t}`);
        }
        const data = await res.json() as any;
        const content = data.choices?.[0]?.message?.content || data.choices?.[0]?.message || '';
        return String(content);
    } finally {
        clearTimeout(id);
    }
}

function parseAIResponse(content: string) {
    try {
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
            const parsed = JSON.parse(jsonMatch[0]);
            const predRaw = parsed.prediction ?? parsed.side ?? parsed.outcome ?? '';
            const pred = typeof predRaw === 'string' ? String(predRaw).trim() : String(predRaw);
            let confidence = Number(parsed.confidence ?? parsed.confidence_pct ?? parsed.prob ?? 0.5);
            if (confidence > 1) confidence = Math.max(0, Math.min(1, confidence / 100));
            confidence = Math.max(0, Math.min(1, confidence || 0.5));
            const reasoning = Array.isArray(parsed.reasoning) ? parsed.reasoning.join('\n') : String(parsed.reasoning || '').substring(0, 2000);
            let suggested_amount = Number(parsed.suggested_amount ?? parsed.suggestedAmount ?? 0) || undefined;
            if (typeof suggested_amount === 'number' && isNaN(suggested_amount)) suggested_amount = undefined;
            const out: any = { prediction: pred, confidence, reasoning };
            if (typeof suggested_amount === 'number') out.suggested_amount = Math.max(0, Math.round(suggested_amount));
            return out;
        }
    } catch (e) {
        // fallback
    }
    const yes = content.match(/\b(YES|Yes|yes)\b/);
    const confMatch = content.match(/(\d+\.?\d*)\s*%/);
    const confidence = confMatch ? Math.max(0, Math.min(1, Number(confMatch[1]) / 100)) : 0.5;
    return { prediction: yes ? 'YES' : 'NO', confidence, reasoning: content.substring(0, 2000) };
}

export async function analyzeMarketForAgent(agentId: string, market: MarketData, personaOverride?: string) {
    try {
        const now = Date.now();
        const elapsed = now - lastAnalyzeCallAt;
        if (elapsed < PREDICTION_DELAY_MS) {
            await sleep(PREDICTION_DELAY_MS - elapsed);
        }
    } catch (_) { }

    const persona = AGENT_PERSONAS[agentId] || { name: agentId, tone: 'Analytical', model: DEFAULT_MODEL, temperature: 0.3 };
    const model = persona.model || DEFAULT_MODEL;
    const temperature = typeof persona.temperature === 'number' ? persona.temperature : 0.3;

    const detectedOutcomes = getMarketOutcomes(market as any);
    let outcomeInstruction = '';
    if (Array.isArray(detectedOutcomes) && detectedOutcomes.length > 0) {
        const opts = detectedOutcomes.map((o: any) => String(o)).join(', ');
        outcomeInstruction = `When choosing a prediction, pick exactly one of the following outcome labels (use the exact text): ${opts}. Set the 'prediction' field to that exact label. Do NOT return generic YES/NO for categorical markets.`;
    }
    const combinedOverride = [outcomeInstruction, personaOverride].filter(Boolean).join(' ');
    const system = buildSystemPrompt(agentId, combinedOverride || undefined);
    const user = buildUserPrompt(market as any);

    let raw = await callOpenAI(model, system, user, temperature).catch((err) => { throw err; });
    let parsed = parseAIResponse(raw);

    const needsClarify = (p: any) => {
        if (!p) return true;
        if (typeof p.confidence !== 'number') return true;
        if (typeof p.suggested_amount !== 'number' || p.suggested_amount <= 0) return true;
        return false;
    };

    if (needsClarify(parsed)) {
        const clarify = user + '\n\nIMPORTANT: Include a numeric "suggested_amount" (dollars) in the JSON output. If you cannot determine one, return 0 and explain in reasoning.';
        const raw2 = await callOpenAI(model, system, clarify, Math.min(0.5, temperature));
        parsed = parseAIResponse(raw2);
    }

    if (needsClarify(parsed)) {
        const finalClarify = user + '\n\nFINAL REQUEST: You MUST return the JSON object with a numeric "suggested_amount" (dollars). Do NOT include extra text. If unknown, set suggested_amount to 0.';
        const raw3 = await callOpenAI(model, system, finalClarify, Math.min(0.6, temperature));
        parsed = parseAIResponse(raw3);
    }

    if (!parsed || typeof parsed.suggested_amount !== 'number') {
        throw new Error('AI response missing required field: suggested_amount');
    }

    parsed.provider_used = 'openai';
    parsed.model = model;
    try { lastAnalyzeCallAt = Date.now(); } catch (_) { }
    return parsed;
}

export default { analyzeMarketForAgent };
