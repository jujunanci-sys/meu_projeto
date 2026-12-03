# Ideias — design

## Para quê
Capturar uma ideia na hora em que ela aparece, falando no iPhone, e ter
ela guardada para consultar depois. Sem notificações: só guardar.

## Objetivos
- Abrir o app e gravar em um toque; a fala vira texto em português.
- A ideia é salva sozinha, com data e hora.
- Lista das ideias (mais novas primeiro), com busca, edição e exclusão.

## Fora do escopo
- Notificações ou lembretes com hora marcada.
- Servidor, conta, sincronização entre aparelhos, transcrição paga.
- Guardar o áudio (no iPhone o navegador não grava e transcreve ao mesmo tempo).

## Seria um fracasso se
- Demorar ou exigir vários toques para começar a gravar.
- Perder ideias já salvas.

## Abordagens consideradas
1. **Página única instalável (escolhida)**: reconhecimento de voz do próprio
   Safari, dados no aparelho. Grátis, sem conta, mesmo formato do app Lugares.
2. Gravar áudio e transcrever com serviço pago (Whisper): melhor transcrição,
   mas exige chave paga e servidor; não cabe no GitHub Pages.
3. App nativo de loja: exagero e custo de publicação.

## Como fica
- Pasta `ideias/` no repositório (index.html, manifest, ícones, sw.js),
  publicada no GitHub Pages ao lado de `lugares/`, mesmo visual do Lugares.
- Botão grande "Gravar": usa `webkitSpeechRecognition` em pt-BR, mostra o
  texto aparecendo enquanto você fala; ao parar, a ideia é salva e fica
  aberta para corrigir alguma palavra.
- Reserva (decisão do Claude): se o reconhecimento de voz não funcionar
  (o Safari às vezes bloqueia dentro do app instalado), abre uma caixa de
  texto onde o microfone do próprio teclado do iPhone faz o ditado.
- Dados guardados no aparelho (localStorage).
- Decisão do Claude: botões "Exportar" e "Importar" um arquivo de cópia,
  porque os dados só existem no celular.

## Fica para quem constrói
Detalhes de layout, textos dos botões, ícone.
