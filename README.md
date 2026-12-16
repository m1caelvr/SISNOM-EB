# Mesa de Nominatas

Sistema estático para importar, conferir, diagramar e exportar nominatas de autoridades. A saída contém uma autoridade por página A4 horizontal e é numerada pela posição atual da ficha.

## Executar pelo Live Server

1. Extraia o ZIP e abra a pasta **nominata** no VS Code.
2. Abra **index.html** com **Open with Live Server**.
3. Importe a pré-nominata pela área de seleção ou arraste o PDF. Para iniciar com a lista vazia, use **Cadastrar autoridade manualmente**.

O projeto inclui as bibliotecas, fontes, dados auxiliares do PDF.js e imagens. Pode ser utilizado offline quando servido pelo Live Server. Use um navegador moderno com JavaScript e suporte a módulos, Web Workers e IndexedDB para salvar sessões. Dê preferência a Chrome ou Edge atualizados para a impressão.

## Conferir, editar e exportar

- **Importação** — Selecione a pré-nominata e a nominata de uma vez ou importe cada PDF separadamente. A pré-nominata usa as colunas ORD, POSTO/FUNÇÃO, NOME, INSTITUIÇÃO e CARGO. A nominata pronta usa uma autoridade por página, com os campos Nome, Cargo e Função e o número no rodapé ou indicado como ORD. Os nomes dos arquivos são livres. Marque **Substituir a lista atual ao importar** quando quiser iniciar com os PDFs recém-selecionados.
- **Lista consolidada** — A importação ordena numericamente as fichas pela ORD, independentemente de qual PDF contém o primeiro trecho. Confira o documento de origem nos detalhes de cada ficha. Repetições e lacunas de ORD aparecem como avisos. A exportação reúne todas as fichas em um PDF, com numeração sequencial de acordo com a posição final.
- **Conferência e edição** — Nomes de civis são importados por extenso em peso regular. Clique nas palavras de qualquer ficha para selecionar os destaques que quiser aplicar. A lista admite pesquisa sem considerar acentos, filtro por pendência, arraste e posição numérica. Escolha **Colunas e dados originais** para consultar as células e abrir as páginas de origem. **Restaurar origem** reaplica as regras de importação com os dicionários atuais. **Da origem** copia manualmente os destaques identificados no PDF.
- **Função oriunda da INSTITUIÇÃO** — Verifique o texto e clique em **Confirmar função sugerida** ou corrija o campo. **Revisar em lote** mostra as pendências e as funções alternativas das fichas visíveis antes da confirmação. Com o filtro ligado, apenas as fichas visíveis entram no lote.
- **Prévia e exportação** — Use os controles de página, miniaturas e zoom. O painel final lista os avisos e permite voltar às fichas. Campos vazios, funções sugeridas e avisos de importação ou de ORD pedem uma única confirmação de ciência ao exportar ou imprimir. As fichas são usadas como estão. Problemas que impedem a diagramação completa, como texto cortado ou caracteres ausentes na fonte, exigem ajuste.
- **Exportar PDF** gera um arquivo com texto selecionável e 297 × 210 mm. **Imprimir nominata** usa o CSS de impressão. Na caixa de impressão, selecione A4 horizontal, escala 100%, sem margens e desative cabeçalhos e rodapés se o navegador ou o driver os adicionar. A impressão pela opção **Salvar como PDF** do navegador pode arredondar as dimensões. Para medidas exatas, use **Exportar PDF**.
- **Salvar sessão neste navegador** guarda as fichas e os PDFs de origem em IndexedDB no endereço em que o aplicativo está aberto. A opção começa ativada e respeita a preferência salva no navegador. Desativá-la apaga a cópia salva, mantendo o trabalho em edição na aba atual. As preferências de dicionário são guardadas no armazenamento local do mesmo endereço.

O aplicativo processa os arquivos no navegador. Os PDFs de referência usados nos testes e os dados extraídos ficam fora da distribuição.

## Publicar

### GitHub Pages

