# Manual — como criar uma identidade SSH no LSM

Este manual descreve o fluxo completo para conectar um servidor Ubuntu ao Linux Server Manager (LSM) com autenticação por chave, validação de fingerprint e menor privilégio.

O LSM **não instala agente** no servidor. Ele usa `ssh2` no backend, com:

- usuário remoto dedicado;
- chave privada Ed25519 sem passphrase (o modelo atual não armazena passphrase);
- fingerprint SHA256 do host fixado (proteção contra MITM);
- comandos remotos de uma whitelist fixa.

Fluxo resumido:

```text
1. Criar usuário no servidor        → servermanager
2. Gerar par de chaves no LSM       → backend/secrets/ssh/<nome>
3. Instalar chave pública no host   → ~servermanager/.ssh/authorized_keys
4. Coletar fingerprint do host      → SHA256:...
5. Cadastrar identidade no LSM      → Configurações → Identidades SSH
6. Cadastrar servidor usando a identidade
7. Testar conexão                   → /servers/{id}/test-connection
```

---

## 1. Pré-requisitos

No servidor gerenciado (Ubuntu 22.04/24.04):

- acesso SSH administrativo temporário para a configuração inicial;
- `openssh-server` ativo;
- porta SSH acessível a partir do backend do LSM (VPN);
- relógio sincronizado.

No host do LSM:

- backend rodando;
- diretório de chaves (`SSH_KEY_DIR`, padrão `backend/secrets/ssh`) fora do Git;
- `ssh-keygen` disponível.

O `.gitignore` já ignora `secrets/`. Nunca versione chaves privadas.

---

## 2. Criar o usuário dedicado no servidor

Conecte-se como administrador e crie o usuário `servermanager` sem senha de login:

```bash
sudo adduser --disabled-password --gecos "" --shell /bin/bash servermanager
```

Crie o diretório SSH com permissões corretas:

```bash
sudo install -d -m 0700 -o servermanager -g servermanager /home/servermanager/.ssh
```

> Se o servidor usa outro nome de usuário, ajuste `remoteUsername` no cadastro. O manual usa `servermanager` como padrão.

### 2.1. Opcional: bloquear login por senha para esse usuário

No servidor, em `/etc/ssh/sshd_config`, garanta:

```text
PubkeyAuthentication yes
PasswordAuthentication no
PermitRootLogin no
```

Valide e recarregue:

```bash
sudo sshd -t
sudo systemctl reload ssh
```

> Faça isso apenas se todos os acessos administrativos já usam chave. Um erro aqui pode bloquear o acesso.

---

## 3. Gerar o par de chaves no host do LSM

No diretório do projeto:

```bash
mkdir -p backend/secrets/ssh
chmod 700 backend/secrets/ssh

ssh-keygen -t ed25519 -a 100 \
  -C "lsm@$(hostname)" \
  -N '' \
  -f backend/secrets/ssh/prod-web-01

chmod 600 backend/secrets/ssh/prod-web-01
```

Resultado:

```text
backend/secrets/ssh/prod-web-01       # chave privada (NUNCA compartilhar)
backend/secrets/ssh/prod-web-01.pub   # chave pública (instalar no servidor)
```

### Por que sem passphrase?

O modelo `SshIdentity` atual guarda apenas `privateKeyRef` e o fingerprint do host; não há campo de passphrase. Portanto a chave usada pelos jobs precisa ser legível pelo processo do backend.

Proteja o arquivo por permissões e pelo sistema de arquivos do host/volume. Se a política exigir passphrase, será necessário evoluir o modelo e o `SshService` para armazenar/descriptografar a passphrase com um cofre de segredos.

### Uma chave por quê?

Recomendado:

- uma identidade por ambiente (produção, homologação) **ou** por grupo de servidores;
- chaves distintas para produção e laboratório;
- nunca reutilizar a chave pessoal do administrador.

---

## 4. Instalar a chave pública no servidor

Do host do LSM:

```bash
ssh-copy-id -i backend/secrets/ssh/prod-web-01.pub servermanager@10.0.0.10
```

Se `ssh-copy-id` não estiver disponível, faça manualmente:

```bash
# no host do LSM
cat backend/secrets/ssh/prod-web-01.pub

# no servidor, como root
sudo sh -c 'echo "COLE_A_CHAVE_PUBLICA_AQUI" >> /home/servermanager/.ssh/authorized_keys'
sudo chown servermanager:servermanager /home/servermanager/.ssh/authorized_keys
sudo chmod 600 /home/servermanager/.ssh/authorized_keys
```

Teste antes de seguir:

