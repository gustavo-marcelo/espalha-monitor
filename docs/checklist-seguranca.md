# Checklist de segurança — LSM

Revisão final antes de considerar a versão 1.0 pronta.

## Segredos

- [ ] `.env`, `.env.production` e `secrets/` não estão versionados.
- [ ] `secrets/postgres_password` e `secrets/jwt_secret` têm permissão `600`.
- [ ] `JWT_SECRET` tem pelo menos 32 bytes aleatórios.
- [ ] Chaves SSH privadas estão fora do Git e com `600`.
- [ ] Nenhuma senha, token ou chave aparece em logs ou no frontend.

## Autenticação e sessão

- [ ] Cookie JWT é `HttpOnly`, `SameSite=Strict` e `Secure` em produção.
- [ ] `JWT_EXPIRES_IN` está definido.
- [ ] Logout limpa o cookie e registra auditoria.
- [ ] `VIEWER` não acessa rotas de mutação.
- [ ] `OPERATOR` precisa de aprovação para upgrade/reboot.
- [ ] `ADMIN` é o único que aprova jobs e gerencia usuários/identidades/grupos.

## SSH

- [ ] Usuário `servermanager` sem senha e sem root direto.
- [ ] `PermitRootLogin no` e `PasswordAuthentication no` no servidor.
- [ ] Fingerprint SHA256 do host validado por canal independente.
- [ ] Chave exclusiva do LSM, sem passphrase e com permissão restrita.
- [ ] Whitelist de comandos sem concatenação de entrada do usuário.
- [ ] Sudoers restrito a caminhos fixos, incluindo `--confirmed` em upgrade/reboot.
- [ ] `visudo -c` passa no servidor gerenciado.

## Aplicação

- [ ] `npm audit --omit=dev` revisado.
- [ ] CORS restrito à origem do LSM.
- [ ] Validação global de DTOs com `whitelist` e `forbidNonWhitelisted`.
- [ ] `BigInt` serializado com segurança.
- [ ] Logs com `requestId`.
- [ ] Auditoria em login, cadastro, teste SSH, jobs, aprovações e retenção.
- [ ] Jobs críticos bloqueados quando há outro job ativo no servidor.
- [ ] Cancelamento permitido apenas em `PENDING`.
- [ ] Retenção configurada (`RETENTION_DAYS`).

## Rede e deploy

- [ ] Nginx publica 443 apenas em `VPN_BIND_IP`.
- [ ] Portas 80/443 não respondem fora da VPN.
- [ ] PostgreSQL não publica porta no host.
- [ ] TLS 1.2/1.3 com certificado válido.
- [ ] HSTS, CSP, `X-Frame-Options: DENY`, `nosniff` e `Referrer-Policy` ativos.
- [ ] API roda como usuário não-root e com filesystem somente leitura.
- [ ] Healthcheck `/api/v1/health/ready` configurado no Compose.
- [ ] Backup diário automatizado e restore testado.
- [ ] Firewall aplicado e revisado.

## Operação

- [ ] Runbook revisado (`docs/runbook.md`).
- [ ] Rotação de JWT, senha do banco e chaves SSH documentada.
- [ ] Monitoramento de disco/indisponibilidade validado.
- [ ] Teste de carga leve executado.
- [ ] Migrations aplicadas do zero em banco limpo.
- [ ] `lint`, `typecheck`, testes e build passando no CI.
