import { getApps, initializeApp } from 'firebase/app'
import { ref as dbRef, get, getDatabase, off, onValue, push, set } from 'firebase/database'

const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || process.env.VITE_FIREBASE_AUTH_DOMAIN || process.env.FIREBASE_AUTH_DOMAIN,
    // Try NEXT_PUBLIC_ first (Next.js convention), then VITE_ (if you used Vite-style names), then plain FIREBASE_ for server/local
    databaseURL: process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL || process.env.VITE_FIREBASE_DATABASE_URL || process.env.FIREBASE_DATABASE_URL,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || process.env.FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || process.env.VITE_FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || process.env.VITE_FIREBASE_MESSAGING_SENDER_ID || process.env.FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || process.env.VITE_FIREBASE_APP_ID || process.env.FIREBASE_APP_ID,
}

function initFirebase() {
    try {
        if (!getApps().length) {
            initializeApp(firebaseConfig as any)
        }
    } catch (e) {
        // ignore if already initialized or env missing
        console.warn('[firebase] init error', e)
    }
}

// Normalize the RTDB markets snapshot into an array of market objects
function normalizeMarketsSnapshot(snapshotValue: any) {
    if (!snapshotValue) return []

    // If snapshot is an array-like, convert to array
    if (Array.isArray(snapshotValue)) return snapshotValue

    // If object keyed by id, map to array
    return Object.keys(snapshotValue).map((key) => {
        const m = snapshotValue[key]
        return {
            id: m.polymarket_id || m.id || key,
            question: m.question,
            description: m.description,
            yes_price: typeof m.yes_price !== 'undefined' ? parseFloat(m.yes_price) : (m.outcomePrices && m.outcomePrices[0]) || 0.5,
            no_price: typeof m.no_price !== 'undefined' ? parseFloat(m.no_price) : (m.outcomePrices && m.outcomePrices[1]) || 0.5,
            outcomePrices: m.outcomePrices || [m.yes_price, m.no_price],
            volume: m.volume,
            volume_24hr: m.volume_24hr || m.volume_24h || m.volume24hr,
            liquidity: m.liquidity,
            end_date: m.end_date || m.endDate,
            start_date: m.start_date || m.startDate,
            image_url: m.image_url || m.image,
            market_slug: m.market_slug || m.slug || m.marketSlug,
            category: m.category,
            created_at: m.created_at,
            updated_at: m.updated_at,
            resolved: m.resolved,
            archived: m.archived,
            active: m.active || m.active === undefined ? m.active : m.active,
            raw: m,
        }
    })
}

export function subscribeToMarkets(callback: (markets: any[]) => void) {
    initFirebase()
    const db = getDatabase()
    const marketsRef = dbRef(db, 'markets')

    const listener = (snapshot: any) => {
        const value = snapshot.val()
        const markets = normalizeMarketsSnapshot(value)
        // Preserve order: sort by volume desc if available
        markets.sort((a: any, b: any) => (b.volume || 0) - (a.volume || 0))
        callback(markets)
    }

    onValue(marketsRef, listener)

    return () => {
        try { off(marketsRef, 'value', listener) } catch { /* noop */ }
    }
}

export async function getMarketsOnce() {
    initFirebase()
    const db = getDatabase()
    const marketsRef = dbRef(db, 'markets')
    try {
        const snapshot = await get(marketsRef)
        const value = snapshot.val()
        return normalizeMarketsSnapshot(value)
    } catch (e: any) {
        handleDbError(e, 'markets')
        return []
    }
}

// NOTE: Predictions snapshot normalization removed — inline simple conversion is used where needed.

export function subscribeToPredictions(callback: (predictions: any[]) => void) {
    // Subscriptions to live predictions have been disabled to avoid
    // keeping long-lived listeners open for agent/prediction payloads.
    // Use `getPredictionsOnce()` for one-off reads instead.
    // This function intentionally does not attach an RTDB listener anymore.
    return () => {
        // noop unsubscribe
    }
}

export async function getPredictionsOnce() {
    initFirebase()
    const db = getDatabase()
    const predsRef = dbRef(db, 'predictions')
    try {
        const snapshot = await get(predsRef)
        const value = snapshot.val()
        let preds: any[] = []
        if (!value) preds = []
        else if (Array.isArray(value)) preds = value
        else preds = Object.keys(value).map((k) => value[k])
        preds.sort((a: any, b: any) => {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0
            return tb - ta
        })
        return preds
    } catch (e: any) {
        handleDbError(e, 'predictions')
        return []
    }
}

