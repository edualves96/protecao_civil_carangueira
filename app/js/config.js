// Ligação ao Supabase: relatos, sugestões, estradas cortadas e a área de administração.
// O endereço do projeto e a chave "publishable" (ou "anon") são públicos por natureza: com
// eles só se pode o que as regras de supabase/schema.sql deixam. Ver "Servidor" no README.
// NUNCA ponha aqui a chave "secret" / "service_role": a app e o GitHub são públicos.

export const SUPABASE_URL = 'https://oxvfkpmphzgpwmyrdjhu.supabase.co';
export const SUPABASE_CHAVE = 'sb_publishable_CZmRsM5hq6RK9rIxXza9tw_nc_ZBfHL';

export const servidorConfigurado = () => Boolean(SUPABASE_URL && SUPABASE_CHAVE);
