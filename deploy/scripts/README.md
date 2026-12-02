# Scripts remotos e sudoers

Scripts instalados no servidor gerenciado em `/usr/local/sbin/`:

| Script               | Uso                                                                        |
| -------------------- | -------------------------------------------------------------------------- |
| `lsm-system-info.sh` | Coleta hostname, kernel, CPU, memória, disco, uptime e reboot pendente     |
| `lsm-apt-refresh.sh` | Executa `apt-get update`                                                   |
| `lsm-apt-upgrade.sh` | Executa `apt-get -y --no-install-recommends upgrade` (exige `--confirmed`) |
| `lsm-reboot.sh`      | Executa `systemctl reboot` (exige `--confirmed`)                           |

Instalação:

```bash
sudo install -m 0755 -o root -g root lsm-system-info.sh /usr/local/sbin/lsm-system-info
sudo install -m 0755 -o root -g root lsm-apt-refresh.sh /usr/local/sbin/lsm-apt-refresh
sudo install -m 0755 -o root -g root lsm-apt-upgrade.sh /usr/local/sbin/lsm-apt-upgrade
sudo install -m 0755 -o root -g root lsm-reboot.sh /usr/local/sbin/lsm-reboot

sudo install -m 0440 -o root -g root sudoers.example /etc/sudoers.d/lsm
sudo visudo -c
```

Os scripts são instalados **sem** a extensão `.sh`, porque é esse caminho exato que o backend executa e que o `sudoers.example` autoriza.

> Se o `visudo` acusar `unknown setting: 'requiretty'`, sua compilação do `sudo` não suporta essa opção. Remova a linha `Defaults:... !requiretty`; o Ubuntu já usa `!requiretty` por padrão. O exemplo do repositório não inclui mais essa linha.

## Scripts operacionais (host do LSM)

| Script                | Uso                                                   |
| --------------------- | ----------------------------------------------------- |
| `firewall-vpn.sh`     | Aplica ufw liberando SSH/HTTPS apenas para `VPN_CIDR` |
| `backup-postgres.sh`  | Gera dump do PostgreSQL via Docker Compose            |
| `restore-postgres.sh` | Restaura um dump (exige `--confirmed`)                |
| `load-test.mjs`       | Teste de carga leve nos endpoints de leitura          |

Consulte [`../../docs/runbook.md`](../../docs/runbook.md) para o procedimento completo.

Regras:

- Nenhum script aceita argumentos livres do usuário da API.
- O usuário `servermanager` usa autenticação por chave e não tem root direto.
- O backend chama apenas comandos fixos da whitelist em `backend/src/ssh/ssh.commands.ts`.
