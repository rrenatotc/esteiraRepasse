// Monta um .docx simples (título centralizado + parágrafos justificados),
// no formato das procurações de acordo. Sem modelo: o arquivo sai do zero e
// continua editável no Word.
import { strToU8, zipSync } from 'fflate'

const escapar = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FONTE =
  '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>'

function paragrafo(
  texto: string,
  opcoes: { alinhamento: 'both' | 'center'; sublinhado?: boolean; antes?: number }
): string {
  const pPr = `<w:pPr><w:spacing w:before="${opcoes.antes ?? 0}" w:after="0" w:line="300" w:lineRule="auto"/><w:jc w:val="${opcoes.alinhamento}"/></w:pPr>`
  if (!texto) return `<w:p>${pPr}</w:p>`
  const rPr = `<w:rPr>${FONTE}<w:sz w:val="28"/><w:szCs w:val="28"/>${opcoes.sublinhado ? '<w:u w:val="single"/>' : ''}</w:rPr>`
  return `<w:p>${pPr}<w:r>${rPr}<w:t xml:space="preserve">${escapar(texto)}</w:t></w:r></w:p>`
}

/** XML do corpo: uma linha do texto = um parágrafo; linha vazia = espaço. */
export function corpoDocx(titulo: string, texto: string): string {
  const linhas = texto.replace(/\r/g, '').replace(/\s+$/, '').split('\n')
  const ultima = linhas.length - 1
  // A última linha é o nome de quem assina: centralizada e sublinhada.
  const assinatura = ultima > 0 && linhas[ultima - 1].trim() === ''
  const corpo = linhas.map((linha, i) =>
    i === ultima && assinatura
      ? paragrafo(linha.trim(), { alinhamento: 'center', sublinhado: true })
      : paragrafo(linha.trim(), { alinhamento: 'both' })
  )
  return [
    paragrafo(titulo.trim(), { alinhamento: 'center', antes: 600 }),
    paragrafo('', { alinhamento: 'both' }),
    paragrafo('', { alinhamento: 'both' }),
    ...corpo
  ].join('')
}

export function montarDocx(titulo: string, texto: string): Uint8Array {
  const documento =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    corpoDocx(titulo, texto) +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1701" w:right="1701" w:bottom="1417" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>'
  return zipSync(
    {
      '[Content_Types].xml': strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
          '<Default Extension="xml" ContentType="application/xml"/>' +
          '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
          '</Types>'
      ),
      '_rels/.rels': strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
          '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
          '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
          '</Relationships>'
      ),
      'word/document.xml': strToU8(documento)
    },
    { level: 6 }
  )
}
