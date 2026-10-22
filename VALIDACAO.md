# Verificação do MVP NEXO

Verificado em 4 de outubro de 2026.

## Verificações automatizadas

11 testes aprovados em `npm test`:

- Quantidades e referências da base compartilhada.
- Custo por km e consumo, incluindo ausência de denominador.
- Consumo efetivo independente dos litros abastecidos.
- Custos e quilometragem no mesmo período.
- Atrasos em viagens abertas e concluídas.
- Soma de períodos de parada.
- Seis categorias de alertas e suas criticidades.
- Início, parada, retomada e encerramento sincronizados com a frota.
- Rejeição de conflitos de veículo e motorista e encerramento inválido.
- Respostas do assistente após mudanças nos dados, incluindo resumo e variações de perguntas.
- Reconhecimento e correção de ocorrências.
- Limites configuráveis dos diagnósticos.

TypeScript sem erros. Build de produção concluído com Vite pelo modo portátil, necessário porque o ambiente bloqueou subprocessos nativos. A configuração padrão de desenvolvimento e build também está incluída para execução em ambiente comum.

## Fluxos no navegador

Verificados em sessão isolada, sem alterar os dados da prévia principal:

- Entrada com cada um dos cinco perfis e abertura do dashboard correspondente.
- Alternância entre dashboards pelo administrador.
- Cadastro de veículo e motorista, vínculo e pesquisa dos registros.
- Criação e início de viagem, parada, retomada e encerramento com km e consumo efetivo.
- Registro de abastecimento, preço por litro e atualização dos custos.
- Abertura, início e conclusão de ordem de serviço, atualização da revisão e disponibilidade.
- Diagnóstico com problema, impacto, responsável e ação; resolução e histórico.
- Clique nos marcadores e consulta de veículo, viagem e ocorrências no mapa.
- Conversa com o assistente e consulta dos dados alterados.
- Persistência das alterações após recarregar a página.
- Dashboard, menu e formulário em viewport de 390 px, sem transbordamento horizontal da página. Tabelas possuem rolagem interna.
- Ferramenta estruturada de resumo com entrada válida e rejeição de entrada inválida; ferramenta de navegação abrindo o módulo solicitado.

## Limites

Esta verificação cobre o MVP demonstrativo. Não valida autenticação, infraestrutura, integrações, rastreamento ou diagnósticos mecânicos de produção, pois essas capacidades estão fora do escopo.
