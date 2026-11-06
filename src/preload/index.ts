// Única ponte entre renderer e main: window.esteira, mínima e tipada.
import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron'
import { CANAIS } from '../shared/canais'
import type { LeituraEstoque, StatusObservacao } from '../shared/estoque'
import type { AppInfo, Config, Contador, EstadoAtualizacao, ExportarPlanilha, Notificacao, SalvarArquivo } from '../shared/ipc'
import type { CandidatoFipe, MesFipe, OpcaoFipe, PrecoFipe, ResultadoFipeVeiculo, VeiculoFipe } from '../shared/fipe'
import type { Novidade } from '../shared/novidades'

const api = {
  sessao: {
    ler: (chave: string): Promise<string | null> => ipcRenderer.invoke(CANAIS.sessaoLer, chave),
    salvar: (chave: string, valor: string): Promise<void> =>
      ipcRenderer.invoke(CANAIS.sessaoSalvar, chave, valor),
    remover: (chave: string): Promise<void> => ipcRenderer.invoke(CANAIS.sessaoRemover, chave)
  },
  app: {
    info: (): Promise<AppInfo> => ipcRenderer.invoke(CANAIS.appInfo),
    notificar: (n: Notificacao): Promise<void> => ipcRenderer.invoke(CANAIS.appNotificar, n),
    contador: (c: Contador): Promise<void> => ipcRenderer.invoke(CANAIS.appContador, c),
    abrirExterno: (url: string): Promise<void> => ipcRenderer.invoke(CANAIS.appAbrirExterno, url),
    onNavegar: (cb: (rota: string) => void): (() => void) => {
      const ouvinte = (_: IpcRendererEvent, rota: string): void => cb(rota)
      ipcRenderer.on(CANAIS.eventoNavegar, ouvinte)
      return () => ipcRenderer.off(CANAIS.eventoNavegar, ouvinte)
    }
  },
  estoque: {
    status: (): Promise<StatusObservacao> => ipcRenderer.invoke(CANAIS.estoqueStatus),
    observar: (ativo: boolean): Promise<StatusObservacao> => ipcRenderer.invoke(CANAIS.estoqueObservar, ativo),
    escolherPasta: (): Promise<{ pasta: string; planilhas: number } | { erro: string } | null> =>
      ipcRenderer.invoke(CANAIS.estoqueEscolherPasta),
    lerMaisRecente: (): Promise<LeituraEstoque | null> => ipcRenderer.invoke(CANAIS.estoqueLerMaisRecente),
    ultimaLeitura: (): Promise<LeituraEstoque | null> => ipcRenderer.invoke(CANAIS.estoqueUltimaLeitura),
    onNovoArquivo: (cb: (leitura: LeituraEstoque) => void): (() => void) => {
      const ouvinte = (_: IpcRendererEvent, leitura: LeituraEstoque): void => cb(leitura)
      ipcRenderer.on(CANAIS.eventoEstoqueNovoArquivo, ouvinte)
      return () => ipcRenderer.off(CANAIS.eventoEstoqueNovoArquivo, ouvinte)
    }
  },
  atualizacao: {
    estado: (): Promise<EstadoAtualizacao> => ipcRenderer.invoke(CANAIS.atualizacaoEstado),
    procurar: (): Promise<EstadoAtualizacao> => ipcRenderer.invoke(CANAIS.atualizacaoProcurar),
    reiniciar: (): Promise<void> => ipcRenderer.invoke(CANAIS.atualizacaoReiniciar),
    novidades: (): Promise<Novidade[]> => ipcRenderer.invoke(CANAIS.appNovidades),
    onEstado: (cb: (e: EstadoAtualizacao) => void): (() => void) => {
      const ouvinte = (_: IpcRendererEvent, e: EstadoAtualizacao): void => cb(e)
      ipcRenderer.on(CANAIS.eventoAtualizacao, ouvinte)
      return () => ipcRenderer.off(CANAIS.eventoAtualizacao, ouvinte)
    }
  },
  arquivo: {
    /** Abre "Salvar como" e grava; devolve o caminho ou null se cancelado. */
    salvar: (a: SalvarArquivo): Promise<string | null> => ipcRenderer.invoke(CANAIS.arquivoSalvar, a)
  },
  planilha: {
    /** Gera a planilha de vendas do mês, abre "Salvar como" e grava; null se cancelado. */
    exportar: (p: ExportarPlanilha): Promise<string | null> => ipcRenderer.invoke(CANAIS.planilhaExportar, p)
  },
  fipe: {
    meses: (): Promise<MesFipe[]> => ipcRenderer.invoke(CANAIS.fipeMeses),
    marcas: (referencia: number): Promise<OpcaoFipe[]> => ipcRenderer.invoke(CANAIS.fipeMarcas, { referencia }),
    modelos: (referencia: number, marca: number): Promise<OpcaoFipe[]> =>
      ipcRenderer.invoke(CANAIS.fipeModelos, { referencia, marca }),
    anos: (referencia: number, marca: number, modelo: number): Promise<OpcaoFipe[]> =>
      ipcRenderer.invoke(CANAIS.fipeAnos, { referencia, marca, modelo }),
    /** Preço no mês de referência e no mês anterior a ele. */
    comparar: (
      referencia: number,
      c: Pick<CandidatoFipe, 'marca' | 'modelo' | 'ano'>
    ): Promise<{ atual: PrecoFipe | null; anterior: PrecoFipe | null }> =>
      ipcRenderer.invoke(CANAIS.fipeComparar, { referencia, ...c }),
    /** Acha o carro na FIPE pela descrição do Bravos. */
    doVeiculo: (v: VeiculoFipe): Promise<ResultadoFipeVeiculo> => ipcRenderer.invoke(CANAIS.fipeVeiculo, v),
    /** Guarda a versão escolhida para esse carro: da próxima vez sai sozinha. */
    lembrar: (descricao: string, anoModelo: number, escolha: CandidatoFipe): Promise<void> =>
      ipcRenderer.invoke(CANAIS.fipeLembrar, { descricao, anoModelo, escolha })
  },
  config: {
    ler: (): Promise<Config> => ipcRenderer.invoke(CANAIS.configLer),
    salvar: (parcial: Partial<Config>): Promise<Config> =>
      ipcRenderer.invoke(CANAIS.configSalvar, parcial)
  }
}

export type EsteiraApi = typeof api

contextBridge.exposeInMainWorld('esteira', api)
