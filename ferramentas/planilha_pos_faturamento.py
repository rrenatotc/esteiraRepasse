"""
Controle pós-faturamento (planilha separada da Esteira).

Lê do banco os carros já faturados (a nota entra pela _Entrada e o sistema
arquiva) e monta uma planilha organizada, com cores de prazo e avisos.
A coluna "Observação" é de quem usa: é lida da planilha anterior e mantida.

Roda sozinho a cada 5 minutos (Agendador de Tarefas do Windows).
Se a planilha estiver aberta no Excel, espera a próxima rodada.
"""
import json
import os
import sys
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook, load_workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.table import Table, TableStyleInfo

AQUI = Path(__file__).resolve().parent
ENV = AQUI.parent / 'whatsapp-servidor' / '.env'
SAIDA = Path(os.environ.get('PLANILHA_POS', r'G:\repasse\ESTEIRA DO REPASSE\Controle pós-faturamento.xlsx'))
LOG = AQUI / 'planilha_pos_faturamento.log'

ETAPAS = {
    'a_preparar': ('A preparar', 3),
    'com_lojista': ('Com o lojista', 6),
    'assinada': ('Assinado', 3),
    'com_jorge': ('Diretoria/cartório', 3),
    'entregue': ('Entregue', None),
}
ORDEM_ETAPA = {k: i for i, k in enumerate(ETAPAS)}

AZUL = '1F3A5F'
VERMELHO, VERMELHO_FUNDO = 'B71C1C', 'FDE2E2'
AMARELO, AMARELO_FUNDO = '8A6500', 'FFF4CC'
VERDE, VERDE_FUNDO = '1B5E20', 'E3F4E4'
CINZA, CINZA_FUNDO = '555555', 'F1F1F1'
LINHA = Side(style='thin', color='D0D5DD')


def registrar(msg):
    with open(LOG, 'a', encoding='utf-8') as f:
        f.write(f'{datetime.now():%Y-%m-%d %H:%M:%S} {msg}\n')


