import {
    AcessoIndiceVariavel,
    AcessoMetodoOuPropriedade,
    Agrupamento,
    AtribuicaoPorIndice,
    Atribuir,
    Chamada,
    DefinirValor,
    FuncaoConstruto,
    Leia,
    Literal,
    Unario,
    Variavel,
} from '@designliquido/delegua/construtos';
import {
    Bloco,
    Continua,
    Declaracao,
    Enquanto,
    Escolha,
    Escreva,
    Expressao,
    Fazer,
    FuncaoDeclaracao,
    Para,
    Retorna,
    Se,
    Sustar,
    Var,
} from '@designliquido/delegua/declaracoes';
import { AvaliadorSintaticoBase } from '@designliquido/delegua/avaliador-sintatico/avaliador-sintatico-base';
import { ConstrutoInterface, ParametroInterface, RetornoAvaliadorSintaticoInterface, RetornoLexadorInterface, SimboloInterface } from '@designliquido/delegua/interfaces';

import tiposDeSimbolos from '../tipos-de-simbolos/lexico-regular';

/**
 * Avaliador Sintático de BIRL
 */
export class AvaliadorSintaticoBirl extends AvaliadorSintaticoBase {
    verificarQuebraLinha: boolean = true;

    private async validarEscopoPrograma(): Promise<Declaracao[]> {
        let declaracoes: Declaracao[] = [];
        this.validarSegmentoHoraDoShow();

        while (!this.estaNoFinal() && this.simbolos[this.atual].tipo !== tiposDeSimbolos.BIRL) {
            const declaracaoVetor = await this.resolverDeclaracaoForaDeBloco();
            if (Array.isArray(declaracaoVetor)) {
                declaracoes = declaracoes.concat(declaracaoVetor);
            } else {
                declaracoes.push(declaracaoVetor);
            }
        }

        this.validarSegmentoBirlFinal();
        return declaracoes;
    }

    tratarSimbolos(simbolos: Array<SimboloInterface>): string | void {
        let identificador = 0,
            adicao = 0,
            subtracao = 0;

        let ultimaLinha = 1;
        for (const simbolo of simbolos) {
            ultimaLinha = simbolo.linha;
            if (simbolo.tipo === tiposDeSimbolos.IDENTIFICADOR) {
                identificador++;
            } else if (simbolo.tipo === tiposDeSimbolos.ADICAO) {
                adicao++;
            } else if (simbolo.tipo === tiposDeSimbolos.SUBTRACAO) {
                subtracao++;
            }
        }

        if (identificador !== 1 || (adicao > 0 && subtracao > 0)) {
            this.erros.push({
                hashArquivo: this.hashArquivo,
                linha: ultimaLinha,
                message: 'Erro: Combinação desconhecida de símbolos.',
                name: 'ErroSintatico',
                simbolo: simbolos[0],
                simboloRelacionado: simbolos.length > 1 ? simbolos[1] : undefined as any,
                codigoDiagnostico: 'SINTATICO_ERRO_GENERICO'
            });
            return;
        }

        if (adicao === 2) {
            return 'ADICAO';
        }

        if (subtracao === 2) {
            return 'SUBTRACAO';
        }

        this.erros.push({
            hashArquivo: this.hashArquivo,
            linha: ultimaLinha,
            message: 'Erro: Combinação desconhecida de símbolos.',
            name: 'ErroSintatico',
            simbolo: simbolos[0],
            simboloRelacionado: simbolos.length > 1 ? simbolos[1] : undefined as any,
            codigoDiagnostico: 'SINTATICO_ERRO_GENERICO'
        });

        return;
    }

    validarSegmentoHoraDoShow(): void {
        this.consumir(tiposDeSimbolos.HORA, 'Esperado expressão `HORA DO SHOW` para iniciar o programa.');
        this.consumir(tiposDeSimbolos.DO, 'Esperado expressão `HORA DO SHOW` para iniciar o programa.');
        this.consumir(tiposDeSimbolos.SHOW, 'Esperado expressão `HORA DO SHOW` para iniciar o programa.');
        this.consumir(tiposDeSimbolos.QUEBRA_LINHA, 'Esperado quebra de linha após expressão `HORA DO SHOW` para iniciar o programa.');
        this.blocos += 1;
    }

