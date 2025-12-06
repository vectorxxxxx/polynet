"use client";

import { AgentAvatar, ModelIcon } from '@/components/ModelIcon';
import { MainNav } from '@/components/navigation/MainNav';
import '@/styles/kalshinet.css';
import { getAgentPredictionsOnce, getAgentsOnce, getMarketsOnce, getPredictionsOnce, subscribeToMarkets, subscribeToPredictions } from '@/utils/firebase/client';
import Link from 'next/link';
// Link navigation removed from sidebar agent cards
import { useEffect, useState } from 'react';

interface Agent {
  id: string;
  name: string;
  strategy_type?: string;
  strategy?: string;
  current_balance_usdt?: number;
  balance?: number;
  total_spent_usdt?: number;
  total_earned_usdt?: number;
  accuracy: number;
  total_predictions: number;
  roi?: number;
  is_active: boolean;
  is_bankrupt: boolean;
  is_celebrity?: boolean;
  celebrity_model?: string;
  avatar?: string;
  traits?: any;
}

interface Market {
  id: string;
  image_url?: string;
  ticker?: string;
  event_ticker?: string;
  question: string;
  subtitle?: string;
  description?: string;
  outcomePrices?: number[];
  outcomes?: string[];
  volume?: string | number;
  volume_24h?: number;
  liquidity?: string;
  endDate?: string;
  end_date?: string;
  close_time?: string;
  marketSlug?: string;
  yes_price?: number;
  no_price?: number;
  yes_ask?: number;
  no_ask?: number;
  last_price?: number;
  total_volume?: number;
  open_interest?: number;
  category?: string;
  status?: string;
}

interface Prediction {
  id: string;
  agent_id: string;
  market_id: string;
  prediction: string;
  confidence: number;
  reasoning?: string;
  created_at: string;
  agent_name?: string;
  agent_avatar?: string;
  market_slug?: string;
  polymarket_markets?: any;
  agents?: any;
  price_at_prediction?: number;
  research_sources?: string[];
  webResearchSummary?: string;
}

type SortOption = 'accuracy' | 'roi' | 'predictions' | 'balance';

