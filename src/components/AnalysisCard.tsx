"use client";

import { ModelIcon } from '@/components/ModelIcon';
import { useMemo, useState } from 'react';

function formatRelativeTime(iso: string | number | undefined) {
    if (!iso) return '';
    try {
        const then = typeof iso === 'number' ? iso : new Date(iso).getTime();
        const now = Date.now();
        const diff = Math.max(0, Math.floor((now - then) / 1000));
        if (diff < 60) return `${diff}s`;
        const mins = Math.floor(diff / 60);
        if (mins < 60) return `${mins}m`;
        const hours = Math.floor(mins / 60);
        if (hours < 24) return `${hours}h`;
        const days = Math.floor(hours / 24);
        return `${days}d`;
    } catch {
        return '';
    }
}

export default function AnalysisCard({ pred, agentName: propAgentName }: { pred: any, agentName?: string }) {
    const [expanded, setExpanded] = useState(false);
    const [tab, setTab] = useState<'summary' | 'sources'>('summary');

    const action = pred.action || pred.type || pred.event || 'TRADE';
    const betAmount = pred.bet_amount ?? pred.betAmount ?? pred.bet ?? pred.amount ?? null;
    const confidencePct = pred.confidence_pct ?? (typeof pred.confidence === 'number' ? Math.round(pred.confidence * 100) : null);
    const timestamp = pred.createdAt || pred.created_at || (pred.createdAtMs ? Number(pred.createdAtMs) : undefined);
    const prettyTime = formatRelativeTime(timestamp);
    const decision = pred.decision || pred.prediction || pred.outcome || '—';

    const positionStatus = pred.position_status || pred.status || (pred.resolved_at ? 'Resolved' : 'OPEN');

    // Robust extraction of market question from various shapes/keys
    const extractMarketQuestion = (obj: any) => {
        if (!obj || typeof obj !== 'object') return null;
        // common explicit keys
        if (obj.marketQuestion) return obj.marketQuestion;
        if (obj.market_question) return obj.market_question;
        if (obj.marketQuestionDisplay) return obj.marketQuestionDisplay;
        if (obj.market_question_display) return obj.market_question_display;

        // check normalized polymarket_markets
        if (obj.polymarket_markets && (obj.polymarket_markets.question || obj.polymarket_markets.market_question)) return obj.polymarket_markets.question || obj.polymarket_markets.market_question;

        // sometimes the market object itself may be embedded
        if (obj.market && typeof obj.market === 'object' && (obj.market.question || obj.market.market_question)) return obj.market.question || obj.market.market_question;

        // If the object contains a `raw` payload (normalized from Firebase), inspect that
        if (obj.raw && typeof obj.raw === 'object') {
            const raw = obj.raw;
            if (raw.marketQuestion) return raw.marketQuestion;
            if (raw.market_question) return raw.market_question;
            if (raw.market && typeof raw.market === 'object' && (raw.market.question || raw.market.market_question)) return raw.market.question || raw.market.market_question;
            if (raw.polymarket_markets && (raw.polymarket_markets.question || raw.polymarket_markets.market_question)) return raw.polymarket_markets.question || raw.polymarket_markets.market_question;
        }

        // fallback: try to find any key that looks like market + question (case-insensitive)
        for (const k of Object.keys(obj)) {
            const kl = k.toLowerCase();
            if (kl.includes('market') && kl.includes('question')) {
                const v = obj[k];
                if (typeof v === 'string' && v.trim().length > 0) return v;
            }
        }

        return null;
    };

    const marketQuestion = extractMarketQuestion(pred) || 'Unknown market';

    // Robust agent name extraction
    const extractAgentName = (obj: any) => {
        if (!obj) return null;
        if (typeof obj === 'string' && obj.trim().length > 0) return obj;
        if (obj.agentName) return obj.agentName;
        if (obj.agent_name) return obj.agent_name;
        if (obj.agentNameDisplay) return obj.agentNameDisplay;
        if (obj.agent && typeof obj.agent === 'object' && (obj.agent.name || obj.agent.agent_name)) return obj.agent.name || obj.agent.agent_name;
        if (obj.agents && typeof obj.agents === 'object' && (obj.agents.name || obj.agents.agent_name)) return obj.agents.name || obj.agents.agent_name;
        if (obj.agent_id && typeof obj.agent_id === 'string') return obj.agent_id;
        if (obj.raw && typeof obj.raw === 'object') {
            const r = obj.raw;
            if (r.agentName) return r.agentName;
            if (r.agent_name) return r.agent_name;
            if (r.agent && (r.agent.name || r.agent.agent_name)) return r.agent.name || r.agent.agent_name;
        }
        return null;
    };

    const agentName = propAgentName || extractAgentName(pred) || 'Agent';

    // Robust entry odds extractor
    const extractEntryOdds = (obj: any) => {
        if (!obj) return null;
        // common normalized keys
        if (obj.entry_odds) return obj.entry_odds;
        if (obj.entryOdds) return obj.entryOdds;
        if (typeof obj.price_at_prediction === 'number') return obj.price_at_prediction;
        if (typeof obj.priceAtPrediction === 'number') return obj.priceAtPrediction;
        if (obj.current_odds) return obj.current_odds;
        if (obj.currentOdds) return obj.currentOdds;
        if (obj.price) return obj.price;
        // check nested raw payload
        if (obj.raw && typeof obj.raw === 'object') {
            const r = obj.raw;
            if (r.entry_odds) return r.entry_odds;
            if (r.entryOdds) return r.entryOdds;
            if (typeof r.price_at_prediction === 'number') return r.price_at_prediction;
            if (typeof r.price === 'number') return r.price;
            if (r.current_odds) return r.current_odds;
        }
        return null;
    };

    const entryOddsObj = extractEntryOdds(pred);

    const entryOddsDisplay = useMemo(() => {
        try {
            if (!entryOddsObj) return '—';
            if (typeof entryOddsObj === 'number') return `${(entryOddsObj * 100).toFixed(1)}%`;
            if (entryOddsObj.yes_price || entryOddsObj.no_price) {
                const yes = entryOddsObj.yes_price ?? entryOddsObj.yesPrice ?? null;
                const no = entryOddsObj.no_price ?? entryOddsObj.noPrice ?? null;
                if (yes != null && no != null) return `Y:${(yes * 100).toFixed(1)}% / N:${(no * 100).toFixed(1)}%`;
            }
            return String(entryOddsObj);
        } catch {
            return '—';
        }
    }, [entryOddsObj]);

    const reasoning = (pred.fullReasoning && Array.isArray(pred.fullReasoning) ? pred.fullReasoning.join(' ') : pred.fullReasoning) || pred.reasoning || pred.research_summary || '';

    const research = pred.webResearchSummary || pred.web_research_summary || pred.research || [];

    return (
        <div className={`kalshinet-card border border-[rgba(255,255,255,0.04)] overflow-hidden transition-all ${expanded ? 'ring-2 ring-[#00FF9F]/20' : ''}`}>
            <div className="p-4 cursor-pointer" onClick={() => setExpanded(e => !e)}>
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-md bg-[#0a0b10] flex items-center justify-center border">
                            <ModelIcon model={agentName} size={18} />
                        </div>
                        <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate" style={{ fontFamily: 'Outfit, sans-serif' }}>{marketQuestion}</div>
                            <div className="text-xs text-white/60 mt-1 truncate">{agentName} <span className="text-xs text-white/60">· {action}</span></div>
                        </div>
                    </div>

                    <div className="text-right text-xs">
                        <div className="text-white font-semibold">{betAmount !== null ? `$${Number(betAmount).toFixed(2)}` : '—'}</div>
                        <div className="text-white/70">{confidencePct != null ? `${confidencePct}%` : '—'}</div>
                        <div className="text-white/70">{prettyTime}</div>
                    </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className={`text-xs px-2 py-0.5 rounded-full font-bold ${decision === 'YES' ? 'bg-[#00C853]/10 text-[#00C853]' : 'bg-[#FF2E97]/10 text-[#FF2E97]'}`}>{decision}</div>
                        <div className="text-xs text-white/70">Entry: {entryOddsDisplay}</div>
                        <div className="text-xs text-white/70">Status: {positionStatus}</div>
                    </div>
                    <div className="text-xs text-white/60">{expanded ? '▲' : '▼'}</div>
                </div>
            </div>

            {expanded && (
                <div className="p-4 border-t border-[rgba(255,255,255,0.04)] bg-[#0b0c10]/60">
                    <div className="text-sm text-white leading-relaxed mb-3">{reasoning || 'No reasoning provided.'}</div>

                    <div className="mb-3">
                        <div className="flex gap-2 mb-2">
                            <button onClick={(e) => { e.stopPropagation(); setTab('summary'); }} className={`px-3 py-1 text-sm rounded ${tab === 'summary' ? 'bg-white/10 text-white' : 'text-white/50'}`}>Summary</button>
                            <button onClick={(e) => { e.stopPropagation(); setTab('sources'); }} className={`px-3 py-1 text-sm rounded ${tab === 'sources' ? 'bg-white/10 text-white' : 'text-white/50'}`}>Sources</button>
                        </div>

                        {tab === 'summary' ? (
                            <div className="text-sm text-white/80">{typeof research === 'string' ? research : (Array.isArray(research) && research.length > 0 ? (research[0].snippet || research[0].title || '') : 'No research summary available.')}</div>
                        ) : (
                            <div className="space-y-2">
                                {(!research || (Array.isArray(research) && research.length === 0)) ? (
                                    <div className="text-white/60 text-sm">No research sources</div>
                                ) : (
                                    Array.isArray(research) ? research.map((r: any, idx: number) => (
                                        <div key={idx} className="text-sm">
                                            {r.url ? (
                                                <a className="text-[#8B5CF6] hover:underline" href={r.url} target="_blank" rel="noopener noreferrer">{r.title || r.url}</a>
                                            ) : (
                                                <div className="text-white/80">{r.title || r.source || 'Source'}</div>
                                            )}
                                            {r.snippet && <div className="text-white/60 text-xs mt-1">{r.snippet}</div>}
                                        </div>
                                    )) : (
                                        <div className="text-sm text-white/80">{String(research)}</div>
                                    )
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