Coloque o conteúdo da pasta **nominata** na raiz de um repositório. Em **Settings → Pages**, selecione **Deploy from a branch**, o branch desejado e **/ (root)**. Os recursos usam caminhos relativos e funcionam no subdiretório do projeto. O arquivo **.nojekyll** preserva a distribuição estática. [Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

### Vercel

Importe o repositório e indique a pasta que contém **index.html** como **Root Directory**. Selecione **Other** em **Framework Preset**. Ative **Override** em **Build Command** e deixe o campo vazio. Use `.` se precisar indicar a saída manualmente em **Output Directory**. Nenhuma chave, instalação de pacote ou função de servidor é necessária. [Documentação da Vercel](https://vercel.com/docs/builds/configure-a-build#skip-build-step)

## Manutenção

| Caminho | Responsabilidade |
| --- | --- |
| `js/pdf-reader.js` | Leitura e renderização de origem com PDF.js |
| `js/table.js` | Identificação de cabeçalho, linhas vetoriais, coordenadas, células e continuação de registros |
| `js/individual-pdf.js` e `js/order.js` | Leitura da nominata pronta, ordenação e conferência de números |
| `js/font-analysis.js` | Descritores, nomes, pesos CSS e tabelas OpenType OS/2 e head |
| `js/dictionaries.js` | Dados iniciais de postos e expansões contextuais |
| `js/authorities.js` e `js/validation.js` | Regras de tratamento, função, fragmentos do nome e alertas |
| `js/editor.js`, `js/dictionary-editor.js` e `js/history.js` | Edição, manutenção de dicionários e histórico |
| `js/document-layout.js` | Medidas em pontos, tipografia, cores, imagens, quebra de linha e redução de fonte |
| `js/preview.js` e `js/export.js` | Prévia SVG, miniaturas, PDF vetorial e impressão usando a mesma diagramação |
| `js/storage.js` | Preferências e sessão local |
| `assets/images/brasao-esquerdo.png` e `assets/images/brasao-direito.png` | Brasões extraídos do PDF original com transparência |
| `assets/fonts/` e `assets/vendor/` | Fontes, bibliotecas de navegador e recursos distribuídos localmente |

Os postos podem ser cadastrados na interface para Exército, Marinha, Aeronáutica, Polícia Militar e Corpo de Bombeiros. Use `|` para separar variantes de um posto. Termos marcados como ambíguos geram alertas. Para distribuir padrões novos para todos os usuários, edite `js/dictionaries.js`. Sessões com configurações anteriores podem carregar os padrões novos pelo botão **Carregar padrão**, seguido de **Salvar dicionários**.

Para trocar um brasão, substitua o PNG correspondente e preserve sua proporção. Ajuste seus limites, se necessário, em `js/document-layout.js`. Os exemplos originais contêm subconjuntos de Times New Roman. O pacote usa **Liberation Serif**, equivalente em métricas, para cobrir novos nomes e acentos, e **Open Sans** para a numeração. Para usar Times New Roman, disponha dos arquivos licenciados regular e negrito e troque os nomes dos arquivos em `layout.typefaces`. A mesma configuração vale para as três saídas.

Dependências de navegador incluídas: PDF.js 5.6.205 (build legacy no módulo e no worker), pdf-lib 1.17.1 e @pdf-lib/fontkit 1.1.1. Ao atualizar PDF.js, mantenha módulo, worker, mapas de caracteres e recursos auxiliares da mesma versão. Confirme também a interpretação de operações de desenho e atributos de fonte com os testes de referência.

## Casos que pedem conferência

- PDFs digitalizados sem camada de texto podem ser consultados nas páginas originais. Cadastre as fichas manualmente nesses casos.
- Tabelas sem bordas dependem do cabeçalho e do alinhamento. Em leiautes muito diferentes, células mescladas extensas, páginas sem referência espacial ou texto desenhado como curvas podem exigir ajustes manuais. O aplicativo indica inconsistências de importação e exibe texto recuperado quando não consegue identificar a tabela.
- Repetições de ORD, continuidades sem numeração e fontes com peso inconclusivo precisam de conferência no original. Para militares com posto reconhecido, quando a fonte não revela nenhum trecho em negrito, o sistema sugere destacar os dois primeiros componentes nominais significativos, com as partículas intermediárias.
- Alertas de grafia são conservadores. O editor preserva a grafia da origem. Em conflitos entre POSTO/FUNÇÃO e CARGO, o tratamento prioriza POSTO/FUNÇÃO.
- Textos que excedem a página mesmo com a redução moderada exigem edição antes da exportação. Caracteres ausentes nas fontes também são sinalizados.
- PDFs protegidos aceitam a senha na importação. Após fechar o navegador, reimporte o arquivo protegido para consultar novamente as páginas, pois a senha não é persistida.

## Verificação

Execute `npm test` com Node.js 20 ou mais recente para verificar regras de tratamento, pesos de fonte, edição de negritos, expansões, reconstrução entre páginas com dimensões diferentes e histórico. Node e npm são opcionais e usados apenas neste teste.

A pré-nominata de referência retornou **38 fichas em 4 páginas**, com ORD **14 a 51**. A ORD **46** foi reconstruída entre as páginas 3 e 4. O PDF final e a impressão CSS foram conferidos em navegador Chromium e renderizados para comparação de cabeçalho, tipografia, alinhamento, brasões e posição da numeração com o modelo de referência. Os casos testados incluem os negritos não consecutivos da ORD 15, o qualificador R/1, a confirmação das funções alternativas e a saída de 38 páginas numeradas de 1 a 38.

A junção foi verificada com uma sequência de 50 fichas, com a divisão 1–11 e 12–50 nos dois sentidos, e com os PDFs de referência. O teste conferiu o PDF A4 de 50 páginas e os avisos para ordens ausentes e repetidas.
