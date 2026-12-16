# SISNOM-EB

**Sistema de Nominatas do Exército Brasileiro**  
**CPOR/R** · Manual de utilização e documentação técnica  
**Versão documentada** · Branch `main`, commit `6bbbff3`

O SISNOM-EB prepara nominatas de autoridades para cerimônias. A equipe pode importar uma pré-nominata em tabela, reaproveitar uma nominata já diagramada ou cadastrar as autoridades manualmente. A lista consolidada pode ser conferida, editada e exportada em um único PDF, com **uma autoridade por página A4 horizontal**.

O processamento ocorre no navegador. O repositório contém a aplicação, as fontes, as imagens e as dependências usadas na leitura e na geração de PDFs. [Repositório SISNOM-EB](https://github.com/m1caelvr/SISNOM-EB) · [Código da versão documentada](https://github.com/m1caelvr/SISNOM-EB/tree/6bbbff3c005ebc21562f1ee0e1e5239a1ff09a03)

**Aplicação online** · [sisnom-eb.vercel.app](https://sisnom-eb.vercel.app/)

## Índice

- [Usar o SISNOM-EB online](#usar-o-sisnom-eb-online)
- [Executar o sistema](#executar-o-sistema)
- [Importar e consolidar PDFs](#importar-e-consolidar-pdfs)
- [Conferir e editar autoridades](#conferir-e-editar-autoridades)
- [Regras de tratamento, função e negrito](#regras-de-tratamento-função-e-negrito)
- [Prévia, exportação e impressão](#prévia-exportação-e-impressão)
- [Salvamento local](#salvamento-local)
- [Dicionários](#dicionários)
- [Arquitetura e manutenção](#arquitetura-e-manutenção)
- [Publicar](#publicar)
- [Diagnóstico e verificação](#diagnóstico-e-verificação)
- [Licença](#licença)

## Usar o SISNOM-EB online

Abra [sisnom-eb.vercel.app](https://sisnom-eb.vercel.app/) no navegador. Você pode começar pelo site, sem baixar o repositório ou instalar o Live Server.

1. Na aba **Importação**, clique em **Selecionar PDFs** e escolha a pré-nominata, a nominata ou ambas. Para começar sem PDF, use **Cadastrar autoridade manualmente**.
2. Em **Conferência e edição**, selecione cada ficha na lista para revisar o nome, o tratamento, a função, os destaques e a posição no documento.
3. Clique em **Prévia e exportação** para conferir as páginas. Use **Exportar PDF** para baixar o arquivo final ou **Imprimir nominata** para abrir a impressão. Se aparecerem avisos, confira-os e confirme a ação para seguir com os dados atuais.
4. Para retomar a lista depois, deixe **Salvar sessão neste navegador** ativado e volte pelo mesmo endereço, no mesmo navegador e perfil.

## Executar o sistema

Use um navegador atualizado com JavaScript, módulos ES e Web Workers. A prévia utiliza SVG e Canvas. O salvamento de sessões depende de IndexedDB e do armazenamento local do navegador.

### Com VS Code e Live Server

1. Baixe o projeto pelo GitHub ou clone o repositório.

   ```bash
   git clone https://github.com/m1caelvr/SISNOM-EB.git
   cd SISNOM-EB
   ```

2. Abra no VS Code a pasta que contém `index.html`, `styles.css`, `js/` e `assets/`.
3. Com a extensão **Live Server** instalada, clique com o botão direito em `index.html` e selecione **Open with Live Server**.
4. Abra o endereço local exibido pela extensão.

A aplicação roda como um site estático. Para o uso normal, basta servir a pasta por HTTP ou HTTPS. As dependências já estão distribuídas em `assets/`, permitindo o uso local offline. Mantenha a estrutura de pastas ao copiar o projeto. Abrir o HTML com `file://` pode impedir o carregamento dos módulos ou do worker.

## Importar e consolidar PDFs

Em **Importação**, arraste os PDFs para a área indicada ou clique em **Selecionar PDFs**. É possível importar um arquivo por vez ou selecionar vários na mesma operação.

| Tipo de entrada | Como preparar |
| --- | --- |
| Pré-nominata | PDF com texto selecionável e tabela com cinco colunas na ordem **ORD**, **POSTO/FUNÇÃO**, **NOME**, **INSTITUIÇÃO** e **CARGO**. |
| Nominata individual | PDF com uma autoridade por página, campos reconhecíveis como **Nome**, **Cargo** e **Função**, e número no rodapé ou identificado como **ORD**. |
| Cadastro manual | Use **Cadastrar autoridade manualmente** na tela inicial ou **+ Autoridade** durante a conferência. |

- **Combinação de documentos**. A importação acrescenta as fichas à lista e ordena numericamente pelas ORDs disponíveis. Por exemplo, uma pré-nominata de 1 a 11 e uma nominata de 12 a 50 formam uma lista única de 50 fichas, independentemente da ordem dos arquivos selecionados.
- **Substituição**. Marque **Substituir a lista atual ao importar** para começar com as fichas dos novos PDFs. Faça isso antes de selecionar os arquivos. A substituição ocorre quando a importação reconhece novas fichas.
- **Leitura de tabelas**. O sistema reconhece cabeçalhos, linhas e alinhamento. Quando encontra uma continuação entre páginas que consegue associar à ficha anterior, reúne as células e informa a reconstrução. Consulte **Detalhes da importação** para examinar avisos e o texto recuperado.
- **Ordens repetidas ou ausentes**. As fichas repetidas permanecem na lista para conferência. A aplicação também aponta lacunas entre ORDs reconhecidas quando há mais de um arquivo de origem. A **ORD da origem** é um dado de referência. A **posição no PDF** é a ordem final da lista.
- **PDF protegido**. Digite a senha e clique em **Desbloquear**. **Pular PDF** permite continuar o lote com os demais arquivos. A senha fica fora da sessão persistida.
- **PDF digitalizado**. O leitor depende da camada de texto. Se a página for uma imagem sem texto selecionável, consulte o PDF original e cadastre as fichas manualmente.

## Conferir e editar autoridades

Selecione uma ficha em **Conferência e edição**. Os campos principais alimentam a prévia e o PDF final.

| Campo ou ação | Efeito |
| --- | --- |
| **Posição no PDF** | Move a ficha para a posição escolhida. |
| **ORD da origem** | Exibe o número extraído e permite ajustá-lo para organização e conferência. |
| **Tratamento** | Permite escolher **SENHOR** ou **SENHORA**. Aparece no campo **Cargo** da página final. |
| **Posto / função de origem** e **Abreviação do posto** | Identificam o posto e o texto que antecede o nome de militares quando há abreviação preenchida. |
| **Nome completo** | Edita o nome exibido em maiúsculas. Os destaques são gerenciados por palavra. |
| **Função por extenso** | Define a função que será impressa. |
| **Colunas e dados originais** | Mostra os dados extraídos e permite abrir a página do PDF de origem. Instituição e Cargo de origem podem ser editados separadamente. |
| **Recalcular pelos campos de origem** | Aplica as regras aos campos de origem atualmente preenchidos e aos dicionários ativos. Use para atualizar a função após editar Cargo ou Instituição. |
| **Restaurar origem** | Reconstrói a ficha a partir dos dados extraídos e dos dicionários ativos. |
| **Duplicar** e **Excluir** | Criam uma cópia ou removem a ficha selecionada. |
| **Desfazer** e **Refazer** | Navegam pelo histórico de alterações da sessão atual. |

A busca aceita nome, função e ORD, ignorando diferenças de acentuação. O filtro permite ver **Todas**, **Com pendências** ou **Conferidas**. Para reordenar, arraste uma ficha ou ajuste **Posição no PDF**. Quando disponível, **Ordenar por ORD** restabelece a ordenação pelos números de origem.

Ao clicar em **Revisar em lote**, o sistema reúne as sugestões das fichas visíveis que podem ser confirmadas. Quando a função vem de **INSTITUIÇÃO**, a ficha também oferece **Confirmar função sugerida**. Corrigir a função diretamente é outra forma de conferir o valor.

## Regras de tratamento, função e negrito

### Tratamento

A nominata individual reaproveita o tratamento explícito identificado no PDF. Na pré-nominata, o sistema consulta primeiro **POSTO/FUNÇÃO**. Quando essa coluna traz uma forma reconhecida, como **Desembargadora**, a aplicação sugere **SENHORA**. Em casos inconclusivos, usa pistas secundárias e registra um aviso para conferência. O campo **Tratamento** pode ser ajustado manualmente.

### Função e siglas

1. A função vem de **CARGO**. Se a célula estiver vazia ou contiver apenas **SENHOR** ou **SENHORA**, o sistema sugere o conteúdo de **INSTITUIÇÃO**.
2. Nos pares de títulos reconhecidos em `roleVariants`, se **POSTO/FUNÇÃO** e **CARGO** usam flexões diferentes para o mesmo título, a aplicação usa a forma de **POSTO/FUNÇÃO** e mantém o complemento de **CARGO**. Por exemplo, **Procurador da Justiça Militar** prevalece sobre a variante **Procuradora da Justiça Militar** quando a primeira coluna traz **Procurador**.
3. Observações reconhecidas, como certas menções a antigo comandante ou ex-aluno, são removidas da função diagramada. As células originais continuam disponíveis para comparação.
4. Siglas cadastradas podem ser expandidas. Siglas ambíguas ou sem expansão conhecida geram avisos. Revise o resultado em **Função por extenso**.
5. Possíveis irregularidades de grafia são sinalizadas para conferência humana.

### Postos, nomes e pesos

- O reconhecimento de posto consulta o dicionário de postos militares, incluindo abreviações e variantes. Um exemplo de saída é **Gen Ex**. O campo de abreviação também permite ajuste manual.
- Em fichas com posto reconhecido, o sistema tenta aproveitar o negrito do PDF, inclusive trechos separados. Quando nenhum trecho é identificado em negrito, sugere os dois primeiros componentes nominais significativos, incluindo as partículas intermediárias.
- Nomes civis começam sem negrito automático. Para decidir os destaques, clique em cada palavra em **Negritos do nome**.
- **Dois primeiros**, **Limpar**, **Tudo** e **Da origem** aplicam seleções rápidas. **Da origem** usa os pesos identificados no PDF fornecido.

## Prévia, exportação e impressão

1. Abra **Prévia e exportação**. Navegue pelas miniaturas, pelos botões de página ou pelo número digitado no controle da prévia. Use **Zoom** para ampliar ou **Ajustar** para enquadrar a página.
2. Confira a lista de avisos no painel **Conferência final**. Clique em uma ficha indicada para voltar à edição.
3. Escolha **Exportar PDF** para baixar o documento completo. Se houver avisos, confirme uma única vez em **Ciente, exportar PDF**. Para imprimir, escolha **Imprimir nominata** e confirme em **Ciente, imprimir** quando solicitado.

O PDF usa **A4 horizontal de 297 × 210 mm**, texto selecionável e numeração sequencial a partir de **1**. A numeração acompanha a posição final das fichas, independentemente da ORD original. Cada página contém os brasões do modelo, a faixa **AUTORIDADE** e os campos **Cargo**, **Nome** e **Função**.

Avisos de ORD, funções sugeridas e campos vazios podem ser aceitos na confirmação final. O exportador exige ajuste quando a diagramação não consegue acomodar todo o texto ou quando a fonte não possui algum dos caracteres usados.

Na impressão, selecione **A4 horizontal**, **escala 100%** e **sem margens**. Se o navegador ou o driver adicionar cabeçalhos e rodapés, desative-os. Use **Exportar PDF** quando as dimensões exatas do arquivo forem importantes. A impressão do navegador pode arredondar as medidas.

### Atalhos

| Tecla | Ação |
| --- | --- |
| **←** e **→** | Ficha anterior ou seguinte na edição e na prévia. Em campos de edição, as setas mantêm o comportamento do controle. Use os botões próprios para navegar no PDF de origem. |
| **Ctrl/Cmd + Z** | Desfazer uma alteração fora dos campos de edição. |
| **Ctrl/Cmd + Shift + Z** ou **Ctrl/Cmd + Y** | Refazer uma alteração fora dos campos de edição. |
| **Ctrl/Cmd + P** | Abrir o fluxo de impressão da nominata quando houver fichas. |

## Salvamento local

A opção **Salvar sessão neste navegador** vem ativada por padrão. Ela conserva a lista, a ficha selecionada e os PDFs de origem usando IndexedDB. O sistema restaura a sessão quando você retorna com o mesmo perfil de navegador e no mesmo endereço. A opção configurada pelo usuário é lembrada nas próximas visitas.

Desativar o salvamento apaga a cópia persistida e mantém o trabalho aberto na aba atual. Os dicionários também têm armazenamento local próprio. Uma sessão salva no Live Server fica vinculada àquele endereço. Ao mudar de navegador, perfil, domínio ou porta, importe os arquivos no novo ambiente.

## Dicionários

Abra **Dicionários** no cabeçalho para ajustar o reconhecimento de postos e de siglas.

- Em **Postos militares**, informe o nome do posto, a abreviação, a força e as variantes. Separe variantes usando `|`. A interface contempla Exército, Marinha, Aeronáutica, Polícia Militar e Corpo de Bombeiros.
- Em **Siglas e abreviações**, informe o termo e sua expansão. Marque **Pedir conferência** quando a expansão depender do contexto e precisar de conferência.
- Use **Salvar dicionários** para aplicar as edições. **Carregar padrão** preenche o editor com os valores do projeto. Salve em seguida para aplicar esses valores.
- Para usar a configuração atualizada em uma ficha existente, abra **Colunas e dados originais** e selecione **Recalcular pelos campos de origem**. Confira os campos recalculados antes de exportar.

## Arquitetura e manutenção

O fluxo de dados começa com o PDF selecionado no navegador. O leitor obtém texto, coordenadas e atributos de fonte. Os interpretadores convertem esses elementos em registros de origem. As regras de autoridade produzem fichas editáveis. A prévia, a exportação e a impressão compartilham a diagramação definida no projeto.

| Arquivo ou diretório | Responsabilidade |
| --- | --- |
| `index.html` e `styles.css` | Estrutura da interface, etapas, formulários, navegação, responsividade e CSS de impressão. |
| `js/app.js` | Estado da aplicação, seleção, importação em lote, filtros, ordenação, atalhos, confirmação de avisos e integração com o salvamento. |
| `js/pdf-reader.js` | Leitura e abertura dos PDFs por PDF.js, incluindo configuração do worker e dos recursos auxiliares. |
| `js/table.js` | Identificação de cabeçalhos, grade, agrupamento de células e continuação de registros da pré-nominata. |
| `js/individual-pdf.js` e `js/order.js` | Leitura de fichas individuais, reconhecimento de números, ordenação e checagem de ordens. |
| `js/font-analysis.js` | Análise dos nomes, descritores e atributos das fontes para reconhecer pesos tipográficos. |
| `js/authorities.js` e `js/validation.js` | Construção da ficha, tratamento, função, negrito por palavra e avisos de conferência. |
| `js/dictionaries.js` e `js/dictionary-editor.js` | Postos, variantes, siglas, expansões dependentes de contexto e edição dos dicionários. |
| `js/editor.js`, `js/history.js` e `js/dom.js` | Integração entre formulário e estado, histórico de alterações e utilitários de interface. |
| `js/document-layout.js` | Modelo A4, posições, cor da faixa, fontes, quebra de linha, ajuste de tamanho e limites de diagramação. |
| `js/preview.js` e `js/export.js` | Prévia SVG, miniaturas, exportação vetorial e preparação da impressão. |
| `js/storage.js` | Sessão, PDFs de origem e preferência de salvamento. |
| `assets/images/`, `assets/fonts/` e `assets/vendor/` | Brasões, fontes, bibliotecas e recursos para leitura e geração de PDFs. |

### Personalizar e atualizar

- **Modelo e brasões**. Os arquivos `assets/images/brasao-esquerdo.png` e `assets/images/brasao-direito.png` correspondem aos dois brasões. Preserve a transparência e ajuste as medidas em `js/document-layout.js` quando necessário.
- **Fontes**. O projeto usa Liberation Serif para o texto e Open Sans para a numeração. As fontes são resolvidas em `layout.typefaces`. Confira os acentos, os negritos e as quebras de linha ao substituí-las.
- **Regras de origem**. Edite `js/authorities.js` para alterar tratamento, pares de títulos e definição da função. Edite `js/dictionaries.js` para distribuir novos postos ou siglas como padrão.
- **Bibliotecas incluídas**. PDF.js **5.6.205**, em build **legacy**, lê os PDFs. **pdf-lib 1.17.1** gera a saída e **@pdf-lib/fontkit 1.1.1** auxilia no uso de fontes. Ao atualizar PDF.js, mantenha `pdf.min.mjs`, `pdf.worker.min.mjs` e os recursos auxiliares alinhados à mesma versão.
- **Persistência**. O banco IndexedDB é `mesa-nominatas-v1`, na coleção `workspace`. A chave `session` guarda a sessão e `source:<id>` identifica os arquivos de origem. As chaves locais são `nominata.autosave.v1` e `nominata.dictionaries.v1`.

## Publicar

A versão online do SISNOM-EB está hospedada na Vercel. As instruções abaixo se aplicam à publicação de outra instância do código. [Aplicação online](https://sisnom-eb.vercel.app/)

- **GitHub Pages**. Em **Settings → Pages**, selecione **Deploy from a branch** e a pasta **/ (root)** da branch que contém `index.html`. Publique também `js/` e `assets/`. [Documentação do GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
- **Vercel**. Importe o repositório, aponte **Root Directory** para a pasta de `index.html` e selecione **Other** no preset. O projeto pode ser servido diretamente, com **Build Command** vazio e a raiz como diretório de saída. [Documentação da Vercel](https://vercel.com/docs/builds/configure-a-build#skip-build-step)

## Diagnóstico e verificação

| Situação | O que conferir |
| --- | --- |
| A interface abre, mas o modelo ou o PDF não carrega | Use HTTP ou HTTPS. Confira se `assets/` foi publicado e se os arquivos `.mjs` são servidos como JavaScript. |
| Erro `n.toHex is not a function` | Confira se a implantação está servindo o módulo e o worker **legacy** incluídos no repositório. Atualize os dois juntos e recarregue a página. |
| Importação retornou poucas fichas | Consulte **Detalhes da importação** e o PDF de origem. Confira se há texto selecionável, se a tabela mantém cabeçalho e colunas reconhecíveis e se as quebras de página preservam a estrutura. |
| A função exibida diverge da fonte | Compare **POSTO/FUNÇÃO**, **CARGO** e **INSTITUIÇÃO**. Confira as expansões do dicionário e ajuste **Função por extenso**. |
| O PDF protegido deixou de abrir após recarregar | Reimporte o documento e informe a senha novamente. |
| O exportador aponta página cortada ou glifo ausente | Reduza o conteúdo que excede a área da ficha ou ajuste a fonte para cobrir o caractere indicado. |
| A sessão anterior não aparece | Verifique o mesmo endereço, porta e perfil de navegador, o estado do salvamento local e a disponibilidade do armazenamento. |

### Conferência após alterações

1. Importe uma pré-nominata em tabela e verifique a quantidade de registros, os acentos e a reconstrução de linhas entre páginas.
2. Importe junto uma nominata individual com outra faixa de ORD. Confira a junção, as lacunas e o tratamento de duplicidades.
3. Verifique a flexão de cargos com divergência na origem, a manutenção do complemento e o negrito de civis e militares.
4. Edite e reordene uma ficha. Teste desfazer, refazer, as setas e a restauração da sessão.
5. Exporte com avisos, valide a confirmação e confira no arquivo as dimensões, a quantidade de páginas e a numeração.
6. Abra a impressão e confira escala, orientação e posicionamento do conteúdo.

Na preparação deste manual, a pré-nominata de referência foi importada com **38 fichas**. Foram verificados os atalhos, o salvamento local ligado por padrão, a função **Procurador da Justiça Militar** na ORD 32, a abertura do PDF original e a exportação de **38 páginas A4** após uma única confirmação.

O `package.json` oferece `npm test` via `node --test`. O commit documentado não traz arquivos de testes automatizados. O roteiro acima permite verificar os fluxos após mudanças no código.

## Licença

O código do repositório usa a **licença MIT**, com copyright de **Micael Rodrigues**. As licenças de bibliotecas e fontes distribuídas acompanham os respectivos recursos em `assets/`. [Arquivo LICENSE do projeto](https://github.com/m1caelvr/SISNOM-EB/blob/6bbbff3c005ebc21562f1ee0e1e5239a1ff09a03/LICENSE)
