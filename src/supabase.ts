import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_ANON_KEY,
)

export const SETORES = [
  ['balcao', 'Balcão'], ['loja', 'Loja'], ['maleiro', 'Maleiro'],
  ['lounge', 'Lounge'], ['governanca', 'Governança'],
] as const

export type Item = { id: number; setor: string; nome: string }
