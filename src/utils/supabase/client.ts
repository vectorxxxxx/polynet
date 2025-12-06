// Supabase integration has been removed. This file provides a minimal,
// well-typed stubbed client so the rest of the codebase can build without
// the Supabase SDK. Calls will return a clearly-signaled error so callers can
// handle the absence of a real database during static builds.

export function createClient(_url?: string, _key?: string) {
  const auth = {
    async signInWithPassword(_credentials: { email: string; password: string } | any) {
      return { data: null, error: new Error('Supabase integration removed') };
    },
    async signUp(_credentials: { email: string; password: string } | any) {
      return { data: null, error: new Error('Supabase integration removed') };
    },
    async signInWithOAuth(_options?: any) {
      return { data: null, error: new Error('Supabase integration removed') };
    },
    async signOut() {
      return { data: null, error: new Error('Supabase integration removed') };
    },
    async getSession() {
      return { data: { session: null } };
    },
    onAuthStateChange(cb: (event: string, session: any) => void) {
      const subscription = { unsubscribe() { } };
      // notify immediate signed-out state
      setTimeout(() => cb('SIGNED_OUT', null), 0);
      return { data: { subscription } };
    },
  };

  function from(_tableName: string) {
    const stubError = new Error('Supabase integration removed');

    function makeChain(response: any = { data: null, error: stubError }) {
      const chain: any = {
        // Query builder-like methods return the chain for further chaining
        select: (..._args: any[]) => chain,
        insert: (..._args: any[]) => chain,
        update: (..._args: any[]) => chain,
        delete: (..._args: any[]) => chain,
        eq: (..._args: any[]) => chain,
        neq: (..._args: any[]) => chain,
        not: (..._args: any[]) => chain,
        in: (..._args: any[]) => chain,
        or: (..._args: any[]) => chain,
        gt: (..._args: any[]) => chain,
        gte: (..._args: any[]) => chain,
        lt: (..._args: any[]) => chain,
        lte: (..._args: any[]) => chain,
        order: (..._args: any[]) => chain,
        limit: (..._args: any[]) => chain,
        single: (..._args: any[]) => chain,
        maybeSingle: (..._args: any[]) => chain,
        returning: (..._args: any[]) => chain,
        // Expose the built args for debugging if needed
        _args: {},
      };

      // Make the chain awaitable/thenable — resolves to the provided response
      Object.defineProperty(chain, 'then', {
        value: (onFulfilled: any, onRejected: any) => {
          try {
            return Promise.resolve(response).then(onFulfilled, onRejected);
          } catch (e) {
            return Promise.reject(e).then(onFulfilled, onRejected);
          }
        },
        configurable: true,
      });

      return chain;
    }

    return makeChain();
  }

  return { auth, from };
}