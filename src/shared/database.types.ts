export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      consulta_publica_log: {
        Row: {
          chave_hash: string
          created_at: string
          id: number
          ip_hash: string
          placa_busca: string
        }
        ComputedFields: never
        Insert: {
          chave_hash: string
          created_at?: string
          id?: never
          ip_hash: string
          placa_busca: string
        }
        Update: {
          chave_hash?: string
          created_at?: string
          id?: never
          ip_hash?: string
          placa_busca?: string
        }
        Relationships: []
      }
      contatos_processo: {
        Row: {
          chave: string
          nome: string
          telefone: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          chave: string
          nome?: string
          telefone?: string | null
          updated_at?: string
          whatsapp?: never
        }
        Update: {
          chave?: string
          nome?: string
          telefone?: string | null
          updated_at?: string
          whatsapp?: never
        }
        Relationships: []
      }
      demanda_documentos: {
        Row: {
          arquivo: string | null
          autor_id: string
          created_at: string
          dados: NonNullable<Json>
          data_documento: string | null
          demanda_id: string
          id: string
          numero: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          arquivo?: string | null
          autor_id: string
          created_at?: string
          dados?: NonNullable<Json>
          data_documento?: string | null
          demanda_id: string
          id?: string
          numero?: string | null
          tipo: string
        }
        Update: {
          arquivo?: string | null
          autor_id?: string
          created_at?: string
          dados?: NonNullable<Json>
          data_documento?: string | null
          demanda_id?: string
          id?: string
          numero?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "demanda_documentos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demanda_documentos_demanda_id_fkey"
            columns: ["demanda_id"]
            isOneToOne: false
            referencedRelation: "demandas"
            referencedColumns: ["id"]
          },
        ]
      }
      demanda_etapas: {
        Row: {
          autor_id: string
          comentario: string | null
          created_at: string
          de_etapa: Database["public"]["Enums"]["etapa_documento"] | null
          demanda_id: string
          id: number
          para_etapa: Database["public"]["Enums"]["etapa_documento"]
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          comentario?: string | null
          created_at?: string
          de_etapa?: Database["public"]["Enums"]["etapa_documento"] | null
          demanda_id: string
          id?: never
          para_etapa: Database["public"]["Enums"]["etapa_documento"]
        }
        Update: {
          autor_id?: string
          comentario?: string | null
          created_at?: string
          de_etapa?: Database["public"]["Enums"]["etapa_documento"] | null
          demanda_id?: string
          id?: never
          para_etapa?: Database["public"]["Enums"]["etapa_documento"]
        }
        Relationships: [
          {
            foreignKeyName: "demanda_etapas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demanda_etapas_demanda_id_fkey"
            columns: ["demanda_id"]
            isOneToOne: false
            referencedRelation: "demandas"
            referencedColumns: ["id"]
          },
        ]
      }
      demanda_eventos: {
        Row: {
          autor_id: string
          comentario: string | null
          created_at: string
          de_status: Database["public"]["Enums"]["status_demanda"] | null
          demanda_id: string
          id: number
          para_status: Database["public"]["Enums"]["status_demanda"]
        }
        ComputedFields: never
        Insert: {
          autor_id: string
          comentario?: string | null
          created_at?: string
          de_status?: Database["public"]["Enums"]["status_demanda"] | null
          demanda_id: string
          id?: never
          para_status: Database["public"]["Enums"]["status_demanda"]
        }
        Update: {
          autor_id?: string
          comentario?: string | null
          created_at?: string
          de_status?: Database["public"]["Enums"]["status_demanda"] | null
          demanda_id?: string
          id?: never
          para_status?: Database["public"]["Enums"]["status_demanda"]
        }
        Relationships: [
          {
            foreignKeyName: "demanda_eventos_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demanda_eventos_demanda_id_fkey"
            columns: ["demanda_id"]
            isOneToOne: false
            referencedRelation: "demandas"
            referencedColumns: ["id"]
          },
        ]
      }
      demandas: {
        Row: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          codigo?: never
          created_at?: string
          data_emissao_nf?: string | null
          data_emissao_proposta?: string | null
          data_liberacao?: never
          documento_veiculo?:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde?: string | null
          etapa_documento?:
            | Database["public"]["Enums"]["etapa_documento"]
            | null
          id?: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo?: string | null
          numero_nf?: string | null
          numero_proposta?: string | null
          observacao?: string | null
          observacao_autor?: string | null
          observacao_documento?: string | null
          pre_documento?: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em?: string | null
          pre_documento_por?: string | null
          observacao_em?: string | null
          pasta?: string | null
          placa: string
          placa_busca: string
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["status_demanda"]
          status_desde?: string
          updated_at?: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id?: string
        }
        Update: {
          codigo?: never
          created_at?: string
          data_emissao_nf?: string | null
          data_emissao_proposta?: string | null
          data_liberacao?: never
          documento_veiculo?:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde?: string | null
          etapa_documento?:
            | Database["public"]["Enums"]["etapa_documento"]
            | null
          id?: string
          loja_proposta_id?: number
          lojista_id?: string
          motivo_ultimo?: string | null
          numero_nf?: string | null
          numero_proposta?: string | null
          observacao?: string | null
          observacao_autor?: string | null
          observacao_documento?: string | null
          pre_documento?: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em?: string | null
          pre_documento_por?: string | null
          observacao_em?: string | null
          pasta?: string | null
          placa?: string
          placa_busca?: string
          responsavel_id?: string | null
          status?: Database["public"]["Enums"]["status_demanda"]
          status_desde?: string
          updated_at?: string
          valor_venda?: number
          veiculo_id?: string
          veiculo_snapshot?: NonNullable<Json>
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "demandas_loja_proposta_id_fkey"
            columns: ["loja_proposta_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandas_lojista_id_fkey"
            columns: ["lojista_id"]
            isOneToOne: false
            referencedRelation: "lojistas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandas_observacao_autor_fkey"
            columns: ["observacao_autor"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandas_responsavel_id_fkey"
            columns: ["responsavel_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandas_veiculo_id_fkey"
            columns: ["veiculo_id"]
            isOneToOne: false
            referencedRelation: "veiculos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "demandas_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      empresas_acordo: {
        Row: {
          cidade: string
          cnpj: string
          created_at: string
          id: number
          procuradores: string
          razao_social: string
        }
        ComputedFields: never
        Insert: {
          cidade?: string
          cnpj: string
          created_at?: string
          id?: never
          procuradores?: string
          razao_social: string
        }
        Update: {
          cidade?: string
          cnpj?: string
          created_at?: string
          id?: never
          procuradores?: string
          razao_social?: string
        }
        Relationships: []
      }
      importacoes_estoque: {
        Row: {
          arquivo: string
          arquivo_modificado_em: string | null
          atualizados: number
          autor_id: string
          created_at: string
          erros: number
          forcado: boolean
          id: number
          mantidos: number
          novos: number
          sairam: number
          total_linhas: number
        }
        ComputedFields: never
        Insert: {
          arquivo: string
          arquivo_modificado_em?: string | null
          atualizados?: number
          autor_id: string
          created_at?: string
          erros?: number
          forcado?: boolean
          id?: never
          mantidos?: number
          novos?: number
          sairam?: number
          total_linhas?: number
        }
        Update: {
          arquivo?: string
          arquivo_modificado_em?: string | null
          atualizados?: number
          autor_id?: string
          created_at?: string
          erros?: number
          forcado?: boolean
          id?: never
          mantidos?: number
          novos?: number
          sairam?: number
          total_linhas?: number
        }
        Relationships: [
          {
            foreignKeyName: "importacoes_estoque_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      linkagem_aprovadores: {
        Row: {
          created_at: string
          user_id: string
          usuario_bravos: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          usuario_bravos?: number | null
        }
        Update: {
          created_at?: string
          user_id?: string
          usuario_bravos?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "linkagem_aprovadores_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      linkagem_eventos: {
        Row: {
          detalhe: NonNullable<Json>
          em: string
          id: number
          linkagem_id: number
          quem: string | null
          tipo: string
        }
        ComputedFields: never
        Insert: {
          detalhe?: NonNullable<Json>
          em?: string
          id?: never
          linkagem_id: number
          quem?: string | null
          tipo: string
        }
        Update: {
          detalhe?: NonNullable<Json>
          em?: string
          id?: never
          linkagem_id?: number
          quem?: string | null
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "linkagem_eventos_linkagem_id_fkey"
            columns: ["linkagem_id"]
            isOneToOne: false
            referencedRelation: "linkagens"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linkagem_eventos_quem_fkey"
            columns: ["quem"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      linkagem_ponte: {
        Row: {
          id: number
          mensagem: string | null
          oracle_ok: boolean | null
          versao: string | null
          visto_em: string | null
        }
        ComputedFields: never
        Insert: {
          id?: number
          mensagem?: string | null
          oracle_ok?: boolean | null
          versao?: string | null
          visto_em?: string | null
        }
        Update: {
          id?: number
          mensagem?: string | null
          oracle_ok?: boolean | null
          versao?: string | null
          visto_em?: string | null
        }
        Relationships: []
      }
      linkagens: {
        Row: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        ComputedFields: never
        Insert: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          avaliacao_bravos?: number | null
          avisos?: string[]
          cliente: number
          created_at?: string
          decidido_por?: string | null
          empresa: number
          gravado_em?: string | null
          id?: never
          loja_id: number
          motivo?: string | null
          origem?: Json | null
          origem_avaliacao?: number | null
          origem_empresa?: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome?: string | null
          status?: Database["public"]["Enums"]["status_linkagem"]
          tentativas?: number
          updated_at?: string
          validade_origem?: string | null
          valor_aprovado?: number | null
          valor_avaliado?: number | null
        }
        Update: {
          aprovado_em?: string | null
          aprovado_por?: string | null
          avaliacao_bravos?: number | null
          avisos?: string[]
          cliente?: number
          created_at?: string
          decidido_por?: string | null
          empresa?: number
          gravado_em?: string | null
          id?: never
          loja_id?: number
          motivo?: string | null
          origem?: Json | null
          origem_avaliacao?: number | null
          origem_empresa?: number | null
          placa?: string
          revenda?: number
          solicitante?: string
          solicitante_nome?: string | null
          status?: Database["public"]["Enums"]["status_linkagem"]
          tentativas?: number
          updated_at?: string
          validade_origem?: string | null
          valor_aprovado?: number | null
          valor_avaliado?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "linkagens_aprovado_por_fkey"
            columns: ["aprovado_por"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linkagens_decidido_por_fkey"
            columns: ["decidido_por"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linkagens_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "linkagens_solicitante_fkey"
            columns: ["solicitante"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      lojas: {
        Row: {
          ativa: boolean
          codigo: string
          created_at: string
          empresa_acordo_id: number | null
          id: number
          nome: string
        }
        ComputedFields: never
        Insert: {
          ativa?: boolean
          codigo: string
          created_at?: string
          empresa_acordo_id?: number | null
          id?: never
          nome: string
        }
        Update: {
          ativa?: boolean
          codigo?: string
          created_at?: string
          empresa_acordo_id?: number | null
          id?: never
          nome?: string
        }
        Relationships: [
          {
            foreignKeyName: "lojas_empresa_acordo_id_fkey"
            columns: ["empresa_acordo_id"]
            isOneToOne: false
            referencedRelation: "empresas_acordo"
            referencedColumns: ["id"]
          },
        ]
      }
      lojistas: {
        Row: {
          bairro: string | null
          cep: string | null
          cidade: string | null
          created_at: string
          created_by: string | null
          documento: string
          email: string | null
          endereco: string | null
          id: string
          nome_fantasia: string | null
          origem: string
          pasta_documentos: string | null
          razao_social: string
          situacao_cadastral: string | null
          telefone: string | null
          tipo: Database["public"]["Enums"]["tipo_documento"]
          uf: string | null
          updated_at: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          documento: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome_fantasia?: string | null
          origem?: string
          pasta_documentos?: string | null
          razao_social: string
          situacao_cadastral?: string | null
          telefone?: string | null
          tipo: Database["public"]["Enums"]["tipo_documento"]
          uf?: string | null
          updated_at?: string
          whatsapp?: never
        }
        Update: {
          bairro?: string | null
          cep?: string | null
          cidade?: string | null
          created_at?: string
          created_by?: string | null
          documento?: string
          email?: string | null
          endereco?: string | null
          id?: string
          nome_fantasia?: string | null
          origem?: string
          pasta_documentos?: string | null
          razao_social?: string
          situacao_cadastral?: string | null
          telefone?: string | null
          tipo?: Database["public"]["Enums"]["tipo_documento"]
          uf?: string | null
          updated_at?: string
          whatsapp?: never
        }
        Relationships: [
          {
            foreignKeyName: "lojistas_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      modelos_documento: {
        Row: {
          chave: string
          texto: string
          titulo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chave: string
          texto: string
          titulo: string
          updated_at?: string
        }
        Update: {
          chave?: string
          texto?: string
          titulo?: string
          updated_at?: string
        }
        Relationships: []
      }
      perfis: {
        Row: {
          ativo: boolean
          created_at: string
          email: string | null
          id: string
          loja_id: number | null
          nome: string
          papel: Database["public"]["Enums"]["papel_usuario"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id: string
          loja_id?: number | null
          nome: string
          papel?: Database["public"]["Enums"]["papel_usuario"]
          updated_at?: string
        }
        Update: {
          ativo?: boolean
          created_at?: string
          email?: string | null
          id?: string
          loja_id?: number | null
          nome?: string
          papel?: Database["public"]["Enums"]["papel_usuario"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "perfis_loja_id_fkey"
            columns: ["loja_id"]
            isOneToOne: false
            referencedRelation: "lojas"
            referencedColumns: ["id"]
          },
        ]
      }
      planilha_vendas: {
        Row: {
          ano: string | null
          anunciante: string | null
          classificacao: string | null
          created_at: string
          data_venda: string
          demanda_id: string
          dias_estoque: number | null
          excluida_em: string | null
          faturado: string | null
          fipe: number | null
          lojista: string | null
          motivo_exclusao: string | null
          placa: string
          repassador: string | null
          tipo_venda: string | null
          transf_margem: number | null
          updated_at: string
          updated_by: string | null
          valor_compra: number | null
          valor_vendido: number | null
          veiculo: string | null
          vendedor_id: string
        }
        ComputedFields: never
        Insert: {
          ano?: string | null
          anunciante?: string | null
          classificacao?: string | null
          created_at?: string
          data_venda: string
          demanda_id: string
          dias_estoque?: number | null
          excluida_em?: string | null
          faturado?: string | null
          fipe?: number | null
          lojista?: string | null
          motivo_exclusao?: string | null
          placa: string
          repassador?: string | null
          tipo_venda?: string | null
          transf_margem?: number | null
          updated_at?: string
          updated_by?: string | null
          valor_compra?: number | null
          valor_vendido?: number | null
          veiculo?: string | null
          vendedor_id: string
        }
        Update: {
          ano?: string | null
          anunciante?: string | null
          classificacao?: string | null
          created_at?: string
          data_venda?: string
          demanda_id?: string
          dias_estoque?: number | null
          excluida_em?: string | null
          faturado?: string | null
          fipe?: number | null
          lojista?: string | null
          motivo_exclusao?: string | null
          placa?: string
          repassador?: string | null
          tipo_venda?: string | null
          transf_margem?: number | null
          updated_at?: string
          updated_by?: string | null
          valor_compra?: number | null
          valor_vendido?: number | null
          veiculo?: string | null
          vendedor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "planilha_vendas_demanda_id_fkey"
            columns: ["demanda_id"]
            isOneToOne: true
            referencedRelation: "demandas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planilha_vendas_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "planilha_vendas_vendedor_id_fkey"
            columns: ["vendedor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      veiculos: {
        Row: {
          ano_fabricacao: number | null
          ano_modelo: number | null
          chassi: string | null
          codigo_bravos: string | null
          cor: string | null
          created_at: string
          created_by: string | null
          dados_bravos: Json | null
          dias_em_estoque: number | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          em_estoque: boolean
          filial_estoque: string | null
          id: string
          km: number | null
          marca: string
          modelo: string
          origem: string
          placa: string
          placa_busca: string
          renavam: string | null
          saiu_do_estoque_em: string | null
          ultima_importacao_id: number | null
          updated_at: string
          versao: string | null
        }
        ComputedFields: never
        Insert: {
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          chassi?: string | null
          codigo_bravos?: string | null
          cor?: string | null
          created_at?: string
          created_by?: string | null
          dados_bravos?: Json | null
          dias_em_estoque?: number | null
          documento_veiculo?:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          em_estoque?: boolean
          filial_estoque?: string | null
          id?: string
          km?: number | null
          marca: string
          modelo: string
          origem?: string
          placa: string
          placa_busca: string
          renavam?: string | null
          saiu_do_estoque_em?: string | null
          ultima_importacao_id?: number | null
          updated_at?: string
          versao?: string | null
        }
        Update: {
          ano_fabricacao?: number | null
          ano_modelo?: number | null
          chassi?: string | null
          codigo_bravos?: string | null
          cor?: string | null
          created_at?: string
          created_by?: string | null
          dados_bravos?: Json | null
          dias_em_estoque?: number | null
          documento_veiculo?:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          em_estoque?: boolean
          filial_estoque?: string | null
          id?: string
          km?: number | null
          marca?: string
          modelo?: string
          origem?: string
          placa?: string
          placa_busca?: string
          renavam?: string | null
          saiu_do_estoque_em?: string | null
          ultima_importacao_id?: number | null
          updated_at?: string
          versao?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "veiculos_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "veiculos_ultima_importacao_id_fkey"
            columns: ["ultima_importacao_id"]
            isOneToOne: false
            referencedRelation: "importacoes_estoque"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_bloqueados: {
        Row: {
          autor_id: string | null
          created_at: string
          nome: string | null
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          created_at?: string
          nome?: string | null
          whatsapp: string
        }
        Update: {
          autor_id?: string | null
          created_at?: string
          nome?: string | null
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_bloqueados_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_conversas: {
        Row: {
          created_at: string
          grupo: boolean
          id: string
          lojista_id: string | null
          nao_lidas: number
          nome: string | null
          ultima_mensagem: string | null
          ultima_mensagem_em: string | null
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          grupo?: boolean
          id?: string
          lojista_id?: string | null
          nao_lidas?: number
          nome?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_em?: string | null
          whatsapp: string
        }
        Update: {
          created_at?: string
          grupo?: boolean
          id?: string
          lojista_id?: string | null
          nao_lidas?: number
          nome?: string | null
          ultima_mensagem?: string | null
          ultima_mensagem_em?: string | null
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_conversas_lojista_id_fkey"
            columns: ["lojista_id"]
            isOneToOne: false
            referencedRelation: "lojistas"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_mensagens: {
        Row: {
          autor_id: string | null
          autor_nome: string | null
          conversa_id: string | null
          created_at: string
          demanda_id: string | null
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          lojista_id: string | null
          midia_caminho: string | null
          midia_nome: string | null
          processada_em: string | null
          status: string
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        ComputedFields: never
        Insert: {
          autor_id?: string | null
          autor_nome?: string | null
          conversa_id?: string | null
          created_at?: string
          demanda_id?: string | null
          direcao: string
          enviada_em?: string | null
          erro?: string | null
          id?: string
          lojista_id?: string | null
          midia_caminho?: string | null
          midia_nome?: string | null
          processada_em?: string | null
          status?: string
          tentativas?: number
          texto?: string
          tipo?: string
          wa_id?: string | null
        }
        Update: {
          autor_id?: string | null
          autor_nome?: string | null
          conversa_id?: string | null
          created_at?: string
          demanda_id?: string | null
          direcao?: string
          enviada_em?: string | null
          erro?: string | null
          id?: string
          lojista_id?: string | null
          midia_caminho?: string | null
          midia_nome?: string | null
          processada_em?: string | null
          status?: string
          tentativas?: number
          texto?: string
          tipo?: string
          wa_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "whatsapp_mensagens_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfis"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_mensagens_conversa_id_fkey"
            columns: ["conversa_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_conversas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_mensagens_demanda_id_fkey"
            columns: ["demanda_id"]
            isOneToOne: false
            referencedRelation: "demandas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "whatsapp_mensagens_lojista_id_fkey"
            columns: ["lojista_id"]
            isOneToOne: false
            referencedRelation: "lojistas"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_status: {
        Row: {
          atualizado_em: string
          conectado: boolean
          id: number
          numero: string | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string
          conectado?: boolean
          id?: number
          numero?: string | null
        }
        Update: {
          atualizado_em?: string
          conectado?: boolean
          id?: number
          numero?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      anotar_processo: {
        Args: { p_demanda: string; p_texto: string }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apagar_conversa: {
        Args: { p_bloquear?: boolean; p_conversa: string }
        Returns: undefined
      }
      aprovar_linkagem: {
        Args: { p_confirmar_vencida?: boolean; p_id: number; p_valor: number }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      avancar_etapa: {
        Args: {
          p_comentario?: string
          p_demanda: string
          p_para: Database["public"]["Enums"]["etapa_documento"]
        }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      avancar_status: {
        Args: {
          p_comentario?: string
          p_dados?: Json
          p_demanda: string
          p_para: Database["public"]["Enums"]["status_demanda"]
        }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      aviso_precisa_confirmar: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cancelar_aviso: { Args: { p_mensagem: string }; Returns: undefined }
      cancelar_linkagem: {
        Args: { p_id: number }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      codigo_demanda: { Args: { p_codigo: number }; Returns: string }
      confirmar_aviso: {
        Args: { p_mensagem: string; p_telefone?: string }
        Returns: {
          autor_id: string | null
          autor_nome: string | null
          conversa_id: string | null
          created_at: string
          demanda_id: string | null
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          lojista_id: string | null
          midia_caminho: string | null
          midia_nome: string | null
          processada_em: string | null
          status: string
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "whatsapp_mensagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      consulta_publica: {
        Args: { p_chave_hash: string; p_ip_hash: string; p_placa: string }
        Returns: Json
      }
      consultar_placa_interna: { Args: { p_placa: string }; Returns: Json }
      consultar_placa_publica: { Args: { p_placa: string }; Returns: Json }
      conversa_do_lojista: { Args: { p_lojista: string }; Returns: string }
      corrigir_venda: {
        Args: {
          p_demanda: string
          p_loja_proposta_id: number
          p_lojista_id?: string
          p_lojista_novo?: Json
          p_observacao?: string
          p_valor_venda: number
        }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      criar_aviso_prazo: {
        Args: { p_autor: string; p_demanda: string }
        Returns: {
          autor_id: string | null
          autor_nome: string | null
          conversa_id: string | null
          created_at: string
          demanda_id: string | null
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          lojista_id: string | null
          midia_caminho: string | null
          midia_nome: string | null
          processada_em: string | null
          status: string
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "whatsapp_mensagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      definir_documento_veiculo: {
        Args: {
          p_demanda: string
          p_tipo: Database["public"]["Enums"]["documento_veiculo"]
        }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      definir_pasta_demanda: {
        Args: { p_demanda: string; p_pasta: string }
        Returns: string
      }
      definir_telefone_lojista: {
        Args: { p_lojista: string; p_telefone: string }
        Returns: {
          bairro: string | null
          cep: string | null
          cidade: string | null
          created_at: string
          created_by: string | null
          documento: string
          email: string | null
          endereco: string | null
          id: string
          nome_fantasia: string | null
          origem: string
          pasta_documentos: string | null
          razao_social: string
          situacao_cadastral: string | null
          telefone: string | null
          tipo: Database["public"]["Enums"]["tipo_documento"]
          uf: string | null
          updated_at: string
          whatsapp: string | null
        }
        SetofOptions: {
          from: "*"
          to: "lojistas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      editar_linha_planilha: {
        Args: { p_dados: Json; p_demanda: string }
        Returns: {
          ano: string | null
          anunciante: string | null
          classificacao: string | null
          created_at: string
          data_venda: string
          demanda_id: string
          dias_estoque: number | null
          excluida_em: string | null
          faturado: string | null
          fipe: number | null
          lojista: string | null
          motivo_exclusao: string | null
          placa: string
          repassador: string | null
          tipo_venda: string | null
          transf_margem: number | null
          updated_at: string
          updated_by: string | null
          valor_compra: number | null
          valor_vendido: number | null
          veiculo: string | null
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "planilha_vendas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      eh_aprovador_linkagem: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      enviar_lote_procuracoes: {
        Args: { p_enviar?: boolean; p_itens: Json }
        Returns: number
      }
      enviar_whatsapp: {
        Args: { p_conversa: string; p_texto: string }
        Returns: {
          autor_id: string | null
          autor_nome: string | null
          conversa_id: string | null
          created_at: string
          demanda_id: string | null
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          lojista_id: string | null
          midia_caminho: string | null
          midia_nome: string | null
          processada_em: string | null
          status: string
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "whatsapp_mensagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      estoque_atualizado_em: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      etapas_do_documento: {
        Args: { p: Database["public"]["Enums"]["documento_veiculo"] }
        Returns: Database["public"]["Enums"]["etapa_documento"][]
      }
      excluir_linha_planilha: {
        Args: { p_demanda: string; p_motivo: string }
        Returns: {
          ano: string | null
          anunciante: string | null
          classificacao: string | null
          created_at: string
          data_venda: string
          demanda_id: string
          dias_estoque: number | null
          excluida_em: string | null
          faturado: string | null
          fipe: number | null
          lojista: string | null
          motivo_exclusao: string | null
          placa: string
          repassador: string | null
          tipo_venda: string | null
          transf_margem: number | null
          updated_at: string
          updated_by: string | null
          valor_compra: number | null
          valor_vendido: number | null
          veiculo: string | null
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "planilha_vendas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      formatar_reais: { Args: { p: number }; Returns: string }
      horas_uteis_entre: {
        Args: { p_fim: string; p_inicio: string }
        Returns: number
      }
      indicadores_painel: {
        Args: { p_fim: string; p_inicio: string }
        Returns: Json
      }
      marcar_conversa_lida: { Args: { p_conversa: string }; Returns: undefined }
      marcar_midia_processada: {
        Args: { p_mensagem: string }
        Returns: undefined
      }
      midias_grupo_pendentes: {
        Args: Record<PropertyKey, never>
        Returns: {
          autor_nome: string
          created_at: string
          id: string
          midia_caminho: string
          midia_nome: string
        }[]
      }
      normalizar_documento: { Args: { p: string }; Returns: string }
      normalizar_placa: { Args: { p: string }; Returns: string }
      normalizar_whatsapp: { Args: { p: string }; Returns: string }
      lojas_para_cadastro: {
        Args: Record<PropertyKey, never>
        Returns: { codigo: string; nome: string }[]
      }
      papel_atual: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["papel_usuario"]
      }
      placa_para_mercosul: { Args: { p: string }; Returns: string }
      planilha_ano: { Args: { s: Json }; Returns: string }
      planilha_lojista: { Args: { p_lojista: string }; Returns: string }
      planilha_numero: {
        Args: { p_chave: string; p_dados: Json }
        Returns: number
      }
      planilha_pode_editar: { Args: { p_vendedor: string }; Returns: boolean }
      planilha_veiculo: { Args: { s: Json }; Returns: string }
      pode_ver_painel: { Args: Record<PropertyKey, never>; Returns: boolean }
      ponte_batimento: {
        Args: { p_mensagem: string; p_oracle_ok: boolean; p_versao: string }
        Returns: undefined
      }
      ponte_pegar: {
        Args: {
          p_limite?: number
          p_status: Database["public"]["Enums"]["status_linkagem"]
        }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }[]
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      ponte_resultado_consulta: {
        Args: {
          p_avisos?: string[]
          p_id: number
          p_ja_linkada?: number
          p_motivo?: string
          p_ok: boolean
          p_origem?: Json
          p_origem_avaliacao?: number
          p_origem_empresa?: number
          p_validade?: string
          p_valor?: number
        }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      ponte_resultado_gravacao: {
        Args: {
          p_avaliacao?: number
          p_definitivo?: boolean
          p_id: number
          p_motivo?: string
          p_ok: boolean
        }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      previa_estoque: { Args: { p_itens: Json }; Returns: Json }
      recusar_linkagem: {
        Args: { p_id: number; p_motivo: string }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reenviar_aviso_prazo: {
        Args: { p_demanda: string }
        Returns: {
          autor_id: string | null
          autor_nome: string | null
          conversa_id: string | null
          created_at: string
          demanda_id: string | null
          direcao: string
          enviada_em: string | null
          erro: string | null
          id: string
          lojista_id: string | null
          midia_caminho: string | null
          midia_nome: string | null
          processada_em: string | null
          status: string
          tentativas: number
          texto: string
          tipo: string
          wa_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "whatsapp_mensagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reenviar_linkagem: {
        Args: { p_id: number }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_consulta_publica: {
        Args: { p_chave_hash: string; p_ip_hash: string; p_placa_busca: string }
        Returns: boolean
      }
      registrar_pre_documento: {
        Args: {
          p_demanda: string
          p_tipo: Database["public"]["Enums"]["documento_veiculo"] | null
        }
        Returns: Database["public"]["Tables"]["demandas"]["Row"]
      }
      registrar_documento: {
        Args: {
          p_arquivo?: string
          p_dados?: Json
          p_data?: string
          p_demanda: string
          p_numero?: string
          p_tipo: string
        }
        Returns: {
          arquivo: string | null
          autor_id: string
          created_at: string
          dados: NonNullable<Json>
          data_documento: string | null
          demanda_id: string
          id: string
          numero: string | null
          tipo: string
        }
        SetofOptions: {
          from: "*"
          to: "demanda_documentos"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_consulta_linkagem: {
        Args: {
          p_avisos?: string[]
          p_id: number
          p_ja_linkada?: number
          p_motivo?: string
          p_ok: boolean
          p_origem?: Json
          p_origem_avaliacao?: number
          p_origem_empresa?: number
          p_validade?: string
          p_valor?: number
        }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      registrar_evento_linkagem: {
        Args: { p_detalhe?: Json; p_id: number; p_tipo: string }
        Returns: undefined
      }
      registrar_venda: {
        Args: {
          p_loja_proposta_id: number
          p_lojista_id?: string
          p_lojista_novo?: Json
          p_observacao?: string
          p_placa: string
          p_planilha?: Json
          p_valor_venda: number
          p_veiculo_manual?: Json
        }
        Returns: {
          codigo: number
          created_at: string
          data_emissao_nf: string | null
          data_emissao_proposta: string | null
          data_liberacao: string | null
          documento_veiculo:
            | Database["public"]["Enums"]["documento_veiculo"]
            | null
          etapa_desde: string | null
          etapa_documento: Database["public"]["Enums"]["etapa_documento"] | null
          id: string
          loja_proposta_id: number
          lojista_id: string
          motivo_ultimo: string | null
          numero_nf: string | null
          numero_proposta: string | null
          observacao: string | null
          observacao_autor: string | null
          observacao_documento: string | null
          pre_documento: Database["public"]["Enums"]["documento_veiculo"] | null
          pre_documento_em: string | null
          pre_documento_por: string | null
          observacao_em: string | null
          pasta: string | null
          placa: string
          placa_busca: string
          responsavel_id: string | null
          status: Database["public"]["Enums"]["status_demanda"]
          status_desde: string
          updated_at: string
          valor_venda: number
          veiculo_id: string
          veiculo_snapshot: NonNullable<Json>
          vendedor_id: string
        }
        SetofOptions: {
          from: "*"
          to: "demandas"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      rotulo_etapa: {
        Args: { p: Database["public"]["Enums"]["etapa_documento"] }
        Returns: string
      }
      rotulo_status: {
        Args: { p: Database["public"]["Enums"]["status_demanda"] }
        Returns: string
      }
      sincronizar_estoque: {
        Args: {
          p_arquivo: string
          p_arquivo_modificado_em: string
          p_erros?: number
          p_forcar?: boolean
          p_itens: Json
          p_total_linhas?: number
        }
        Returns: Json
      }
      solicitar_linkagem: {
        Args: { p_cliente: number; p_loja: string; p_placa: string }
        Returns: {
          aprovado_em: string | null
          aprovado_por: string | null
          avaliacao_bravos: number | null
          avisos: string[]
          cliente: number
          created_at: string
          decidido_por: string | null
          empresa: number
          gravado_em: string | null
          id: number
          loja_id: number
          motivo: string | null
          origem: Json | null
          origem_avaliacao: number | null
          origem_empresa: number | null
          placa: string
          revenda: number
          solicitante: string
          solicitante_nome: string | null
          status: Database["public"]["Enums"]["status_linkagem"]
          tentativas: number
          updated_at: string
          validade_origem: string | null
          valor_aprovado: number | null
          valor_avaliado: number | null
        }
        SetofOptions: {
          from: "*"
          to: "linkagens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      somar_dias_uteis: {
        Args: { p_data: string; p_dias: number }
        Returns: string
      }
      texto_aviso_prazo: { Args: { p_demanda: string }; Returns: string }
      validar_cnpj: { Args: { p: string }; Returns: boolean }
      validar_cpf: { Args: { p: string }; Returns: boolean }
      verificar_placa_aberta: {
        Args: { p_placa: string }
        Returns: {
          codigo: string
          status: Database["public"]["Enums"]["status_demanda"]
          status_rotulo: string
        }[]
      }
      whatsapp_atualizar_status: {
        Args: { p_status: string; p_wa_id: string }
        Returns: undefined
      }
      whatsapp_conexao: {
        Args: { p_conectado: boolean; p_numero?: string }
        Returns: undefined
      }
      whatsapp_conversa_do_numero: {
        Args: { p_nome?: string; p_whatsapp: string }
        Returns: string
      }
      whatsapp_pegar_pendentes: {
        Args: { p_limite?: number }
        Returns: {
          id: string
          midia_caminho: string
          midia_nome: string
          texto: string
          whatsapp: string
        }[]
      }
      whatsapp_receber: {
        Args: {
          p_nome?: string
          p_quando?: string
          p_saida?: boolean
          p_texto: string
          p_tipo?: string
          p_wa_id: string
          p_whatsapp: string
        }
        Returns: string
      }
      whatsapp_receber_grupo: {
        Args: {
          p_autor: string
          p_grupo: string
          p_midia_caminho?: string
          p_midia_nome?: string
          p_nome_grupo: string
          p_quando?: string
          p_saida?: boolean
          p_texto: string
          p_tipo?: string
          p_wa_id: string
        }
        Returns: string
      }
      whatsapp_resultado_envio: {
        Args: { p_erro?: string; p_id: string; p_ok: boolean; p_wa_id?: string }
        Returns: undefined
      }
    }
    Enums: {
      documento_veiculo: "digital" | "dut_verde"
      etapa_documento:
        | "a_preparar"
        | "requerimento_entregue"
        | "procuracao_enviada"
        | "atpv_emitida"
        | "com_lojista"
        | "assinada"
        | "com_jorge"
        | "devolvida"
        | "acordo_com_lojista"
        | "acordo_assinado"
        | "cartorio"
        | "aguardando"
        | "finalizado"
        | "entregue"
      papel_usuario: "vendedor" | "repasse" | "gestor" | "documentos"
      status_demanda:
        | "nova"
        | "em_proposta"
        | "proposta_emitida"
        | "faturada"
        | "concluida"
        | "pendente"
        | "cancelada"
      status_linkagem:
        | "consultando"
        | "aguardando_aprovacao"
        | "aprovada"
        | "gravando"
        | "linkada"
        | "recusada"
        | "erro"
      tipo_documento: "cpf" | "cnpj"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      documento_veiculo: ["digital", "dut_verde"],
      etapa_documento: [
        "a_preparar",
        "requerimento_entregue",
        "procuracao_enviada",
        "atpv_emitida",
        "com_lojista",
        "assinada",
        "com_jorge",
        "devolvida",
        "acordo_com_lojista",
        "acordo_assinado",
        "cartorio",
        "aguardando",
        "finalizado",
        "entregue",
      ],
      papel_usuario: ["vendedor", "repasse", "gestor", "documentos"],
      status_demanda: [
        "nova",
        "em_proposta",
        "proposta_emitida",
        "faturada",
        "concluida",
        "pendente",
        "cancelada",
      ],
      status_linkagem: [
        "consultando",
        "aguardando_aprovacao",
        "aprovada",
        "gravando",
        "linkada",
        "recusada",
        "erro",
      ],
      tipo_documento: ["cpf", "cnpj"],
    },
  },
} as const
