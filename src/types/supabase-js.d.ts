declare module '@supabase/supabase-js' {
    export function createClient(url: string, key: string, options?: any): any;
    export type SupabaseClient = any;
    export default { createClient };
}
