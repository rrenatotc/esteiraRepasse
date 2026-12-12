import { strFromU8, unzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { corpoDocx, montarDocx } from './docx'

describe('montarDocx', () => {
  it('gera um docx com as três partes obrigatórias e o texto escapado', () => {
    const zip = unzipSync(montarDocx('P R O C U R A Ç Ã O', 'A & B <LTDA>, placa "ISG7881"\n\nFim'))
    expect(Object.keys(zip).sort()).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'word/document.xml'
    ])
    const xml = strFromU8(zip['word/document.xml'])
    expect(xml).toContain('P R O C U R A Ç Ã O')
    expect(xml).toContain('A &amp; B &lt;LTDA&gt;, placa &quot;ISG7881&quot;')
    expect(xml).not.toContain('<LTDA>')
  })

  it('uma linha por parágrafo; a assinatura sai centralizada e sublinhada', () => {
    const xml = corpoDocx('TÍTULO', 'Primeiro parágrafo.\n\nSegundo.\n\n\nLOJA EXEMPLO LTDA\n\n')
    // título + 2 vazios + 6 linhas
    expect(xml.match(/<w:p>/g)).toHaveLength(9)
    expect(xml).toMatch(
      /<w:jc w:val="center"\/><\/w:pPr><w:r><w:rPr>.*<w:u w:val="single"\/><\/w:rPr><w:t[^>]*>LOJA EXEMPLO LTDA/
    )
    expect(xml).toMatch(/<w:jc w:val="both"\/><\/w:pPr><w:r>.*Primeiro parágrafo\./)
  })

  it('texto de uma linha só não vira assinatura', () => {
    expect(corpoDocx('T', 'Só uma linha')).not.toContain('w:u ')
  })
})
