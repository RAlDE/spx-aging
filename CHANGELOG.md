# CHANGELOG — SPX AGING

## Módulo 0.1.2 — 16/12/2026

- Ordenação por aging decrescente (mais dias/horas/minutos primeiro) em tabela e cópia TSV, independentemente da ordem colada.
- Ordenação numérica por timestamp do primeiro Single. Indisponíveis no final e empates mantêm ordem original.
- Renderização DOM reordenada só ao fim da pesquisa para evitar custo em lotes de até 2.000 BRs. Cópia sempre ordenada, mesmo durante consulta parcial.
- 55 testes locais passaram; **ordenação decrescente validada pelo operador no SPX real em 16/12/2026** (confirmação: “deu boa meu rei”). Os demais fluxos não foram revalidados nessa confirmação. Loader e ícone AG intocados (1.0.1).

## 0.1.1 / Loader 1.0.1 — 16/12/2026

- Primeiro Single Return reconhecido pelo status de retorno ou mensagem comprovada, sem contar Missing, Mass ou outro Hub.
- Se BR possuir histórico normal e Return, usa primeiro Return do mesmo Hub; mostra indicador `Concluído · Retorno`.
- Ícone AG adicionado ao carregador nas dimensões 16/48/128 pixels; atualização local da pasta necessária.
- 43 testes locais passaram; validação SPX real pendente.

## Módulo 0.1.0 — 16/12/2026
- Pesquisa em lote para até 2000 BRs únicos; primeiro LMHub_Recebido Single da estação.
- Aging em dias, horas, minutos; cidade explícita opcional; cópia TSV.
- Caixa preta/laranja móvel; parar, filtrar, ocultar e reabrir.
- GET tracking_info e trade_info; sem cookies diretos, POST ou alteração de pedidos.
- 29 testes locais aprovados. Validação SPX real pendente.

## Loader 1.0.0 — 16/12/2026
- Atualiza via GitHub, sem ZIP para cada nova versão de módulo.
- Busca catalog.json e module.js fixados em SHA único do último commit main.
- Executa sob clique do usuário dentro do SPX, com permissão de scripts de usuário.
- Mostra F5 quando encontra código novo com caixa anterior aberta.
