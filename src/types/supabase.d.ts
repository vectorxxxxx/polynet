declare module '@supabase/supabase-js' {
    export type User = {
        id: string
        email?: string | null
        user_metadata?: Record<string, any>
        [key: string]: any
    }

    export type Session = {
        user?: User | null
    }
}

export { }

