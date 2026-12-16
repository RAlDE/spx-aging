## Validação do operador — SPX AGING 0.1.2

- Em 16/12/2026, após publicação da ordenação decrescente, o usuário confirmou expressamente **“deu boa meu rei”**. Essa validação real se refere à ordenação do aging na experiência operacional da extensão (maior para menor), objetivo do último ajuste.
- Não confundir essa confirmação pontual com auditoria completa do endpoint de cidade, todas as variantes de Single/Return, todos os limites de 2.000 BRs ou atualização de carregador/ícone em vários PCs; esses itens não foram comprovados nesta mensagem.
- Referência: módulo **0.1.2**, carregador **1.0.1**, **55 testes locais** anteriores, código preservado. Confirmado pelo operador no SPX real; registrado apenas na documentação, sem alteração de versão ou implementação.

## UPDATE 16/12/2026 — SPX AGING 0.1.2, aging decrescente na tela e na cópia

- Pedido do usuário: após colar e pesquisar vários BRs, ordenar as idades no Hub do maior aging para o menor (`2d > 1d > 1h`), **também no conteúdo copiado para planilha**.
- Regra implementada em `sortByAging(rows, nowMs)` no core: ordenar por timestamp válido do primeiro Single ascendente (mais antigo primeiro), sem converter/ordenar texto formatado; futuro/sem timestamp no fim; empates e sem resultado estáveis na ordem original. Não mutar `state.rows` nem perder vínculo BR/cidade.
- No painel: ordenar as linhas físicas DOM **uma vez ao concluir/parar pesquisa**, evitando milhares de reorganizações em lote. Cópia TSV ordena diretamente pelo helper, incluindo resultados parciais; segue **BR, Aging, Cidade**, sem cabeçalho.
- Módulo **0.1.2** no catálogo e no combinado `modules/aging/module.js`; loader **1.0.1** e ícones AG sem alterações. Atualização remota via GitHub, recarregar aba SPX para pegar novo script. Não modificar extensões vizinhas.
- 55 verificações locais aprovadas (43 anteriores + 12 novas). Validação real SPX pendente.

## ATUALIZAÇÃO 16/12/2026 — v0.1.1, Return Single e ícone AG

- **Nova evidência:** no rastreio de um BR Return há `Retorno_Recebido_LMHub` + `Single` em 13/12/2026 às **04:15:24**, com mensagem `Pedido em devolução`. `Missing` e atribuições posteriores não devem alterar a idade.
- **Regra:** primeiro `LMHub_Recebido Single` para normal; para BR com retorno Single na mesma estação, primeiro `Retorno_Recebido_LMHub Single`, ignorando Single Forward antigo e recebimentos Return posteriores. API pode vir com status 10 + `Pedido em devolução` + `tags:['Single']`; status 10 isolado é insuficiente. Exigir station_id configurado e carimbo válido.
- **Painel:** mostra `Concluído · Retorno` quando usa Single Return, sem alterar cidade/cópia/consulta. Sem escrita, cookies ou novos endpoints.
- **Ícone AG:** implementado no Loader 1.0.1, arquivos PNG em extension/. Uma atualização remota do módulo não altera ícones do carregador já instalado; atualizar a pasta local e recarregar Chrome.
- **43 testes locais aprovados** (29 existentes atualizados e 14 novos). **Ainda requer validação real SPX.** Somente spx-aging alterado, nenhum outro repositório.

## ÍCONE AG — IMPLEMENTADO NO LOADER 1.0.1 (HISTÓRICO DA SOLICITAÇÃO)

- **Solicitação do usuário:** na próxima atualização do SPX AGING, substituir o ícone atual do Chrome/Edge por um ícone simples com as letras **AG** (usar maiúsculas como padrão, alto contraste e legível em 16/48/128 px).
- **Momento:** adicionar na próxima atualização, sem criar uma versão de funcionalidade agora apenas por isso.
- **Implementação:** gerar os arquivos de ícone (PNG nos tamanhos Chrome/Edge) dentro de `extension/`, configurar `icons` e `action.default_icon` em `extension/manifest.json`. Preservar consulta, cálculo de aging, interface, catálogo e demais extensões.
- **Atenção:** o ícone é parte do **loader instalado localmente**; atualizar apenas `modules/aging/module.js` via GitHub NÃO altera o ícone no Chrome. A próxima distribuição do loader deve incluir os arquivos e manifesto atualizados; orientar substituir/recarregar a pasta da extensão no Chrome/Edge.
- **Estado:** implementado no Loader 1.0.1, com PNG 16/48/128 e manifest; atualização local necessária.

