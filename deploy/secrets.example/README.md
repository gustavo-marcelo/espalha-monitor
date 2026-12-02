# Segredos de produção

Crie o diretório `secrets/` na raiz do repositório (ele é ignorado pelo Git) com:

```bash
mkdir -p secrets
openssl rand -hex 32 > secrets/postgres_password
openssl rand -hex 48 > secrets/jwt_secret
chmod 600 secrets/postgres_password secrets/jwt_secret
```

Depois copie as chaves SSH usadas pelo LSM para `secrets/ssh/`:

```bash
mkdir -p secrets/ssh
cp /caminho/prod-web-01 secrets/ssh/
chmod 700 secrets/ssh
chmod 600 secrets/ssh/*
```

Os arquivos esperados pelo `docker-compose.prod.yml` são:

- `secrets/postgres_password`
- `secrets/jwt_secret`
- `secrets/ssh/<chave-privada>`

Não versione esses arquivos. O `.gitignore` já ignora `secrets/`.
