'use client';

import { MainNav } from '@/components/navigation/MainNav';
import UserAgentRunner, { getLocalPredictions } from '@/lib/userAgentRunner';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export default function UserAgentPage() {
    const [agent, setAgent] = useState<any | null>(null);
    const [running, setRunning] = useState(false);
    const [predictions, setPredictions] = useState<any[]>([]);
    const [markets, setMarkets] = useState<any[]>([]);
    const runnerIntervalMs = 1800000; // run once every 30 minutes
    const runnerRef = useRef<UserAgentRunner | null>(null);

    useEffect(() => {
        try {
            // Try the primary key
            const raw = localStorage.getItem('polynet.lastCreatedAgent');
            console.debug('[useragent] localStorage raw polynet.lastCreatedAgent:', raw);
            if (raw) {
                try {
                    setAgent(JSON.parse(raw));
                } catch (e) {
                    console.warn('[useragent] failed to JSON.parse lastCreatedAgent, using raw string', e);
                    setAgent({ name: String(raw) });
                }
                return;
            }

            // Fallback: inspect keys for anything matching 'lastCreatedAgent'
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i) || '';
                if (key.toLowerCase().includes('lastcreatedagent')) {
                    const val = localStorage.getItem(key);
                    console.debug('[useragent] found candidate key', key, val);
                    try { setAgent(val ? JSON.parse(val) : null); } catch (e) { setAgent({ name: String(val) }); }
                    return;
                }
            }
        } catch (e) {
            console.warn('Failed to read last created agent from localStorage', e);
        }
        // load existing preds
        try { setPredictions(getLocalPredictions()); } catch (e) { }

        // try to fetch markets once (for resolving OUTCOME_N labels)
        (async () => {
            try {
                // dynamic import to avoid initializing firebase unless configured
                // @ts-ignore
                const mod = await import('@/utils/firebase/client');
                if (mod && typeof mod.getMarketsOnce === 'function') {
                    const m = await mod.getMarketsOnce();
                    setMarkets(m || []);
                }
            } catch (e) {
                // ignore if firebase not configured or network blocked
            }
        })();
    }, []);

    useEffect(() => {
        // refresh list and agent when local storage is updated elsewhere
        const id = setInterval(() => { setPredictions(getLocalPredictions()); reloadAgent(); }, 3000);
        return () => clearInterval(id);
    }, []);

    function startRunner() {
        if (!agent) return;
        const id = agent.name || agent.strategy || 'local-agent';
        const r = new UserAgentRunner(id, { intervalMs: runnerIntervalMs });
        runnerRef.current = r;
        r.start();
        setRunning(true);
    }

    function stopRunner() {
        if (runnerRef.current) {
            runnerRef.current.stop();
            runnerRef.current = null;
        }
        setRunning(false);
    }

    function reloadAgent() {
        try {
            const raw = localStorage.getItem('polynet.lastCreatedAgent');
            console.debug('[useragent] reloadAgent raw:', raw);
            if (raw) {
                try { setAgent(JSON.parse(raw)); return; } catch (e) { setAgent({ name: String(raw) }); return; }
            }
            // inspect other keys
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i) || '';
                if (key.toLowerCase().includes('lastcreatedagent')) {
                    const val = localStorage.getItem(key);
                    try { setAgent(val ? JSON.parse(val) : null); return; } catch (e) { setAgent({ name: String(val) }); return; }
                }
            }
            // nothing found
            setAgent(null);
        } catch (e) {
            console.warn('reloadAgent failed', e);
        }
    }



    return (
        <div className="kalshinet-container min-h-screen">
            <MainNav />

            <div className="max-w-[1000px] mx-auto px-6 py-12">
                <div className="kalshinet-card p-8">
                    <h1 className="text-2xl font-bold mb-4">Your Agent</h1>

                    {!agent ? (
                        <div>
                            <p className="text-sm text-[#94A3B8] mb-4">No recently created agent found.</p>
                            <Link href="/createagent" className="kalshinet-btn kalshinet-btn-primary">Create Agent</Link>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            <div>
                                <div className="text-sm text-[#94A3B8]">Name</div>
                                <div className="text-lg font-semibold">{agent.name}</div>
                            </div>

                            <div>
                                <div className="text-sm text-[#94A3B8]">Strategy</div>
                                <div className="text-lg">{agent.strategy}</div>
                            </div>

                            <div>
                                <div className="text-sm text-[#94A3B8]">Starting Balance</div>
                                <div className="text-lg">{agent.starting_balance}</div>
                            </div>

                            <div>
                                <div className="text-sm text-[#94A3B8]">Created</div>
                                <div className="text-lg">{agent.created_at ? new Date(agent.created_at).toLocaleString() : '-'}</div>
                            </div>

                            <div className="flex gap-3 mt-4">
                                <Link href="/agents" className="kalshinet-btn kalshinet-btn-secondary">Back to Agents</Link>
                                <Link href="/createagent" className="kalshinet-btn kalshinet-btn-primary">Create Another</Link>
                            </div>

                            <div className="mt-6 p-4 border rounded">
                                <h2 className="font-semibold">User Agent Runner</h2>


                                <div className="mt-3">
                                    <div className="mt-3 flex gap-2">
                                        {!running ? (
                                            <button onClick={startRunner} className="kalshinet-btn kalshinet-btn-primary">Start</button>
                                        ) : (
                                            <button onClick={stopRunner} className="kalshinet-btn kalshinet-btn-secondary">Stop</button>
                                        )}
                                        <button onClick={reloadAgent} className="kalshinet-btn">Reload Agent</button>
                                    </div>
                                </div>

                                <div className="mt-4">
                                    <h3 className="font-semibold">Local Predictions</h3>
                                    <div className="mt-2 space-y-2 max-h-48 overflow-auto">
                                        {predictions.length === 0 ? <div className="text-sm text-[#94A3B8]">No local predictions yet.</div> : (
                                            predictions.map((p) => (
                                                <div key={p.id} className="p-2 border rounded bg-white/5">
                                                    <div className="text-sm font-medium">{p.market_question || p.market_id}</div>
                                                    {(() => {
                                                        // Resolve OUTCOME_N tokens to actual outcome text if possible
                                                        const predRaw = String(p.prediction || '');
                                                        const m = markets.find((x: any) => (x.id && String(x.id) === String(p.market_id)) || (x.market_slug && String(x.market_slug) === String(p.market_id)));
                                                        const outcomeMatch = predRaw.match(/^OUTCOME_(\d+)$/i);
                                                        let displayPred = predRaw;
                                                        if (outcomeMatch) {
                                                            const idx = Number(outcomeMatch[1]);
                                                            const outcomes = m?.outcomes || m?.raw?.outcomes || (m?.outcomePrices && Array.isArray(m.outcomePrices) ? m.outcomes : undefined);
                                                            if (Array.isArray(outcomes) && typeof outcomes[idx] !== 'undefined') {
                                                                displayPred = String(outcomes[idx]);
                                                            } else {
                                                                displayPred = `Outcome ${idx}`;
                                                            }
                                                        }

                                                        return (
                                                            <div>
                                                                <div className="text-sm">Prediction: <span className="font-semibold">{displayPred}</span> ({Math.round((p.confidence || 0) * 100)}%)</div>
                                                            </div>
                                                        );
                                                    })()}

                                                    <div className="text-xs text-[#94A3B8]">Amount: ${p.suggested_amount ?? p.bet_amount ?? 0} · {new Date(p.created_at).toLocaleString()}</div>
                                                    {p.reasoning || p.raw_ai?.reasoning ? (
                                                        <div className="mt-2 text-sm text-[#94A3B8]">Reasoning: {String(p.reasoning || p.raw_ai?.reasoning).slice(0, 300)}</div>
                                                    ) : null}
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
