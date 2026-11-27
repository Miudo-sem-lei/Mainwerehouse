# COS Analytics · FY 2027

Aplicação web local para importação separada de ficheiros Excel e reconciliação de stock/consumo por **Filial / Armazém**, **Família** e **SKU**.

## Estrutura

- `index.html` — página inicial **SOP Details**, organizada por armazém e família.
- `import.html` — download dos quatro modelos e importação individual de Open Balance, Receipts, Close Balance e Sales.
- `dashboard.html` — KPIs, comparação COS Qty vs Sales, variação por família e resumo.
- `details.html` — reconciliação detalhada por armazém/família/SKU e exportação Excel.
- `css/style.css` — estilos partilhados.
- `js/core.js` — leitura Excel, validação, armazenamento, cálculo, modelos e exportação.
- `js/import.js`, `js/home.js`, `js/dashboard.js`, `js/details.js` — lógica específica de cada página.
- `templates/` — quatro modelos Excel prontos a preencher.

## Como executar no Windows

1. Extrai o ZIP para uma pasta.
2. Abre a pasta no VS Code.
3. Inicia a extensão **Live Server** no ficheiro `index.html`.
4. Alternativamente, abre o terminal nessa pasta e executa:

   ```bash
   python -m http.server 8000
   ```

5. Abre `http://localhost:8000` no Chrome ou Edge.

A aplicação usa SheetJS e Chart.js a partir de CDNs, por isso a primeira utilização precisa de ligação à Internet. Os dados importados e os resultados ficam guardados no IndexedDB do navegador e não são enviados para um servidor.

## Fluxo operacional

1. Abre **Importar**.
2. Descarrega os modelos Excel; cada um tem uma folha de dados e uma folha de instruções.
3. Preenche os modelos sem alterar os nomes dos cabeçalhos.
4. Carrega cada ficheiro separadamente, pela ordem: Open Balance → Receipts → Close Balance → Sales.
5. Depois de os quatro ficheiros estarem válidos, seleciona **Processar COS**.
6. Consulta o Dashboard, a página SOP Details ou Detalhes.

Cada importação substitui apenas os dados desse tipo. Ao substituir qualquer ficheiro, o resultado processado anterior é invalidado e será necessário processar novamente.

## Estrutura de dados reconhecida

Os cabeçalhos são identificados automaticamente; não existe mapeamento manual de colunas.

| Ficheiro | Campos obrigatórios reconhecidos | Campos adicionais |
|---|---|---|
| Open Balance | `Artigo`, `Armazém`, `Stock` | `Descrição`, `Família` |
| Receipts | `Artigo`, `Armazém`, `Qtd. Mov.` | `Data`, `Família`, `Descrição` |
| Close Balance | `Artigo`, `Armazém`, `Stock` | `Descrição`, `Família` |
| Sales | `Cod` (ou `Artigo`), `Arm.` (ou `Armazém`), `Quantidade` | `Data`, `Familia`, `Artigo` (descrição) |

O sistema também reconhece as variantes com acentos e nomes equivalentes como `Armazem`, `Arm`, `Família`, `Qtd`, `Código` e `Descrição`.

## Fórmulas replicadas da folha `COS` do ficheiro SOP FY 2027

A análise da folha `COS` mostra estes cálculos e fontes:

- `Opening Stock` — lookup do pivot de `OPEN BALL` (Artigo → soma de Stock).
- `Receipts` — lookup do pivot de `RECIPIENTS` (Artigo → soma de Qtd. Mov.).
- `Sales` do período — lookup do pivot de `SALES` (Artigo → soma de Quantidade).
- `Theoretical C/S` — `Opening Stock + Receipts - Sales`.
- `Actual C/S` — lookup do pivot de `CLOSE BALL` (Artigo → soma de Stock).
- `Var` — `Actual C/S - Theoretical C/S`.
- `Ave Last 6 Months` — no pivot da folha `sales (2)`, o campo `Field1` é calculado como `Quantidade/6` e somado para os meses selecionados. A aplicação reproduz essa lógica para os seis meses-calendário até à data mais recente encontrada no ficheiro Sales: `soma das quantidades dos seis meses / 6`.
- `Cover` — na folha original: `IFERROR((Actual C/S + To be Received) / Ave Last 6 Months, 0)`.

Também são disponibilizados dois indicadores de reconciliação de Cost of Sales:

- `COS Qty` — `Opening Stock + Receipts - Actual C/S`.
- `COS vs Sales` — `COS Qty - Sales`.

**Limitação deliberada do fluxo de quatro ficheiros:** a folha original `to be received` é uma quinta origem, mas não faz parte do fluxo solicitado. Por isso, nesta versão `To be Received` é considerado `0` e o `Cover` é calculado como `Actual C/S / Ave Last 6 Months`. A média de seis meses só fica representativa quando o ficheiro Sales contém esses seis meses.

## Agrupamento por filial

Na folha `COS`, a coluna `Source` representa origem/fonte (por exemplo, RSA/MOZ), não filial. Os ficheiros de detalhe fornecem `Armazém` ou `Arm.`; nesta aplicação esse campo é usado como agrupador de **Filial / Armazém**. Open Balance e Close Balance não têm Família na estrutura original, pelo que a aplicação obtém a família do Sales/Receipts; se não existir, usa o prefixo do SKU como categoria provisória.

## Exportação

A exportação em Detalhes cria `COS_Analytics_FY2027_Resultados.xlsx`, com as folhas `COS Details` e `Resumo`. As fórmulas H, J, K, L e O são gravadas como fórmulas Excel (`Theoretical C/S`, `Var`, `COS Qty`, `COS vs Sales` e `Cover`) e os valores calculados ficam também disponíveis como valores em cache.