// Read agent predictions saved under the `agent_predictions` RTDB path
export async function getAgentPredictionsOnce() {
    initFirebase()
    const db = getDatabase()
    const predsRef = dbRef(db, 'agent_predictions')
    try {
        const snapshot = await get(predsRef)
        const value = snapshot.val()
        let preds: any[] = []
        if (!value) preds = []
        else if (Array.isArray(value)) preds = value
        else preds = Object.keys(value).map((k) => value[k])

        // Normalize common field variants so callers can rely on stable keys
        const normalized = preds.map((p: any) => {
            // Normalize nested entry_odds (yes_price / no_price) into numeric values
            const rawEntry = p.entry_odds || p.entryOdds || p.entry || null;
            let yes_price: number | null = null;
            let no_price: number | null = null;
            if (rawEntry && typeof rawEntry === 'object') {
                const yp = rawEntry.yes_price ?? rawEntry.yesPrice ?? rawEntry.yes ?? rawEntry.yes_price;
                const np = rawEntry.no_price ?? rawEntry.noPrice ?? rawEntry.no ?? rawEntry.no_price;
                yes_price = (typeof yp === 'string' || typeof yp === 'number') && !Number.isNaN(Number(yp)) ? Number(yp) : null;
                no_price = (typeof np === 'string' || typeof np === 'number') && !Number.isNaN(Number(np)) ? Number(np) : null;
            }

            return {
                id: p.id || p.key || null,
                agent_id: p.agentId || p.agent_id || p.agent || null,
                agent_name: p.agentName || p.agent_name || p.agent || null,
                prediction: p.prediction || p.decision || p.outcome || null,
                confidence: typeof p.confidence === 'number' ? p.confidence : (typeof p.confidence_pct === 'number' ? (p.confidence_pct / 100) : (p.confidence_pct ? Number(p.confidence_pct) / 100 : null)),
                confidence_pct: typeof p.confidence_pct === 'number' ? p.confidence_pct : (typeof p.confidence === 'number' ? Math.round(p.confidence * 100) : null),
                reasoning: p.reasoning || (Array.isArray(p.fullReasoning) ? p.fullReasoning.join(' ') : (p.fullReasoning || '')),
                reasoningBullets: p.reasoningBullets || p.fullReasoning || [],
                bet_amount: p.bet_amount || p.betAmount || p.bet || null,
                market_question: p.marketQuestion || p.market_question || p.market_question || null,
                market_id: p.marketId || p.market_id || null,
                created_at: p.createdAt || p.created_at || (p.createdAtMs ? new Date(Number(p.createdAtMs)).toISOString() : null),
                createdAtMs: p.createdAtMs || p.created_at_ms || null,
                image_url: p.image_url || p.imageUrl || p.market_image_url || p.image || null,
                // Preserve both structured and text forms of webResearchSummary
                webResearchSummaryRaw: Array.isArray(p.webResearchSummary) ? p.webResearchSummary : null,
                webResearchSummary: Array.isArray(p.webResearchSummary) ? p.webResearchSummary.map((r: any) => r.snippet || r).join('\n') : (typeof p.webResearchSummary === 'string' ? p.webResearchSummary : ''),
                entry_odds: (yes_price !== null || no_price !== null) ? { yes_price, no_price } : null,
                raw: p,
            }
        })

        // sort most recent first
        normalized.sort((a: any, b: any) => {
            const ta = a.created_at ? new Date(a.created_at).getTime() : 0
            const tb = b.created_at ? new Date(b.created_at).getTime() : 0
            return tb - ta
        })

        return normalized
    } catch (e: any) {
        handleDbError(e, 'agent_predictions')
        return []
    }
}

// Agents normalization — map the `agent_balances` RTDB shape into the agent shape
function normalizeAgentsSnapshot(snapshotValue: any) {
    if (!snapshotValue) return []
    if (Array.isArray(snapshotValue)) return snapshotValue
    return Object.keys(snapshotValue).map((key) => {
        const b = snapshotValue[key]
        return {
            id: b.agent_id || b.id || key,
            name: b.agent_name || b.name || key,
            strategy_type: null,
            accuracy: typeof b.accuracy === 'number' ? b.accuracy : (b.accuracy ? Number(b.accuracy) : 0),
            total_predictions: b.prediction_count || b.predictionCount || b.total_predictions || 0,
            current_balance_usdt: typeof b.current_balance === 'number' ? b.current_balance : (typeof b.current_balance_usdt === 'number' ? b.current_balance_usdt : 0),
            roi: b.roi || 0,
            is_active: typeof b.is_active === 'boolean' ? b.is_active : (b.active ?? true),
            is_bankrupt: !!b.is_bankrupt,
            celebrity_model: b.celebrity_model || null,
            traits: {},
            raw: b,
        }
    })
}

