# Inventário do plantão

## Rodar localmente
1. Crie um projeto no Supabase e rode `supabase/schema.sql` no SQL Editor.
2. Em Authentication, DESATIVE o cadastro público ("Allow new users to sign up").
3. Crie os usuários e siga `supabase/cadastro.sql` (um login por pessoa, sem senha compartilhada).
4. Copie `.env.example` para `.env` com a URL e a chave publicável.
5. `npm install && npm run dev`

## Deploy (Cloudflare Pages)
- [ ] Contas Supabase e Cloudflare em nome do hotel
- [ ] Build `npm run build`, pasta de saída `dist`
- [ ] Variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (nunca a service_role)
- [ ] Testar login e um inventário real no celular/computador do balcão
- [ ] Agendamento: não há
- [ ] Logs: Supabase > Logs. Não há alerta automático: o recepcionista avisa se "Não salvou"
- [ ] Backup: o plano grátis não tem; exportar as tabelas uma vez por mês
- [ ] Reverter: Pages > Deployments > Rollback (não reverte o banco)

## Custo
R$ 0 nos planos grátis. O Supabase grátis pausa com pouca atividade em 7 dias
(o dono clica em "Resume project"). Supabase Pro: a partir de US$ 25/mês, sem pausa e com backup.

## Regras
- Data do plantão: até 12h conta como o dia anterior (horário de São Paulo).
- Quantidade em branco = não contado. Zero = em falta.
- Inventário salvo não é editado; se errar, lance outro.
- Desativar item: `itens.ativo = false` no painel do Supabase.
- LGPD: guarda nome e e-mail do colaborador; desative o acesso de quem sair.