```bash
ssh -i backend/secrets/ssh/prod-web-01 \
  -o IdentitiesOnly=yes \
  servermanager@10.0.0.10 'hostname && id'
```

Saída esperada: o hostname do servidor e o usuário `servermanager` (sem root).

---

## 5. Coletar o fingerprint SHA256 do host

O fingerprint cadastrado no LSM é o **fingerprint da chave do host SSH**, não o fingerprint da chave que você gerou.

### Opção A — no próprio servidor (mais confiável)

```bash
ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
```

Saída:

```text
256 SHA256:AbCdEf...123456 root@web-01 (ED25519)
```

### Opção B — a partir do LSM

```bash
ssh-keyscan -t ed25519 10.0.0.10 2>/dev/null | ssh-keygen -lf -
```

> `ssh-keyscan` é confiança-na-primeira-conexão. Em ambiente sensível, confirme o fingerprint por console, IPMI ou outro canal fora da rede SSH antes de cadastrar.

Copie o valor **completo**, incluindo `SHA256:`.

O LSM aceita:

- `SHA256:<base64>` (recomendado);
- hexadecimal de 64 caracteres.

Formatos diferentes do mesmo hash são normalizados pelo backend.

---

## 6. Cadastrar a identidade no LSM

### 6.1. Pela interface

1. Entre como `ADMIN` em <http://localhost:5173>.
2. Abra **Configurações**.
3. Em **Identidades SSH**, preencha:

| Campo | Exemplo | Observação |
| --- | --- | --- |
| Nome | `prod-web` | identificador único |
| Usuário remoto | `servermanager` | usuário criado no passo 2 |
| Arquivo da chave privada | `prod-web-01` | nome relativo a `backend/secrets/ssh` |
| Fingerprint SHA256 do host | `SHA256:AbCd...` | saída do passo 5 |

4. Clique em **Criar identidade**.

O backend valida:

- se o arquivo existe dentro de `SSH_KEY_DIR`;
- se a referência não escapa do diretório (sem `../`);
- se o fingerprint é um SHA256 válido.

### 6.2. Pela API

```bash
# login (guarda o cookie de sessão)
curl -c /tmp/lsm.cookies \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@lsm.local","password":"SUA_SENHA"}' \
  http://localhost:3000/api/v1/auth/login

# criar identidade
curl -b /tmp/lsm.cookies \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "prod-web",
    "remoteUsername": "servermanager",
    "privateKeyRef": "prod-web-01",
    "publicKeyFingerprint": "SHA256:AbCdEf...123456"
  }' \
  http://localhost:3000/api/v1/ssh-identities
```

Guarde o `id` retornado: ele será usado no cadastro do servidor.

---

## 7. Cadastrar o servidor usando a identidade

### 7.1. Pela interface

1. Abra **Servidores** → **Novo servidor**.
2. Preencha nome, endereço, porta, usuário SSH, identidade e grupo.
3. Salve.

### 7.2. Pela API

```bash
curl -b /tmp/lsm.cookies \
  -H 'Content-Type: application/json' \
  -d '{
    "name": "web-01",
    "address": "10.0.0.10",
    "sshPort": 22,
    "sshUsername": "servermanager",
    "identityId": "ID_DA_IDENTIDADE"
  }' \
  http://localhost:3000/api/v1/servers
```

---

## 8. Testar a conexão

Pela interface, use **Testar** na lista de servidores ou **Testar conexão** no detalhe.

Pela API:

```bash
curl -b /tmp/lsm.cookies -X POST \
  http://localhost:3000/api/v1/servers/ID_DO_SERVIDOR/test-connection
```

Sucesso:

```json
{
  "success": true,
  "hostname": "web-01",
  "fingerprint": "abcd...",
  "latencyMs": 42
}
```

O LSM também atualiza:

- `status` para `ONLINE`;
- `lastSeenAt` e `lastCheckAt`;
- `hostname` se ainda estiver vazio;
- evento de auditoria `SERVER_CONNECTION_OK`.

Falha retorna `400` com `code` e `message`, por exemplo:

```json
{
  "code": "FINGERPRINT_MISMATCH",
  "message": "Fingerprint do servidor não confere"
}
```

---

## 9. Opcional: permitir manutenção com sudo restrito

Para refresh/upgrade APT e reboot, instale os scripts remotos e o sudoers de exemplo:

```bash
cd deploy/scripts

sudo install -m 0755 lsm-system-info.sh  /usr/local/sbin/lsm-system-info
sudo install -m 0755 lsm-apt-refresh.sh  /usr/local/sbin/lsm-apt-refresh
sudo install -m 0755 lsm-apt-upgrade.sh  /usr/local/sbin/lsm-apt-upgrade
sudo install -m 0755 lsm-reboot.sh       /usr/local/sbin/lsm-reboot

sudo install -m 0440 -o root -g root sudoers.example /etc/sudoers.d/lsm
sudo visudo -c
```