export default function DashboardPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [markets, setMarkets] = useState<Market[]>([]);
  const [predictions, setPredictions] = useState<Prediction[]>([]);
  const [agentPredictions, setAgentPredictions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingAgentPreds, setLoadingAgentPreds] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('accuracy');

  const [selectedMarket, setSelectedMarket] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'markets' | 'analysis'>('markets');

  useEffect(() => {
    let unsubMarkets: (() => void) | null = null
    let unsubPreds: (() => void) | null = null

    // Start subscription to Firebase markets
    try {
      unsubMarkets = subscribeToMarkets((m) => {
        if (m && m.length > 0) setMarkets(m)
      })
    } catch (e) {
      console.error('Failed to subscribe to markets:', e)
    }

    // Start subscription to Firebase predictions
    try {
      unsubPreds = subscribeToPredictions((p) => {
        if (p && p.length > 0) setPredictions(p)
      })
    } catch (e) {
    }

    // Fetch agents once (from Firebase)
    getAgentsOnce().then((data) => {
      const agentsList = (data || []).filter((agent: Agent) =>
        !agent.name?.toLowerCase().includes('mistral') &&
        !((agent.celebrity_model || agent.strategy_type || '').toString().toLowerCase().includes('mistral'))
      )
      setAgents(agentsList)
    }).finally(() => setLoading(false))

    return () => {
      try { if (unsubMarkets) unsubMarkets() } catch { }
      try { if (unsubPreds) unsubPreds() } catch { }
    }
  }, []);

  // legacy fetchAgents left for compatibility; prefer getAgentsOnce
  const fetchAgents = async () => {
    try {
      const data = await getAgentsOnce();
      const agents = (data || []).filter((agent: Agent) =>
        !agent.name?.toLowerCase().includes('mistral') &&
        !((agent.celebrity_model || agent.strategy_type || '').toString().toLowerCase().includes('mistral'))
      );
      setAgents(agents as Agent[]);
    } catch (error) {
      console.error('Failed to fetch agents from Firebase:', error);
    }
  };

  const fetchMarkets = async () => {
    try {
      // One-off read from Firebase (useful for manual refresh)
      const m = await getMarketsOnce()
      if (m && m.length > 0) setMarkets(m)
    } catch (error) {
      console.error('Failed to fetch markets from Firebase:', error)
    }
  };

  const fetchPredictions = async () => {
    try {
      // Read predictions directly from Firebase once (no REST call)
      const preds = await getPredictionsOnce();
      setPredictions(preds || []);
    } catch (error) {
      console.error('Failed to fetch predictions from Firebase:', error);
    }
  };

  const fetchAgentPredictions = async () => {
    try {
      setLoadingAgentPreds(true)
      const preds = await getAgentPredictionsOnce()
      setAgentPredictions(preds || [])
    } catch (error) {
      console.error('Failed to fetch agent_predictions from Firebase:', error)
    } finally {
      setLoadingAgentPreds(false)
    }
  }

  // When user switches to Analysis tab, fetch agent_predictions once
  useEffect(() => {
    if (activeTab === 'analysis' && agentPredictions.length === 0) {
      fetchAgentPredictions()
    }
  }, [activeTab])

  // Sort agents based on selected criteria
  const sortedAgents = [...agents].sort((a, b) => {
    switch (sortBy) {
      case 'accuracy':
        return (b.accuracy || 0) - (a.accuracy || 0);
      case 'roi':
        return (b.roi || 0) - (a.roi || 0);
      case 'predictions':
        return (b.total_predictions || 0) - (a.total_predictions || 0);
      case 'balance':
        return (b.current_balance_usdt || b.balance || 0) - (a.current_balance_usdt || a.balance || 0);
      default:
        return 0;
    }
  });

  // Get predictions for a specific market
  // Get predictions for a specific market - try several matching strategies
  const getMarketPredictions = (marketId: string) => {
    return predictions.filter((p: any) => {
      // direct match
      if (p.market_id === marketId) return true;
      // nested relation match (polymarket_markets.id)
      if (p.polymarket_markets && (p.polymarket_markets.id === marketId || p.polymarket_markets.market_slug === marketId)) return true;
      // match against market slug or id variants
      if (p.market_id && typeof p.market_id === 'string' && marketId && typeof marketId === 'string') {
        if (p.market_id === marketId) return true;
        if ((p.market_id as string).includes(marketId)) return true;
      }
      // last resort: match by slug field if present on prediction
      if (p.market_slug && p.market_slug === marketId) return true;
      return false;
    });
  };

  // Format relative time (s, m, h, d)
  const formatRelativeTime = (iso: string) => {
    try {
      const then = new Date(iso).getTime();
      const now = Date.now();
      const diff = Math.max(0, Math.floor((now - then) / 1000)); // seconds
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
  };

  // Small component to render a prediction — modern card, summary under reasoning, click to expand research
  function PredictionDetail({ pred }: { pred: any }) {
    const [expanded, setExpanded] = useState<boolean>(false);

    const agentName = pred.agent_name || pred.agentName || pred.agents?.name || getAgent(pred.agent_id)?.name || 'Agent';
    const betAmount = pred.bet_amount ?? pred.betAmount ?? pred.research_cost ?? null;
    const confidencePct = typeof pred.confidence === 'number' ? `${(pred.confidence * 100).toFixed(0)}%` : '—';
    const timestamp = pred.created_at ? formatRelativeTime(pred.created_at) : '';
    // Derive decision robustly and normalize to uppercase
    const rawDecision = pred.prediction || pred.decision || pred.outcome || '';
    const decision = (typeof rawDecision === 'string' ? rawDecision.toUpperCase() : String(rawDecision)).toUpperCase();

    // Prefer structured `entry_odds` (contains yes_price / no_price). Fall back to older fields.
    let entryOdds = '—';
    try {
      const entry = pred.entry_odds || pred.entryOdds || pred.raw?.entry_odds || null;
      if (entry && typeof entry === 'object') {
        const yp = entry.yes_price ?? entry.yesPrice ?? entry.yes ?? null;
        const np = entry.no_price ?? entry.noPrice ?? entry.no ?? null;
        const yesPrice = (typeof yp === 'string' || typeof yp === 'number') && !Number.isNaN(Number(yp)) ? Number(yp) : null;
        const noPrice = (typeof np === 'string' || typeof np === 'number') && !Number.isNaN(Number(np)) ? Number(np) : null;

        let price: number | null = null;
        if (decision === 'YES' && yesPrice !== null) price = yesPrice;
        else if (decision === 'NO' && noPrice !== null) price = noPrice;
        else price = yesPrice ?? noPrice;

        if (typeof price === 'number') entryOdds = `${(price * 100).toFixed(1)}%`;
      } else if (typeof pred.entryOdds === 'number') {
        entryOdds = `${(pred.entryOdds * 100).toFixed(1)}%`;
      } else if (typeof pred.price_at_prediction === 'number') {
        entryOdds = `${(pred.price_at_prediction * 100).toFixed(1)}%`;
      } else if (typeof pred.priceAtPrediction === 'number') {
        entryOdds = `${(pred.priceAtPrediction * 100).toFixed(1)}%`;
      }
    } catch (e) {
      entryOdds = '—';
    }
    const positionStatus = pred.resolved_at ? `Resolved${pred.correct ? ' (Correct)' : pred.correct === false ? ' (Incorrect)' : ''}` : 'Open';

    // Reasoning bullets (array) — prefer normalized fields from RTDB
    const reasoningBullets: string[] = Array.isArray(pred.reasoningBullets)
      ? pred.reasoningBullets
      : Array.isArray(pred.fullReasoning)
        ? pred.fullReasoning
        : (typeof pred.reasoning === 'string' && pred.reasoning.includes('\n'))
          ? pred.reasoning.split('\n').map((s: string) => s.trim()).filter(Boolean)
          : [];

    // Research entries: prefer structured array from raw or normalized field
    const researchEntries: any[] | null = Array.isArray(pred.webResearchSummaryRaw)
      ? pred.webResearchSummaryRaw
      : Array.isArray(pred.raw?.webResearchSummary)
        ? pred.raw.webResearchSummary
        : null;

    const researchSources: string[] = pred.research_sources || pred.researchSources || [];

    const imageUrl = pred.image_url || pred.imageUrl || pred.market_image || pred.market_image_url || pred.raw?.image || pred.raw?.market_image || null;

    return (
      <div
        onClick={() => setExpanded(!expanded)}
        className={`p-4 rounded-xl bg-gradient-to-br from-[#071018]/60 to-[#0b0c10]/60 shadow-md hover:shadow-xl transition-all cursor-pointer ${expanded ? 'ring-1 ring-white/10' : ''}`}
      >
        <div className="flex items-start gap-3 mb-3">
          {/* market image avatar on the left */}
          <div className="flex-shrink-0">
            {imageUrl ? (
              <img src={imageUrl} alt="market" className="w-16 h-16 rounded-lg object-cover border border-[rgba(255,255,255,0.03)]" />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-[#0a0b10] border border-[rgba(255,255,255,0.03)] flex items-center justify-center text-white/30">IMG</div>
            )}
          </div>

          <div className="flex-1 flex items-start justify-between gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-3">
                <div className="text-sm font-semibold text-white truncate">{agentName}</div>
                <div className="text-xs text-white/70">{confidencePct}</div>
                <div className="text-xs text-white/70 truncate">{timestamp}</div>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <h3 className="text-lg font-semibold text-[#FF2E97] leading-snug truncate">{pred.polymarket_markets?.question || pred.market_question || 'Unknown market'}</h3>
                <div className={`text-xs px-2 py-0.5 rounded-full font-bold whitespace-nowrap ${decision === 'YES' ? 'bg-[#00C853]/10 text-[#00C853]' : 'bg-[#FF2E97]/10 text-[#FF2E97]'}`}>{decision}</div>
              </div>
            </div>

            <div className="text-right text-xs min-w-[120px]">
              <div className="text-white font-semibold">{betAmount !== null ? `$${Number(betAmount).toFixed(2)}` : '—'}</div>
              <div className="text-white/70">Entry: {entryOdds}</div>
              <div className="text-white/70">Status: {positionStatus}</div>
            </div>
          </div>
        </div>

        {/* reasoning bullets (full reasoning shown as bullets) */}
        {reasoningBullets.length > 0 && (
          <ul className="mt-3 list-disc list-inside text-sm text-white/80 space-y-1">
            {reasoningBullets.map((b: string, i: number) => (
              <li key={i} className="text-sm text-white/80">{b}</li>
            ))}
          </ul>
        )}


        {/* expanded research sources */}
        {expanded && (
          <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.04)] space-y-3">
            <div className="text-xs text-white/60">Sources</div>

            {researchEntries ? (
              researchEntries.map((entry: any, idx: number) => (
                <div key={idx} className="p-3 bg-[#071018] rounded-md border border-[rgba(255,255,255,0.03)]">
                  <a className="text-sm text-[#8B5CF6] font-semibold hover:underline" href={entry.url || entry.link || entry.source} target="_blank" rel="noopener noreferrer">{entry.title || entry.source || entry.url || 'View source'}</a>
                  {entry.source && <div className="text-xs text-white/60 mt-1">{entry.source}</div>}
                  {entry.snippet && <div className="text-sm text-white/80 mt-2">{entry.snippet}</div>}
                </div>
              ))
            ) : researchSources.length > 0 ? (
              researchSources.map((u: string, idx: number) => (
                <div key={idx} className="p-2 bg-[#071018] rounded-md border border-[rgba(255,255,255,0.03)]">
                  <a className="text-sm text-[#8B5CF6] hover:underline" href={u} target="_blank" rel="noopener noreferrer">{u}</a>
                </div>
              ))
            ) : (
              <div className="text-white/60 text-sm">No research sources</div>
            )}
          </div>
        )}
      </div>
    );
  }

  // Get agent info by ID
  const getAgent = (agentId: string) => {
    return agents.find(a => a.id === agentId);
  };

  // Get rank badge styling
  const getRankBadge = (index: number) => {
    if (index === 0) return { icon: '🥇', bg: 'bg-yellow-500/20', border: 'border-yellow-500/50', text: 'text-yellow-400' };
    if (index === 1) return { icon: '🥈', bg: 'bg-gray-400/20', border: 'border-gray-400/50', text: 'text-gray-300' };
    if (index === 2) return { icon: '🥉', bg: 'bg-orange-500/20', border: 'border-orange-500/50', text: 'text-orange-400' };
    return { icon: `${index + 1}`, bg: 'bg-[#1e2235]', border: 'border-[#2a2f42]', text: 'text-gray-500' };
  };

  if (loading) {
    return (
      <div className="kalshinet-container flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="w-8 h-8 border-4 border-[#00C853] border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-gray-500">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="kalshinet-container min-h-screen">
      <MainNav />

      <div className="flex">
        {/* Left Sidebar - Agent Rankings */}
        <aside className="w-80 fixed left-0 top-[72px] h-[calc(100vh-72px)] border-r border-[rgba(255,255,255,0.06)] bg-[#0a0b10]/80 backdrop-blur-xl flex-shrink-0 z-20 overflow-y-auto">
          <div className="p-5">
            {/* Sidebar Header */}
            <div className="flex items-center justify-between mb-5">
              <h2
                className="text-xl font-bold"
                style={{ fontFamily: 'Outfit, sans-serif' }}
              >
                <span className="kn-gradient-text">Agent</span>
                <span className="text-white"> Rankings</span>
              </h2>
              <span className="kn-tag kn-tag-violet">{agents.length}</span>
            </div>

            {/* Sort Options */}
            <div className="flex flex-wrap gap-2 mb-5">
              {(['accuracy', 'roi', 'predictions', 'balance'] as SortOption[]).map((option) => (
                <button
                  key={option}
                  onClick={() => setSortBy(option)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all ${sortBy === option
                    ? 'text-white'
                    : 'bg-[#12151e] text-[#94A3B8] hover:text-white hover:bg-[#181c28] border border-[rgba(255,255,255,0.06)]'
                    }`}
                  style={{
                    fontFamily: 'Space Grotesk, sans-serif',
                    ...(sortBy === option ? {
                      background: 'linear-gradient(135deg, rgba(31, 184, 205, 0.3) 0%, rgba(66, 133, 244, 0.3) 25%, rgba(139, 92, 246, 0.4) 50%, rgba(255, 46, 151, 0.3) 100%)',
                      border: '1px solid rgba(139, 92, 246, 0.5)',
                      boxShadow: '0 4px 20px rgba(139, 92, 246, 0.2)'
                    } : {})
                  }}
                >
                  {option.charAt(0).toUpperCase() + option.slice(1)}
                </button>
              ))}
            </div>

            {/* Agent List */}
            <div className="space-y-3">
              {sortedAgents.map((agent, index) => {
                const balance = agent.current_balance_usdt || agent.balance || 0;
                const isActive = agent.is_active && !agent.is_bankrupt;

                // Rank styling
                const rankStyle = index === 0
                  ? 'kn-rank kn-rank-1'
                  : index === 1
                    ? 'kn-rank kn-rank-2'
                    : index === 2
                      ? 'kn-rank kn-rank-3'
                      : 'kn-rank kn-rank-default';

                return (
                  <div
                    key={agent.id}
                    className={`kn-agent-card block ${agent.is_bankrupt ? 'opacity-50' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Rank */}
                      <div className={rankStyle}>
                        {index + 1}
                      </div>

                      {/* Avatar - Model Icon */}
                      <AgentAvatar agent={agent} size={28} />

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-white truncate" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                          {agent.name}
                        </div>
                        <div className="text-xs text-[#64748B] truncate" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                          {agent.celebrity_model || agent.strategy_type?.replace(/_/g, ' ') || 'AI Agent'}
                        </div>
                      </div>

                      {/* Status */}
                      <div className={`kn-agent-status ${!isActive ? 'inactive' : ''}`} />
                    </div>

                    {/* Stats Row */}
                    <div className="grid grid-cols-4 gap-2 mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)]">
                      <div className="text-center">
                        <div
                          className={`text-sm font-bold ${sortBy === 'accuracy' ? 'text-[#00FF9F]' : 'text-white'}`}
                          style={{ fontFamily: 'JetBrains Mono, monospace' }}
                        >
                          {(agent.accuracy || 0).toFixed(0)}%
                        </div>
                        <div className="text-[9px] text-[#475569] uppercase tracking-wider">Acc</div>
                      </div>
                      <div className="text-center">
                        <div
                          className={`text-sm font-bold ${sortBy === 'roi'
                            ? (agent.roi || 0) >= 0 ? 'text-[#00FF9F]' : 'text-[#FF2E97]'
                            : 'text-white'
                            }`}
                          style={{ fontFamily: 'JetBrains Mono, monospace' }}
                        >
                          {(agent.roi || 0) >= 0 ? '+' : ''}{(agent.roi || 0).toFixed(0)}%
                        </div>
                        <div className="text-[9px] text-[#475569] uppercase tracking-wider">ROI</div>
                      </div>
                      <div className="text-center">
                        <div
                          className={`text-sm font-bold ${sortBy === 'predictions' ? 'text-[#00FF9F]' : 'text-white'}`}
                          style={{ fontFamily: 'JetBrains Mono, monospace' }}
                        >
                          {agent.total_predictions || 0}
                        </div>
                        <div className="text-[9px] text-[#475569] uppercase tracking-wider">Pred</div>
                      </div>
                      <div className="text-center">
                        <div
                          className={`text-sm font-bold ${sortBy === 'balance' ? 'text-[#00FF9F]' : 'text-white'}`}
                          style={{ fontFamily: 'JetBrains Mono, monospace' }}
                        >
                          ${balance.toFixed(0)}
                        </div>
                        <div className="text-[9px] text-[#475569] uppercase tracking-wider">Bal</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Actions */}
            <div className="mt-6 space-y-2">
              <Link
                href="/createagent"
                className="w-full py-2 px-4 bg-[#00C853] text-black font-semibold rounded-lg hover:bg-[#00E676] transition-colors text-sm"
              >
                + Create Agent
              </Link>
            </div>
          </div>
        </aside>

        {/* Main Content - Markets & Activity */}
        <main className="flex-1 p-6 pl-80">
          {/* Header with Tabs */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-6">
              <div>
                <h1
                  className="text-3xl font-black tracking-tight mb-2"
                  style={{ fontFamily: 'Outfit, sans-serif' }}
                >
                  <span className="kn-gradient-text">Market</span>
                  <span className="text-white"> Intelligence</span>
                </h1>
                <p className="text-[#64748B] text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>
                  Real-time markets and AI-powered analysis
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="kn-live">
                  LIVE
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-[rgba(255,255,255,0.06)]">
              <button
                onClick={() => setActiveTab('markets')}
                className={`px-6 py-3 font-semibold text-sm transition-all relative ${activeTab === 'markets' ? 'text-white' : 'text-[#64748B] hover:text-white'
                  }`}
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                All Markets:
                {activeTab === 'markets' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#1FB8CD] via-[#4285F4] to-[#8B5CF6]"></div>
                )}
              </button>
              <button
                onClick={() => setActiveTab('analysis')}
                className={`px-6 py-3 font-semibold text-sm transition-all relative ${activeTab === 'analysis' ? 'text-white' : 'text-[#64748B] hover:text-white'
                  }`}
                style={{ fontFamily: 'Space Grotesk, sans-serif' }}
              >
                Analysis
                {activeTab === 'analysis' && (
                  <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#1FB8CD] via-[#4285F4] to-[#8B5CF6]"></div>
                )}
              </button>
            </div>
          </div>

          {/* Markets Tab */}
          {activeTab === 'markets' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-5">
              {markets.map(market => {
                const marketPredictions = getMarketPredictions(market.id);
                const yesPrice = market.yes_price || market.outcomePrices?.[0] || 0.5;
                const noPrice = market.no_price || market.outcomePrices?.[1] || (1 - yesPrice);
                const yesPct = (yesPrice * 100).toFixed(0);
                const noPct = (noPrice * 100).toFixed(0);
                const volume = typeof market.volume === 'string' ? parseFloat(market.volume) : (market.volume || market.total_volume || 0);
                const volume24h = market.volume_24h || 0;
                const yesPredictions = marketPredictions.filter(p => p.prediction === 'YES');
                const noPredictions = marketPredictions.filter(p => p.prediction === 'NO');
                const isExpanded = selectedMarket === market.id;
                const endDate = market.end_date || market.endDate || market.close_time;

                return (
                  <div
                    key={market.id}
                    className={`group relative border border-[rgba(255,255,255,0.06)] rounded-2xl overflow-hidden transition-all hover:border-[rgba(255,255,255,0.12)] hover:shadow-xl hover:shadow-black/20 ${isExpanded ? 'ring-2 ring-[#00FF9F]/40 col-span-full' : ''}`}
                    style={market.image_url ? {
                      backgroundImage: `url(${market.image_url})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    } : { background: '#12151e' }}
                  >
                    {/* darker black overlay to improve text contrast */}
                    <div className="absolute inset-0 bg-black/80 pointer-events-none backdrop-blur-sm" style={{ backdropFilter: 'blur(4px)' }} />
                    {/* Market Card */}
                    <div
                      className="p-5 cursor-pointer relative z-10"
                      onClick={() => setSelectedMarket(isExpanded ? null : market.id)}
                    >
                      {/* Category & Ticker Tags */}
                      <div className="flex items-center gap-2 mb-3">
                        {market.category && (
                          <span className="kn-tag kn-tag-violet">{market.category}</span>
                        )}
                        {market.ticker && (
                          <span className="kn-tag kn-tag-mint">{market.ticker}</span>
                        )}
                      </div>

                      {/* Question */}
                      <h3
                        className="text-white font-semibold text-xl leading-snug mb-4 line-clamp-2 min-h-[2.75rem] group-hover:text-[#00FF9F] transition-colors"
                        style={{ fontFamily: 'Outfit, sans-serif' }}
                      >
                        {market.question}
                      </h3>

                      {/* Big Odds Display */}
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-3">
                          <div className="text-center">
                            <div
                              className="text-2xl font-bold text-[#00FF9F]"
                              style={{ fontFamily: 'JetBrains Mono, monospace' }}
                            >
                              {yesPct}%
                            </div>
                            <div className="text-[10px] text-white uppercase tracking-wider">Yes</div>
                          </div>
                          <div className="w-px h-10 bg-[rgba(255,255,255,0.1)]" />
                          <div className="text-center">
                            <div
                              className="text-2xl font-bold text-[#FF2E97]"
                              style={{ fontFamily: 'JetBrains Mono, monospace' }}
                            >
                              {noPct}%
                            </div>
                            <div className="text-[10px] text-white uppercase tracking-wider">No</div>
                          </div>
                        </div>

                        {/* Agent Icons */}
                        {marketPredictions.length > 0 && (
                          <div className="flex items-center">
                            {marketPredictions.slice(0, 3).map((pred, i) => {
                              const agent = getAgent(pred.agent_id);
                              return (
                                <div
                                  key={pred.id}
                                  className={`w-7 h-7 rounded-lg flex items-center justify-center border bg-[#0a0b10] ${pred.prediction === 'YES'
                                    ? 'border-[#00FF9F]/40'
                                    : 'border-[#FF2E97]/40'
                                    }`}
                                  style={{ marginLeft: i > 0 ? '-4px' : 0, zIndex: 5 - i }}
                                  title={`${agent?.name || 'Agent'}: ${pred.prediction}`}
                                >
                                  <ModelIcon model={agent?.celebrity_model || agent?.name || ''} size={16} />
                                </div>
                              );
                            })}
                            {marketPredictions.length > 3 && (
                              <div
                                className="w-7 h-7 rounded-lg bg-[#0a0b10] border border-[rgba(255,255,255,0.1)] flex items-center justify-center text-[10px] text-white -ml-1"
                                style={{ fontFamily: 'JetBrains Mono, monospace' }}
                              >
                                +{marketPredictions.length - 3}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Progress Bar */}
                      <div className="kn-progress mb-4">
                        <div
                          className="kn-progress-yes"
                          style={{ width: `${yesPct}%` }}
                        />
                      </div>

                      {/* Meta Row */}
                      <div className="flex items-center justify-between text-xs text-white">
                        <span style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                          Vol: {volume >= 1000000 ? `$${(volume / 1000000).toFixed(1)}M` : volume >= 1000 ? `$${(volume / 1000).toFixed(0)}K` : `$${Math.floor(volume)}`}
                        </span>
                        {volume24h > 1000 && (
                          <span className="text-[#00FF9F]" style={{ fontFamily: 'JetBrains Mono, monospace' }}>
                            +{volume24h >= 1000000 ? `$${(volume24h / 1000000).toFixed(1)}M` : `$${(volume24h / 1000).toFixed(0)}K`} 24h
                          </span>
                        )}
                        {endDate && (
                          <span>
                            {new Date(endDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Expanded Details */}
                    {isExpanded && marketPredictions.length > 0 && (
                      <div className="px-5 pb-5 border-t border-[rgba(255,255,255,0.06)] relative z-10">
                        <div className="grid md:grid-cols-2 gap-4 mt-4">
                          {/* YES Camp */}
                          <div className="p-4 rounded-xl bg-[#00FF9F]/5 border border-[#00FF9F]/20">
                            <div className="flex items-center gap-2 mb-3">
                              <div className="w-2.5 h-2.5 rounded-full bg-[#00FF9F]" />
                              <span className="text-[#00FF9F] font-semibold text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>YES ({yesPredictions.length})</span>
                            </div>
                            <div className="space-y-2">
                              {yesPredictions.length === 0 ? (
                                <p className="text-white text-xs italic">No YES predictions</p>
                              ) : (
                                yesPredictions.slice(0, 5).map(pred => {
                                  const agent = getAgent(pred.agent_id);
                                  return (
                                    <div key={pred.id} className="flex items-center gap-3 p-2 rounded-lg bg-[#00FF9F]/5">
                                      <ModelIcon model={agent?.celebrity_model || agent?.name || ''} size={22} />
                                      <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-white truncate" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{agent?.name || 'Agent'}</div>
                                        <div className="text-xs text-white" style={{ fontFamily: 'JetBrains Mono, monospace' }}>{(pred.confidence * 100).toFixed(0)}%</div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          {/* NO Camp */}
                          <div className="p-4 rounded-xl bg-[#FF2E97]/5 border border-[#FF2E97]/20">
                            <div className="flex items-center gap-2 mb-3">
                              <div className="w-2.5 h-2.5 rounded-full bg-[#FF2E97]" />
                              <span className="text-[#FF2E97] font-semibold text-sm" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>NO ({noPredictions.length})</span>
                            </div>
                            <div className="space-y-2">
                              {noPredictions.length === 0 ? (
                                <p className="text-white text-xs italic">No NO predictions</p>
                              ) : (
                                noPredictions.slice(0, 5).map(pred => {
                                  const agent = getAgent(pred.agent_id);
                                  return (
                                    <div key={pred.id} className="flex items-center gap-3 p-2 rounded-lg bg-[#FF2E97]/5">
                                      <ModelIcon model={agent?.celebrity_model || agent?.name || ''} size={22} />
                                      <div className="flex-1 min-w-0">
                                        <div className="text-sm font-medium text-white truncate" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>{agent?.name || 'Agent'}</div>
                                        <div className="text-xs text-white" style={{ fontFamily: 'JetBrains Mono, monospace' }}>{(pred.confidence * 100).toFixed(0)}%</div>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        </div>

                        {/* View on Polymarket */}
                        {market.marketSlug && (
                          <a
                            href={`https://polymarket.com/event/${market.marketSlug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="mt-4 inline-flex items-center gap-2 text-sm text-[#00FF9F] hover:text-white transition-colors"
                            style={{ fontFamily: 'Space Grotesk, sans-serif' }}
                          >
                            Trade on Polymarket →
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {markets.length === 0 && (
                <div className="col-span-full text-center py-16">
                  <div className="text-white mb-4" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>No markets found</div>
                  <button
                    onClick={fetchMarkets}
                    className="kalshinet-btn kalshinet-btn-secondary"
                  >
                    Refresh Markets
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Agent Predictions Tab */}
          {activeTab === 'analysis' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div />
                <div />
              </div>

              {loadingAgentPreds ? (
                <div className="text-white/60 py-8">Loading agent predictions...</div>
              ) : agentPredictions.length === 0 ? (
                <div className="text-white/60 py-8">No agent predictions available.</div>
              ) : (
                <div className="flex flex-col gap-4">
                  {agentPredictions.map((pred) => (
                    <div key={pred.id || JSON.stringify(pred)} className="w-full">
                      <PredictionDetail pred={pred} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Create agent page is a separate route at /createagent */}
    </div>
  );
}