def ler_env():
    env = {}
    for linha in ENV.read_text(encoding='utf-8').splitlines():
        if '=' in linha and not linha.lstrip().startswith('#'):
            k, v = linha.split('=', 1)
            env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def buscar(env):
    campos = ('codigo,placa,status,numero_nf,data_emissao_nf,etapa_documento,etapa_desde,'
              'valor_venda,veiculo_snapshot,lojista:lojistas(nome_fantasia,razao_social),'
              'loja:lojas(codigo,nome)')
    desde = (date.today() - timedelta(days=30)).isoformat()
    url = (f"{env['SUPABASE_URL']}/rest/v1/demandas?select={campos}"
           f"&etapa_documento=not.is.null&status=neq.cancelada"
           f"&or=(etapa_documento.neq.entregue,etapa_desde.gte.{desde})"
           f"&order=etapa_desde.asc&limit=1000")
    chave = env['SUPABASE_SERVICE_KEY']
    req = urllib.request.Request(url, headers={'apikey': chave, 'Authorization': f'Bearer {chave}'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode('utf-8'))


def dias_uteis_entre(inicio, fim):
    """Dias corridos na etapa (o prazo da Esteira conta corridos)."""
    return max(0, (fim - inicio).days)


def observacoes_anteriores():
    """Placa -> observação, lidas da planilha atual (aba Em andamento e Entregues)."""
    obs = {}
    if not SAIDA.exists():
        return obs
    try:
        wb = load_workbook(SAIDA, read_only=True)
    except Exception:
        return obs
    for ws in wb.worksheets:
        cab = None
        for linha in ws.iter_rows(values_only=True):
            if cab is None:
                if linha and 'Placa' in linha and 'Observação' in linha:
                    cab = (linha.index('Placa'), linha.index('Observação'))
                continue
            placa, texto = linha[cab[0]], linha[cab[1]]
            if placa and texto:
                obs[str(placa).strip()] = str(texto)
    wb.close()
    return obs


def situacao(etapa, dias):
    prazo = ETAPAS.get(etapa, ('', 3))[1]
    if prazo is None:
        return 'Entregue', 'cinza', ''
    restam = prazo - dias
    if restam < 0:
        n = -restam
        return 'Atrasado', 'vermelho', f'{n} dia{"s" if n > 1 else ""} de atraso'
    if restam == 0:
        return 'Vence hoje', 'amarelo', 'vence hoje'
    if restam == 1:
        return 'Vence amanhã', 'amarelo', 'vence amanhã'
    return 'No prazo', 'verde', f'faltam {restam} dias'


def montar_linhas(dados, obs):
    hoje = date.today()
    linhas = []
    for d in dados:
        etapa = d.get('etapa_documento') or 'a_preparar'
        desde = d.get('etapa_desde')
        inicio = datetime.fromisoformat(desde.replace('Z', '+00:00')).date() if desde else hoje
        dias = dias_uteis_entre(inicio, hoje)
        sit, cor, texto = situacao(etapa, dias)
        snap = d.get('veiculo_snapshot') or {}
        lojista = d.get('lojista') or {}
        loja = d.get('loja') or {}
        nf = (d.get('numero_nf') or '').strip()
        data_nf = d.get('data_emissao_nf')
        linhas.append({
            'cor': cor,
            'Situação': sit,
            'Prazo': texto,
            'Placa': d.get('placa') or '',
            'Lojista': (lojista.get('nome_fantasia') or '').strip() or lojista.get('razao_social') or '',
            'Loja': f"{loja.get('codigo', '')} {loja.get('nome', '')}".strip(),
            'Modelo': ' '.join(x for x in [snap.get('marca'), snap.get('modelo')] if x),
            'Ano': snap.get('ano_modelo') or '',
            'Nota fiscal': nf if nf and nf != '.' else '',
            'Data da NF': datetime.fromisoformat(data_nf).date() if data_nf else None,
            'Valor': float(d['valor_venda']) if d.get('valor_venda') is not None else None,
            'Etapa': ETAPAS.get(etapa, (etapa, 3))[0],
            'Na etapa desde': inicio,
            'Dias na etapa': dias,
            'Venda': f"REP-{int(d.get('codigo') or 0):06d}",
            'Observação': obs.get(d.get('placa') or '', ''),
            '_ordem': ({'vermelho': 0, 'amarelo': 1, 'verde': 2, 'cinza': 3}[cor], -dias),
            '_etapa': etapa,
        })
    linhas.sort(key=lambda l: l['_ordem'])
    return linhas


COLUNAS = [
    ('Situação', 15), ('Prazo', 17), ('Placa', 11), ('Lojista', 32), ('Loja', 18),
    ('Modelo', 28), ('Ano', 7), ('Nota fiscal', 12), ('Data da NF', 12), ('Valor', 13),
    ('Etapa', 19), ('Na etapa desde', 14), ('Dias na etapa', 11), ('Venda', 12),
    ('Observação', 45),
]
FUNDO = {'vermelho': VERMELHO_FUNDO, 'amarelo': AMARELO_FUNDO, 'verde': VERDE_FUNDO, 'cinza': CINZA_FUNDO}
TEXTO = {'vermelho': VERMELHO, 'amarelo': AMARELO, 'verde': VERDE, 'cinza': CINZA}


def aba_lista(ws, linhas, titulo, nome_tabela):
    ws.sheet_view.showGridLines = False
    ws['A1'] = titulo
    ws['A1'].font = Font(size=16, bold=True, color=AZUL)
    ws['A2'] = f'Atualizado em {datetime.now():%d/%m/%Y às %H:%M} · atualiza sozinha a cada 5 minutos · escreva só na coluna Observação'
    ws['A2'].font = Font(size=9, italic=True, color='667085')
    cab = 4
    for i, (nome, largura) in enumerate(COLUNAS, start=1):
        c = ws.cell(row=cab, column=i, value=nome)
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor=AZUL)
        c.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
        ws.column_dimensions[get_column_letter(i)].width = largura
    ws.row_dimensions[cab].height = 28
    for r, l in enumerate(linhas, start=cab + 1):
        for i, (nome, _) in enumerate(COLUNAS, start=1):
            c = ws.cell(row=r, column=i, value=l[nome])
            c.border = Border(bottom=LINHA)
            c.alignment = Alignment(vertical='center', wrap_text=(nome == 'Observação'))
            if nome in ('Situação', 'Prazo'):
                c.fill = PatternFill('solid', fgColor=FUNDO[l['cor']])
                c.font = Font(bold=True, color=TEXTO[l['cor']])
            elif nome == 'Placa':
                c.font = Font(bold=True, name='Consolas')
            elif nome == 'Observação':
                c.fill = PatternFill('solid', fgColor='FFFDF5')
            if nome in ('Data da NF', 'Na etapa desde'):
                c.number_format = 'DD/MM/YYYY'
                c.alignment = Alignment(horizontal='center', vertical='center')
            if nome == 'Valor':
                c.number_format = 'R$ #,##0.00'
            if nome in ('Ano', 'Dias na etapa', 'Nota fiscal', 'Venda'):
                c.alignment = Alignment(horizontal='center', vertical='center')
    fim = cab + max(len(linhas), 1)
    ref = f'A{cab}:{get_column_letter(len(COLUNAS))}{fim}'
    if linhas:
        t = Table(displayName=nome_tabela, ref=ref)
        t.tableStyleInfo = TableStyleInfo(name='TableStyleLight1', showRowStripes=False)
        ws.add_table(t)
    else:
        ws.cell(row=cab + 1, column=1, value='Nenhum carro aqui agora.').font = Font(italic=True, color='667085')
    ws.freeze_panes = ws.cell(row=cab + 1, column=4)