// Normalizer for `agent_balances` RTDB shape (used as a permissions-friendly fallback)
function normalizeAgentBalancesSnapshot(snapshotValue: any) {
    if (!snapshotValue) return []
    if (Array.isArray(snapshotValue)) return snapshotValue
    return Object.keys(snapshotValue).map((key) => {
        const b = snapshotValue[key]
        return {
            id: b.agent_id || b.id || key,
            name: b.agent_name || b.name || key,
            strategy_type: null,
            accuracy: typeof b.accuracy === 'number' ? b.accuracy : (b.accuracy ? Number(b.accuracy) : 0),
            total_predictions: b.prediction_count || b.predictionCount || b.total_predictions || 0,
            current_balance_usdt: typeof b.current_balance === 'number' ? b.current_balance : (typeof b.current_balance_usdt === 'number' ? b.current_balance_usdt : 0),
            roi: b.roi || 0,
            is_active: typeof b.is_active === 'boolean' ? b.is_active : (b.active ?? true),
            is_bankrupt: !!b.is_bankrupt,
            celebrity_model: b.celebrity_model || null,
            traits: {},
            raw: b,
        }
    })
}

export function subscribeToAgents(callback: (agents: any[]) => void) {
    initFirebase()
    const db = getDatabase()
    const ref = dbRef(db, 'agent_balances')

    const listener = (snapshot: any) => {
        const value = snapshot.val()
        const agents = normalizeAgentsSnapshot(value)
        callback(agents)
    }

    onValue(ref, listener, (err: any) => {
        console.error('[firebase] subscribeToAgents agent_balances onValue error:', err)
    })

    return () => {
        try { off(ref, 'value', listener) } catch { /* noop */ }
    }
}

export async function getAgentsOnce() {
    initFirebase()
    const db = getDatabase()
    const balancesRef = dbRef(db, 'agent_balances')
    try {
        const snapshot = await get(balancesRef)
        const value = snapshot.val()
        if (value) return normalizeAgentsSnapshot(value)
        return []
    } catch (e: any) {
        handleDbError(e, 'agent_balances')
        return []
    }
}

// Helper to provide clearer messaging for common RTDB errors (e.g., permission_denied)
function handleDbError(e: any, path: string) {
    try {
        const msg = e && e.message ? e.message : String(e)
        if (msg.toLowerCase().includes('permission_denied') || msg.toLowerCase().includes('permission denied')) {
            console.error(`[firebase] Permission denied reading RTDB path '${path}'.`)
            console.error(`[firebase] Likely causes: invalid/missing Firebase config, database rules restrict reads, or unauthenticated access. Ensure your env vars (NEXT_PUBLIC_FIREBASE_DATABASE_URL and NEXT_PUBLIC_FIREBASE_API_KEY) are set and RTDB rules allow reads for your client or authenticate before reading.`)
            console.error('[firebase] Original error:', e)
            return
        }
    } catch (_) {
        // fall through to generic error
    }
    console.error(`[firebase] Error reading RTDB path '${path}':`, e)
}

export async function createAgent(agentData: any) {
    initFirebase()
    const db = getDatabase()
    const balancesRef = dbRef(db, 'agent_balances')
    try {
        const newRef = push(balancesRef)
        const payload = { ...agentData, id: newRef.key, agent_id: newRef.key, agent_name: agentData.name || agentData.agent_name || '', created_at: new Date().toISOString() }
        await set(newRef, payload)
        return { success: true, agent: payload }
    } catch (e) {
        console.error('[firebase] createAgent error', e)
        return { success: false, error: String(e) }
    }
}

// Push an analysis trigger/request into RTDB so backend workers/cloud-functions can pick it up
export async function triggerAnalysisRequest(payload: any) {
    initFirebase()
    const db = getDatabase()
    const reqRef = dbRef(db, 'analysis_requests')
    try {
        const newRef = push(reqRef)
        const body = { ...payload, id: newRef.key, created_at: new Date().toISOString() }
        await set(newRef, body)
        return { success: true, request: body }
    } catch (e) {
        console.error('[firebase] triggerAnalysisRequest error', e)
        return { success: false, error: String(e) }
    }
}

// Push a forecast request into RTDB so backend workers can process it
export async function triggerForecastRequest(payload: any) {
    initFirebase()
    const db = getDatabase()
    const reqRef = dbRef(db, 'forecast_requests')
    try {
        const newRef = push(reqRef)
        const body = { ...payload, id: newRef.key, created_at: new Date().toISOString() }
        await set(newRef, body)
        return { success: true, request: body }
    } catch (e) {
        console.error('[firebase] triggerForecastRequest error', e)
        return { success: false, error: String(e) }
    }
}

// Try to read a user's subscription data from RTDB (common paths attempted)
export async function getUserSubscriptionOnce(userId: string) {
    initFirebase()
    const db = getDatabase()
    const tryPaths = [`user_subscriptions/${userId}`, `users/${userId}/subscription`, `users/${userId}/subscriptionData`]
    for (const p of tryPaths) {
        try {
            const snapshot = await get(dbRef(db, p))
            const v = snapshot.val()
            if (v) return v
        } catch (e) {
            // ignore and try next
        }
    }
    return null
}
