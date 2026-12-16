# CHANGELOG — SPX AGING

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
