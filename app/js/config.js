// Ligação ao Supabase: relatos, sugestões, estradas cortadas e a área de administração.
// O endereço do projeto e a chave "publishable" (ou "anon") são públicos por natureza: com
// eles só se pode o que as regras de supabase/schema.sql deixam. Ver "Servidor" no README.
// NUNCA ponha aqui a chave "secret" / "service_role": a app e o GitHub são públicos.

export const SUPABASE_URL = 'https://oxvfkpmphzgpwmyrdjhu.supabase.co';
export const SUPABASE_CHAVE = 'sb_publishable_CZmRsM5hq6RK9rIxXza9tw_nc_ZBfHL';

// Chave pública das notificações (Web Push / VAPID). A chave privada que faz par com esta está
// só no segredo VAPID_PRIVATE_KEY do GitHub. Para trocar as duas, ver "Notificações" no README.
export const VAPID_PUBLICA = 'BF8kfsYo8VZTYEVgU_5S6fUTi301M5knzmHVgbONQGSXPp7mL7x_3PuT75fYUX5VwLYUPoG3sCpfHCEMU3shFKs';

export const servidorConfigurado = () => Boolean(SUPABASE_URL && SUPABASE_CHAVE);
