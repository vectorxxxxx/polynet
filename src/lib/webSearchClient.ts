// Minimal client-side web search wrapper. Browser CORS and API key exposure are concerns.
// This attempts SerpAPI if NEXT_PUBLIC_SERPAPI_KEY is provided; otherwise returns an empty array.

export async function searchWebForMarket(query: string): Promise<any[]> {
    // Try SerpAPI (https://serpapi.com)
    const serpKey = (process.env.NEXT_PUBLIC_SERPAPI_KEY as string) || (localStorage && localStorage.getItem('polynet.serpapi_key')) || '';
    if (serpKey) {
        try {
            const url = `https://serpapi.com/search.json?q=${encodeURIComponent(query)}&api_key=${encodeURIComponent(serpKey)}`;
            const res = await fetch(url);
            if (!res.ok) return [];
            const data = await res.json();
            const results = (data.organic_results || []).map((r: any) => ({ title: r.title, snippet: r.snippet || r.snippet_highlighted || '', url: r.link || r.displayed_link, source: 'serpapi' }));
            return results;
        } catch (e) {
            console.warn('serpapi client search failed', e);
            return [];
        }
    }

    // DuckDuckGo has an instant answer API but it is limited; avoid scraping.
    return [];
}

export default { searchWebForMarket };