def aba_resumo(ws, linhas):
    ws.sheet_view.showGridLines = False
    ws.column_dimensions['A'].width = 3
    ws.column_dimensions['B'].width = 26
    for col in 'CDEFG':
        ws.column_dimensions[col].width = 15
    ws['B2'] = 'Controle pós-faturamento'
    ws['B2'].font = Font(size=20, bold=True, color=AZUL)
    ws['B3'] = f'Atualizado em {datetime.now():%d/%m/%Y às %H:%M}'
    ws['B3'].font = Font(size=10, italic=True, color='667085')

    abertos = [l for l in linhas if l['cor'] != 'cinza']
    cartoes = [
        ('Em andamento', len(abertos), AZUL, 'E8EEF6'),
        ('Atrasados', sum(l['cor'] == 'vermelho' for l in abertos), VERMELHO, VERMELHO_FUNDO),
        ('Vencem hoje/amanhã', sum(l['cor'] == 'amarelo' for l in abertos), AMARELO, AMARELO_FUNDO),
        ('No prazo', sum(l['cor'] == 'verde' for l in abertos), VERDE, VERDE_FUNDO),
    ]
    for i, (rotulo, n, cor, fundo) in enumerate(cartoes):
        col = 2 + i if i == 0 else 2 + i
        letra = get_column_letter(col if i == 0 else col)
        ws.column_dimensions[letra].width = 22
        for r in (5, 6):
            ws.cell(row=r, column=col).fill = PatternFill('solid', fgColor=fundo)
        a = ws.cell(row=5, column=col, value=rotulo)
        a.font = Font(size=10, bold=True, color=cor)
        a.alignment = Alignment(horizontal='center')
        b = ws.cell(row=6, column=col, value=n)
        b.font = Font(size=26, bold=True, color=cor)
        b.alignment = Alignment(horizontal='center')
    ws.row_dimensions[6].height = 38

    # Por etapa
    r = 9
    ws.cell(row=r, column=2, value='Por etapa').font = Font(size=13, bold=True, color=AZUL)
    r += 1
    for i, h in enumerate(['Etapa', 'Carros', 'Atrasados', 'Prazo da etapa'], start=2):
        c = ws.cell(row=r, column=i, value=h)
        c.font = Font(bold=True, color='FFFFFF')
        c.fill = PatternFill('solid', fgColor=AZUL)
        c.alignment = Alignment(horizontal='center')
    for chave, (rotulo, prazo) in ETAPAS.items():
        if prazo is None:
            continue
        r += 1
        da = [l for l in abertos if l['_etapa'] == chave]
        valores = [rotulo, len(da), sum(l['cor'] == 'vermelho' for l in da), f'{prazo} dias']
        for i, v in enumerate(valores, start=2):
            c = ws.cell(row=r, column=i, value=v)
            c.border = Border(bottom=LINHA)
            c.alignment = Alignment(horizontal='left' if i == 2 else 'center')
            if i == 4 and v:
                c.font = Font(bold=True, color=VERMELHO)

    # Avisos
    r += 3
    ws.cell(row=r, column=2, value='Avisos').font = Font(size=13, bold=True, color=AZUL)
    avisos = []
    for l in abertos:
        if l['cor'] == 'vermelho':
            avisos.append((VERMELHO, f"{l['Placa']} · {l['Lojista']} · {l['Etapa']}: {l['Prazo']}"))
    for l in abertos:
        if l['cor'] == 'amarelo':
            avisos.append((AMARELO, f"{l['Placa']} · {l['Lojista']} · {l['Etapa']}: {l['Prazo']}"))
    sem_nf = [l for l in abertos if not l['Nota fiscal']]
    for l in sem_nf:
        avisos.append((CINZA, f"{l['Placa']} · {l['Lojista']}: sem número de nota fiscal registrado"))
    if not avisos:
        avisos = [(VERDE, 'Tudo no prazo. Nenhum aviso.')]
    for cor, texto in avisos[:60]:
        r += 1
        c = ws.cell(row=r, column=2, value=f'●  {texto}')
        c.font = Font(color=cor, bold=(cor == VERMELHO))
    r += 2
    ws.cell(row=r, column=2,
            value='Prazos: Com o lojista 6 dias; demais etapas 3 dias, contados do dia em que o carro entrou na etapa.'
            ).font = Font(size=9, italic=True, color='667085')


def main():
    env = ler_env()
    obs = observacoes_anteriores()
    linhas = montar_linhas(buscar(env), obs)
    wb = Workbook()
    aba_resumo(wb.active, linhas)
    wb.active.title = 'Resumo'
    aba_lista(wb.create_sheet('Em andamento'), [l for l in linhas if l['cor'] != 'cinza'],
              'Em andamento — depois da nota, até a entrega', 'EmAndamento')
    entregues = sorted([l for l in linhas if l['cor'] == 'cinza'], key=lambda l: l['Na etapa desde'], reverse=True)
    aba_lista(wb.create_sheet('Entregues (30 dias)'), entregues, 'Entregues nos últimos 30 dias', 'Entregues')
    temp = SAIDA.with_name('~gerando ' + SAIDA.name)
    wb.save(temp)
    try:
        os.replace(temp, SAIDA)
    except PermissionError:
        os.remove(temp)
        registrar('planilha aberta no Excel: tento de novo na próxima rodada')
        return 1
    registrar(f'ok: {len(linhas)} carros')
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as erro:
        registrar(f'erro: {erro!r}')
        raise