# PROJECT_CONTEXT — SPX AGING v0.1.0

**Novo projeto:** RAlDE/spx-aging (repositório criado em 16/12/2026). Independente de SPX-DV, SPX-OnHold, SPX-CIDADES, SPX-TO, SPX-SKU e demais extensões. Não alterar nenhum desses.

**Pedido do usuário em 16/12/2026:** pesquisa em lote de vários BRs. Para cada BR, o aging deve partir do primeiro evento `LMHub_Recebido` com marcador `Single` no hub, ignorando outro recebimento mais tarde no mesmo dia. Exibir a idade em **dias e horas** (o piloto também mostra minutos), **cidade quando possível**, com layout preto/cabeçalho laranja/caixa móvel e cópia para planilha.

**Evidência primária:** screenshot em 16/12/2026: `LMHub_Recebido Single` às **09:23:34** seguido de outro `LMHub_Recebido Single` às **13:55:30**. Usar o das 09:23:34. Status codificado da API **não foi fornecido na imagem**, por isso não inventar status numérico. Fonte de consulta a validar: `tracking_info`, cuja estrutura de `timestamp`, `message`, `station_id`, `station_name` e `tags:["Single"]` já é conhecida de outras investigações RAlDE. Há status 10 e Single no fluxo Return, mas ele pode ser `Retorno_Recebido_LMHub`: a lógica distingue por mensagem/nome, não pelo código 10 isoladamente.

**Conceito operacional da primeira versão:** procurar o primeiro recebimento do tipo Single em todo o histórico disponível do **LM Hub selecionado** (padrão station_id 5459). Se o BR passou por outros hubs ou retornou em outro ciclo, o piloto **não reinicia o aging**: o usuário pediu primeiro recebimento, não o último. Se a intenção futura for aging apenas do ciclo atual, tratar como requisito separado e validar com exemplos, sem mudar silenciosamente.

**Fontes revisadas:** RAlDE/spx-dv PROJECT_CONTEXT/PROJECT_MASTER_CONTEXT e módulo (rastreamento, limites da fonte de recebimento); RAlDE/spx-onhold PROJECT_CONTEXT e módulo (coleta de tracking_info, status e interface preta/laranja); RAlDE/SPX-CIDADES PROJECT_CONTEXT/README e módulo (cidade não é necessariamente obtida diretamente; não inferir cidade do comprador a partir do CEP do vendedor); RAlDE/SPX-TO PROJECT_CONTEXT (lote, interface móvel). Repositórios da conta RAlDE conferidos: spx-dv, spx-onhold, spx-delete-orders, spx-confirm, spx-sku, spx-erros-etiquetagem, SPX-CIDADES, SPX-TO.

**Arquitetura do piloto:** MV3 `manifest.json` + `background.js` (scripting only on user click in SPX) + `aging-core.js` (funções puras) + `aging.js` (painel). Não abre página fora do SPX. GET tracking_info por BR e GET trade_info para cidade opcional. Estação configurável, padrão 5459. Sem cookies diretos, sem POST, sem exportação remota e sem dados de BRs salvos após recarregar.

**Limites:** até 2000 BRs únicos, máximo 4 workers, pequena pausa, sem retry e para em 401/403/429; não contornar limitações do SPX. City: só campos textuais explícitos de buyer/recipient se já forem expostos; não inventar ou geolocalizar comprador. A ausência de campo de cidade não afeta idade.

**Testes locais (16/12/2026):** `node tests/aging-core.test.js`: **29/29 aprovados** — inclui Single primeiro do dia/primeiro de todo o histórico, station_id, exclui Return, ignora Mass, cronologia, fuso, cidade explícita e cópia. `node --check` aprovado em `aging.js`, `aging-core.js`, `background.js`; `manifest.json` validado como JSON. **Pendente:** piloto no SPX real; verificar estrutura exata do evento e cobertura da cidade; validar a versão 0.1.0 no SPX real e manter o carregador remoto pelo Git. Não declarar extensão operacional validada antes da confirmação do usuário.
## Publicação inicial — GitHub em 16/12/2026

Novo repositório RAlDE/spx-aging. Loader v1.0.0 em extension/ e módulo v0.1.0 em modules/aging/module.js; catálogo e módulo são baixados fixados no mesmo SHA de commit. Clicar no AGING abre a caixa dentro de qualquer página SPX; o carregador usa a API oficial chrome.userScripts, que requer Permitir scripts de usuário. A implementação mantém os GET existentes do piloto e os testes locais de seleção de primeiro Single. Sem mudanças em outros repositórios. Teste real no navegador SPX ainda pendente.
