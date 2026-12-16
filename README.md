# SPX AGING — Módulo 0.1.1 / Loader 1.0.1

Pesquisa de BRs em lote para calcular a idade desde o primeiro recebimento LMHub_Recebido com marcador Single no Hub escolhido, sem reiniciar o aging em recebimentos posteriores. Projeto independente de SPX-DV, SPX OnHold e demais extensões.

## Instalação única no Chrome ou Edge

1. Clone o repositório https://github.com/RAlDE/spx-aging no PC (pode usar GitHub Desktop).
2. Abra chrome://extensions ou edge://extensions e ative Modo do desenvolvedor.
3. Clique em Carregar sem compactação e selecione especificamente a pasta extension, que contém manifest.json.
4. Nos detalhes da extensão, habilite Permitir scripts de usuário (Chrome 138+).
5. Abra o SPX autenticado, clique no ícone AGING, cole BRs e clique Pesquisar aging.

O Loader verifica a última revisão do GitHub a cada clique, baixa catalog.json e modules/aging/module.js fixados no mesmo SHA e injeta o módulo na aba SPX. **Para atualizar o módulo nas próximas versões não é necessário baixar ZIP ou reinstalar a extensão.** Se o módulo mudar enquanto houver um painel anterior, o ícone exibirá F5: copie os resultados antes de recarregar a aba. Apenas alterações no loader podem exigir atualizar a pasta instalada.

## Regras do cálculo

- Considerar o primeiro evento LMHub_Recebido normal com tag Single de todo o histórico disponível do station_id configurado (padrão 5459, Itajaí/Espinheiros).
- Não confundir recebimentos em Return com recebimentos normais; código numérico 10 isolado não é suficiente.
- Ignorar o segundo Single do dia e quaisquer Single posteriores, mesmo no dia seguinte.
- Mostrar referência com data e hora no fuso America/Sao_Paulo e aging em dias, horas e minutos, atualizado a cada minuto.
- Cidade é opcional. Buscar apenas campo textual explícito do comprador/destinatário já disponível no GET trade_info; sem cidade confiável, mostrar traço.
- Pesquisa até 2.000 BRs, deduplicação, ordem de entrada, 4 consultas concorrentes, pausa entre BRs e botão Parar.
- Copiar BR, Aging e Cidade sem cabeçalhos, separados por tabulação. Nenhum pedido é alterado.

## Endpoints e limites

GET /api/fleet_order/order/detail/tracking_info?shipment_id=BR...
GET /api/fleet_order/order/detail/trade_info?shipment_id=BR... (somente cidade opcional)

Não faz POST, não modifica cookies, não persiste dados de BRs, não envia dados do SPX ao GitHub, não tenta obter informações bloqueadas. HTTP 401, 403 e 429 interrompem a fila, sem retry automático. Os volumes precisam estar autorizados pelas regras operacionais da SPX.

## Estado de validação

Em 16/12/2026, 29/29 testes locais das regras do core foram aprovados (primeiro Single, hub, Return, Mass, cronologia, fuso, cidade explícita e cópia). A extensão ainda não foi validada no SPX real. A captura do usuário confirma os horários 09:23:34 e 13:55:30; o primeiro é o marco correto. O status numérico exato do evento não foi fornecido e não foi inventado.

## Estrutura do repositório

- extension/ — carregador MV3 a instalar uma vez.
- catalog.json — versão remota.
- modules/aging/module.js — core+painel, módulo executável.
- src/aging-core.js e src/aging.js — fontes separadas para desenvolvimento.
- tests/aging-core.test.js — testes reexecutáveis.
- PROJECT_CONTEXT.md e CHANGELOG.md — decisões e registro das alterações.

Antes de qualquer mudança, conferir o handoff PROJECT_CONTEXT.md, as versões em catalog.json, módulo e os demais projetos relacionados.

## Novidade 0.1.1: Return e ícone AG

- Aceita o primeiro `Retorno_Recebido_LMHub · Single` de um BR de retorno no Hub escolhido, sem usar recebimentos posteriores. Exemplo da captura: 13/12/2026 às 04:15:24.
- Se houver um Single Forward antigo e um Single Return no mesmo BR, prioriza o primeiro Return para calcular a idade desse fluxo. Se não houver Return Single, preserva a regra Forward existente.
- Somente código 10 não identifica o evento: exigir também `Pedido em devolução` ou estado de retorno explícito, tag Single e station_id correto.
- Mostra `Concluído · Retorno` no painel. Cidade, lotes, cópia e endpoints não mudaram.
- O Loader 1.0.1 inclui ícone `AG` (16/48/128 pixels). Para refletir o ícone no Chrome, substitua os arquivos locais da pasta extension e recarregue a extensão em `chrome://extensions`; o módulo segue atualizado remotamente.
- Foram adicionados 14 testes de Return aos 29 testes anteriores (43 no total); validação real no SPX ainda pendente.

## 0.1.2 — maior aging primeiro

A tabela do resultado e o botão **Copiar BR + Aging + Cidade** agora ordenam do **mais antigo ao mais novo** (ex.: 2d, 1d, 1h), independentemente da ordem em que os BRs foram colados. A ordenação usa o timestamp original do primeiro Single, não o texto formatado. Sem data, erros e pendentes ficam no fim, mantendo sua ordem de entrada. Em empates, mantém a ordem colada. A exibição é reordenada ao fim da pesquisa para preservar o desempenho com lotes grandes; a cópia é ordenada mesmo durante pesquisa parcial. Nenhuma mudança no endpoint, deduplicação, seleção de Single, cálculo de Return, cidade ou ícone AG. Módulo 0.1.2, Loader permanece 1.0.1; **não precisa baixar novo ZIP para atualizar o módulo**: recarregue a página SPX após a próxima verificação do GitHub.
