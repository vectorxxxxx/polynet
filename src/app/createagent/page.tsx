'use client';

import { MainNav } from '@/components/navigation/MainNav';
import { AGENT_STRATEGIES } from '@/lib/agent-strategies';
import '@/styles/kalshinet.css';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function CreateAgentPage() {
    const router = useRouter();
    const [name, setName] = useState('');
    const [strategy, setStrategy] = useState('balanced');
    const [startingBalance, setStartingBalance] = useState('3000');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState<string | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setSuccess(null);

        const bal = Number(startingBalance);
        if (!name.trim()) return setError('Agent name is required');
        if (!strategy) return setError('Please choose a strategy');
        if (Number.isNaN(bal) || bal < 0) return setError('Starting balance must be a positive number');

        // Save to localStorage (store last created agent info) and redirect
        try {
            const toStore = {
                name: name.trim(),
                strategy,
                starting_balance: bal,
                created_at: new Date().toISOString(),
            };
            localStorage.setItem('polynet.lastCreatedAgent', JSON.stringify(toStore));

            // Reset form state
            setName('');
            setStartingBalance('3000');
            setStrategy('balanced');

            // Redirect to user agent page
            router.push('/agent/useragent');
            return;
        } catch (err: any) {
            console.warn('localStorage save failed', err);
            setError(String(err?.message || err || 'Failed to save agent locally'));
        }
    };

    // If an agent is already stored locally, redirect immediately to the user agent page
    useEffect(() => {
        try {
            const raw = localStorage.getItem('polynet.lastCreatedAgent');
            if (raw) {
                router.replace('/agent/useragent');
            }
        } catch (e) {
            // ignore storage errors
        }
    }, [router]);

    return (
        <div className="kalshinet-container min-h-screen">
            <MainNav />

            <div className="max-w-[1400px] mx-auto px-6 py-8">
                <div className="grid lg:grid-cols-[280px_1fr] gap-8">
                    {/* Left Sidebar */}
                    <aside className="kalshinet-sidebar">
                        <h2 className="text-xl font-bold mb-5" style={{ fontFamily: 'Outfit, sans-serif' }}>
                            <span className="kn-gradient-text">Create</span>
                            <span className="text-white"> Agent</span>
                        </h2>

                        <p className="text-sm text-[#94A3B8] mb-4">Use this panel for quick links and help while creating an agent.</p>

                        <div className="space-y-3">
                            <Link href="/agents" className="block px-4 py-2 rounded-lg bg-[#0f1116] text-[#94A3B8] hover:text-white">
                                Back to Agents
                            </Link>
                            <a className="block px-4 py-2 rounded-lg bg-[#0f1116] text-[#94A3B8]">Agent Templates</a>
                            <a className="block px-4 py-2 rounded-lg bg-[#0f1116] text-[#94A3B8]">Docs & Guide</a>
                        </div>
                    </aside>

                    <main className="px-6 py-2">
                        <h1 className="text-3xl font-bold mb-4">Create Agent</h1>
                        <p className="text-sm text-[#94A3B8] mb-6">Start by choosing a name, a strategy, and the initial balance.</p>

                        <form onSubmit={handleSubmit} className="max-w-xl space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-[#94A3B8] mb-2">Agent Name</label>
                                <input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full px-4 py-3 rounded-lg bg-[#0e1116] text-white border border-[rgba(255,255,255,0.04)]"
                                    placeholder="Enter agent name"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-[#94A3B8] mb-2">Strategy</label>
                                <select
                                    value={strategy}
                                    onChange={(e) => setStrategy(e.target.value)}
                                    className="w-full px-4 py-3 rounded-lg bg-[#0e1116] text-white border border-[rgba(255,255,255,0.04)]"
                                >
                                    {AGENT_STRATEGIES.map((s) => (
                                        <option key={s.type} value={s.type}>{s.name}</option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-[#94A3B8] mb-2">Starting Balance (USDT)</label>
                                <input
                                    value={startingBalance}
                                    onChange={(e) => setStartingBalance(e.target.value)}
                                    className="w-full px-4 py-3 rounded-lg bg-[#0e1116] text-white border border-[rgba(255,255,255,0.04)]"
                                    placeholder="3000"
                                />
                            </div>

                            {error && <div className="text-sm text-red-400">{error}</div>}
                            {success && <div className="text-sm text-green-400">{success}</div>}

                            <div>
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="kalshinet-btn kalshinet-btn-primary"
                                >
                                    {loading ? 'Creating…' : 'Create Agent'}
                                </button>
                            </div>
                        </form>
                    </main>
                </div>
            </div>
        </div>
    );
}
