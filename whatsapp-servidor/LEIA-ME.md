# WhatsApp da Esteira: n8n + Evolution no PC da loja

Sem Docker e sem VPS. Dois programas Node.js rodam num PC da loja que fique ligado.
O PM2 os mantém vivos e os religa quando o Windows inicia.

```
Esteira (vários PCs) ──► Supabase ◄── n8n ◄─► Evolution ◄─► WhatsApp (chip da empresa)
                                     └──── PC da loja ────┘
```

- **Nada fica exposto na internet:** n8n e Evolution escutam só em `127.0.0.1`.
- **Os apps da Esteira não falam com este PC.** Eles gravam e leem no Supabase; o n8n busca as mensagens pendentes a cada 20 s.
- **Se o PC desligar, nada se perde.** Os avisos esperam na fila e saem quando ele voltar. Na tela WhatsApp da Esteira aparece "Servidor do WhatsApp desligado".
- **Memória:** com tudo rodando, cerca de 500–700 MB de RAM e uns 1,5 GB de disco.

## Antes de começar

- **Chip dedicado da empresa.** O Evolution usa o WhatsApp Web, que não é oficial. Não use um número pessoal: se o WhatsApp bloquear, perde-se o número.
- **Celular do chip ligado e com internet.**
- **Node.js 24 LTS e Git for Windows** instalados.
- **3 GB livres no C:**.
- **Migration aplicada:** a `20261109120000_whatsapp.sql` já tem que estar no Supabase de produção.

## Instalação (uma vez)

1. **Crie o `.env`.** No PowerShell, nesta pasta:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\instalar.ps1
   ```
   Na primeira vez ele cria o arquivo `.env` e para.
2. **Preencha o `.env`:**
   - `SUPABASE_SERVICE_KEY`: em Supabase → Project Settings → API → `service_role`. Ela só fica neste PC.
   - `EVOLUTION_DATABASE_URL`: em Supabase → Project Settings → Database → Connection string → **Session pooler**. Troque `[SENHA]` e mantenha `?schema=evolution` no fim.
   - `EVOLUTION_API_KEY`: invente uma senha longa (por exemplo, 40 letras e números).
3. **Rode o `instalar.ps1` de novo.** Ele:
   - instala n8n e PM2;
   - baixa e compila o Evolution;
   - cria as tabelas do Evolution no schema `evolution` do Supabase;
   - sobe tudo;
   - agenda para iniciar junto com o Windows.
4. **Importe os workflows no n8n:**
   1. Abra http://127.0.0.1:5678 e crie o login do n8n.
   2. Menu → **Import from file**: importe os 3 arquivos da pasta `workflows`.
   3. Em cada um, clique em **Active**.
5. **Conecte o chip:**
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\conectar.ps1
   ```
   Abre o QR Code. No celular do chip: WhatsApp → Aparelhos conectados → Conectar um aparelho.
6. **Confira:** em até 1 minuto, a tela **WhatsApp** da Esteira mostra "WhatsApp conectado".

**Login automático do Windows:** os serviços sobem quando o usuário entra. Se o PC reiniciar sozinho (atualização do Windows), deixe o login automático ligado, ou entre no usuário logo depois.

## Como funciona

- **Aviso de prazo:** quando o repasse registra a proposta, o banco cria o aviso para o WhatsApp do lojista. A data de liberação é a emissão + 6 dias.
- **Lojista sem WhatsApp:** o aviso fica "Lojista sem WhatsApp". Cadastre o número em Lojistas e use **Reenviar aviso** no detalhe da demanda.
- **Falha de envio:** tenta 3 vezes; depois fica "Não foi enviada", com o motivo.
- **Respostas dos lojistas** aparecem na tela WhatsApp da Esteira, com contador de não lidas.
- **Mensagens digitadas direto no celular do chip** também aparecem, como enviadas.
- **Fotos e áudios** aparecem como `[imagem]` ou `[áudio]`, com a legenda. Para ver o arquivo, use o celular.

## Comandos úteis (nesta pasta)

| O quê | Comando |
|---|---|
| Ver se está rodando | `node_modules\.bin\pm2 status` |
| Ver erros | `node_modules\.bin\pm2 logs --lines 50` |
| Reiniciar tudo | `node_modules\.bin\pm2 restart all` |
| Reconectar o chip | `.\conectar.ps1` |

**Mudou o código de um workflow** (em `gerar-workflows.mjs`)?
1. Rode `node gerar-workflows.mjs`.
2. Importe o arquivo de novo no n8n.
3. Desative a versão antiga.

## Trocar de PC

1. Copie esta pasta, sem `node_modules`, `evolution-api` e `dados-n8n`, junto com o `.env`.
2. Rode o `instalar.ps1`.
3. Importe os workflows.
4. Leia o QR Code de novo.

Desligue o PC antigo antes: **um chip só pode estar em um servidor por vez.**
