# Painel de Louvores

PWA das escalas de louvores da igreja: cultos da semana segmentados por conjunto
(Adolescentes, Jovens, Novos Convertidos, Irmãs, Crianças e Momento de Louvor),
com tom, link do YouTube e cifra do Cifra Club de cada louvor.

## Como funciona

- **Escalas por semana/data**: os louvores de uma semana não se repetem na
  seguinte; cada semana nova começa vazia (com opção de copiar a anterior).
- **Cultos regulares**: segunda, quarta, sexta e domingo. Sábado só quando
  marcado como Santa Ceia. Cultos especiais (ex.: Culto da Virada) podem ser
  criados com nome e data.
- **Próximo culto** em destaque ao abrir o app.
- **Notificações push** (Web Push/VAPID): a equipe ativa no aparelho e recebe
  aviso quando a escala é atualizada.
- **Edição protegida por PIN** (`EDIT_PIN`): leitura é pública para a equipe,
  alterações e o aviso para todos exigem o PIN.

## Arquitetura

- Frontend estático em `public/` (HTML/CSS/JS, sem framework), instalável como
  PWA (manifest + service worker + ícones gerados no build).
- Funções serverless em `api/`:
  - `GET/PUT /api/state` — estado do painel (PUT exige PIN; pode disparar push)
  - `POST/DELETE /api/subscribe` — assinaturas de push
  - `POST /api/notify` — envia push (para todos com PIN, ou teste p/ um aparelho)
  - `GET /api/config` — chave pública VAPID
- Persistência: **Vercel Blob** (store privado), documentos JSON
  `painel/state.json` e `painel/subscriptions.json`. Na primeira leitura o
  estado é semeado com o repertório atual.

## Variáveis de ambiente (Vercel)

| Variável | Descrição |
| --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Criada ao conectar o Blob store ao projeto |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Par de chaves Web Push |
| `VAPID_SUBJECT` | `mailto:` de contato do remetente push |
| `EDIT_PIN` | PIN para editar escalas e avisar a equipe |

## Desenvolvimento

```bash
npm install
npm run build   # gera os ícones PNG em public/
npx vercel dev  # roda frontend + api localmente
```
