// Recorte do emblema a partir do logo oficial da Carburgo (a imagem não é redesenhada).
import logo from '@renderer/assets/logo-carburgo.png'

export function Emblema({ tamanho = 34 }: { tamanho?: number }): React.JSX.Element {
  // Na imagem de 448 px o emblema tem ~114 px de diâmetro, centrado em (224, 178).
  const escala = (tamanho * 0.9) / 114
  const lado = 448 * escala
  return (
    <span
      aria-hidden
      className="inline-block shrink-0"
      style={{
        width: tamanho,
        height: tamanho,
        backgroundImage: `url(${logo})`,
        backgroundSize: `${lado}px ${lado}px`,
        backgroundPosition: `${-(224 * escala - tamanho / 2)}px ${-(178 * escala - tamanho / 2)}px`,
        backgroundRepeat: 'no-repeat'
      }}
    />
  )
}
