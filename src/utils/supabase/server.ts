// Supabase integration removed. This server-side stub provides the same
// function signatures as before but returns no-op/clear-error responses.

export async function createClient() {
  const auth = {
    async signInWithPassword() {
      return { error: new Error('Supabase integration removed') }
    },
    async signUp() {
      return { error: new Error('Supabase integration removed') }
    },
    async signInWithOAuth() {
      return { error: new Error('Supabase integration removed') }
    },
    async signOut() {
      return { error: new Error('Supabase integration removed') }
    },
    async getSession() {
      return { data: { session: null } }
    },
    async exchangeCodeForSession(_code: string) {
      return { error: new Error('Supabase integration removed') }
    },
    onAuthStateChange(cb: (event: string, session: any) => void) {
      const subscription = { unsubscribe() { } }
      setTimeout(() => cb('SIGNED_OUT', null), 0)
      return { data: { subscription } }
    },
  }

  const stubError = new Error('Supabase integration removed');

  function makeChain(response: any = { data: null, error: stubError }) {
    const chain: any = {
      insert: (..._args: any[]) => chain,
      update: (..._args: any[]) => chain,
      delete: (..._args: any[]) => chain,
      select: (..._args: any[]) => chain,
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
    };

    Object.defineProperty(chain, 'then', {
      value: (onFulfilled: any, onRejected: any) => Promise.resolve(response).then(onFulfilled, onRejected),
      configurable: true,
    });

    return chain;
  }

  function from(_tableName: string) {
    return makeChain();
  }

  return { auth, from };
}

export function createServiceClient() {
  const stubError = new Error('Supabase integration removed');

  function makeChain(response: any = { data: null, error: stubError }) {
    const chain: any = {
      insert: (..._args: any[]) => chain,
      update: (..._args: any[]) => chain,
      delete: (..._args: any[]) => chain,
      select: (..._args: any[]) => chain,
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
    };

    Object.defineProperty(chain, 'then', {
      value: (onFulfilled: any, onRejected: any) => Promise.resolve(response).then(onFulfilled, onRejected),
      configurable: true,
    });

    return chain;
  }

  return {
    from: (_tableName: string) => makeChain(),
  };
}