Confira o que o usuário pode executar:

```bash
sudo -l -U servermanager
```

O sudoers deve listar apenas caminhos fixos, sem curingas:

```text
/usr/local/sbin/lsm-system-info
/usr/local/sbin/lsm-apt-refresh
/usr/local/sbin/lsm-apt-upgrade --confirmed
/usr/local/sbin/lsm-reboot --confirmed
```

> Se você instalou o LSM antes da Fase 6, reinstale o `sudoers.example` e os scripts `lsm-apt-upgrade.sh`/`lsm-reboot.sh`: o backend agora executa esses comandos com `--confirmed`. Sem isso, o `sudo -n` é negado.

O backend chama esses caminhos com `sudo -n`, sem aceitar argumentos livres do usuário.

---

## 10. Troubleshooting

| Mensagem / sintoma | Causa provável | Correção |
| --- | --- | --- |
| `Chave privada não encontrada` | arquivo fora de `SSH_KEY_DIR`, nome errado ou volume não montado no container | confira `SSH_KEY_DIR`, o nome em `privateKeyRef` e o mount do volume |
| `Cannot parse privateKey: Malformed OpenSSH private key` | chave em formato antigo/PEM, arquivo trocado ou chave com passphrase | gere Ed25519 OpenSSH sem passphrase; confira o conteúdo do arquivo |
| `Fingerprint do servidor não confere` | host reinstalado, chave do host rotacionada ou fingerprint digitado errado | confirme por console e atualize a identidade |
| `connect ECONNREFUSED` | SSH parado, porta errada ou firewall | valide `systemctl status ssh`, porta e regras de rede/VPN |
| `Timed out while waiting for handshake` | VPN, firewall ou host inacessível | teste `nc -vz host 22` a partir do backend |
| `All configured authentication methods failed` | chave pública ausente, usuário errado ou permissões | confira `authorized_keys`, dono e modos |
| `Permission denied (publickey)` | permissões do home/.ssh ou `AllowUsers` | `chmod 700 ~/.ssh`, `chmod 600 authorized_keys`, revise `sshd_config` |
| `sudo: a password is required` | sudoers não cobre o caminho executado ou falta `NOPASSWD` | compare o caminho do script com `/etc/sudoers.d/lsm`, incluindo `--confirmed` em upgrade/reboot |
| `unknown setting: 'requiretty'` no `visudo` | compilação do sudo sem suporte à opção | remova a linha `Defaults:... !requiretty`; o padrão do Ubuntu já permite sem TTY |
| `Comando SSH não autorizado` | comando fora da whitelist | use apenas os comandos definidos em `backend/src/ssh/ssh.commands.ts` |

### 10.1. Diagnóstico de `Fingerprint do servidor não confere`

Esse erro significa que o valor salvo em `publicKeyFingerprint` não é igual ao fingerprint da chave de host que o servidor apresenta na porta e no algoritmo negociados.

Descubra o fingerprint **real** exatamente como o SSH o apresenta:

```bash
# mostra o algoritmo e o fingerprint da chave de host efetivamente negociada
ssh -vv -o FingerprintHash=sha256 -p 22 servermanager@10.0.0.10 exit 2>&1 \
  | grep -i "Server host key"
```

Exemplo de saída:

```text
debug1: Server host key: ssh-ed25519 SHA256:AbCdEf...123456
```

Ou liste todas as chaves de host do servidor:

```bash
ssh-keyscan -p 22 10.0.0.10 2>/dev/null | ssh-keygen -lf -
```

Saída típica:

```text
256 SHA256:ed25519... 10.0.0.10 (ED25519)
3072 SHA256:rsa...    10.0.0.10 (RSA)
256 SHA256:ecdsa...   10.0.0.10 (ECDSA)
```

Compare com o valor salvo no LSM:

```bash
curl -b /tmp/lsm.cookies http://localhost:3000/api/v1/ssh-identities
```

Causas mais comuns:

| Causa | Como confirmar |
| --- | --- |
| Fingerprint de outro tipo de chave (RSA em vez de ED25519) | use a linha do algoritmo que aparece em `Server host key` |
| Fingerprint da **chave do cliente** em vez da chave do host | `ssh-keygen -lf backend/secrets/ssh/prod-web-01.pub` não é o valor correto |
| Texto extra copiado (`256`, comentário, `(ED25519)`) | salve apenas o token `SHA256:...` |
| Host/porta diferentes (NAT, load balancer, outra máquina) | confirme `address` e `sshPort` do servidor no LSM |
| Host reinstalado ou chave de host rotacionada | o fingerprint realmente mudou; atualize o cadastro |

