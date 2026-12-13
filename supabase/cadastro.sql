-- 1) Crie o usuário em Authentication > Users > Add user (e-mail + senha, "Auto Confirm").
-- 2) Libere o acesso (troque os dados fictícios):
insert into public.colaboradores (id, nome)
select id, 'Maria Eduarda' from auth.users where email = 'mariamontpf@gmail.com';

-- Desativar quem saiu do hotel (o histórico é mantido):
-- update public.colaboradores set ativo = false where nome = 'Maria Eduarda';