    validarSegmentoBirlFinal(): void {
        this.consumir(tiposDeSimbolos.BIRL, 'Esperado expressão `BIRL` para fechamento do programa.');
        this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.QUEBRA_LINHA);
        this.blocos -= 1;
    }

    async primario(): Promise<ConstrutoInterface> {
        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.ADICAO)) {
            return new Literal(this.hashArquivo, Number(this.simboloAnterior().linha), true);
        }

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.SUBTRACAO)) {
            return new Literal(this.hashArquivo, Number(this.simboloAnterior().linha), false);
        }

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.PONTEIRO)) {
            // Simplesmente avança o símbolo por enquanto.
            // A lógica abaixo irá tratar a referência.
        }

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.IDENTIFICADOR)) {
            return new Variavel(this.hashArquivo, this.simboloAnterior());
        }

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.NUMERO) ||
            this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.FRANGAO) ||
            this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.FRANGÃO) ||
            this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.FRANGO) ||
            this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.TEXTO)) {
            return new Literal(this.hashArquivo, Number(this.simboloAnterior().linha), this.simboloAnterior().literal);
        }

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.PARENTESE_ESQUERDO)) {
            const expressao = await this.expressao();
            this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, "Esperado ')' após a expressão.");
            return new Agrupamento(this.hashArquivo, Number(this.simboloAnterior().linha), expressao);
        }

        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.AJUDA)) {
            return await this.declaracaoChamadaFuncao();
        }

        throw this.erro(this.simbolos[this.atual] ?? this.simbolos[this.atual - 1], 'Esperado expressão.');
    }

    async chamar(): Promise<ConstrutoInterface> {
        let expressao = await this.primario();

        while (true) {
            if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.PARENTESE_ESQUERDO)) {
                expressao = await this.finalizarChamada(expressao);
            } else if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.INCREMENTAR) ||
                this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.DECREMENTAR)) {
                // Postfix increment/decrement
                const operador = this.simboloAnterior();
                expressao = new Unario(this.hashArquivo, operador, expressao, 'DEPOIS');
            } else {
                break;
            }
        }

        return expressao;
    }

    async unario(): Promise<ConstrutoInterface> {
        // Prefix increment/decrement
        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.INCREMENTAR) ||
            this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.DECREMENTAR)) {
            const operador = this.simboloAnterior();
            const direita = await this.unario();
            return new Unario(this.hashArquivo, operador, direita, 'ANTES');
        }

        return await this.chamar();
    }

    async atribuir(): Promise<ConstrutoInterface> {
        const expressao = await this.ou();

        if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.IGUAL)) {
            const igual = this.simboloAnterior();
            const valor = await this.atribuir();

            if (expressao instanceof Variavel) {
                return new Atribuir(this.hashArquivo, expressao, valor);
            }

            if (expressao instanceof AcessoMetodoOuPropriedade) {
                return new DefinirValor(this.hashArquivo, 0, expressao.objeto, expressao.simbolo, valor);
            }

            if (expressao instanceof AcessoIndiceVariavel) {
                return new AtribuicaoPorIndice(this.hashArquivo, 0, expressao.entidadeChamada, expressao.indice, valor);
            }

            this.erros.push(this.erro(igual, 'Tarefa de atribuição inválida'));
        }

        return expressao;
    }

    async blocoEscopo(): Promise<Declaracao[]> {
        throw new Error('Método não implementado.');
    }

    async declaracaoEnquanto(): Promise<Enquanto> {
        const simboloNegatica = this.consumir(
            tiposDeSimbolos.NEGATIVA,
            'Esperado expressão `NEGATIVA` para iniciar o bloco `ENQUANTO`.'
        );
        this.consumir(
            tiposDeSimbolos.BAMBAM,
            'Esperado expressão `BAMBAM` após `NEGATIVA` para iniciar o bloco `ENQUANTO`.'
        );
        this.consumir(
            tiposDeSimbolos.PARENTESE_ESQUERDO,
            'Esperado expressão `(` após `BAMBAM` para iniciar o bloco `ENQUANTO`.'
        );
        const codicao = await this.expressao();
        this.consumir(
            tiposDeSimbolos.PARENTESE_DIREITO,
            'Esperado expressão `)` após a condição para iniciar o bloco `ENQUANTO`.'
        );

        const declaracoes = [];

        while (!this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.BIRL)) {
            declaracoes.push(await this.resolverDeclaracaoForaDeBloco());
        }

        this.consumir(tiposDeSimbolos.BIRL, 'Esperado expressão `BIRL` para fechar o bloco `ENQUANTO`.');
        return new Enquanto(codicao, new Bloco(this.hashArquivo, simboloNegatica.linha, declaracoes));
    }

    async declaracaoExpressao(): Promise<Expressao> {
        const expressao = await this.expressao();
        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, "Esperado ';' após expressão.");
        return new Expressao(expressao);
    }

    async declaracaoPara(): Promise<Para> {
        this.consumir(
            tiposDeSimbolos.MAIS,
            'Esperado expressão `MAIS` para iniciar o bloco `PARA`.'
        );
        this.consumir(tiposDeSimbolos.QUERO, 'Esperado expressão `QUERO` após `MAIS` para iniciar o bloco `PARA`.');
        this.consumir(tiposDeSimbolos.MAIS, 'Esperado expressão `MAIS` após `QUERO` para iniciar o bloco `PARA`.');
        this.consumir(
            tiposDeSimbolos.PARENTESE_ESQUERDO,
            'Esperado expressão `(` após `MAIS` para iniciar o bloco `PARA`.'
        );

        let declaracaoInicial!: Declaracao | Declaracao[];
        this.verificarQuebraLinha = false;

        if (this.simbolos[this.atual].tipo === tiposDeSimbolos.IDENTIFICADOR) {
            const variavelIteracao = this.consumir(
                tiposDeSimbolos.IDENTIFICADOR,
                'Esperado expressão `IDENTIFICADOR` após `(` para iniciar o bloco `PARA`.'
            );
            this.consumir(
                tiposDeSimbolos.IGUAL,
                'Esperado expressão `=` após `IDENTIFICADOR` para iniciar o bloco `PARA`.'
            );
            const valor = this.consumir(
                tiposDeSimbolos.NUMERO,
                'Esperado expressão `NUMERO` após `=` para iniciar o bloco `PARA`.'
            );

            this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado expressão `;` antes da condição do `PARA`.');

            declaracaoInicial = new Var(
                variavelIteracao,
                new Literal(this.hashArquivo, Number(valor.linha), Number(valor.literal)),
                'numero'
            );
        } else {
            const declaracaoVetor = await this.resolverDeclaracaoForaDeBloco(); // inicialização da variável de controle
            if (Array.isArray(declaracaoVetor)) {
                declaracaoInicial = declaracaoVetor[0];
            } else {
                declaracaoInicial = declaracaoVetor;
            }
        }

        const condicao = await this.expressao(); // condição de parada

        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado expressão `;` após a condição do `PARA`.');

        const incremento = await this.expressao();

        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, 'Esperado expressão `)` após a condição do `PARA`.');
        this.consumir(tiposDeSimbolos.QUEBRA_LINHA, 'Esperado expressão `QUEBRA_LINHA` após a condição do `PARA`.');

        this.verificarQuebraLinha = true;

        const declaracoes = [];

        while (!this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.BIRL)) {
            declaracoes.push(await this.resolverDeclaracaoForaDeBloco());
        }

        const corpo = new Bloco(
            this.hashArquivo,
            Number(this.simbolos[this.atual].linha) + 1,
            declaracoes.filter((d) => d)
        );

        return new Para(
            this.hashArquivo,
            Number(this.simbolos[this.atual].linha),
            declaracaoInicial,
            condicao,
            incremento,
            corpo
        );
    }

    declaracaoEscolha(): Escolha {
        throw new Error('Método não implementado.');
    }

    async declaracaoEscreva(): Promise<Escreva> {
        const primeiroSimbolo = this.consumir(tiposDeSimbolos.CE, 'Esperado expressão `CE` para escrever mensagem.');
        this.consumir(tiposDeSimbolos.QUER, 'Esperado expressão `QUER` após `CE` para escrever mensagem.');
        this.consumir(tiposDeSimbolos.VER, 'Esperado expressão `VER` após `QUER` para escrever mensagem.');
        this.consumir(tiposDeSimbolos.ESSA, 'Esperado expressão `ESSA` após `VER` para escrever mensagem.');
        this.consumir(tiposDeSimbolos.PORRA, 'Esperado expressão `PORRA` após `ESSA` para escrever mensagem.');
        this.consumir(tiposDeSimbolos.INTERROGACAO, 'Esperado interrogação após `PORRA` para escrever mensagem.');
        this.consumir(
            tiposDeSimbolos.PARENTESE_ESQUERDO,
            'Esperado parêntese esquerdo após interrogação para escrever mensagem.'
        );
        const argumentos = [];

        argumentos.push(await this.expressao());

        while (this.verificarTipoSimboloAtual(tiposDeSimbolos.VIRGULA)) {
            this.avancarEDevolverAnterior(); // Vírgula
            const variavelParaEscrita = await this.expressao();
            argumentos.push(variavelParaEscrita);
        }

        this.consumir(
            tiposDeSimbolos.PARENTESE_DIREITO,
            'Esperado parêntese direito após argumento para escrever mensagem.'
        );

        return new Escreva(Number(primeiroSimbolo.linha), this.hashArquivo, argumentos);
    }

    declaracaoFazer(): Fazer {
        throw new Error('Método não implementado.');
    }

    async declaracaoCaracteres(): Promise<Var[]> {
        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.BICEPS)) {
            this.consumir(tiposDeSimbolos.BICEPS, '');
        }
        const simboloCaractere = this.consumir(tiposDeSimbolos.FRANGO, '');

        const inicializacoes = [];
        let eLiteral = true;

        do {
            const identificador = this.consumir(
                tiposDeSimbolos.IDENTIFICADOR,
                "Esperado identificador após palavra reservada 'FRANGO'."
            );

            let valorInicializacao: any;
            if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.IGUAL)) {
                if (this.verificarTipoSimboloAtual(tiposDeSimbolos.AJUDA)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.IDENTIFICADOR)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.TEXTO)) {
                    const literalInicializacao = this.consumir(
                        tiposDeSimbolos.TEXTO,
                        "Esperado ' para começar o texto."
                    );
                    valorInicializacao = String(literalInicializacao.literal);
                } else {
                    throw new Error(
                        'Erro ao declarar variável do tipo texto. Verifique se esta atribuindo um valor do tipo texto.'
                    );
                }
                inicializacoes.push(
                    new Var(
                        identificador,
                        eLiteral
                            ? new Literal(this.hashArquivo, Number(simboloCaractere.linha), valorInicializacao)
                            : (valorInicializacao as any),
                        'texto'
                    )
                );
            } else {
                inicializacoes.push(
                    new Var(
                        identificador,
                        new Literal(this.hashArquivo, Number(simboloCaractere.hashArquivo), ''),
                        'texto'
                    )
                );
            }
        } while (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.VIRGULA));

        return inicializacoes;
    }

    validarTipoDeclaracaoInteiro(): SimboloInterface {
        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.MONSTRO)) {
            return this.consumir(tiposDeSimbolos.MONSTRO, '');
        }

        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.MONSTRINHO)) {
            return this.consumir(tiposDeSimbolos.MONSTRINHO, '');
        }

        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.MONSTRAO)) {
            return this.consumir(tiposDeSimbolos.MONSTRAO, '');
        }

        const erro = this.erro(this.simbolos[this.atual], 'Simbolo referente a inteiro não especificado.');
        this.erros.push(erro);
        throw erro;
    }

    async declaracaoInteiros(): Promise<Var[]> {
        let simboloInteiro: SimboloInterface = this.validarTipoDeclaracaoInteiro();
        let eLiteral = true;
        const inicializacoes = [];
        do {
            const identificador = this.consumir(
                tiposDeSimbolos.IDENTIFICADOR,
                `Esperado identificador após palavra reservada '${simboloInteiro.lexema}'.`
            );
            let valorInicializacao: any = 0x00;
            if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.IGUAL)) {
                if (this.verificarTipoSimboloAtual(tiposDeSimbolos.AJUDA)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.IDENTIFICADOR)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.NUMERO)) {
                    const literalInicializacao = this.consumir(
                        tiposDeSimbolos.NUMERO,
                        `Esperado literal de ${simboloInteiro.lexema} após símbolo de igual em declaração de variável.`
                    );
                    valorInicializacao = Number(literalInicializacao.literal);
                } else {
                    throw new Error(
                        `Simbolo passado para inicialização de variável do tipo ${simboloInteiro.lexema} não é válido.`
                    );
                }
                inicializacoes.push(
                    new Var(
                        identificador,
                        eLiteral
                            ? new Literal(this.hashArquivo, Number(simboloInteiro.linha), valorInicializacao)
                            : valorInicializacao,
                        'numero'
                    )
                );
            } else {
                inicializacoes.push(
                    new Var(identificador, new Literal(this.hashArquivo, Number(simboloInteiro.linha), 0), 'numero')
                );
            }
        } while (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.VIRGULA));

        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado ponto-e-vírgula após declaração de variáveis MONSTRO, MONSTRINHO ou MONSTRAO.');
        if (this.verificarQuebraLinha) {
            this.consumir(tiposDeSimbolos.QUEBRA_LINHA, 'Esperado quebra de linha após ponto-e-vírgula em declaração de variáveis MONSTRO, MONSTRINHO ou MONSTRAO.');
        }

        return inicializacoes;
    }

    async declaracaoPontoFlutuante(): Promise<Var[]> {
        const simboloFloat = this.consumir(tiposDeSimbolos.TRAPEZIO, '');
        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.DESCENDENTE)) {
            this.consumir(tiposDeSimbolos.DESCENDENTE, '');
        }
        let eLiteral = true;
        const inicializacoes = [];

        do {
            const identificador = this.consumir(
                tiposDeSimbolos.IDENTIFICADOR,
                "Esperado identificador após palavra reservada 'TRAPEZIO'."
            );

            let valorInicializacao: any = 0x00;

            if (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.IGUAL)) {
                if (this.verificarTipoSimboloAtual(tiposDeSimbolos.AJUDA)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.IDENTIFICADOR)) {
                    eLiteral = false;
                    valorInicializacao = await this.expressao();
                } else if (this.verificarTipoSimboloAtual(tiposDeSimbolos.NUMERO)) {
                    const literalInicializacao = this.consumir(
                        tiposDeSimbolos.NUMERO,
                        "Esperado literal de 'TRAPEZIO' após símbolo de igual em declaração de variável."
                    );
                    valorInicializacao = parseFloat(literalInicializacao.literal);
                } else {
                    throw new Error(`Simbolo passado para inicialização de variável do tipo 'TRAPEZIO' não é válido.`);
                }
                inicializacoes.push(
                    new Var(
                        identificador,
                        eLiteral
                            ? new Literal(this.hashArquivo, Number(simboloFloat.linha), valorInicializacao)
                            : valorInicializacao,
                        'numero'
                    )
                );
            } else {
                inicializacoes.push(
                    new Var(identificador, new Literal(this.hashArquivo, Number(simboloFloat.linha), 0), 'numero')
                );
            }
        } while (this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.VIRGULA));
        return inicializacoes;
    }

    async declaracaoRetorna(): Promise<Retorna> {
        const primeiroSimbolo = this.consumir(tiposDeSimbolos.BORA, 'Esperado expressão `BORA` para retornar valor.');
        this.consumir(tiposDeSimbolos.CUMPADE, 'Esperado expressão `CUMPADE` após `BORA` para retornar valor.');
        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.INTERROGACAO)) {
            this.consumir(tiposDeSimbolos.INTERROGACAO, 'Esperado interrogação após `CUMPADE` para retornar valor.');
        }

        const valor = await this.expressao();

        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado ponto-e-vírgula após BORA CUMPADE.');
        this.consumir(tiposDeSimbolos.QUEBRA_LINHA, 'Esperado quebra de linha após ponto-e-vírgula depois de BORA CUMPADE.');
        return new Retorna(primeiroSimbolo, valor);
    }

    protected validarTipoExpressaoLeia(caracteres: string): string {
        const tipoCaractere = caracteres.charAt(1);

        const tipos: Record<string, string> = {
            d: 'número',
            i: 'número',
            u: 'número',
            f: 'número',
            F: 'número',
            e: 'número',
            E: 'número',
            g: 'número',
            G: 'número',
            x: 'número',
            X: 'número',
            o: 'número',
            c: 'texto',
            s: 'texto',
            p: 'texto',
        };

        return tipos[tipoCaractere] || 'desconhecido';
    }

    async expressaoLeia(): Promise<Leia> {
        const primeiroSimbolo = this.consumir(tiposDeSimbolos.QUE, 'Esperado expressão `QUE` para ler valor.');
        this.consumir(tiposDeSimbolos.QUE, 'Esperado expressão `QUE` após `QUE` para ler valor.');
        this.consumir(tiposDeSimbolos.CE, 'Esperado expressão `CE` após `QUE` para ler valor.');
        this.consumir(tiposDeSimbolos.QUER, 'Esperado expressão `QUER` após `CE` para ler valor.');
        this.consumir(tiposDeSimbolos.MONSTRAO, 'Esperado expressão `MONSTRAO` após `QUER` para ler valor.');
        this.consumir(tiposDeSimbolos.INTERROGACAO, 'Esperado interrogação após `MONSTRAO` para ler valor.');
        this.consumir(
            tiposDeSimbolos.PARENTESE_ESQUERDO,
            'Esperado parêntese esquerdo após interrogação para ler valor.'
        );
        const textoOuSimbolo = this.consumir(
            tiposDeSimbolos.TEXTO,
            'Esperado texto após parêntese esquerdo para ler valor.'
        );
        this.consumir(tiposDeSimbolos.VIRGULA, 'Esperado vírgula após texto para ler valor.');
        this.consumir(tiposDeSimbolos.PONTEIRO, 'Esperado expressão `&` após texto para ler valor.');
        const variavel = this.consumir(
            tiposDeSimbolos.IDENTIFICADOR,
            'Esperado identificador após `&` para ler valor.'
        );

        const tipo = this.validarTipoExpressaoLeia(textoOuSimbolo.literal);

        this.consumir(
            tiposDeSimbolos.PARENTESE_DIREITO,
            'Esperado parêntese direito após identificador para ler valor.'
        );

        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado ponto-e-vírgula após comando de leitura.');
        this.consumir(tiposDeSimbolos.QUEBRA_LINHA, 'Esperado quebra de linha após ponto-e-vírgula em comando de leitura.');

        return new Leia(primeiroSimbolo, [
            new Variavel(this.hashArquivo, variavel),
            new Literal(this.hashArquivo, Number(textoOuSimbolo.linha), tipo),
        ]);
    }

    protected async consumirSeSenao() {
        this.consumir(tiposDeSimbolos.QUE, 'Esperado expressão `QUE` após `SE`.');
        this.consumir(tiposDeSimbolos.NAO, 'Esperado expressão `NAO` após `QUE`.');
        this.consumir(tiposDeSimbolos.VAI, 'Esperado expressão `VAI` após `NAO`.');
        this.consumir(tiposDeSimbolos.DAR, 'Esperado expressão `DAR` após `VAI`.');
        this.consumir(tiposDeSimbolos.O, 'Esperado expressão `O` após `DAR`.');
        this.consumir(tiposDeSimbolos.QUE, 'Esperado expressão `QUE` após `O`.');
        this.consumir(tiposDeSimbolos.INTERROGACAO, 'Esperado expressão `?` após `QUE`.');
        this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, 'Esperado parêntese esquerdo após `?`.');
        const condicaoSeSenao = await this.expressao();
        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, 'Esperado parêntese direito após expressão de condição.');

        return {
            condicaoSeSenao,
        };
    }

    protected async consumirSe() {
        const simboloSe: SimboloInterface = this.consumir(tiposDeSimbolos.ELE, 'Esperado expressão `ELE`.');
        this.consumir(tiposDeSimbolos.QUE, 'Esperado expressão `QUE` após `ELE`.');
        this.consumir(tiposDeSimbolos.A, 'Esperado expressão `A` após `QUE`.');
        this.consumir(tiposDeSimbolos.GENTE, 'Esperado expressão `GENTE` após `A`.');
        this.consumir(tiposDeSimbolos.QUER, 'Esperado expressão `QUER` após `GENTE`.');
        this.consumir(tiposDeSimbolos.INTERROGACAO, 'Esperado expressão `?` após `QUER`.');
        this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, 'Esperado parêntese esquerdo após `?`.');
        const condicaoSe = await this.expressao();
        // @TODO: Verificar se é possível consumir os dois símbolos juntos.
        // Consumindo n == 1 || n == 2 separado.
        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, 'Esperado parêntese direito após expressão de condição.');

        return {
            simboloSe,
            condicaoSe,
        };
    }

    consumirSenao() {
        this.consumir(tiposDeSimbolos.NAO, 'Esperado expressão `NAO` após `SE`.');
        this.consumir(tiposDeSimbolos.VAI, 'Esperado expressão `VAI` após `NAO`.');
        this.consumir(tiposDeSimbolos.DAR, 'Esperado expressão `DAR` após `VAI`.');
        this.consumir(tiposDeSimbolos.NAO, 'Esperado expressão `NAO` após `DAR`.');
    }

    async resolverCaminhoSe() {
        let controle: boolean = true;
        const declaracoesEntao = [];
        while (controle) {
            switch (this.simbolos[this.atual].tipo) {
                case tiposDeSimbolos.BIRL:
                case tiposDeSimbolos.NAO:
                    controle = false;
                    break;
                case tiposDeSimbolos.QUE:
                    if (this.verificarTipoProximoSimbolo(tiposDeSimbolos.NAO)) {
                        controle = false;
                        break;
                    }
                default:
                    declaracoesEntao.push(await this.resolverDeclaracaoForaDeBloco());
            }
        }

        return new Bloco(
            this.hashArquivo,
            Number(this.simbolos[this.atual].linha),
            declaracoesEntao.filter((d) => d)
        );
    }

    async declaracaoSe(): Promise<Se> {
        const { condicaoSe } = await this.consumirSe();

        const caminhoEntão = await this.resolverCaminhoSe();

        const caminhoSeSenao = [];

        while (
            !this.verificarTipoSimboloAtual(tiposDeSimbolos.BIRL) &&
            !this.verificarTipoSimboloAtual(tiposDeSimbolos.NAO)
        ) {
            const { condicaoSeSenao } = await this.consumirSeSenao();

            const caminho = await this.resolverCaminhoSe();

            caminhoSeSenao.push({
                condicao: condicaoSeSenao,
                caminho: caminho,
            });
        }

        let caminhoSenao: Bloco | undefined;

        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.NAO)) {
            this.consumirSenao();
            const declaraçõesSenao = [];
            while (!this.verificarTipoSimboloAtual(tiposDeSimbolos.BIRL)) {
                declaraçõesSenao.push(await this.resolverDeclaracaoForaDeBloco());
            }
            caminhoSenao = new Bloco(
                this.hashArquivo,
                Number(this.simbolos[this.atual].linha),
                declaraçõesSenao.filter((d) => d)
            );
        }

        if (this.verificarTipoSimboloAtual(tiposDeSimbolos.BIRL)) {
            this.consumir(tiposDeSimbolos.BIRL, 'Esperado expressão `BIRL` após `SE`.');
        }

        return new Se(condicaoSe, caminhoEntão, caminhoSeSenao, caminhoSenao);
    }

    resolveSimboloInterfaceParaTiposDadosInterface(simbolo: SimboloInterface) {
        switch (simbolo.tipo) {
            case tiposDeSimbolos.TRAPEZIO:
                this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.DESCENDENTE);
            case tiposDeSimbolos.MONSTRO:
            case tiposDeSimbolos.MONSTRINHO:
            case tiposDeSimbolos.MONSTRAO:
                return 'numero';
            case tiposDeSimbolos.FRANGO:
                return 'texto';
            default:
                throw new Error('Tipo desconhecido');
        }
    }

    protected logicaComumParamentros(): ParametroInterface[] {
        const parametros: ParametroInterface[] = [];

        do {
            if (parametros.length >= 255) {
                this.erro(this.simbolos[this.atual], 'Não pode haver mais de 255 parâmetros');
            }

            const parametro: Partial<ParametroInterface> = {
                abrangencia: 'padrao',
            };

            const tipo = this.resolverTipo(this.simbolos[this.atual].tipo);
            const resolucaoTipo = this.resolveSimboloInterfaceParaTiposDadosInterface(tipo);
            parametro.tipoDado = resolucaoTipo;
            this.avancarEDevolverAnterior();
            parametro.nome = this.simbolos[this.atual];

            parametros.push(parametro as ParametroInterface);
            this.avancarEDevolverAnterior();

            if (this.simbolos[this.atual].tipo === tiposDeSimbolos.VIRGULA) {
                this.avancarEDevolverAnterior();
            }
        } while (![tiposDeSimbolos.PARENTESE_DIREITO].includes(this.simbolos[this.atual].tipo));
        return parametros;
    }

    async corpoDaFuncao(tipo: string): Promise<FuncaoConstruto> {
        const parenteseEsquerdo = this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, `Esperado '(' após o nome ${tipo}`);

        let paramentros: ParametroInterface[] = [];
        if (!this.verificarTipoSimboloAtual(tiposDeSimbolos.PARENTESE_DIREITO)) {
            paramentros = this.logicaComumParamentros();
        }
        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, "Esperado ')' após parâmetros.");
        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, "Esperado ')' após parâmetros.");

        let corpo: Declaracao[] = [];

        do {
            const declaracaoVetor = await this.resolverDeclaracaoForaDeBloco();
            if (Array.isArray(declaracaoVetor)) {
                corpo.push(...declaracaoVetor.filter((declaracao): declaracao is Declaracao => Boolean(declaracao)));
            } else if (declaracaoVetor) {
                corpo.push(declaracaoVetor);
            }
        } while (![tiposDeSimbolos.BIRL].includes(this.simbolos[this.atual].tipo));

        return new FuncaoConstruto(
            this.hashArquivo,
            Number(parenteseEsquerdo.linha),
            paramentros,
            corpo.filter((c) => c)
        );
    }

    async declacacaoEnquanto(): Promise<Enquanto> {
        const simboloEnquanto: SimboloInterface = this.consumir(
            tiposDeSimbolos.NEGATIVA,
            'Esperado expressão `NEGATIVA`.'
        );
        this.consumir(tiposDeSimbolos.BAMBAM, 'Esperado expressão `BAMBAM` após `NEGATIVA`.');
        this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, 'Esperado parêntese esquerdo após `BAMBAM`.');
        const condicao = await this.expressao(); // E para ser um binario.
        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, 'Esperado parêntese direito após expressão de condição.');
        const declaracoes = [];
        while (!this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.BIRL)) {
            declaracoes.push(await this.resolverDeclaracaoForaDeBloco());
        }

        return new Enquanto(
            condicao,
            new Bloco(
                simboloEnquanto.hashArquivo,
                Number(simboloEnquanto.linha),
                declaracoes.filter((d) => d)
            )
        );
    }

    declaracaoSustar(): Sustar {
        this.consumir(tiposDeSimbolos.SAI, 'Esperado expressão `SAI`.');
        this.consumir(tiposDeSimbolos.FILHO, 'Esperado expressão `FILHO` após `SAI`.');
        this.consumir(tiposDeSimbolos.DA, 'Esperado expressão `DA` após `FILHO`.');
        this.consumir(tiposDeSimbolos.PUTA, 'Esperado expressão `PUTA` após `DA`.');
        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado expressão `PONTO_E_VIRGULA` após `PUTA`.');
        return new Sustar(this.simbolos[this.atual - 1]);
    }

    declaracaoContinua(): Continua {
        this.consumir(tiposDeSimbolos.VAMO, 'Esperado expressão `VAMO`.');
        this.consumir(tiposDeSimbolos.MONSTRO, 'Esperado expressão `MONSTRO` após `VAMO`.');
        this.consumir(tiposDeSimbolos.PONTO_E_VIRGULA, 'Esperado expressão `PONTO_E_VIRGULA` após `MONSTRO`.');

        return new Continua(this.simbolos[this.atual - 1]);
    }

    resolverTipo(tipo: string): SimboloInterface {
        switch (tipo) {
            case tiposDeSimbolos.TRAPEZIO:
                this.verificarSeSimboloAtualEIgualA(tiposDeSimbolos.DESCENDENTE);
            case tiposDeSimbolos.MONSTRAO:
            case tiposDeSimbolos.MONSTRINHO:
            case tiposDeSimbolos.MONSTRO:
            case tiposDeSimbolos.FRANGO:
            case tiposDeSimbolos.BICEPS:
                return this.simbolos[this.atual];
            default:
                throw new Error('Esperado tipo da função');
        }
    }

    async funcao(tipo: string): Promise<FuncaoDeclaracao> {
        this.consumir(tiposDeSimbolos.OH, 'Esperado expressão `OH`.');
        this.consumir(tiposDeSimbolos.O, 'Esperado expressão `O` após `OH`.');
        this.consumir(tiposDeSimbolos.HOME, 'Esperado expressão `HOME` após `O`.');
        this.consumir(tiposDeSimbolos.AI, 'Esperado expressão `AI` após `HOME`.');
        this.consumir(tiposDeSimbolos.PO, 'Esperado expressão `PO` após `AI`.');
        this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, 'Esperado parêntese esquerdo após `PO`.');

        let tipoRetorno: SimboloInterface = this.resolverTipo(this.simbolos[this.atual].tipo);
        this.avancarEDevolverAnterior();
        const nomeFuncao: SimboloInterface = this.consumir(
            tiposDeSimbolos.IDENTIFICADOR,
            'Esperado nome da função apos a declaração do tipo.'
        );

        return new FuncaoDeclaracao(nomeFuncao, await this.corpoDaFuncao(tipo), tipoRetorno.tipo);
    }

    async declaracaoChamadaFuncao(): Promise<Chamada> {
        const declaracaoInicio = this.consumir(tiposDeSimbolos.AJUDA, 'Esperado expressão `AJUDA`.');
        this.consumir(tiposDeSimbolos.O, 'Esperado expressão `O` após `AJUDA`.');
        this.consumir(tiposDeSimbolos.MALUCO, 'Esperado expressão `MALUCO` após `O`.');
        this.consumir(tiposDeSimbolos.TA, 'Esperado expressão `TA` após `MALUCO`.');
        this.consumir(tiposDeSimbolos.DOENTE, 'Esperado expressão `DOENTE` após `TA`.');
        let expressao = await this.primario();
        this.consumir(tiposDeSimbolos.PARENTESE_ESQUERDO, 'Esperado parêntese esquerdo após `DOENTE`.');

        const parametros = [];
        while (!this.verificarTipoSimboloAtual(tiposDeSimbolos.PARENTESE_DIREITO)) {
            parametros.push(await this.expressao());
            if (this.verificarTipoSimboloAtual(tiposDeSimbolos.VIRGULA)) {
                this.avancarEDevolverAnterior();
            }
        }

        this.consumir(tiposDeSimbolos.PARENTESE_DIREITO, 'Esperado parêntese direito após lista de parâmetros.');

        return new Chamada(declaracaoInicio.hashArquivo, expressao, parametros);
    }

    async resolverDeclaracaoForaDeBloco(): Promise<any> {
        try {
            const simboloAtual = this.simbolos[this.atual];
            switch (simboloAtual.tipo) {
                case tiposDeSimbolos.INCREMENTAR:
                case tiposDeSimbolos.DECREMENTAR:
                    const adicionaOuSubtrai = this.consumir(
                        simboloAtual.tipo,
                        'Esperado expressão `INCREMENTAR` ou `DECREMENTAR`.'
                    );
                    if (this.verificarTipoSimboloAtual(tiposDeSimbolos.IDENTIFICADOR)) {
                        const identificador = this.consumir(
                            tiposDeSimbolos.IDENTIFICADOR,
                            'Esperado expressão `IDENTIFICADOR`.'
                        );
                        return new Unario(
                            this.hashArquivo,
                            adicionaOuSubtrai,
                            new Variavel(this.hashArquivo, identificador),
                            'ANTES'
                        );
                    }
                    return;
                case tiposDeSimbolos.BORA:
                    return this.declaracaoRetorna();
                case tiposDeSimbolos.SAI:
                    return this.declaracaoSustar();
                case tiposDeSimbolos.VAMO:
                    return this.declaracaoContinua();
                case tiposDeSimbolos.QUE:
                    return this.expressaoLeia();
                case tiposDeSimbolos.ELE:
                    return this.declaracaoSe();
                case tiposDeSimbolos.NEGATIVA:
                    return this.declacacaoEnquanto();
                case tiposDeSimbolos.MAIS:
                    return this.declaracaoPara();
                case tiposDeSimbolos.MONSTRO:
                case tiposDeSimbolos.MONSTRINHO:
                case tiposDeSimbolos.MONSTRAO:
                    return this.declaracaoInteiros();
                case tiposDeSimbolos.BICEPS:
                case tiposDeSimbolos.FRANGO:
                    return this.declaracaoCaracteres();
                case tiposDeSimbolos.TRAPEZIO:
                    return this.declaracaoPontoFlutuante();
                case tiposDeSimbolos.OH:
                    return this.funcao('funcao');
                case tiposDeSimbolos.AJUDA:
                    return this.declaracaoChamadaFuncao();
                case tiposDeSimbolos.CE:
                    return this.declaracaoEscreva();
                case tiposDeSimbolos.PONTO_E_VIRGULA:
                case tiposDeSimbolos.QUEBRA_LINHA:
                    this.avancarEDevolverAnterior();
                    return null;
                case tiposDeSimbolos.IDENTIFICADOR:
                    const simboloIdentificador: SimboloInterface = this.simbolos[this.atual];
                    if (
                        this.simbolos[this.atual + 1] &&
                        [tiposDeSimbolos.DECREMENTAR, tiposDeSimbolos.INCREMENTAR].includes(
                            this.simbolos[this.atual + 1].tipo
                        )
                    ) {
                        this.avancarEDevolverAnterior();
                        const simboloIncrementoDecremento: SimboloInterface = this.avancarEDevolverAnterior();
                        return new Unario(
                            this.hashArquivo,
                            simboloIncrementoDecremento,
                            new Variavel(this.hashArquivo, simboloIdentificador),
                            'DEPOIS'
                        );
                    }

                    return await this.expressao();
                default:
                    return await this.expressao();
            }
        } catch (erro: any) {
            this.sincronizar();
            this.erros.push(erro);
            return undefined;
        }
    }

    /**
     * Usado quando há erros na avaliação sintática.
     * Garante que o avaliador sintático não entre em _loop_ infinito.
     * @returns Sempre retorna `void`.
     */
    protected sincronizar(): void {
        this.avancarEDevolverAnterior(); // avança além do token com erro

        while (!this.estaNoFinal()) {
            // Uma palavra-chave de início de declaração ou fecha-chave à frente:
            // retorna SEM consumir o token, para que o chamador o analise normalmente.
            switch (this.simbolos[this.atual].tipo) {
                case tiposDeSimbolos.PARA:
                case tiposDeSimbolos.SE:
                case tiposDeSimbolos.ENQUANTO:
                case tiposDeSimbolos.ESCREVER:
                    return;
            }

            this.avancarEDevolverAnterior();
        }
    }

    async analisar(
        retornoLexador: RetornoLexadorInterface<SimboloInterface>,
        _: number
    ): Promise<RetornoAvaliadorSintaticoInterface<Declaracao>> {
        this.erros = [];
        this.blocos = 0;
        this.atual = 0;
        this.verificarQuebraLinha = true;

        this.simbolos = retornoLexador.simbolos;
        const declaracoes: Declaracao[] = await this.validarEscopoPrograma();

        return {
            declaracoes: declaracoes.filter((d) => d),
            erros: this.erros,
        } as RetornoAvaliadorSintaticoInterface<Declaracao>;
    }
}