Correção pela interface: **Configurações → Identidades SSH → Editar**, ajuste o fingerprint e salve.

Ou pela API:

```bash
curl -b /tmp/lsm.cookies -X PATCH \
  -H 'Content-Type: application/json' \
  -d '{"publicKeyFingerprint":"SHA256:VALOR_CORRETO"}' \
  http://localhost:3000/api/v1/ssh-identities/ID_DA_IDENTIDADE
```

Depois teste novamente a conexão do servidor.

> O fingerprint correto é o da **chave de host** (`/etc/ssh/ssh_host_*_key.pub`), não o da chave privada usada pelo LSM.


### Verificações rápidas no servidor

```bash
# permissões
namei -l /home/servermanager/.ssh/authorized_keys

# autenticação por chave habilitada
sudo sshd -T | grep -E 'pubkeyauthentication|passwordauthentication|permitrootlogin'

# log do SSH (Ubuntu)
sudo journalctl -u ssh -n 50 --no-pager
```

No backend, os logs do job mostram o erro retornado pelo SSH:

```bash
# desenvolvimento
npm run dev:backend

# consulte o job pela API
curl -b /tmp/lsm.cookies http://localhost:3000/api/v1/jobs/ID_DO_JOB
```

---

## 11. Rotação de chave

### 11.1. Trocar apenas a chave privada (host e fingerprint iguais)

1. Gere um novo par.
2. Adicione a nova chave pública ao `authorized_keys` do servidor.
3. Substitua o conteúdo de `backend/secrets/ssh/<privateKeyRef>` pela nova chave privada.
4. Teste a conexão.
5. Remova a chave antiga do `authorized_keys`.

Não é necessário alterar a identidade no banco: o caminho e o fingerprint do host continuam os mesmos.

### 11.2. Host reinstalado ou chave do host trocada

O fingerprint muda. O fluxo atual é:

1. Confirme o novo fingerprint por console.
2. Edite a identidade em **Configurações → Identidades SSH → Editar** e informe o novo fingerprint.
3. Teste a conexão.
4. Se preferir manter histórico separado, crie uma nova identidade e atualize o servidor com o novo `identityId`.

Pela API:

```bash
curl -b /tmp/lsm.cookies -X PATCH \
  -H 'Content-Type: application/json' \
  -d '{"publicKeyFingerprint":"SHA256:NOVO_VALOR"}' \
  http://localhost:3000/api/v1/ssh-identities/ID_DA_IDENTIDADE
```

### 11.3. Excluir uma identidade

A exclusão é bloqueada enquanto houver servidores usando a identidade. Reatribua os servidores para outra identidade antes:

```bash
curl -b /tmp/lsm.cookies -X PATCH \
  -H 'Content-Type: application/json' \
  -d '{"identityId":"OUTRA_IDENTIDADE"}' \
  http://localhost:3000/api/v1/servers/ID_DO_SERVIDOR

curl -b /tmp/lsm.cookies -X DELETE \
  http://localhost:3000/api/v1/ssh-identities/ID_DA_IDENTIDADE
```

Pela interface: **Configurações → Identidades SSH → Excluir**.

---

## 12. Checklist de segurança

- [ ] Usuário dedicado, sem login por senha.
- [ ] `PermitRootLogin no`.
- [ ] Chave Ed25519 exclusiva do LSM (não pessoal).
- [ ] Chave privada com `chmod 600` e diretório `700`.
- [ ] `backend/secrets/ssh` fora do Git e com backup seguro.
- [ ] Fingerprint do host confirmado por canal independente.
- [ ] Sudo restrito a scripts com caminho fixo.
- [ ] Uma identidade por ambiente/grupo.
- [ ] Rotação após desligamento de pessoa com acesso ou suspeita de vazamento.
- [ ] Auditoria revisada em **Auditoria** no LSM.

---

## 13. Referências no repositório

- `backend/src/ssh/ssh.service.ts` — conexão, timeouts e validação de fingerprint.
- `backend/src/ssh/ssh.commands.ts` — whitelist de comandos.
- `backend/src/ssh-identities/` — cadastro e validação de identidades.
- `backend/secrets/ssh/` — diretório local das chaves (ignorado pelo Git).
- `deploy/scripts/` — scripts remotos e `sudoers.example`.
- `docs/especificacao.md` — requisitos de segurança.
